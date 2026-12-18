// Curated offline views, plus explicitly requested public product lookups.
const $ = (s, root = document) => root.querySelector(s);
const $$ = (s, root = document) => [...root.querySelectorAll(s)];
const escapeHTML = (value) =>
  String(value).replace(
    /[&<>"']/g,
    (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c],
  );
const web = "https://source.coop/",
  raw = "https://data.source.coop/",
  docs = "https://docs.source.coop/";
const filePath = (path) => path.split("/").map(encodeURIComponent).join("/");
const live = window.EXPLAINER_DATA;
for (const p of presets) {
  const update = live.products?.[p.product];
  if (update) Object.assign(p, update);
}
const roleIds = ["", "read_data", "write_data", "maintainers", "owners"];
const here = document.body.dataset.page;
// The five pages in nav order. Labels show in the header and in each page's "next" link.
const NAV = [
  ["index", "Overview"],
  ["publish", "Publish data"],
  ["use", "Use data"],
  ["accounts", "Accounts & access"],
  ["hood", "Under the hood"],
];
// Each page registers itself here (pages/<page>.js, or tour.js for the overview). See README.
const PAGES = {};
function definePage(id, def) {
  PAGES[id] = def;
}
const valid = (s) => typeof s === "string" && /^[a-z0-9][a-z0-9-]{0,81}$/.test(s);
const validProduct = (path) =>
  typeof path === "string" && path.split("/").length === 2 && path.split("/").every(valid);
const storageKey = "source-explainer-product";
function initialProduct() {
  try {
    const saved = JSON.parse(sessionStorage.getItem(storageKey));
    if (validProduct(saved?.product) && saved.visibility === "public" && Array.isArray(saved.files))
      return presets.find((p) => p.product === saved.product) || saved;
  } catch {}
  return presets[0];
}
let product = initialProduct(),
  identity = null;
function remember(view) {
  product = view;
  try {
    if (view.product === ftw || view.visibility !== "public") sessionStorage.removeItem(storageKey);
    else sessionStorage.setItem(storageKey, JSON.stringify(view));
  } catch {}
}
async function api(path, signal) {
  if (location.protocol === "file:")
    throw Error("For live lookups, open this page through the local preview server.");
  const res = await fetch("/api/v1/" + path, {
    credentials: path === "whoami" ? "same-origin" : "omit",
    cache: "no-store",
    signal: AbortSignal.any([signal, AbortSignal.timeout(12000)]),
  });
  if (!res.ok) throw Error("Couldn’t open this product or account. Check the link or choose an example.");
  return res.json();
}
function parse(rawInput) {
  let s = rawInput.trim();
  if (/^(https?:\/\/)?(data\.)?source\.coop\//i.test(s))
    s = new URL(/^https?:/i.test(s) ? s : "https://" + s).pathname.split("/").slice(1, 3).join("/");
  s = s.replace(/^\/+|\/+$/g, "");
  if (!validProduct(s) && !valid(s)) throw Error("Enter an account or a product like ftw/global-data-2e.");
  return s;
}
async function listFiles(path, signal) {
  const [account, id] = path.split("/");
  const folder =
    { "ftw/global-data": "predictions/", "ctrees/aboveground-biomass-100m": "cogs/" }[path] || "";
  const params = new URLSearchParams({ "list-type": "2", "max-keys": "75", prefix: id + "/" + folder });
  const res = await fetch(raw + account + "/?" + params, {
    credentials: "omit",
    signal: AbortSignal.any([signal, AbortSignal.timeout(9000)]),
  });
  if (!res.ok) return [];
  const xml = new DOMParser().parseFromString(await res.text(), "application/xml");
  const files = [];
  for (const entry of $$("Contents", xml)) {
    const key = $("Key", entry)?.textContent;
    if (!key?.startsWith(id + "/")) continue;
    const name = key.slice(id.length + 1);
    if (name.split("/").some((part) => !part || part.startsWith("."))) continue;
    files.push([name, Number($("Size", entry)?.textContent)]);
  }
  const score = (f) =>
    /\.(tiff?|parquet|pmtiles|gpkg|csv|geojson|zip|glb|nc)$/i.test(f[0])
      ? 0
      : /README.md$/i.test(f[0])
        ? 1
        : 2;
  return files.sort((a, b) => score(a) - score(b)).slice(0, 3);
}
async function lookup(path, signal) {
  const local = presets.find((p) => p.product === path);
  if (local) return local;
  const d = await api("products/" + path, signal);
  if (d.disabled || d.account_id + "/" + d.product_id !== path || d.visibility !== "public")
    throw Error("This walkthrough uses public, listed products only.");
  const mirror = d.metadata?.mirrors?.[d.metadata.primary_mirror];
  const connection = mirror?.connection_id;
  const [info, files] = await Promise.all([
    valid(connection) ? api("data-connections/" + connection, signal).catch(() => null) : null,
    listFiles(path, signal).catch(() => []),
  ]);
  const details = info?.details || {},
    provider = details.provider;
  const cloud =
    { s3: details.endpoint ? "S3 compatible" : "Amazon S3", azure: "Azure", gcs: "Google Cloud" }[provider] ||
    "Cloud storage";
  const cloudRoot = cloudAddress(mirror, details);
  const title = d.title || d.product_id;
  return {
    product: path,
    visibility: "public",
    title,
    short: title,
    publisher: d.account?.name || d.account_id,
    description: (d.description || "").replace(/\[([^\]]+)\]\([^)]+\)/g, "$1").slice(0, 300),
    files,
    cloud,
    provider,
    cloudRoot,
    bucket: details.bucket || details.container_name || connection,
    writable: typeof info?.read_only === "boolean" ? !info.read_only : null,
  };
}
function memberInfo() {
  if (!identity) return null;
  const [account, id] = product.product.split("/");
  if (account === identity.id) return { rank: 4, scope: "personal account" };
  return identity.members
    .filter((m) => m.membership_account_id === account && (!m.product_id || m.product_id === id))
    .reduce(
      (best, m) =>
        roleIds.indexOf(m.role) > best.rank
          ? { rank: roleIds.indexOf(m.role), scope: m.product_id ? "product" : "organization" }
          : best,
      { rank: 0, scope: "no assigned role" },
    );
}
// Storybook embeds run from static assets and use the bundled examples only.
const standalone = window.self === window.top && location.protocol !== "file:";
async function getIdentity() {
  if (here !== "accounts" || !standalone) return;
  const d = await api("whoami", new AbortController().signal);
  if (!valid(d.account?.account_id) || d.account.disabled) return;
  identity = {
    id: d.account.account_id,
    members: (d.memberships || []).filter(
      (m) =>
        m.state === "member" &&
        m.account_id === d.account.account_id &&
        valid(m.membership_account_id) &&
        (!m.product_id || valid(m.product_id)) &&
        roleIds.includes(m.role),
    ),
  };
}
function initPicker(onSelect) {
  const dialog = $("#picker"),
    query = $("#query"),
    results = $("#results"),
    notice = $("#notice");
  if (!standalone) {
    $("form", dialog).hidden = true;
    $("#identity").textContent = "Choose a saved public product.";
  }
  let controller;
  const button = (parent, label, fn) => {
    const b = document.createElement("button");
    b.type = "button";
    b.textContent = label;
    b.onclick = fn;
    parent.append(b);
  };
  const finish = (p) => {
    remember(p);
    dialog.close();
    onSelect();
  };
  for (const p of presets)
    button($(".picks"), p.short + (p.product === ftw ? " · default" : ""), () => finish(p));
  async function search(s, cursor) {
    controller?.abort();
    controller = new AbortController();
    const { signal } = controller;
    if (!cursor) results.replaceChildren();
    notice.textContent = "Reading Source…";
    try {
      const path = parse(s);
      if (validProduct(path)) {
        const view = await lookup(path, signal);
        if (!signal.aborted) finish(view);
        return;
      }
      const page = await api(
        "products/" + path + "?limit=20" + (cursor ? "&cursor=" + encodeURIComponent(cursor) : ""),
        signal,
      );
      if (signal.aborted) return;
      $("#more", results)?.remove();
      for (const row of page.items || [])
        if (valid(row.product_id) && !row.disabled && row.visibility === "public")
          button(results, row.title || row.product_id, () => search(path + "/" + row.product_id));
      if (page.next_cursor) {
        button(results, "Show more", () => search(path, page.next_cursor));
        results.lastChild.id = "more";
      }
      notice.textContent = results.childElementCount ? "Select a product" : "No public products found.";
    } catch (error) {
      if (!signal.aborted)
        notice.textContent =
          error.name === "Error" ? error.message : "Couldn’t reach Source. Try a saved example.";
    }
  }
  $("form", dialog).onsubmit = (e) => {
    e.preventDefault();
    search(query.value);
  };
  $(".close", dialog).onclick = () => dialog.close();
  dialog.onclose = () => {
    controller?.abort();
    results.replaceChildren();
    query.value = "";
    notice.textContent = "";
  };
  $("#use").onclick = () => {
    if (identity) $("#identity").textContent = "Signed in as " + identity.id;
    dialog.showModal();
  };
}
