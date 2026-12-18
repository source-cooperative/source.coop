// Under the hood (hood.html). Words: content/hood.js. Styles: pages/hood.css.
// Three scenes: follow one request, the parts, read the code.

// The product this page follows: the reader's own, or, for the default walkthrough, a real
// product kept on Azure (content/hood.js "follow"), so the first storage shown is not Amazon S3.
function followed() {
  return product.product === ftw ? presets.find((p) => p.product === CONTENT.hood.follow) || product : product;
}
const hoodRepo = (name) => CONTENT.hood.code.repos.find((r) => r.repo === name);
// A file or folder in Source's code, at the commit this page was checked against.
function github(repo, path, tree) {
  const [file, line] = path.split("#");
  return (
    "https://github.com/source-cooperative/" +
    repo +
    "/" +
    (tree ? "tree" : "blob") +
    "/" +
    hoodRepo(repo).sha +
    "/" +
    file +
    (line ? "#" + line : "")
  );
}

function hoodPage() {
  const p = followed();
  return requestScene(p) + partsScene(p) + codeScene();
}

// ---------------------------------------------------------------------------------------------
// The saved TIFF is one compressed tile. Only this file has verified byte offsets.
function requestScene(p) {
  const R = CONTENT.hood.request;
  const first = p.files[0],
    saved = p.product === CONTENT.hood.follow && first?.[0] === R.path;
  const path = p.product + (first ? "/" + filePath(first[0]) : "");
  const name = first ? first[0].split("/").pop() : p.product;
  const reads = saved ? R.reads : [[first ? "First bytes" : "File list", first ? "0-1023" : "", ""]];
  const url = first ? raw + path.replaceAll("'", "%27") : raw + p.product + "/?list-type=2&max-keys=10";
  const request = (label, range, bytes) => {
    const cmd = "curl -sS -D - -o /dev/null " + (range ? "-r " + range + " " : "") + "'" + url + "'";
    return `<div class="read-row"><div><b>${label}</b>${bytes ? `<span>${bytes}</span>` : ""}</div>
      ${copying(cmd, range ? "Range: bytes=" + range : "GET ?list-type=2&max-keys=10", label + " curl command")}</div>`;
  };
  return `<section class="scene compact" id="request"><div class="stage">
    <div class="heading"><h1>${R.title}</h1>${ext(esc(name), web + path)}</div>
    <div class="trace">
      <div class="trace-log">
        <div class="trace-header">${mark(true)}<b>GET</b> <span>data.source.coop</span></div>
        <code class="object-path lookup">/${esc(path)}</code>
        ${reads.map((row) => request(...row)).join("")}
        <div class="trace-result">${saved ? "206 Partial Content" : "Storage"}<span>${provider(p.provider)} ${esc(p.cloud)}</span></div>
      </div>
      ${
        saved
          ? `<figure class="image-result">
        <div class="crop-controls" role="group" aria-label="Image area">${R.crops.map(([label], i) => `<button data-crop="${i}" aria-pressed="${i === 0}">${label}</button>`).join("")}</div>
        <div class="image-tile"><img src="${R.image}" alt="Planet Fusion image of farmland in southwestern France"></div>
        <figcaption class="bounds">${R.crops[0][1]}</figcaption></figure>`
          : `<div class="other-file">${icon(first ? "file" : "folder")}<b>${esc(name)}</b>${first ? units(first[1]) : "Product listing"}</div>`
      }
    </div>
    <p class="trace-note" aria-live="polite">${saved ? R.crops[0][2] : esc(first ? R.other : R.listing)}</p>
    </div><a class="advance" href="#parts">${icon("down")} ${R.next}</a></section>`;
}

// Two paths share sign-in, product lookup and usage tracking. Highlight outgoing links on focus.
function partsScene(p) {
  const P = CONTENT.hood.parts;
  const node = (key, caption, art = "") => {
    const item = P.items[key],
      c = item.code;
    const link = c
      ? `<a class="codename" href="${github(c[1], c[2], c[3] === "tree")}" target="_blank" rel="noopener">${esc(c[0])} ${icon("up")}</a>`
      : "";
    return `<div tabindex="0" class="part" data-id="${key}">
      ${art}<div><b>${esc(item.name)}</b><span class="purpose">${esc(caption)}</span>${link}</div></div>`;
  };
  const flow = (key) => `<div class="flow" data-edge="${key}"><span>${P.lines[key].verb}</span><i></i></div>`;
  const picture =
    p.product === CONTENT.hood.follow
      ? `<img class="mini-file" src="${CONTENT.hood.request.image}" alt="">`
      : icon("file");
  return `<section class="scene compact" id="parts"><div class="stage">
    <div class="heading"><h2>${P.title}</h2><button class="code-toggle" aria-pressed="false">${icon("code")} ${P.code}</button></div>
    <div class="architecture" role="group" aria-label="${P.label}">
      <div class="flow-row">
        ${node("people", "Web browser", icon("browser"))}${flow("people>web")}
        ${node("web", p.product, mark(true))}${flow("web>catalog")}
        ${node("catalog", "Products & accounts", icon("read"))}
      </div>
      <div class="services">
        ${node("login", "Identity", icon("team"))}
        ${node("api", "Product lookup", icon("code"))}
        ${node("analytics", "Request counts", icon("grid"))}
      </div>
      <div class="flow-row">
        ${node("tools", "GDAL, Python", icon("laptop"))}${flow("tools>proxy")}
        ${node("proxy", "File requests", mark(true))}${flow("proxy>storage")}
        ${node("storage", p.cloud, picture)}
      </div>
    </div>
    <p class="part-note" aria-live="polite">${P.defaultNote}</p>
  </div><a class="advance" href="#code">${icon("down")} ${P.next}</a></section>`;
}

// Keep the original fragment so bookmarks and presentation links still work.
function codeScene() {
  const { title, links } = CONTENT.hood.code;
  const guides = links.map(([label, href, symbol]) =>
    ext(`${icon(symbol)}<span>${esc(label)}</span>`, href, "guide"),
  );
  return `<section class="scene compact" id="code"><div class="stage">
    <div class="heading"><h2>${title}</h2></div>
    <div class="guides">${guides.join("")}</div>
  </div>${actions()}</section>`;
}

// ---------------------------------------------------------------------------------------------
function initHood() {
  const lifecycle = new AbortController(),
    { signal } = lifecycle;
  const crops = $$("[data-crop]"),
    nodes = $$(".part");
  const P = CONTENT.hood.parts;
  function showCrop(i) {
    const [, bounds, note] = CONTENT.hood.request.crops[i];
    crops.forEach((b, j) => b.setAttribute("aria-pressed", String(j === i)));
    $(".image-tile").classList.toggle("cropped", i === 1);
    $(".bounds").textContent = bounds;
    $(".trace-note").textContent = note;
  }
  function highlight(id) {
    const targets = Object.keys(P.lines).filter((key) => key.startsWith(id + ">"));
    for (const node of nodes) {
      const key = node.dataset.id;
      node.classList.toggle("chosen", key === id);
      node.classList.toggle("related", targets.includes(id + ">" + key));
    }
    for (const edge of $$(".flow")) edge.classList.toggle("lit", targets.includes(edge.dataset.edge));
    $(".part-note").textContent = id ? P.notes[id] : P.defaultNote;
  }
  for (const [items, select] of [
    [crops, showCrop],
    [nodes, (i) => highlight(nodes[i].dataset.id)],
  ]) {
    items.forEach((el, i) => {
      el.onpointermove = (e) => {
        if (e.pointerType === "mouse" && !el.matches(".chosen,[aria-pressed=true]")) select(i);
      };
      el.addEventListener("focusin", () => select(i));
      el.onclick = () => select(i);
    });
  }
  const graph = $(".architecture");
  graph.onpointerleave = (e) => {
    if (e.pointerType === "mouse") highlight(null);
  };
  graph.onfocusout = (e) => {
    if (!graph.contains(e.relatedTarget)) highlight(null);
  };
  const toggle = $(".code-toggle");
  toggle.onclick = () => toggle.setAttribute("aria-pressed", String($("#parts").classList.toggle("code-on")));
  document.addEventListener(
    "keydown",
    (e) => {
      if ($("#picker").open) return;
      if (e.key === "Escape") highlight(null);
      if (!slides || !["ArrowUp", "ArrowDown"].includes(e.key)) return;
      const items = !$("#request").hidden ? crops : !$("#parts").hidden ? nodes : [];
      if (!items.length) return;
      e.preventDefault();
      const i = items.findIndex((el) => el.matches(".chosen,[aria-pressed=true]"));
      items[(i + (e.key === "ArrowDown" ? 1 : -1) + items.length) % items.length].focus({ preventScroll: true });
    },
    { signal },
  );
  return () => lifecycle.abort();
}

definePage("hood", { render: hoodPage, init: initHood, rail: CONTENT.hood.rail, followsProduct: true });
