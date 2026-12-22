const esc = escapeHTML;
const media = "media/previews/";
const logo = (light = false, full = false) =>
  "assets/logos/source-" +
  (full ? "logo-horizontal" : "logomark") +
  "-" +
  (light ? "efebea" : "121a1b") +
  ".svg";
const provider = (p) =>
  ["s3", "azure", "gcs"].includes(p)
    ? '<img alt="" class="provider" src="assets/logos/providers/' + p + '.svg">'
    : icon("storage");
function icon(name) {
  const paths = {
    unlock: "M6 11V7a6 6 0 0 1 12 0M3 11h18v11H3zM12 15v3",
    upload: "M12 16V2m-7 7 7-7 7 7M3 15v6h18v-6",
    up: "M5 19 19 5M6 5h13v13",
    down: "M12 3v18m-7-7 7 7 7-7",
    folder: "M2 5h8l2 3h10v12H2zM2 11h20",
    laptop: "M4 16V4h16v12M1 17h22l-2 3H3z",
    browser: "M2 4h20v16H2zM2 9h20M5 6.5h.2m3 0h.2",
    file: "M5 2h9l5 5v15H5zM14 2v6h5M8 13h8m-8 4h6",
    storage: "M3 5a9 3 0 1 0 18 0 9 3 0 1 0-18 0v14a9 3 0 0 0 18 0V5M3 12c0 4 18 4 18 0",
    code: "M7 6l-6 6 6 6m10-12 6 6-6 6M14 3l-4 18",
    user: "M5 21a7 7 0 0 1 14 0M8 7a4 4 0 1 0 8 0 4 4 0 1 0-8 0",
    team: "M5 8a4 4 0 1 0 8 0 4 4 0 1 0-8 0M1 21a8 7 0 0 1 16 0M16 5a4 4 0 0 1 0 7m2 3q5 1 5 6",
    screen: "M2 3h20v13H2zM12 16v5m-5 0h10M10 7l4 2.5-4 2.5z",
    copy: "M9 8h12v14H9zM15 5V2H3v14h3",
    arrow: "M2 12h20m-7-7 7 7-7 7",
    link: "M10 6l2-2a6 6 0 0 1 8 8l-2 2M14 18l-2 2a6 6 0 0 1-8-8l2-2M8 16l8-8",
    read: "M3 3h6q3 0 3 3 0-3 3-3h6v16h-6q-3 0-3 2 0-2-3-2H3zM12 6v14",
    menu: "M2 7h20M2 17h20",
    grid: "M2 2h8v8H2zM14 2h8v8h-8zM2 14h8v8H2zM14 14h8v8h-8z",
    tick: "M4 13l5 5L20 6",
    pin: "M12 22S4 14 4 10a8 8 0 1 1 16 0c0 4-8 12-8 12ZM9 10a3 3 0 1 0 6 0 3 3 0 1 0-6 0",
  };
  return (
    '<svg class="icon" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" viewBox="0 0 24 24"><path d="' +
    paths[name] +
    '"/></svg>'
  );
}
const ext = (label, url, cls = "") =>
  `<a href="${esc(url)}" class="out ${cls}" target="_blank" rel="noopener">${label} ${icon("up")}</a>`;
const deep = (label, url) => `<a class="deep" href="${url}">${label} ${icon("arrow")}</a>`;
const tag = () => '<span class="status">Public</span>';
function units(n) {
  if (!n) return "";
  const i = Math.min(4, Math.floor(Math.log10(n) / 3));
  return +(n / 1000 ** i).toFixed(2) + " " + ["B", "KB", "MB", "GB", "TB"][i];
}
function archive() {
  const p = product,
    first = p.files[0],
    suffix = first ? "/" + filePath(first[0]) : "";
  return {
    page: web + p.product,
    url: raw + p.product + suffix,
    file: web + p.product + suffix,
    name: first?.[0].split("/").pop(),
    size: units(first?.[1]),
    first,
  };
}
function rows(p = product, n = 3) {
  return (
    p.files
      .slice(0, n)
      .map(([path, size]) =>
        ext(
          `${icon("file")}<span>${esc(path.split("/").pop())}</span><small>${units(size)}</small>`,
          web + p.product + "/" + filePath(path),
          "file",
        ),
      )
      .join("") || ext("Browse files on Source", web + p.product, "file")
  );
}
const line = (label) => `<div class="wire"><span>${label}</span><i></i></div>`;
const mark = (light = false) => `<img class="mark" alt="Source" src="${logo(light)}">`;
function titlebar(p) {
  return ext(`<span>source.coop/${esc(p.product)}</span>`, web + p.product, "titlebar");
}
function card(p = product) {
  return `<div class="product">${titlebar(p)}<div class="inside"><div class="by"><span>Published by ${esc(p.product.split("/")[0])}</span>${tag()}</div>
    <h3 title="${esc(p.title)}">${esc(p.short)}</h3>
    <div class="filelist">${rows(p, 2)}</div></div></div>`;
}
function compare(src, overlay, left, right, label, initial = 55, cls = "") {
  return `<div class="compare ${cls}" style="--pct:${initial}%">
    <img alt="${esc(label)}" src="${src}"><img alt="" src="${overlay}" class="reveal">
    <span class="handle"><i>‹ ›</i></span>
    <input type="range" min="0" max="100" value="${initial}" aria-label="${esc(label)}">
    <span class="key left">${left}</span><span class="key right">${right}</span>
    </div>`;
}
// The next page in nav order, as one link at the end of a page.
function nextPage(id) {
  const [, label] = NAV.find(([page]) => page === id);
  return deep(esc(label), id + ".html");
}
// A range input that swaps saved frames (<frames><i>.webp) and names each step.
// app.js (initMedia) wires every input[data-frames].
function frames(f, label, cls = "") {
  const steps = [];
  for (let i = f.min; i <= f.max; i++) steps.push(f.step(i));
  return `<input ${cls ? `class="${cls}"` : ""} aria-label="${esc(label)}" type="range" min="${f.min}" max="${f.max}" value="${f.value}" data-frames="${esc(f.frames)}" data-labels="${esc(JSON.stringify(steps))}">`;
}
// One case: a product, a file and an interactive preview. Full mode links the product, file and case study.
// Overview items carry "short" and "href"; Use data items carry "product", "file", "title" and "caseStudy".
function gallery(items, full) {
  const view = (pv) => {
    if (pv.compare) return compare(...pv.compare);
    const f = pv.forecast;
    return `<div class="forecast"><img src="${f.frames}${f.value}.webp" alt="${esc(f.alt)}"><div class="scale">${f.scale[0]}<i></i>${f.scale[1]}</div><div>${frames(f, f.label)}<output>${esc(f.step(f.value))}</output></div></div>`;
  };
  return `<div class="gallery ${full ? "expanded" : ""}">${items
    .map(
      (item) => `<article id="${item.id}">
    <div class="caption">${full ? ext(item.name, web + item.product) + ext(item.format, web + item.product + "/" + item.file) : `<b>${item.name}</b><span>${item.format}</span>`}</div>
    ${view(item.preview)}<h3>${full ? ext(item.title, item.caseStudy) : `<a href="${item.href}">${item.short} ${icon("up")}</a>`}</h3>
    </article>`,
    )
    .join("")}</div>`;
}
function copying(value, display, label) {
  return `<div class="copyline"><code title="${esc(value)}">${display}</code><button class="copy" aria-label="Copy ${label}" data-copy="${esc(value)}">${icon("copy")}</button></div>`;
}
function actions() {
  return `<div class="links cta">${ext("Apply to publish", docs + "create-an-account", "solid")}${ext("Explore public data", web)}</div>`;
}

// ---------------------------------------------------------------------------------------------
// The overview (index.html). Its words are in content/overview.js; tour.js wires the product
// window, the cloud switcher and the file previews, and registers the page.

function preview(p) {
  const args = CONTENT.overview.opening.previews[p.preview];
  if (args) return compare(...args);
  return `<div class="doc-sample">${icon(p.files.length ? "file" : "folder")}<b>${esc(archive().name || p.product)}</b><span>${archive().size}</span></div>`;
}
function overview() {
  const p = product,
    T = CONTENT.overview,
    o = T.opening,
    s = T.storage,
    pp = T.people;
  // Only the default walkthrough opens with site-wide usage. The picker
  // keeps the selected product's own preview and publishing example.
  const opening = p.product === ftw && typeof volumeHero === "function" ? volumeHero(o,s) : `<section class="scene" id="overview">
    <div class="stage">
    <div class="heading"><h1>${o.title} <span>${o.titleEnd}</span></h1>
    <p>${o.tagline}</p></div>
    <div class="opening"><figure class="original">${preview(p)}
    <figcaption>${esc(o.captions[p.preview] || p.cloud)}</figcaption></figure>
    ${line(o.wire)}${card()}</div>
    </div>
    <a class="advance" href="#storage">${icon("down")} ${o.next}</a>
    </section>`;
  return `${opening}
    <section class="scene" id="storage"><div class="stage">
      <div class="heading"><h2>${s.title}</h2></div>
      <div class="branches">
        <div class="paths">
          <div>${icon("laptop")}<div><b>${s.local.title}</b><span>${s.local.text.join("<br>")}</span></div></div>
          <div class="cloud-example"><div class="cloud-logo">${provider("azure")}</div><div><b>${s.cloud.title}</b><span>${s.cloud.text}</span>
          <button type="button" class="provider-name" aria-label="Azure${s.switchProvider}" aria-keyshortcuts="ArrowUp ArrowDown">Azure</button></div></div>
        </div>
        <svg class="fork" viewBox="0 0 200 200" preserveAspectRatio="none" aria-hidden="true"><path pathLength="1" d="M0 50H40C105 50 90 100 150 100H200"/><path pathLength="1" d="M0 150H40C105 150 90 100 150 100H200"/></svg>
        ${catalog()}
      </div>
    </div>
    ${deep(s.deep.label, s.deep.href)}</section>
    <section class="scene" id="product" aria-labelledby="what">
      <div class="hold">
        <h2 id="what">${T.anatomy.title}</h2>
        <div class="tour"><div class="parts" role="group" aria-label="${T.anatomy.label}"></div></div>
      </div>
    </section>
    <section id="people" class="scene address" aria-label="${pp.label}">
      <div class="access-pair">
        <article>
          <h2>${pp.people} <span>→</span> <a href="${web + p.product}" target="_blank" rel="noopener">source.coop</a></h2>
          ${peoplePreview(p)}
        </article>
        <article id="software">
          <h2>${pp.software} <span>→</span> <a href="${pp.softwareHref}">data.source.coop</a></h2>
          ${softwarePreview(p)}
        </article>
      </div>
      ${deep(pp.deep.label, pp.deep.href)}
    </section>
    <section class="scene" id="reuse">
      <div class="stage"><div class="heading"><h2>${T.reuse.title}</h2></div>
      ${gallery(T.reuse.items, false)}</div>
      <a class="advance" href="#more">${icon("down")} ${T.reuse.next}</a>
    </section>
    <section id="more" class="scene" aria-labelledby="explore-title">
      <div class="stage"><h2 id="explore-title">${T.more.title}</h2>
      ${topicPreviews()}${actions()}</div>
    </section>`;
}

// The curated FTW walkthrough starts on a table. Other products start on their first file.
const firstPreview = (p) =>
  p.product === ftw ? p.files.findIndex(([path]) => path.endsWith(".parquet")) : 0;

function fieldTable() {
  const t = CONTENT.overview.people.table;
  return `<table class="field-table" aria-label="${t.caption}">
    <thead><tr><th scope="col">${t.columns[0]}</th><th scope="col">${t.columns[1]}</th><th scope="col" title="${t.scoreTitle}">${t.columns[2]}</th></tr></thead>
    <tbody>${t.rows.map(([id, area, score, shape]) => `<tr><th scope="row"><svg viewBox="0 0 26 26" aria-hidden="true"><path fill="currentColor" d="${shape}"/></svg>${id}</th><td>${area}</td><td>${score}</td></tr>`).join("")}</tbody>
    </table>`;
}

function fieldPreview(p, index) {
  const [path] = p.files[index];
  const T = CONTENT.overview.people;
  const [label, body] = [
    [
      T.map.label,
      `<div class="field-map"><img alt="${T.map.image}" src="media/fields/kansas.webp"><img alt="${T.map.overlay}" src="media/fields/boundaries.svg"></div>`,
    ],
    [T.table.label, fieldTable()],
    [
      T.readme.label,
      `<div class="field-readme"><h3>${T.readme.title}</h3>${T.readme.text.map((t) => `<p>${t}</p>`).join("")}</div>`,
    ],
  ][index];
  return `<div class="field-content">${body}</div>
    <div class="preview-meta"><span>${label}</span>${ext(T.view, web + ftw + "/" + filePath(path))}</div>`;
}

function fileChoice(p, index, withSize = false) {
  const [path, size] = p.files[index];
  const selected = index === firstPreview(p);
  return `<button type="button" class="path-item ${selected ? "chosen" : ""}" data-file-index="${index}" aria-pressed="${selected}" title="${esc(path)}">${icon("file")}<span>${esc(path.split("/").pop())}</span>${withSize ? `<small>${units(size)}</small>` : ""}</button>`;
}

function peoplePreview(p) {
  const thumbnail = {
    water: media + "waternet.webp",
    planet: "media/planet/2018-07-12.png",
  }[p.preview];
  const photo = thumbnail ? `<div class="sample-photo"><img alt="" src="${thumbnail}"></div>` : "";
  const intro = `<a class="sample-intro" href="${web + p.product}" target="_blank" rel="noopener">${photo}<div><h3 title="${esc(p.title)}">${esc(p.short || p.title)}</h3><p>${esc(p.description || "")}</p></div></a>`;
  return `<div class="sample-page">
    <a class="sample-heading" href="${web + p.product}" target="_blank" rel="noopener">${icon("browser")}<span>${esc(p.product)}</span>${icon("up")}</a>
    <div class="sample-body">
      ${p.product === ftw ? "" : intro}
      <div class="sample-files">${p.files.map((_, i) => fileChoice(p, i, true)).join("") || ext(CONTENT.overview.people.browse, web + p.product)}</div>
      ${p.product === ftw ? `<div class="field-preview" aria-live="polite">${fieldPreview(p, firstPreview(p))}</div>` : ""}
    </div>
  </div>`;
}

function fileAddress(p, index) {
  const path = p.files[index]?.[0];
  const url = raw + p.product + (path ? "/" + filePath(path) : "");
  // Keep each directory and filename intact when the address wraps.
  const parts = url.slice(raw.length).split("/");
  const display =
    `<span>${raw}</span>` +
    parts
      .map((part, i) =>
        i === parts.length - 1 ? `<strong>${esc(part)}</strong>` : `<span>${esc(part)}/</span>`,
      )
      .join("");
  return { url, display };
}

// Keep the diagram compact with the actual sample paths, including long cloud prefixes.
function softwarePreview(p) {
  const a = archive(),
    T = CONTENT.overview.people;
  const root = new Map();
  for (const [index, [path]] of p.files.entries()) {
    const segments = path.split("/");
    let level = root;
    const name = segments.pop();
    if (segments.length > 3) segments.splice(2, segments.length - 2, segments.slice(2).join("/"));
    for (const directory of segments) {
      const folder = directory + "/";
      if (!level.has(folder)) level.set(folder, new Map());
      level = level.get(folder);
    }
    level.set(name, index);
  }
  function tree(level) {
    return `<ul>${[...level]
      .map(([name, value]) => {
        if (!(value instanceof Map)) return `<li>${fileChoice(p, value)}</li>`;
        return `<li><div class="path-item">${icon("folder")}<span title="${esc(name)}">${esc(name)}</span></div>${tree(value)}</li>`;
      })
      .join("")}</ul>`;
  }
  const { url, display } = fileAddress(p, firstPreview(p));
  return `<div class="file-browser">
  <div class="sample-heading">${icon("code")}<span>${esc(p.product)}</span></div>
  <div class="directory">${a.first ? tree(root) : ext(T.browseProduct, a.page)}</div>
  ${copying(url, display, a.first ? T.copyFile : T.copyEndpoint)}
 </div>`;
}

function topicPreviews() {
  const art = {
    // The file and the two inputs in the storage view converge on a product page.
    publish: `<svg viewBox="0 0 168 104" fill="none" stroke="currentColor" stroke-width="2">
    <path d="M4 13h12l5 6h21v25H4zM4 24h38"/>
    <path d="M10 62h19l9 9v24H10zM28 62v10h10M17 79h14m-14 7h10"/>
    <path d="M48 30h5c19 0 10 23 32 23h18M45 79h8c19 0 10-26 32-26" />
    <path class="flow-tip" d="m94 45 9 8-9 8"/>
    <path fill="currentColor" d="M113 20h51v66h-51z"/>
    <path stroke="var(--bone)" d="M113 35h51m-43-8h4m-4 19h27m-27 12h35m-35 8h35m-35 8h19"/>
  </svg>`,
    // Same topology as the request view. Tool, proxy and storage, with catalog above.
    request: `<svg viewBox="0 0 168 104" fill="none" stroke="currentColor" stroke-width="2">
    <path d="M40 77h24m40 0h24M84 33v24" />
    <path d="M7 64h30v22H7zM2 91h40M69 4h30v28H69zM76 12h16m-16 6h16m-16 6h10"/>
    <path fill="currentColor" d="M65 58h38v38H65z"/>
    <path stroke="var(--bone)" d="M72 71h24l-6-6m6 18H72l6 6"/>
    <ellipse cx="147" cy="64" rx="17" ry="6"/>
    <path d="M130 64v25a17 6 0 0 0 34 0V64m-34 12a17 6 0 0 0 34 0"/>
  </svg>`,
    // Read, write and delete for readers, writers and owners, in that order.
    permissions: `<div class="mini-matrix">${[true, false, false, true, true, false, true, true, true]
      .map((allowed) => (allowed ? icon("tick") : "<span></span>"))
      .join("")}</div>`,
    gallery: `<div class="mini-gallery">${[
      media + "waternet.webp",
      "media/river/2023.webp",
      media + "hrrr2.webp",
      media + "angle6.webp",
      media + "paris13.webp",
      media + "depth1.webp",
    ]
      .map((url) => `<img alt="" src="${url}">`)
      .join("")}</div>`,
  };
  const cards = NAV.slice(1).map(([id, label]) => {
    const illustration = art[CONTENT.overview.more.artwork[id]];
    return `<a href="${id}.html"><div class="topic-art" aria-hidden="true">${illustration}</div><b>${esc(label)} ${icon("arrow")}</b></a>`;
  });
  return `<div class="topics">${cards.join("")}</div>`;
}
function catalog() {
  const T = CONTENT.overview.storage;
  const examples = T.rows.map((row) =>
    row.preset ? { ...presets.find((p) => p.product === row.preset), label: row.label } : row,
  );
  const items = examples.map((p) =>
    p.provider === product.provider && p.cloud === product.cloud ? { ...product, label: p.label } : p,
  );
  return `<div class="target" id="catalog">
    <a class="catalog-title" href="${web}" target="_blank" rel="noopener">${mark(true)}<b>${T.catalog}</b>${icon("up")}</a>
    <div class="tree">${items
      .map(
        (
          p,
          i,
        ) => `<a class="branch${i === 0 ? " matched" : ""}" href="${web + p.product}" target="_blank" rel="noopener" data-provider="${p.provider}">
        <div><b>${esc(p.product === ftw && p.label ? p.label : p.short || p.title)}</b><span>${esc(p.publisher)}</span></div>
        <span class="cloud">${esc(p.cloud)}</span>
      </a>`,
      )
      .join("")}</div>
    </div>`;
}

// Source's own number formats (src/lib/format.ts): compact counts, binary bytes, medium UTC dates.
const pubCount = (n) =>
  new Intl.NumberFormat("en-US", {
    notation: "compact",
    maximumSignificantDigits: 3,
    maximumFractionDigits: 1,
    roundingPriority: "lessPrecision",
  }).format(n);
function pubBytes(bytes) {
  if (!bytes) return "0 B";
  const i = Math.floor(Math.log(bytes) / Math.log(1024));
  return parseFloat((bytes / 1024 ** i).toFixed(1)) + " " + ["B", "KB", "MB", "GB", "TB", "PB"][i];
}
const pubDate = (iso) =>
  new Date(iso + "T00:00:00Z").toLocaleDateString("en-US", { dateStyle: "medium", timeZone: "UTC" });
