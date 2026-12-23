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
// Saved data can carry an older provider name. PROVIDERS has the current one.
function nameCloud(p) {
  if (Object.hasOwn(PROVIDERS, p.provider ?? "")) p.cloud = PROVIDERS[p.provider].name;
  return p;
}
for (const p of presets) {
  const update = live.products?.[p.product];
  if (update) Object.assign(p, update);
  nameCloud(p);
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
// Only the standalone guide reads a session. Embedded stories use saved public examples.
// The slide stage (app.js) is this same page in a frame of its own, so it counts as standalone
// when the page around it does. A page on another site cannot reach frameElement or pass as one.
const onStage = window.name === "source-stage" && window.self !== window.top;
const ownStage = onStage && window.parent === window.top && window.frameElement?.id === "slide-stage";
const standalone = (window.self === window.top || ownStage) && location.protocol !== "file:";
function initialProduct() {
  // An embedded walkthrough can carry its choice to the next page without
  // changing any other story or reading the top-level visitor's storage.
  if (!standalone)
    return presets.find(p => p.product === window.frameElement?.dataset.product) || presets[0];
  try {
    const saved = JSON.parse(sessionStorage.getItem(storageKey));
    if (validProduct(saved?.product) && saved.visibility === "public" && Array.isArray(saved.files))
      return presets.find((p) => p.product === saved.product) || nameCloud(saved);
  } catch {}
  return presets[0];
}
let product = initialProduct(),
  identity = null;
function remember(view) {
  product = view;
  if (!standalone) {
    if (window.frameElement) window.frameElement.dataset.product = view.product;
    return;
  }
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
  // The file list is the slowest answer and needs nothing from the others.
  const listing = listFiles(path, signal).catch(() => []);
  const d = await api("products/" + path, signal);
  if (d.disabled || d.account_id + "/" + d.product_id !== path || d.visibility !== "public")
    throw Error("This walkthrough uses public, listed products only.");
  const mirror = d.metadata?.mirrors?.[d.metadata.primary_mirror];
  const connection = mirror?.connection_id;
  const [info, files] = await Promise.all([
    valid(connection) ? api("data-connections/" + connection, signal).catch(() => null) : null,
    listing,
  ]);
  const details = info?.details || {};
  const { provider, cloud } = cloudProvider(details);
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
function setViewer(data) {
  const account = data?.account;
  identity = null;
  if (!valid(account?.account_id) || account.disabled) return;
  const members = (Array.isArray(data.memberships) ? data.memberships : []).filter(
    (m) => m?.state === "member" && m.account_id === account.account_id &&
      valid(m.membership_account_id) && (m.product_id == null || valid(m.product_id)) &&
      roleIds.indexOf(m.role) > 0,
  );
  const organizations = [...new Set(members.filter(m => !m.product_id).map(m => m.membership_account_id))];
  identity = { id: account.account_id, members, organizations: organizations.sort() };
}

let sessionRequest;
async function refreshViewer() {
  if (!standalone) return;
  sessionRequest?.abort();
  sessionRequest = new AbortController();
  const { signal } = sessionRequest;
  const data = await api("whoami", signal).catch(() => null);
  if (signal.aborted) return;
  const previous = identity;
  setViewer(data);
  if (page.followsIdentity && JSON.stringify(identity) !== JSON.stringify(previous)) render();
}

function publisherName(account) {
  return presets.find(p => p.product.split("/")[0] === account)?.publisher || account;
}

function initPicker(onSelect) {
  const dialog = $("#picker"),
    query = $("#query"),
    results = $("#results"),
    notice = $("#notice"),
    form = $("form", dialog),
    picks = $(".picks", dialog),
    accounts = document.createElement("div"),
    intro = $("#identity");
  accounts.className = "picker-accounts";
  intro.after(accounts);
  let controller;
  // A product is looked up while the pointer rests on it, so a click waits for less.
  const ready = new Map();
  function prepare(id) {
    if (ready.has(id)) return;
    const view = lookup(id, new AbortController().signal);
    ready.set(id, view);
    view.catch(() => ready.delete(id));
  }
  function button(parent, label, fn) {
    const b = document.createElement("button");
    b.type = "button";
    b.textContent = label;
    b.onclick = fn;
    parent.append(b);
    return b;
  }
  function finish(p) {
    remember(p);
    dialog.close();
    onSelect();
  }
  for (const p of presets)
    button(picks, p.short + (p.product === ftw ? " · default" : ""), () => finish(p)).onpointerenter = () => page.warm?.(p);

  function showAccounts(viewer) {
    accounts.replaceChildren();
    intro.textContent = standalone ? "Choose an example or look up a public data product." : "Choose a saved public product.";
    if (!viewer) return;
    intro.textContent = "Public datasets only";
    function add(account, personal) {
      const row = button(accounts, "", () => browse(account));
      const name = personal ? account : publisherName(account);
      row.innerHTML = icon(personal ? "user" : "team") + "<span>" + esc(name) + "</span>" + icon("arrow");
    }
    accounts.innerHTML = "<h3>My account</h3>";
    add(viewer.id, true);
    if (viewer.organizations.length) {
      const heading = document.createElement("h3");
      heading.textContent = "My organizations";
      accounts.append(heading);
      for (const account of viewer.organizations) add(account, false);
    }
  }

  const back = button(dialog, "← All options", () => {
    controller?.abort();
    reset(identity);
    (accounts.querySelector("button") || query).focus();
  });
  back.className = "picker-back";
  intro.before(back);
  function reset(viewer) {
    results.replaceChildren();
    notice.textContent = "";
    query.value = "";
    back.hidden = true;
    form.hidden = !standalone;
    accounts.hidden = picks.hidden = false;
    showAccounts(viewer);
    dialog.scrollTop = 0;
  }
  async function browse(input, cursor) {
    controller?.abort();
    controller = new AbortController();
    const { signal } = controller;
    if (!cursor) results.replaceChildren();
    notice.textContent = "Reading Source…";
    try {
      const path = parse(input);
      if (validProduct(path)) {
        const view = await (ready.get(path) || lookup(path, signal));
        if (!signal.aborted) finish(view);
        return;
      }
      if (!cursor) {
        back.hidden = false;
        accounts.hidden = form.hidden = picks.hidden = true;
        intro.textContent = "Public datasets · " + publisherName(path);
        back.focus();
        dialog.scrollTop = 0;
      }
      const previous = $("#more-products", results);
      const page = standalone
        ? await api("products/" + path + "?limit=20" + (cursor ? "&cursor=" + encodeURIComponent(cursor) : ""), signal)
        : { items: presets.filter(p => p.product.startsWith(path + "/")).map(p => ({
            account_id: path, product_id: p.product.split("/")[1], title: p.title, visibility: p.visibility,
          })) };
      if (signal.aborted) return;
      previous?.remove();
      const start = results.childElementCount;
      for (const row of page.items || []) {
        if (row.account_id !== path || !valid(row.product_id) || row.disabled || row.visibility !== "public") continue;
        const id = path + "/" + row.product_id;
        const option = button(results, row.title || row.product_id, () => browse(id));
        if (id === product.product) option.setAttribute("aria-current", "true");
        let rest;
        option.onpointerenter = (e) => {
          if (e.pointerType === "mouse") rest = setTimeout(prepare, 80, id);
        };
        option.onpointerleave = option.onpointerdown = () => clearTimeout(rest);
      }
      const count = results.childElementCount;
      if (page.next_cursor)
        button(results, "Show more", () => browse(path, page.next_cursor)).id = "more-products";
      notice.textContent = count ? "" : page.next_cursor ? "No public datasets on this page." : "No public datasets found.";
      if (previous) results.children[start]?.focus();
    } catch (error) {
      if (!signal.aborted)
        notice.textContent = error.name === "Error" ? error.message : "Couldn’t reach Source. Try a saved example.";
    }
  }
  form.onsubmit = (e) => {
    e.preventDefault();
    browse(query.value);
  };
  $(".close", dialog).onclick = () => dialog.close();
  dialog.onclose = () => {
    controller?.abort();
    accounts.replaceChildren();
    results.replaceChildren();
    query.value = "";
    ready.clear();
  };
  $("#use").onclick = async () => {
    reset(standalone ? null : identity);
    dialog.showModal();
    await refreshViewer();
    if (standalone && dialog.open && back.hidden) showAccounts(identity);
  };
}
