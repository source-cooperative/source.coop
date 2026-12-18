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
