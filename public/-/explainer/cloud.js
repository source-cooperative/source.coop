// Shared by the product picker and the dataset refresh command.
function cloudAddress(mirror, details) {
  const provider = details.provider;
  const id = value => typeof value === "string" && /^[a-z0-9][a-z0-9-]{0,81}$/.test(value);
  // Preserve the mirror prefix, which can differ from the product slug.
  const prefix = mirror?.prefix;
  let cloudRoot = null;
  if (typeof prefix === "string" && !prefix.split("/").some((part) => part === ".." || part === ".")) {
    const suffix = "/" + (prefix ? prefix.replace(/\/+$/, "").split("/").map(encodeURIComponent).join("/") + "/" : "");
    if (["s3", "gcs"].includes(provider) && !details.endpoint && /^[a-z0-9._-]+$/i.test(details.bucket || ""))
      cloudRoot = (provider === "s3" ? "s3://" : "gs://") + details.bucket + suffix;
    if (provider === "azure" && id(details.account_name) && id(details.container_name))
      cloudRoot =
        "https://" + details.account_name + ".blob.core.windows.net/" + details.container_name + suffix;
  }
  return cloudRoot;
}
if (typeof module !== "undefined") module.exports = cloudAddress;
// One name and one logo per storage provider, for every page.
// name: the service. bucket: how to refer to a bucket there. logo: assets/logos/providers.
const PROVIDERS = {
  gcs: { name: "Google Cloud", bucket: "Google Cloud bucket", logo: "media/cloud/gcs.svg" },
  azure: { name: "Azure", bucket: "Azure container", logo: "media/cloud/azure.svg" },
  s3: { name: "AWS S3", bucket: "AWS S3 bucket", logo: "media/cloud/s3.svg" },
  r2: { name: "Cloudflare R2", bucket: "Cloudflare R2 bucket", logo: "assets/logos/providers/r2.svg" },
};
// The provider behind a data connection: an id in PROVIDERS, or "s3-compatible" or "" with a plain name.
function cloudProvider(details) {
  const { provider, endpoint } = details;
  if (provider === "s3" && endpoint && !/\.amazonaws\.com/i.test(endpoint))
    return /\.r2\.cloudflarestorage\.com/i.test(endpoint)
      ? { provider: "r2", cloud: PROVIDERS.r2.name }
      : { provider: "s3-compatible", cloud: "S3-compatible storage" };
  return Object.hasOwn(PROVIDERS, provider ?? "")
    ? { provider, cloud: PROVIDERS[provider].name }
    : { provider: "", cloud: "Cloud storage" };
}
