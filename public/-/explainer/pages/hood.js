// Under the hood (hood.html). Words: content/hood.js. Styles: pages/hood.css.
// Three scenes: follow one request, the parts, read the code.

// The selected product follows through to the architecture diagram.
function followed() {
  const { follow, request } = CONTENT.hood;
  return product.product === ftw
    ? { product: follow, provider: "s3", cloud: PROVIDERS.s3.name, files: [[request.path, request.size]] }
    : product;
}
// The logo of a product's storage provider, or a plain storage icon.
const cloudLogo = (p) =>
  Object.hasOwn(PROVIDERS, p.provider ?? "")
    ? `<img class="provider" alt="" src="${PROVIDERS[p.provider].logo}">`
    : icon("storage");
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
// Offline replay of one or more reads. The byte counts describe the compressed TIFF tiles served
// by Source. The local relief maps are visualizations of their decoded elevations.

// The reads to show: three tiles of GEBCO on AWS S3 and one image on Azure, or the selected product's file.
function hoodReads(p) {
  const R = CONTENT.hood.request;
  const planet = presets.find((x) => x.product === R.planet.product);
  const satellite = {
    p: planet,
    place: R.planet.place,
    file: R.planet.path,
    size: planet.files.find(([path]) => path === R.planet.path)?.[1],
    root: R.planet.cloudRoot,
    index: R.planet.index,
    bytes: R.planet.tile,
    image: R.planet.image,
    imageSize: [200, 200],
    alt: "Planet Fusion satellite image",
    label: "Image tile",
    note: R.single,
  };
  const [file, size] = p.files[0] || [];
  if (p.product === CONTENT.hood.follow && file === R.path)
    return R.tiles
      .map(([place, x, y, ...bytes]) => ({
        p,
        place,
        file,
        size,
        root: R.cloudRoot,
        index: R.index,
        bytes,
        area: [x * 512, y * 512],
        image: "media/range/" + place.toLowerCase() + ".webp",
        imageSize: [512, 512],
        alt: "Shaded terrain around " + place,
        label: place + " tile",
        note: R.guide,
      }))
      .concat(satellite);
  if (p.product === R.planet.product && file === R.planet.path) return [{ ...satellite, p, place: "" }];
  return [
    {
      p,
      place: "",
      file,
      size,
      // Only show a physical address when the product's actual connection and prefix are known.
      root: p.cloudRoot || (p.product === "fika/waternet" ? R.fikaRoot : null),
      bytes: [0, file ? Math.min(size || 1024, 1024) : 0],
      label: file ? "First bytes" : "List files",
      note: file ? R.other : R.listing,
    },
  ];
}

function requestScene(p) {
  const R = CONTENT.hood.request;
  const reads = hoodReads(p);
  const listing = !reads[0].file;
  const range = ([start, count]) => start + "-" + (start + count - 1);
  const measure = (n) =>
    n >= 1e9
      ? (n / 1e9).toFixed(2) + " GB"
      : n >= 1e6
        ? (n / 1e6).toFixed(1) + " MB"
        : n >= 10000
          ? Math.round(n / 1000) + " kB"
          : n.toLocaleString("en-US") + " B";
  // One element per read. Only the chosen read's elements show.
  const each = (tag, cls, draw) =>
    reads.map((read, i) => `<${tag} class="${cls}" data-view="${i}" ${i ? "hidden" : ""}>${draw(read)}</${tag}>`).join("");
  const picture = (read) =>
    `<img src="${read.image}" alt="${esc(read.alt)}" width="${read.imageSize[0]}" height="${read.imageSize[1]}" ${read === reads[0] ? "" : 'loading="lazy"'} decoding="async">`;
  const received = (read) =>
    read.image
      ? (read.place || "Image") + " · " + measure(read.bytes[1])
      : listing
        ? "File list"
        : "First " + measure(read.bytes[1]);
  const result = (read) => `<div class="range-window">${read.image ? picture(read) : icon(listing ? "folder" : "file")}</div>
        <div class="transfer-size">${received(read)}</div>`;
  const outline = (x, y, width, height) =>
    `<rect x="${x}" y="${y}" width="${width}" height="${height}" pathLength="1" vector-effect="non-scaling-stroke"/>`;
  const stored = (read) => {
    const name = read.file ? read.file.split("/").pop() : read.p.product;
    const art = read.area
      ? `<img src="${R.image}" alt="GEBCO 2025 world elevation grid" width="1400" height="700" decoding="async">
          <svg aria-hidden="true" viewBox="0 0 5400 2700">${outline(...read.area, 512, 512)}</svg>`
      : read.image
        ? `<div class="single-tile">${picture(read)}<svg aria-hidden="true" viewBox="0 0 200 200">${outline(1, 1, 198, 198)}</svg></div>`
        : icon(listing ? "folder" : "file");
    return `<b>${cloudLogo(read.p)} ${esc(read.p.cloud)}</b>
        <div class="range-file ${read.image ? "" : "plain"}">${art}</div>
        <figcaption>${ext(`<span title="${esc(name)}">${esc(name)}</span>`, web + sourcePath(read))}${read.size ? `<span>${measure(read.size)}</span>` : ""}</figcaption>`;
  };
  const sourcePath = (read) =>
    read.p.product + (read.file ? "/" + filePath(read.file).replaceAll("'", "%27") : "");
  // The HTTP requests of one read, shown in the page under the diagram.
  const requests = (read) => {
    const url = raw + sourcePath(read) + (listing ? "/?list-type=2&max-keys=10" : "");
    const row = (label, bytes) => {
      const ranged = bytes[1] > 0;
      const cmd = "curl -sS -D - -o /dev/null " + (ranged ? "-r " + range(bytes) + " " : "") + "'" + url + "'";
      return `<div><b>${label}</b>${copying(cmd, ranged ? "Range: bytes=" + range(bytes) : "GET ?list-type=2&max-keys=10", label + " curl command")}</div>`;
    };
    const object = read.root && read.file ? read.root + filePath(read.file) : "";
    return `${read.index ? row("GeoTIFF index", read.index) : ""}${row(read.label, read.bytes)}
      <div><b>Source URL</b><code>${esc(url)}</code></div>
      ${object ? `<div><b>${esc(read.p.cloud)} location</b><code>${esc(object)}</code></div>` : ""}
      <p>${read.note}${read.index ? ` <code>206 Partial Content · ${read.bytes[1].toLocaleString("en-US")} bytes</code>` : ""}</p>
      ${read.area ? `<p>${ext("GEBCO Compilation Group (2025) · GEBCO 2025 Grid", "https://doi.org/10.5285/37c52e96-24ea-67ce-e063-7086abc05f29")}</p>` : ""}`;
  };
  const exchange = (side, label) => `<div class="exchange ${side}" aria-hidden="true">
    <div class="exchange-line ask"><span>${label}</span><i></i></div>
    <div class="exchange-line answer"><i></i></div>
  </div>`;
  // Choices sit next to the logo of the provider that stores the file.
  const places = reads
    .map(({ place, p }, i) =>
      place
        ? `${p.provider === reads[i - 1]?.p.provider ? "" : `<img class="provider" alt="${esc(p.cloud)}" src="${PROVIDERS[p.provider].logo}">`}<button data-place="${i}" aria-pressed="${i === 0}">${place}</button>`
        : "",
    )
    .join("");
  const announce = (read) =>
    (read.place ? read.place + ". " : "") +
    (listing ? "List files" : "Request bytes " + range(read.bytes)) +
    " through data.source.coop. Source checks access, finds the product’s storage on " +
    esc(read.p.cloud) +
    " and returns the response. " +
    received(read);
  return `<section class="scene compact" id="request"><div class="stage">
    <div class="heading"><h1>${listing ? R.listTitle : R.title}</h1>
      <button class="requests-toggle" aria-controls="requests" aria-expanded="false">${icon("code")} Requests</button>
    </div>
    <div class="range-story waiting" role="group" aria-label="Request through the Source data proxy">
      <div class="range-target">
        <b>${icon("laptop")} ${reads[0].image ? "Your map" : "Your tool"}</b>
        ${each("div", "range-result", result)}
      </div>
      ${exchange("client", listing ? "List files" : "Byte range")}
      <div class="range-proxy">
        <div class="proxy-identity">${mark(true)}<div><b>data.source.coop</b>${each("span", "", (read) => esc(read.p.product))}</div></div>
        <div class="proxy-actions">
          <div class="access-check">${icon("tick")} ${R.access}</div>
          <div class="connection-check">${icon("tick")} ${listing ? R.findList : R.find}</div>
        </div>
      </div>
      ${exchange("backend", listing ? "List files" : "Same range")}
      <div class="range-sources">${each("figure", "range-source", stored)}</div>
    </div>
    <div class="range-controls" role="group" aria-label="Replay a request">
      ${places}<button class="range-replay" title="Replay request" aria-label="Replay request">
        <svg class="icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" aria-hidden="true"><path d="M4 10a8.3 8.3 0 1 1 1 7M4 3v7h7"/></svg>${places ? "" : "Replay"}
      </button>
    </div>
    <div id="requests" role="region" aria-label="HTTP requests" hidden>${each("div", "requests", requests)}</div>
    <div class="sr" role="status">${each("span", "", announce)}</div>
  </div><a class="advance" href="#parts">${icon("down")} ${R.next}</a></section>`;
}

// Tyler's two services share a product ID. Only the proxy reads the stored file.
// Keep every part in place while tracing either path through the same diagram.
function partsScene(p) {
  const P = CONTENT.hood.parts;
  const first = p.files[0]?.[0];
  const file = first?.split("/").pop();
  const providerMarks =
    P.providers
      .map((id) => `<img src="${PROVIDERS[id].logo}" alt="${PROVIDERS[id].name}" title="${PROVIDERS[id].name}">`)
      .join("") + `<span>${P.compatible}</span>`;
  const picture =
    p.product === CONTENT.hood.follow && first === CONTENT.hood.request.path
      ? `<img class="mini-file" src="${CONTENT.hood.request.image}" width="1400" height="700" style="object-fit:cover" alt="">`
      : icon(file ? "file" : "folder");
  const action = (id) => {
    const labels = P.actions[id];
    if (!labels) return "";
    const route = id === "proxy" && !file ? P.actions.list : labels[1];
    return `<span class="route-action" data-step="1">${labels[0]}</span><span class="route-action" data-step="2">${route}</span>`;
  };
  const references = (id) => {
    if (!P.references[id]) return "";
    const links = P.references[id].map(
      ([label, detail, repo, path, tree]) =>
        `<a class="codename" href="${github(repo, path, tree)}" target="_blank" rel="noopener"
        title="${esc(detail)} · ${repo}/${path}" aria-label="${esc(label)} · ${esc(detail)} on GitHub">${esc(label)}${icon("up")}</a>`,
    );
    return `<div class="part-links">${links.join("")}</div>`;
  };
  const part = (id, graphic = "", example = "") => {
    const [name, sub] = P.nodes[id];
    return `<div class="part" data-id="${id}">
      <div class="part-main">${graphic}<div><b>${name}</b>${sub ? `<span class="part-description">${sub}</span>${action(id)}` : ""}
        ${id === "storage" ? `<div class="cloud-marks">${providerMarks}</div>` : ""}
        ${references(id)}
      </div></div>${example}</div>`;
  };
  const flow = (id) => {
    const [label, description] = P.edges[id];
    return `<div class="flow" data-edge="${id}"><span class="sr">${description}</span>
      <span class="flow-label" aria-hidden="true">${label}</span>${references(id)}<i></i></div>`;
  };
  const choices = P.views
    .map((label, i) => `<button data-route="${i}" aria-pressed="${i === 0}">${label}</button>`)
    .join("");
  return `<section class="scene compact" id="parts"><div class="stage">
    <div class="heading"><h2>${P.title}</h2><button class="code-toggle" aria-pressed="false" aria-controls="architecture">${icon("code")} ${P.code}</button></div>
    <div id="architecture" class="architecture" role="group" aria-label="${P.label}" data-route-view="0">
      ${part("browser", icon("browser"))}${flow("browse")}
      ${part("web", mark(true))}${flow("records")}
      ${part("database", icon("storage"), `<div class="part-example">${icon("storage")}<div><b>DynamoDB</b><span title="${esc(p.product)}">${esc(p.product)}</span></div></div>`)}
      <div class="service-calls">${flow("locate")}${flow("preview")}</div>
      ${part("tools", icon("laptop"))}${flow("request")}
      ${part("proxy", mark(true))}${flow("objects")}
      ${part("storage", "", `<div class="part-example">${picture}<div><b>${esc(p.cloud)}</b><span title="${esc(file || p.product)}">${esc(file || p.product)}</span></div></div>`)}
    </div>
    <div class="route-choices" role="group" aria-label="Trace a path">${choices}</div>
    <div role="status" class="sr part-note"></div>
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
  </div></section>`;
}

// ---------------------------------------------------------------------------------------------
function initHood() {
  const lifecycle = new AbortController(),
    { signal } = lifecycle;
  const story = $(".range-story");
  const places = $$("[data-place]");
  const finish = () => story.classList.remove("waiting", "playing");
  story.onanimationend = (event) => {
    if (event.target.matches(".transfer-size")) finish();
  };
  reduce.addEventListener("change", finish, { signal });
  const play = () => {
    finish();
    if (reduce.matches) return;
    void story.offsetWidth;
    story.classList.add("playing");
  };
  // Start only once, even if the user later scrolls back or returns to this page.
  if (Visits.has("request")) finish();
  const entrance = new IntersectionObserver(
    (entries) => {
      for (const entry of entries) {
        if (entry.intersectionRatio >= 0.45 && story.classList.contains("waiting")) {
          Visits.add("request");
          play();
        }
        if (!entry.isIntersecting && story.classList.contains("playing")) finish();
      }
    },
    { threshold: [0, 0.45] },
  );
  entrance.observe(story);
  signal.addEventListener("abort", () => entrance.disconnect());
  let read = 0;
  function selectTile(i) {
    read = i;
    places.forEach((b, j) => b.setAttribute("aria-pressed", String(i === j)));
    for (const element of $$("#request [data-view]")) element.hidden = Number(element.dataset.view) !== i;
    play();
  }
  places.forEach((el, i) => (el.onclick = () => selectTile(i)));
  $(".range-replay").onclick = play;
  // The requests open under the diagram. Hold the diagram where it is and let the section grow below.
  const requests = $("#requests"),
    toggle = $(".requests-toggle"),
    stage = $("#request .stage");
  toggle.onclick = () => {
    const open = requests.hidden;
    const top = $("#request .heading").offsetTop - stage.offsetTop;
    toggle.setAttribute("aria-expanded", String(open));
    stage.classList.toggle("held", open && !slides);
    stage.style.paddingTop = open && !slides ? top + "px" : "";
    requests.hidden = !open;
    if (open && !slides) requests.scrollIntoView({ block: "nearest", behavior: reduce.matches ? "instant" : "smooth" });
  };
  const routes = $$("[data-route]");
  const graph = $(".architecture");
  const p = followed();
  const file = p.files[0]?.[0]?.split("/").pop() || "the file list";
  const descriptions = [
    CONTENT.hood.parts.label,
    `The browser opens ${p.product} on source.coop. Its metadata comes from DynamoDB.`,
    `The tool requests ${file} from data.source.coop. The proxy uses the metadata API to locate the data in ${p.cloud}.`,
  ];
  const codeToggle = $(".code-toggle");
  let previousPath = 0;
  function trace(i) {
    if (i !== "code") previousPath = i;
    codeToggle.setAttribute("aria-pressed", String(i === "code"));
    graph.dataset.routeView = i;
    routes.forEach((b, j) => b.setAttribute("aria-pressed", String(i === j)));
    $(".part-note").textContent = i === "code" ? "GitHub links shown on the diagram." : descriptions[i];
  }
  routes.forEach((b, i) => (b.onclick = () => trace(i)));
  codeToggle.onclick = () => trace(graph.dataset.routeView === "code" ? previousPath : "code");
  $("#parts").onkeydown = (event) => {
    if (event.key !== "Escape" || graph.dataset.routeView !== "code") return;
    event.stopPropagation();
    trace(previousPath);
    codeToggle.focus({ preventScroll: true });
  };
  // Up and Down move between the choices once one has focus. In slides, app.js calls PAGES.hood.step.
  for (const items of [places, routes])
    for (const [i, button] of items.entries())
      button.onkeydown = (e) => {
        if (slides || e.altKey || e.ctrlKey || e.metaKey || !["ArrowUp", "ArrowDown"].includes(e.key)) return;
        e.preventDefault();
        const next = (i + (e.key === "ArrowDown" ? 1 : -1) + items.length) % items.length;
        items[next].focus({ preventScroll: true });
        if (items === routes) trace(next);
        else selectTile(next);
      };
  const steps = {
    request: { count: Math.max(places.length, 1), at: () => read, show: selectTile },
    parts: { count: routes.length, at: () => previousPath, show: trace },
  };
  PAGES.hood.step = (scene, dir) => {
    const s = steps[scene.id];
    const next = s ? s.at() + dir : -1;
    if (next < 0 || next >= s.count) return false;
    s.show(next);
    return true;
  };
  PAGES.hood.resetSteps = (scene, dir) => {
    const s = steps[scene.id];
    s?.show(dir < 0 ? s.count - 1 : 0);
  };
  return () => lifecycle.abort();
}

definePage("hood", { render: hoodPage, init: initHood, rail: CONTENT.hood.rail });
