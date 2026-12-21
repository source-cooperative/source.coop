import {
  AccountFlags,
  ANALYTICS_PRODUCT_ID,
  type DataConnection,
  DataProvider,
  MembershipSchema,
  ProductSchema,
  ProductVisibility,
} from "@/types";
import { ACCESS_LOGS_CONNECTION_ID, accessLogsProblem, analyticsProduct } from "./access-logs";

const logs: DataConnection = {
  data_connection_id: ACCESS_LOGS_CONNECTION_ID,
  name: "Access logs",
  read_only: true,
  required_flag: AccountFlags.ADMIN,
  allowed_visibilities: [ProductVisibility.Restricted],
  prefix_template: "account={{repository.account_id}}/",
  details: { provider: DataProvider.S3, bucket: "logs", base_prefix: "", region: "auto" as never },
};

test("only our own code can make a product with the analytics product's ID", () => {
  const id = ProductSchema.shape.product_id;
  expect(id.safeParse(ANALYTICS_PRODUCT_ID).success).toBe(false);
  expect(id.safeParse("access-logs").success).toBe(true);
});

test("a membership may name the analytics product, and no other ID like it", () => {
  const id = MembershipSchema.shape.product_id;
  expect(id.safeParse(ANALYTICS_PRODUCT_ID).success).toBe(true);
  expect(id.safeParse("my-product").success).toBe(true);
  expect(id.safeParse("access--logs2").success).toBe(false);
  expect(id.safeParse("a--b").success).toBe(false);
});

test("each analytics product sees only its own account's prefix", () => {
  const { metadata, visibility } = analyticsProduct("acme", logs);
  expect(visibility).toBe("restricted");
  // The trailing slash keeps `acme` out of `acme2`.
  expect(metadata.mirrors[metadata.primary_mirror].prefix).toBe("account=acme/");
});

test("the access logs connection must keep accounts apart", () => {
  expect(accessLogsProblem(logs, logs)).toBeNull();
  for (const change of [
    { read_only: false },
    { required_flag: undefined },
    { required_flag: AccountFlags.CREATE_REPOSITORIES },
    { allowed_visibilities: [ProductVisibility.Restricted, ProductVisibility.Public] },
    { allowed_visibilities: [] },
    { prefix_template: undefined },
    { prefix_template: "account={{repository.account_id}}" },
  ]) {
    expect(accessLogsProblem({ ...logs, ...change }, logs)).toMatch(/must be read-only/);
  }
});

test("no other connection may name its bucket", () => {
  const other = (bucket: string) => ({
    ...logs,
    data_connection_id: "acme--mine",
    details: { ...logs.details, bucket } as DataConnection["details"],
  });
  expect(accessLogsProblem(other("Logs"), logs)).toMatch(/reserved/);
  expect(accessLogsProblem(other("mine"), logs)).toBeNull();
  expect(accessLogsProblem(other("logs"), null)).toBeNull();
});
