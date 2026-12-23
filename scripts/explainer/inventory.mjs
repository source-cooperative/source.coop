import fs from "node:fs";
import vm from "node:vm";
import { inspect, cloudAddress } from "./datasets.mjs";

const box = {};
box.window = box;
for (const name of ["cloud", "presets", "snapshot", "content/use", "content/overview"]) {
  vm.runInNewContext(fs.readFileSync(new URL("../../public/-/explainer/" + name + ".js", import.meta.url), "utf8"), box);
}
const presets = vm.runInNewContext("presets", box);
const previews = box.CONTENT.use.viewers.items.map(({name,sample,file}) => ({ name,sample,file }));
const inputs = JSON.parse(fs.readFileSync(new URL("./datasets.json", import.meta.url)));
if (process.argv.includes("--list")) {
  console.log(JSON.stringify({ previews, presets, inputs }));
  process.exit();
}

const requests = new Map();
async function request(url, opts) {
  const key = opts.method + url;
  if (!requests.has(key)) requests.set(key, fetch(url, opts));
  const result = await requests.get(key);
  return opts.method === "HEAD" ? result : result.clone();
}
async function metadata(product) {
  const api = async path => {
    const res = await request("https://source.coop/api/v1/" + path, { method:"GET", signal:AbortSignal.timeout(15000) });
    if (!res.ok) throw Error("Source API returned HTTP " + res.status);
    return res.json();
  };
  const d = await api("products/" + product);
  if (d.disabled || d.visibility !== "public" || d.account_id + "/" + d.product_id !== product)
    throw Error("Product missing or no longer public");
  const mirror = d.metadata?.mirrors?.[d.metadata.primary_mirror];
  if (!/^[a-z0-9][a-z0-9-]{0,81}$/.test(mirror?.connection_id || "")) throw Error("Invalid mirror");
  const info = await api("data-connections/" + mirror.connection_id);
  const cloudRoot = cloudAddress(mirror, info.details);
  const title = d.title || d.product_id, publisher = d.account?.name || d.account_id;
  if (!cloudRoot || typeof title !== "string" || typeof publisher !== "string") throw Error("Invalid public metadata");
  return { title, publisher, provider: info.details.provider, cloudRoot,
    bucket: info.details.bucket || info.details.account_name + " / " + info.details.container_name,
    writable: typeof info.read_only === "boolean" ? !info.read_only : null };
}
async function head(product, path, streamed = false) {
  const url = "https://data.source.coop/" + product + "/" + path.split("/").map(encodeURIComponent).join("/");
  const r = await request(url, {method:"HEAD", signal:AbortSignal.timeout(15000)});
  const size = Number(r.headers.get("content-length")), etag = r.headers.get("etag");
  if (!r.ok || !Number.isSafeInteger(size) || (!streamed && size <= 0) || !etag) throw Error("Cannot verify " + path + " (HTTP " + r.status + ")");
  return {url, size, etag};
}
async function preset(p) {
  const info = await metadata(p.product);
  if (info.provider !== p.provider) throw Error("Cloud provider changed. Review the saved example.");
  const files = [];
  for (const [path] of p.files) files.push([path,(await head(p.product, path)).size]);
  if (p.product === "ftw/global-data-2e") {
    const ftw = box.CONTENT.overview.anatomy.ftw;
    info.sizes = {};
    for (const row of ftw.files.filter(f => !f.dir))
      info.sizes[row.name] = (await head(p.product, ftw.folder + row.name)).size;
  }
  return {...info, files};
}
async function preview({sample,file:[product, path]}) {
  const suffix = {weather:"/zarr.json",ocean:"/repo"}[sample] || "";
  const result = await head(product, path + suffix, sample === "catalog");
  return { ...result, product, path };
}
async function run(list, task) {
  const out = [];
  for (const item of list) {
    try { out.push({data: await task(item)}); }
    catch (e) { out.push({error:e.message}); }
  }
  return out;
}
const [products, clouds, files] = await Promise.all([
  run(presets, preset), run(inputs, item => inspect(item, request)), run(previews, preview)
]);
console.log(JSON.stringify({products,clouds,files}));
