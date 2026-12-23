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
    server: "M3 3h18v7H3zM3 14h18v7H3zM7 6.5h.1M7 17.5h.1M11 6.5h6M11 17.5h6",
    cloud: "M7 19a5 5 0 0 1-.6-9.9 6.2 6.2 0 0 1 11.9 1.3A4.4 4.4 0 0 1 17.6 19Z",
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
  // GitHub's own mark is a filled shape.
  if (name === "github")
    return '<svg class="icon" aria-hidden="true" fill="currentColor" viewBox="0 0 16 16"><path d="M8 0C3.58 0 0 3.58 0 8c0 3.54 2.29 6.53 5.47 7.59.4.07.55-.17.55-.38 0-.19-.01-.82-.01-1.49-2.01.37-2.53-.49-2.69-.94-.09-.23-.48-.94-.82-1.13-.28-.15-.68-.52-.01-.53.63-.01 1.08.58 1.23.82.72 1.21 1.87.87 2.33.66.07-.52.28-.87.51-1.07-1.78-.2-3.64-.89-3.64-3.95 0-.87.31-1.59.82-2.15-.08-.2-.36-1.02.08-2.12 0 0 .67-.21 2.2.82.64-.18 1.32-.27 2-.27.68 0 1.36.09 2 .27 1.53-1.04 2.2-.82 2.2-.82.44 1.1.16 1.92.08 2.12.51.56.82 1.27.82 2.15 0 3.07-1.87 3.75-3.65 3.95.29.25.54.73.54 1.48 0 1.07-.01 1.93-.01 2.2 0 .21.15.46.55.38A8.01 8.01 0 0 0 16 8c0-4.42-3.58-8-8-8z"/></svg>';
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

function inlineHelp(id, label, text) {
  if (!label || !text) return "";
  return `<span class="inline-help">
    <button type="button" aria-label="${esc(label)}" aria-describedby="${id}"><span aria-hidden="true">?</span></button>
    <span id="${id}" role="tooltip" hidden>${esc(text)}</span>
  </span>`;
}

// Delegate so replacing a connection or organization also replaces its help.
function initHelp(signal) {
  let active, leaveTimer;
  function close() {
    clearTimeout(leaveTimer);
    if (active) active.querySelector('[role="tooltip"]').hidden = true;
    active = null;
  }
  function show(help) {
    clearTimeout(leaveTimer);
    if (active === help) return;
    close();
    active = help;
    help.querySelector('[role="tooltip"]').hidden = false;
  }
  signal.addEventListener("abort", close);
  const main = document.querySelector("main");
  main.addEventListener("pointerover", (e) => {
    const help = e.target.closest(".inline-help");
    if (e.pointerType === "mouse" && help && !help.contains(e.relatedTarget)) show(help);
  }, { signal });
  main.addEventListener("pointerout", (e) => {
    if (e.pointerType !== "mouse" || !active?.contains(e.target) || active.contains(e.relatedTarget)) return;
    // Allow a diagonal move from the small button into the wider tooltip.
    if (!active.querySelector("button").matches(":focus-visible")) leaveTimer = setTimeout(close, 180);
  }, { signal });
  main.addEventListener("focusin", (e) => {
    const help = e.target.closest(".inline-help");
    if (help && e.target.matches(":focus-visible")) show(help);
  }, { signal });
  main.addEventListener("focusout", (e) => {
    if (active?.contains(e.target)) close();
  }, { signal });
  main.addEventListener("click", (e) => {
    const help = e.target.closest(".inline-help button")?.parentElement;
    if (help) active === help ? close() : show(help);
  }, { signal });
  document.addEventListener("pointerdown", (e) => {
    if (active && !active.contains(e.target)) close();
  }, { signal });
  document.addEventListener("keydown", (e) => {
    if (e.key === "Escape" && active) {
      e.preventDefault();
      close();
    }
  }, { signal });
  return close;
}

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
const mark = (light = false) => `<img class="mark" alt="Source" src="${logo(light)}">`;
// Two images of one place, split where the pointer is. initCompare() wires it.
function compare(src, overlay, left, right, label, initial = 55) {
  const img = (url, alt, more = "") =>
    `<img alt="${alt}" src="${url}" width="960" height="960" loading="lazy" decoding="async" draggable="false"${more}>`;
  return `<div class="compare" style="--pct:${initial}%" data-initial="${initial}" role="slider" tabindex="0" aria-label="${esc(label)}" aria-valuemin="0" aria-valuemax="100" aria-valuenow="${initial}">
    ${img(src, "")}${img(overlay, "", ' class="reveal"')}
    <i class="split"></i>
    <span class="key left">${left}</span><span class="key right">${right}</span>
    </div>`;
}
// The next page in nav order, as one link at the end of a page.
function nextPage(id) {
  const [, label] = NAV.find(([page]) => page === id);
  return deep(esc(label), id + ".html");
}
// Saved frames (<frames><i>.webp), one mark each. The pointer's place across the image picks one.
function frames(f, label, cls = "") {
  const steps = [];
  for (let i = f.min; i <= f.max; i++) steps.push(f.step(i));
  return `<div class="frames ${cls}" role="slider" tabindex="0" aria-label="${esc(label)}" aria-valuemin="${f.min}" aria-valuemax="${f.max}" aria-valuenow="${f.value}" aria-valuetext="${esc(steps[f.value - f.min])}" data-frames="${esc(f.frames)}" data-initial="${f.value}" data-labels="${esc(JSON.stringify(steps))}">${steps.map((_, i) => `<i${i === f.value - f.min ? ' class="on"' : ""}></i>`).join("")}</div>`;
}
// Follow the pointer over compare() and frames(). Mouse: position alone, back to the start on leave.
// Touch: a sideways drag or a tap, while a vertical swipe still scrolls. Keyboard: arrows, Home, End.
function initCompare(root = document) {
  function track(area, control, { set, step, min, max, reset }) {
    area.style.touchAction = "pan-y";
    let from = null;
    const at = (e) => {
      const r = area.getBoundingClientRect();
      return Math.max(0, Math.min(1, (e.clientX - r.left) / r.width));
    };
    area.addEventListener("pointermove", (e) => {
      if (e.pointerType !== "touch") return set(at(e));
      if (!from) return;
      const x = Math.abs(e.clientX - from.x),
        y = Math.abs(e.clientY - from.y);
      if (from.dragging || (x > 5 && x > y)) {
        from.dragging = true;
        set(at(e));
      }
    });
    area.addEventListener("pointerdown", (e) => {
      if (e.pointerType === "touch") from = { x: e.clientX, y: e.clientY };
    });
    for (const type of ["pointerup", "pointercancel"]) area.addEventListener(type, () => (from = null));
    area.addEventListener("click", (e) => {
      if (e.pointerType === "touch") set(at(e));
    });
    // A mouse press neither focuses the image nor starts dragging it.
    area.addEventListener("mousedown", (e) => e.preventDefault());
    area.addEventListener("pointerleave", (e) => {
      if (e.pointerType !== "touch") reset();
    });
    control.addEventListener("blur", reset);
    control.addEventListener("keydown", (e) => {
      if (e.altKey || e.ctrlKey || e.metaKey) return;
      const now = +control.getAttribute("aria-valuenow");
      const to = {
        ArrowLeft: now - step,
        ArrowDown: now - step,
        ArrowRight: now + step,
        ArrowUp: now + step,
        Home: min,
        End: max,
      }[e.key];
      if (to === undefined) return;
      e.preventDefault();
      e.stopPropagation();
      set((Math.max(min, Math.min(max, to)) - min) / (max - min), true);
    });
  }
  for (const el of $$(".compare[data-initial]:not([data-wired])", root)) {
    el.dataset.wired = "";
    const left = $(".left", el),
      right = $(".right", el);
    const set = (x) => {
      const pct = Math.round(x * 1000) / 10;
      el.style.setProperty("--pct", pct + "%");
      left.style.opacity = pct < 26 ? 0 : 1;
      right.style.opacity = pct > 74 ? 0 : 1;
      el.setAttribute("aria-valuenow", Math.round(pct));
      el.setAttribute("aria-valuetext", Math.round(100 - pct) + "% " + right.textContent);
    };
    const reset = () => set(+el.dataset.initial / 100);
    reset();
    track(el, el, { set, step: 5, min: 0, max: 100, reset });
  }
  for (const el of $$(".frames[data-frames]:not([data-wired])", root)) {
    el.dataset.wired = "";
    const box = el.closest(".forecast") || el.closest("article") || el.parentElement;
    const img = $("img", box),
      out = $("output", box) || $("output", el.closest("article") || box);
    const names = JSON.parse(el.dataset.labels),
      min = +el.getAttribute("aria-valuemin"),
      max = +el.getAttribute("aria-valuemax");
    let current = +el.dataset.initial,
      loaded;
    const load = () => {
      loaded ||= names.map((_, i) => {
        const frame = new Image();
        frame.src = el.dataset.frames + (min + i) + ".webp";
        return frame;
      });
    };
    const show = (i) => {
      if (i === current) return;
      load();
      current = i;
      img.src = el.dataset.frames + i + ".webp";
      if (out) out.textContent = names[i - min];
      [...el.children].forEach((mark, k) => mark.classList.toggle("on", k === i - min));
      el.setAttribute("aria-valuenow", i);
      el.setAttribute("aria-valuetext", names[i - min]);
    };
    const set = (x, exact) =>
      show(exact ? Math.round(min + x * (max - min)) : Math.min(max, min + Math.floor(x * names.length)));
    box.addEventListener("pointerenter", load, { once: true });
    el.addEventListener("focus", load, { once: true });
    track(box, el, { set, step: 1, min, max, reset: () => show(+el.dataset.initial) });
  }
}
// One case: a product, a file and an interactive preview. Full mode links the product, file and case study.
// Overview items carry "short" and "href"; Use data items carry "product", "file", "title" and "caseStudy".
function gallery(items, full) {
  const view = (pv) => {
    if (pv.compare) return compare(...pv.compare);
    const f = pv.forecast;
    return `<div class="forecast"><img src="${f.frames}${f.value}.webp" alt="${esc(f.alt)}" width="990" height="583" loading="lazy" decoding="async" draggable="false"><div class="scale">${f.scale[0]}<i></i>${f.scale[1]}</div><div>${frames(f, f.label)}<output>${esc(f.step(f.value))}</output></div></div>`;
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

// ---------------------------------------------------------------------------------------------
// The overview (index.html). Its words are in content/overview.js; tour.js wires the product
// window, the cloud switcher and the file previews, and registers the page.

function overview() {
  const p = product,
    T = CONTENT.overview,
    s = T.storage,
    pp = T.people;
  // A product without readable files shows the example's, and says so.
  const shown = p.files.length ? p : presets[0];
  // The opening is about all of Source, not one product, so it is in index.html and stays.
  return `${gainScene(p)}
    <section class="scene" id="storage"><div class="stage">
      <div class="heading"><h2>${s.title}</h2></div>
      <div class="branches">
        <div class="paths">
          <div>${icon("laptop")}<div><b>${s.local.title}</b><span>${s.local.text.join("<br>")}</span></div></div>
          <div class="cloud-example">${icon("cloud")}<div><b>${s.cloud.title}</b><span>${s.cloud.text}</span>
          <div class="providers">${s.providers
            .map(
              (id) =>
                `<button type="button" data-provider="${id}"${id === "r2" ? ` title="${esc(s.compatible)}"` : ""}><img alt="" src="${PROVIDERS[id].logo}" width="40" height="40">${PROVIDERS[id].name}</button>`,
            )
            .join("")}</div></div></div>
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
          <h2>${pp.people} <span>→</span> <a href="${web + shown.product}" target="_blank" rel="noopener">source.coop</a></h2>
          ${peoplePreview(shown)}
        </article>
        <article id="software">
          <h2>${pp.software} <span>→</span> <a href="${pp.softwareHref}">data.source.coop</a></h2>
          ${softwarePreview(shown)}
        </article>
      </div>
      ${deep(pp.deep.label, pp.deep.href)}
    </section>
    <section class="scene" id="reuse">
      <div class="stage"><div class="heading"><h2>${T.reuse.title}</h2></div>
      ${gallery(T.reuse.items, false)}</div>
      <a class="advance" href="#more">${icon("down")} ${T.reuse.next}</a>
    </section>
    <section id="more" class="scene" aria-labelledby="explore">
      <div class="stage"><div class="heading"><h2 id="explore">${T.more.title}</h2></div>
      ${topicPreviews()}</div>
    </section>`;
}

// "Example" beside a product that stands in for the chosen one.
const exampleTag = (p) =>
  p.product === product.product ? "" : `<em class="example">${CONTENT.overview.gain.example}</em>`;

// The raw listing and the product page share one frame. mountGain() (tour.js) turns one into the other.
function gainScene(chosen) {
  const T = CONTENT.overview.gain;
  const p = T.products[chosen.product] ? chosen : presets[0];
  const g = T.products[p.product];
  const name = ([path, size], date) => {
    const cut = path.lastIndexOf("/") + 1;
    return `<span class="gain-key"><i>${esc(path.slice(0, cut))}</i><b>${esc(path.slice(cut))}</b></span><small>${units(size)}</small>${date ? `<time>${date}</time>` : ""}`;
  };
  return `<section class="scene" id="gain" aria-labelledby="gain-title"><div class="stage">
    <div class="heading"><h2 id="gain-title">${T.title}</h2></div>
    <div class="gain">
      <div class="gain-list">
        <div class="gain-items">${T.items.map(([id, label]) => `<button type="button" data-gain="${id}"><i aria-hidden="true">+</i>${label}</button>`).join("")}</div>
      </div>
      <div class="gain-frame">
        <div class="gain-raw" aria-hidden="true">
          <div class="gain-bar">${esc(p.cloudRoot || p.bucket)}</div>
          <div class="gain-rows">${g.rows.map((r) => `<div>${name(r, r[2])}</div>`).join("")}</div>
        </div>
        <canvas class="gain-wash" aria-hidden="true"></canvas>
        <div class="gain-page">
          <a class="gain-bar" data-gain-part="url" href="${web + p.product}" target="_blank" rel="noopener"><span>source.coop/${esc(p.product)}</span>${exampleTag(p)}${icon("up")}</a>
          <div class="gain-body">
            <div data-gain-part="title" class="gain-title"><h3>${esc(p.title)}</h3><p>${esc(p.publisher)}</p><p>${esc(g.description || p.description || "")}</p></div>
            <div data-gain-part="map" class="gain-map">${g.images.map((src) => `<img alt="" data-src="${src}" width="1024" height="1024" decoding="async">`).join("")}<canvas aria-hidden="true"></canvas><span>${esc(g.caption)}</span></div>
            <div data-gain-part="usage" class="gain-usage"><div><strong></strong><span>${T.requests}</span><small></small></div><canvas aria-hidden="true"></canvas></div>
            <div class="gain-rows">${g.rows.slice(-6).map((r) => `<div${r[0] === g.file ? ' class="shown"' : ""}>${name(r)}</div>`).join("")}</div>
          </div>
        </div>
      </div>
    </div></div></section>`;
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
      `<div class="field-map"><img alt="${T.map.image}" src="media/fields/kansas.webp" width="1024" height="1024" decoding="async"><img alt="${T.map.overlay}" src="media/fields/boundaries.svg" width="1024" height="1024" decoding="async"></div>`,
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
  const name = path.split("/").pop(), dir = path.slice(0, -name.length);
  return `<button type="button" class="path-item ${selected ? "chosen" : ""}" data-file-index="${index}" aria-pressed="${selected}" title="${esc(path)}">${icon("file")}${withSize && dir ? `<span class="file-path"><i>${esc(dir)}</i><b>${esc(name)}</b></span>` : `<span>${esc(name)}</span>`}${withSize ? `<small>${units(size)}</small>` : ""}</button>`;
}

function peoplePreview(p) {
  const thumbnail = {
    water: "media/thumbs/waternet.webp",
    planet: "media/thumbs/planet.webp",
  }[p.preview];
  const photo = thumbnail ? `<div class="sample-photo"><img alt="" src="${thumbnail}" width="160" height="160" loading="lazy" decoding="async"></div>` : "";
  const intro = `<a class="sample-intro" href="${web + p.product}" target="_blank" rel="noopener">${photo}<div><h3 title="${esc(p.title)}">${esc(p.short || p.title)}</h3><p>${esc(p.description || "")}</p></div></a>`;
  return `<div class="sample-page">
    <a class="sample-heading" href="${web + p.product}" target="_blank" rel="noopener">${icon("browser")}<span>${esc(p.product)}</span>${exampleTag(p)}${icon("up")}</a>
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
  const T = CONTENT.overview.people;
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
  <div class="sample-heading">${icon("code")}<span>${esc(p.product)}</span>${exampleTag(p)}</div>
  <div class="directory">${p.files.length ? tree(root) : ext(T.browseProduct, web + p.product)}</div>
  ${copying(url, display, p.files.length ? T.copyFile : T.copyEndpoint)}
 </div>`;
}

// Each picture is a detail of the page it opens. All four share one frame, .topic-art in style.css.
function topicPreviews() {
  // Reader, Writer and Owner across, read, write and delete down. Writer is picked, as a role is on Accounts & access.
  const roles = [
    [true, true, true],
    [false, true, true],
    [false, false, true],
  ];
  const art = {
    // A bucket listing turning into a product page. Drawn by tools/explore_art.py, one pixel per dot.
    publish: `<img class="dots" alt="" src="media/listing-to-page.png" width="90" height="58" loading="lazy" decoding="async">`,
    use: `<img alt="" src="media/river/2023.webp" width="960" height="846" loading="lazy" decoding="async">`,
    permissions: `<div class="mini-matrix">${roles
      .flat()
      .map((allowed) => `<i>${allowed ? icon("tick") : "<span></span>"}</i>`)
      .join("")}</div>`,
    // A request passing through Source.
    request: `<div class="mini-proxy"><i></i><div><img alt="" src="assets/logos/source-logomark-efebea.svg" width="64" height="64"></div><i></i></div>`,
  };
  const cards = NAV.slice(1).map(([id, label]) => {
    const illustration = art[CONTENT.overview.more.artwork[id]];
    return `<a href="${id}.html"><div class="topic-art" aria-hidden="true">${illustration}</div><b>${esc(label)} ${icon("arrow")}</b></a>`;
  });
  return `<div class="topics">${cards.join("")}</div>`;
}
function catalog() {
  const T = CONTENT.overview.storage;
  const items = T.rows.map((row) =>
    row.preset ? { ...presets.find((p) => p.product === row.preset), label: row.label } : row,
  );
  // A chosen product takes the row of its own provider, or the first one.
  if (!items.some((p) => p.product === product.product)) {
    const own = items.findIndex((p) => p.provider === product.provider);
    items[Math.max(0, own)] = product;
  }
  const chosen = product.product === ftw ? 0 : items.findIndex((p) => p.product === product.product);
  return `<div class="target" id="catalog">
    <a class="catalog-title" href="${web}" target="_blank" rel="noopener">${mark(true)}<b>${T.catalog}</b>${icon("up")}</a>
    <div class="tree">${items
      .map(
        (
          p,
          i,
        ) => `<a class="branch${i === chosen ? " matched" : ""}" href="${web + p.product}" target="_blank" rel="noopener" data-provider="${esc(p.provider || "")}">
        <div><b>${esc(p.product === ftw && p.label ? p.label : p.short || p.title)}</b><span>${esc(p.publisher)}</span></div>
        <span class="cloud">${esc(PROVIDERS[p.provider]?.name || p.cloud)}</span>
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
