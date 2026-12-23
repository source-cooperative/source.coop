// Under the hood (hood.html). Words: content/hood.js. Styles: pages/hood.css.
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

// Tyler's two services share a product ID. Only the proxy reads the stored file.
// Keep every part in place while tracing either path through the same diagram.
function partsScene(p) {
  const P = CONTENT.hood.parts;
  const file = p.files[0]?.[0]?.split("/").pop();
  const providerMarks =
    P.providers
      .map((id) => `<img src="${PROVIDERS[id].logo}" alt="${PROVIDERS[id].name}" title="${PROVIDERS[id].name}">`)
      .join("") + `<span>${P.compatible}</span>`;
  const picture = icon(file ? "file" : "folder");
  const action = (id, title) => {
    const labels = P.actions[id];
    if (!labels) return "";
    const route = id === "proxy" && !file ? P.actions.list : labels[1];
    return [labels[0], route]
      .map((label, i) => label ? `<div class="route-action" data-step="${i + 1}">${title}<span>${label}</span></div>` : "")
      .join("");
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
    const title = `<b>${name.replace("data.", "data.<wbr>")}</b>`;
    const links = references(id);
    return `<div class="part" data-id="${id}">
      <div class="part-main">${graphic}<div class="part-text">
        <div class="part-summary">${title}${sub ? `<span>${sub}</span>` : ""}
          ${id === "storage" ? `<div class="cloud-marks">${providerMarks}</div>` : ""}
        </div>
        ${action(id, title)}
        ${links ? `<div class="part-code">${title}${links}</div>` : ""}
      </div></div>${example}</div>`;
  };
  const flow = (id) => {
    const [label, description] = P.edges[id];
    return `<div class="flow" data-edge="${id}"><span class="sr">${description}</span>
      <span class="flow-label" aria-hidden="true">${label}</span>${references(id)}<i></i></div>`;
  };
  const choices = P.views
    .map((label, i) => `<button data-route="${i}" aria-controls="architecture" aria-pressed="${i === 0}">${label}</button>`)
    .join("");
  return `<section class="scene compact" id="parts"><div class="stage">
    <div class="heading">
      <h1>${P.title}</h1>
      <div class="route-choices" role="group" aria-label="Trace a path">${choices}</div>
      <button class="code-toggle" aria-pressed="false" aria-controls="architecture">${icon("code")} ${P.code}</button>
    </div>
    <div id="architecture" class="architecture" role="group" aria-label="${P.label}" data-route-view="0">
      ${part("browser", icon("browser"))}${flow("browse")}
      ${part("web", mark(true))}${flow("records")}
      ${part("database", icon("storage"), `<div class="part-example">${icon("storage")}<div><b>DynamoDB</b><span title="${esc(p.product)}">${esc(p.product)}</span></div></div>`)}
      <div class="service-calls">${flow("locate")}${flow("preview")}</div>
      ${part("tools", icon("laptop"))}${flow("request")}
      ${part("proxy", mark(true))}${flow("objects")}
      ${part("storage", "", `<div class="part-example">${picture}<div><b>${esc(p.cloud)}</b><span title="${esc(file || p.product)}">${esc(file || p.product)}</span></div></div>`)}
    </div>
    <div role="status" class="sr part-note"></div>
  </div></section>`;
}

function initHood() {
  const routes = $$("[data-route]");
  const graph = $(".architecture");
  const p = product;
  const file = p.files[0]?.[0]?.split("/").pop() || "the file list";
  const descriptions = [
    CONTENT.hood.parts.label,
    `The website reads the title and description of ${p.product} from DynamoDB.`,
    `The tool requests ${file} from data.source.coop. The proxy checks access and uses the product and connection records to locate the data in ${p.cloud}.`,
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
  codeToggle.onclick = () => trace(graph.dataset.routeView === "code" ? previousPath : "code");
  $("#parts").onkeydown = (event) => {
    if (event.key !== "Escape" || graph.dataset.routeView !== "code") return;
    event.stopPropagation();
    trace(previousPath);
    codeToggle.focus({ preventScroll: true });
  };
  routes.forEach((button, i) => {
    const select = () => {
      if (graph.dataset.routeView !== String(i)) trace(i);
    };
    button.onclick = select;
    // Keep the code links available when tabbing past the path choices.
    button.onfocus = () => {
      if (graph.dataset.routeView !== "code") select();
    };
    button.onpointermove = (event) => {
      if (event.pointerType === "mouse" && graph.dataset.routeView !== "code") select();
    };
    button.onkeydown = (event) => {
      if (slides || event.altKey || event.ctrlKey || event.metaKey) return;
      const dir = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 }[event.key];
      if (!dir) return;
      event.preventDefault();
      const next = (i + dir + routes.length) % routes.length;
      routes[next].focus({ preventScroll: true });
      if (graph.dataset.routeView === "code") trace(next);
    };
  });
  PAGES.hood.step = (_, dir) => {
    const next = previousPath + dir;
    if (next < 0 || next >= routes.length) return false;
    trace(next);
    return true;
  };
  PAGES.hood.resetSteps = (_, dir) => trace(dir < 0 ? routes.length - 1 : 0);
}

definePage("hood", { render: () => partsScene(product), init: initHood, rail: CONTENT.hood.rail });
