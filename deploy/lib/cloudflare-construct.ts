import * as cdk from "aws-cdk-lib";
import * as iam from "aws-cdk-lib/aws-iam";
import { Construct } from "constructs";

export interface CloudflareConstructProps {
  readonly stage: string;
  /** The Cloudflare account that owns the Workers. */
  readonly cloudflareAccountId: string;
  /** IDs of the Workers that run this stage (`wrangler deploy` prints them). */
  readonly workerIds: string[];
  /** Whether those Workers' Previews may assume the role too. */
  readonly trustPreviews: boolean;
}

/**
 * The role the Worker uses for DynamoDB and the assets bucket. Its `AWS`
 * federated credential binding (wrangler.toml) assumes it with an OIDC token
 * Cloudflare signs for the Worker, so no AWS secret is stored anywhere.
 *
 * Only the `/federated` issuer is trusted, with `sts:RoleAuthorizedByIdp`: a
 * token from an `oidc_tokens` binding, which code in the Worker can read, is
 * refused. The IAM OIDC provider for that issuer is one per AWS account and
 * shared by every stage, so it is created by hand (deploy/CLOUDFLARE.md).
 */
export class CloudflareConstruct extends Construct {
  public readonly role: iam.Role;
  /**
   * Builds have no binding, and Next prerenders pages that read DynamoDB, so
   * the build reads with this user's key (created by hand, never in
   * CloudFormation). Grant it reads only.
   */
  public readonly buildUser: iam.User;

  constructor(scope: Construct, id: string, props: CloudflareConstructProps) {
    super(scope, id);

    const accountId = cdk.Stack.of(this).account;
    const issuer = `oidc.cloudflare.com/accounts/${props.cloudflareAccountId}/federated`;
    // A deployed Worker's subject is `worker:<id>`, a Preview's
    // `worker:<id>:preview:<preview id>`.
    const subjects = props.workerIds.map((workerId) => `worker:${workerId}`);

    this.role = new iam.Role(this, "cloudflare-runtime-role", {
      roleName: `SourceFrontend-CloudflareRuntime-${props.stage}`,
      description: "Created by CDK within the source.coop codebase",
      assumedBy: new iam.FederatedPrincipal(
        `arn:aws:iam::${accountId}:oidc-provider/${issuer}`,
        {
          StringEquals: {
            [`${issuer}:aud`]: "sts.amazonaws.com",
            ...(!props.trustPreviews && { [`${issuer}:sub`]: subjects }),
          },
          ...(props.trustPreviews && {
            StringLike: {
              [`${issuer}:sub`]: [
                ...subjects,
                ...subjects.map((subject) => `${subject}:preview:*`),
              ],
            },
          }),
          Bool: { "sts:RoleAuthorizedByIdp": "true" },
        },
        "sts:AssumeRoleWithWebIdentity",
      ),
    });

    this.buildUser = new iam.User(this, "cloudflare-build-user", {
      userName: `SourceFrontend-CloudflareBuild-${props.stage}`,
    });

    new cdk.CfnOutput(this, "CloudflareRoleArn", {
      value: this.role.roleArn,
      description: "ARN of the role the Cloudflare Workers assume",
    });
  }
}
