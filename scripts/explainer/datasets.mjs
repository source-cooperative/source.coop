import fs from "node:fs";
import vm from "node:vm";

// Use the same address rules as the browser's classic script.
const source = fs.readFileSync(new URL("../../public/-/explainer/cloud.js", import.meta.url), "utf8");
export const cloudAddress = vm.runInNewContext(source + "\ncloudAddress");

const clouds = { azure: "Azure", gcs: "GCS", s3: "Amazon S3" };
const validId = /^[a-z0-9][a-z0-9-]{0,81}$/;
export async function inspect({ product, path }, request = fetch) {
  const parts = product.split("/");
  if (parts.length !== 2 || !parts.every(p => validId.test(p)) ||
      !path.split("/").every(p => /^[a-zA-Z0-9_=-][a-zA-Z0-9._=-]*$/.test(p)))
    throw Error("Invalid example path");
  async function get(url, method = "GET") {
    const response = await request(url, { method, signal: AbortSignal.timeout(15000) });
    if (!response.ok) throw Error(product + " returned HTTP " + response.status + " for " + url);
    return response;
  }
  const api = async path => (await get("https://source.coop/api/v1/" + path)).json();
  const d = await api("products/" + product);
  if (d.disabled || d.visibility !== "public" || d.account_id + "/" + d.product_id !== product)
    throw Error("Invalid or non-public product " + product);
  const mirror = d.metadata?.mirrors?.[d.metadata.primary_mirror];
  if (!mirror || !validId.test(mirror.connection_id || "")) throw Error("Missing mirror for " + product);
  const { details } = await api("data-connections/" + mirror.connection_id);
  const provider = details.provider, root = cloudAddress(mirror, details);
  if (!root || !clouds[provider]) throw Error("Unsupported connection for " + product);
  const { headers } = await get("https://data.source.coop/" + product + "/" + path, "HEAD");
  const size = Number(headers.get("content-length"));
  const etag = headers.get("etag");
  if (!Number.isSafeInteger(size) || size <= 0 || !etag) throw Error("Missing size or ETag for " + product);
  return { product, path, size, etag, cloud: clouds[provider], provider, root };
}
