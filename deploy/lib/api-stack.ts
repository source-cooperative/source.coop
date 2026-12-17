import * as cdk from "aws-cdk-lib";
import { Construct } from "constructs";
import { DatabaseConstruct } from "./database-construct";
import { CloudflareConstruct } from "./cloudflare-construct";
import { AssetsConstruct } from "./assets-construct";
import { DataProxyConstruct } from "./data-proxy-construct";

export class ApiStack extends cdk.Stack {
  constructor(scope: Construct, id: string, props: ApiStackProps) {
    super(scope, id, props);

    const isProduction = props.stage === "prod";
    const isStaging = props.stage === "dev" || props.stage === "staging";

    // Create database resources
    const database = new DatabaseConstruct(this, "database", {
      stage: props.stage,
      removalPolicy: isProduction
        ? cdk.RemovalPolicy.RETAIN
        : cdk.RemovalPolicy.DESTROY,
    });

    // Create assets bucket
    const assets = new AssetsConstruct(
      this,
      "assets",
      isProduction
        ? {
            bucketName: `assets.source.coop`,
            allowedOrigins: ["https://source.coop"],
            removalPolicy: cdk.RemovalPolicy.RETAIN,
          }
        : {
            bucketName: isStaging
              ? `assets.staging.source.coop`
              : `assets.${props.stage}.source.coop`,
            allowedOrigins: ["*"],
            removalPolicy: cdk.RemovalPolicy.DESTROY,
          },
    );

    // Set per stage in the deploy workflows' GitHub environments.
    const cloudflareAccountId = process.env.CLOUDFLARE_ACCOUNT_ID;
    const workerIds = process.env.CLOUDFLARE_WORKER_IDS?.split(",").filter(Boolean);
    if (!cloudflareAccountId || !workerIds?.length) {
      throw new Error(
        "Set CLOUDFLARE_ACCOUNT_ID and CLOUDFLARE_WORKER_IDS (comma-separated) to deploy",
      );
    }
    const cloudflare = new CloudflareConstruct(this, "cloudflare", {
      stage: props.stage,
      cloudflareAccountId,
      workerIds,
      trustPreviews: !isProduction,
    });

    // Grant the Worker access to DynamoDB tables
    for (const table of [
      database.accountsTable,
      database.productsTable,
      database.dataConnectionsTable,
      database.membershipsTable,
      database.accountTrustsTable,
      database.serviceAccountKeysTable,
      database.tagsTable,
    ]) {
      table.grantReadWriteData(cloudflare.role);
      table.grantReadData(cloudflare.buildUser);
    }

    // Grant the Worker write access to assets bucket (for profile image uploads)
    assets.bucket.grantPut(cloudflare.role);
    assets.bucket.grantDelete(cloudflare.role);

    // Regions of the platform-hosted opendata buckets the data proxy
    // reads/writes for connections backed by Source's own storage. Each region
    // has one platform data connection, `aws-opendata-{region}`.
    const regions = [
      "ap-northeast-1",
      "ap-northeast-2",
      "ap-northeast-3",
      "ap-south-1",
      "ap-southeast-1",
      "ap-southeast-2",
      "ca-central-1",
      "eu-central-1",
      "eu-north-1",
      "eu-west-1",
      "eu-west-2",
      "eu-west-3",
      "sa-east-1",
      "us-east-1",
      "us-east-2",
      "us-west-1",
      "us-west-2",
    ];
    const writableBuckets = regions
      .map((region) => `${region}.opendata.source.coop`)
      .map((bucket) => (isProduction ? bucket : `dev.${bucket}`));

    // AWS-side identity the data proxy assumes (web identity) to touch the
    // hosted buckets. Issuer mirrors the per-stage proxy hostname.
    new DataProxyConstruct(this, "data-proxy", {
      stage: props.stage,
      issuerUrl: isProduction
        ? "https://data.source.coop"
        : isStaging
          ? "https://data.staging.source.coop"
          : `https://data.${props.stage}.source.coop`,
      writableBuckets,
      platformConnectionIds: regions.map((region) => `aws-opendata-${region}`),
    });
  }
}

interface ApiStackProps extends cdk.StackProps {
  readonly stage: string;
}
