// Use data (use.html). Words and examples: content/use.js. Styles: pages/use.css.
// Three scenes, the reader's question "I want to use data": preview a file → get the files → what people built.
// Every choice on the page follows hover or focus (tap on touch); in slides ↑ ↓ step through it.

// "repo:path" → that file on GitHub at the commit the page was checked against.
const useCode = (key, commit) => {
  const [repo, path] = key.split(":");
  return "https://github.com/source-cooperative/" + repo + "/blob/" + commit + "/" + path;
};

function usePage() {
  const T = CONTENT.use;
  return viewersScene(T.viewers) + waysScene(T.ways) + builtScene(T.built);
}

// 1. Preview files in your browser ----------------------------------------------------------------
function viewerPane(v, i, V) {
  const [account, path] = v.file;
  const page = web + account + "/" + filePath(path);
  return `<article class="pane" data-pane="${i}" data-sample="${v.sample}" ${i ? "hidden" : ""} aria-label="${esc(v.name)}">
    ${ext(`<span>source.coop/${esc(account)}/<b>${esc(path)}</b></span>`, page, "titlebar")}
    <div class="screen">${previewBody(v.sample)}</div>
    <div class="meta">${ext(`<code>${esc(v.exts)}</code>`, useCode(V.codeFiles[v.code], V.commit), "code-link")}
      ${previewFooter(v.sample)}</div>
  </article>`;
}
function viewersScene(V) {
  return `<section class="scene" id="viewers"><div class="stage">
    <div class="heading"><h1>${V.title}</h1></div>
    <div class="viewer">
      <div class="formats" role="group" aria-label="${V.label}">${V.items
        .map((v, i) => `<button type="button" data-pick="${i}" aria-pressed="${!i}">${esc(v.name)}</button>`)
        .join("")}</div>
      <div class="window">${V.items.map((v, i) => viewerPane(v, i, V)).join("")}</div>
    </div>
  </div><a class="advance" href="#ways">${icon("down")} ${V.next}</a></section>`;
}

// 2. Access data ------------------------------------------------------------------------
// Keep a reader's chosen product scoped to its own file and storage provider.
function wayFiles(W) {
  const first = archive().first;
  const saved = product.product === ftw || product.product === W.examples[0].product || !first;
  const { provider, cloud, bucket } = product;
  const root = product.cloudRoot || (provider === "s3" && bucket === "us-west-2.opendata.source.coop" && presets.includes(product)
    ? "s3://" + bucket + "/" + product.product + "/"
    : null);
  const files = saved ? W.examples : [
    { product: product.product, path: first[0], size: first[1], provider, cloud, root },
  ];
  return files.map((f) => {
    const key = filePath(f.path);
    return {
      ...f,
      saved,
      name: f.path.split("/").pop(),
      cloudUrl: f.root ? f.root + key : null,
      page: web + f.product + "/" + key,
      url: raw + f.product + "/" + key.replace(/[!'()*]/g, (c) => "%" + c.charCodeAt(0).toString(16)),
      s3: "s3://" + f.product + "/" + f.path,
    };
  });
}
function accessLine(value, label, link) {
  const display = esc(value).replace(/([^/:]\/)(?!\/)/g, "$1<wbr>");
  const open = link && value.startsWith("https://");
  return copying(value, open ? ext(display, value, "address-link") : display, esc(label));
}

function waysScene(W) {
  const files = wayFiles(W), A = W.addresses;
  const methods = W.methods.filter((m) => files[0].saved || m.generic);
  const badge = (f) => `<img alt="" src="media/cloud/${esc(f.provider)}.svg">`;
  // The examples share one set of tool tabs. Keep their copy buttons mounted.
  const examples = (render, tag = "div") => files.map((f, i) =>
    `<${tag} data-example="${i}" ${i ? "hidden" : ""}>${render(f)}</${tag}>`).join("");
  const picker = files.length > 1 ? `<div class="access-clouds" role="group" aria-label="${W.exampleLabel}">
    ${files.map((f,i) => `<button data-cloud="${i}" aria-pressed="${!i}">${badge(f)}${esc(f.cloud)}</button>`).join("")}
  </div>` : "";
  const tile = (f) => ext(`${icon("file")}<span><b>${esc(f.name)}</b><small>${esc(f.product)}${f.size ? " · " + units(f.size) : ""}</small></span>`, f.page, "tile");
  const source = methods.map((m, i) => {
    const label = m.address || m.name + " " + W.command;
    return `<div data-pane="${i}" ${i ? "hidden" : ""}>${examples((f) => accessLine(m.command(f), label, m.address))}</div>`;
  }).join("");
  const cloud = files[0].cloudUrl ? `
    <tr class="access-route" data-lane="cloud">
      <th scope="row"><h3>${examples(badge, "span")}${A.cloud.name}</h3></th>
      <td>${examples((f) => esc(f.cloud))}</td>
      <td><span aria-hidden="true">—</span><span class="sr">${A.excluded}</span></td>
      <td>${examples((f) => accessLine(f.cloudUrl, A.cloud.address, true))}</td>
    </tr>` : "";
  return `<section class="scene" id="ways"><div class="stage">
    <div id="direct" class="ways">
      <div class="heading"><h2>${W.title}</h2></div>
      <div class="access-example">${picker}<div class="access-file" aria-live="polite">${examples(tile)}</div></div>
      <table class="access-matrix" aria-label="${A.label}">
        <thead><tr>${A.columns.map((name) => `<th scope="col">${name}</th>`).join("")}</tr></thead>
        <tbody>
          <tr class="access-route" data-lane="source">
            <th scope="row"><h3><img src="${logo()}" alt="">${A.viaSource}</h3></th>
            <td>${A.sourceName}</td>
            <td>${icon("tick")}<span class="sr">${A.counted}</span></td>
            <td><div class="source-tools">
              <div class="methods" role="group" aria-label="${A.viaSource}">${methods.map((m, i) =>
                `<button data-pick="${i}" title="${m.description}" aria-pressed="${!i}">${m.name}</button>`).join("")}</div>
              <div class="commands" aria-live="polite">${source}</div>
            </div></td>
          </tr>
          ${cloud}
        </tbody>
      </table>
    </div>
  </div><a class="advance" href="#built">${icon("down")} ${W.next}</a></section>`;
}

// 3. Use Case Examples -----------------------------------------------------------------------
function builtScene(B) {
  return `<section class="scene" id="built"><div class="stage">
    <div class="heading"><h2>${B.title}</h2></div>
    ${gallery(B.items, true)}
  </div>${nextPage("accounts")}</section>`;
}

// Hover, focus or tap a choice to show its pane. In slides, ↑ ↓ step through the visible scene's choices.
function initUse() {
  const lifecycle = new AbortController(),
    { signal } = lifecycle;
  const redraw = initPreviews(signal);
  const groups = [];
  for (const [sceneId, list, target] of [
    ["viewers", ".formats", "pane"],
    ["ways", ".methods", "pane"],
    ["ways", ".access-clouds", "example"],
  ]) {
    const section = document.getElementById(sceneId);
    const buttons = $$(list + " button", section);
    if (!buttons.length) continue;
    const panes = $$(`[data-${target}]`, section);
    const select = (i) => {
      if (buttons[i].getAttribute("aria-pressed") === "true") return;
      buttons.forEach((b, index) => b.setAttribute("aria-pressed", String(index === i)));
      panes.forEach((p) => (p.hidden = +p.dataset[target] !== i));
      if (sceneId === "viewers") {
        redraw(panes[i]);
        const tab = buttons[i],
          list = tab.parentElement;
        if (list.scrollWidth > list.clientWidth) {
          const box = tab.getBoundingClientRect(),
            parent = list.getBoundingClientRect();
          if (box.left < parent.left || box.right > parent.right)
            list.scrollLeft += box.left - parent.left - (parent.width - box.width) / 2;
        }
      }
    };
    for (const [i, b] of buttons.entries())
      for (const type of ["pointermove", "focus", "click"])
        b.addEventListener(
          type,
          (e) => {
            if (type !== "pointermove" || e.pointerType === "mouse") select(i);
          },
          { signal },
        );
    groups.push({ section, buttons, select });
  }
  document.addEventListener(
    "keydown",
    (e) => {
      if (!slides || $("#picker").open || !["ArrowUp", "ArrowDown"].includes(e.key) || e.target.matches("input"))
        return;
      const g = groups.find((g) => g.buttons.includes(e.target)) || groups.find((g) => !g.section.hidden);
      if (!g) return;
      e.preventDefault();
      const now = g.buttons.findIndex((b) => b.getAttribute("aria-pressed") === "true");
      const next = Math.max(0, Math.min(g.buttons.length - 1, now + (e.key === "ArrowUp" ? -1 : 1)));
      g.select(next);
    },
    { signal },
  );
  // The browser scrolls to a #fragment again once images have loaded; land on the whole scene after that too.
  const anchor = document.getElementById(location.hash.slice(1));
  if (!slides && anchor && PAGES.use.sceneAnchors.includes(anchor.id) && document.readyState !== "complete")
    addEventListener(
      "load",
      () => requestAnimationFrame(() => anchor.closest(".scene").scrollIntoView({ behavior: "instant" })),
      {
        once: true,
        signal,
      },
    );
  return () => lifecycle.abort();
}

definePage("use", {
  render: usePage,
  init: initUse,
  rail: CONTENT.use.rail,
  followsProduct: true,
  // Links to the two addresses (#direct) and to one case study (overview: #fika …) land on the whole scene.
  sceneAnchors: ["direct", "fika", "earth-genome", "dynamical"],
});
