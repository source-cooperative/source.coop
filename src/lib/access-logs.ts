/**
 * An account's access logs are read through its analytics product (ADR-024):
 * an ordinary product to the data proxy, with access rules of its own (see
 * `analyticsProductRule` in `api/authz`), on one connection to the bucket the
 * logs are delivered to.
 */
import {
  AccountFlags,
  ANALYTICS_PRODUCT_ID,
  type DataConnection,
  type Product,
  ProductVisibility,
  resolveMirrorPrefix,
} from "@/types";

/**
 * The connection to the delivery bucket. Only an admin can create it: an
 * account's own connection is named `{account}--{name}`. The data proxy signs
 * requests to this ID with a key it holds, so its `ACCESS_LOGS_CONNECTION_ID`
 * must be the same.
 */
export const ACCESS_LOGS_CONNECTION_ID = "access-logs";

/** What keeps each analytics product to the logs of its own account. */
const PREFIX_TEMPLATE = "account={{repository.account_id}}/";

const bucketOf = ({ details }: DataConnection) =>
  ("bucket" in details ? details.bucket : details.container_name).toLowerCase();

/**
 * Why `connection` may not be saved, or null if it may. The access log
 * connection must keep accounts apart and out of reach of ordinary products,
 * and no other connection may name its bucket. `logs` is the access log
 * connection as stored, if there is one.
 */
export function accessLogsProblem(
  connection: DataConnection,
  logs: DataConnection | null
): string | null {
  if (connection.data_connection_id === ACCESS_LOGS_CONNECTION_ID) {
    return connection.read_only &&
      connection.required_flag === AccountFlags.ADMIN &&
      connection.allowed_visibilities.length === 1 &&
      connection.allowed_visibilities[0] === ProductVisibility.Restricted &&
      connection.prefix_template === PREFIX_TEMPLATE
      ? null
      : `The access logs connection must be read-only, admin-only and for restricted products only, with the prefix template ${PREFIX_TEMPLATE}`;
  }
  return logs && bucketOf(logs) === bucketOf(connection)
    ? "This bucket is reserved for access logs"
    : null;
}

export function analyticsProduct(account_id: string, logs: DataConnection): Product {
  const now = new Date().toISOString();
  const id = logs.data_connection_id;
  return {
    account_id,
    product_id: ANALYTICS_PRODUCT_ID,
    title: "Access logs",
    description:
      "A record of each request for this account's data, as Parquet objects partitioned by date. The records hold personal data, such as IP addresses. Only the account's owners and maintainers, and the members they add to this product, can read them.",
    visibility: ProductVisibility.Restricted,
    created_at: now,
    updated_at: now,
    disabled: false,
    featured: 0,
    metadata: {
      tags: [],
      primary_mirror: id,
      mirrors: {
        [id]: {
          connection_id: id,
          prefix: resolveMirrorPrefix(logs.prefix_template, account_id, ANALYTICS_PRODUCT_ID),
          is_primary: true,
        },
      },
    },
  };
}
