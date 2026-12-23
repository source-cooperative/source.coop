// Use data (use.html). Words and examples: content/use.js. Styles: pages/use.css.
// Three scenes, the reader's question "I want to use data": preview a file → get the files → what people built.
// Every choice on the page follows hover or focus (tap on touch); in slides ↑ ↓ step through it.
// Only the first screen loads with the page: see pages/previews.js for how each format loads.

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
// A reader's own product shows its own file. One of the examples, or a product without files, shows the examples.
function wayFiles(W) {
  const first = archive().first;
  const example = W.examples.find((f) => f.product === product.product);
  const saved = !first || !!example || product.product === ftw;
  const files = saved
    ? [...W.examples].sort((a, b) => (b === example) - (a === example))
    : [{ product: product.product, path: first[0], size: first[1], provider: product.provider, cloud: product.cloud, root: product.cloudRoot }];
  return files.map((f) => {
    const key = filePath(f.path);
    const known = Object.hasOwn(PROVIDERS, f.provider) ? PROVIDERS[f.provider] : null;
    return {
      ...f,
      saved,
      cloud: known?.name || f.cloud,
      logo: known?.logo,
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
  const badge = (f) => (f.logo ? `<img alt="" src="${f.logo}" width="26" height="23">` : icon("storage"));
  // The examples share one set of tool tabs. Keep their copy buttons mounted.
  const examples = (render) => files.map((f, i) =>
    `<div data-example="${i}" ${i ? "hidden" : ""}>${render(f)}</div>`).join("");
  const picker = files.length > 1 ? `<div class="access-clouds" role="group" aria-label="${W.exampleLabel}">
    ${files.map((f,i) => `<button data-cloud="${i}" aria-pressed="${!i}">${badge(f)}${esc(f.cloud)}</button>`).join("")}
  </div>` : "";
  const tile = (f) => ext(`${icon("file")}<span><b>${esc(f.name)}</b><small>${esc(f.product)}${f.size ? " · " + units(f.size) : ""}</small></span>`, f.page, "tile");
  const tabs = methods.map((m, i) =>
    `<button data-pick="${i}" title="${m.description}" aria-pressed="${!i}">${m.name}</button>`).join("");
  const notes = methods.map(({ note }, i) => note ?
    `<span data-pane="${i}" ${i ? "hidden" : ""}>${esc(note.text)} <a href="${esc(note.href)}" target="_blank" rel="noopener">${esc(note.link)} ${icon("up")}</a></span>` : "").join("");
  const source = methods.map((m, i) => {
    const label = m.address || m.name + " " + W.command;
    return `<div data-pane="${i}" ${i ? "hidden" : ""}>${examples((f) => accessLine(m.command(f), label, m.address))}</div>`;
  }).join("");
  const analytics = `<a href="publish.html#measure">${A.analytics}</a>`;
  const cloud = files[0].cloudUrl ? `
    <div class="access-route" data-lane="cloud">
      <div class="cloud-info">${examples((f) => `<h3>${badge(f)}${esc(A.cloud.name(f.cloud))}</h3>`)}</div>
      <figure>
        <div class="cloud-address">${examples((f) => accessLine(f.cloudUrl, A.cloud.address, true))}</div>
        <figcaption class="footnote cloud-info">${examples((f) =>
          `${esc(A.cloud.permissions(f.cloud))} · ${A.cloud.excluded} ${analytics}`)}</figcaption>
      </figure>
    </div>` : "";
  return `<section class="scene" id="ways"><div class="stage">
    <div id="direct" class="ways">
      <div class="heading"><h2>${W.title}</h2></div>
      <div class="access-example">${picker}<div class="access-file" aria-live="polite">${examples(tile)}</div></div>
      <div class="access-route" data-lane="source">
        <h3><img src="${logo()}" alt="" width="24" height="24">${A.viaSource}</h3>
        <figure>
          <div class="source-tools">
            <div class="methods" role="group" aria-label="${A.viaSource}">${tabs}</div>
            <div class="commands" aria-live="polite">${source}</div>
          </div>
          <figcaption class="footnote source-caption">
            <span><a href="accounts.html#roles">${A.permissions}</a> · ${A.counted} ${analytics}</span>
            ${notes}
          </figcaption>
        </figure>
      </div>
      ${cloud}
    </div>
  </div><a class="advance" href="#built">${icon("down")} ${W.next}</a></section>`;
}

// 3. Use case examples -----------------------------------------------------------------------
function builtScene(B) {
  // The Overview names the examples. This page adds their product, file and case study.
  const items = B.items.map((item) => {
    const same = CONTENT.overview.reuse.items.find((o) => o.id === item.id);
    return { ...same, ...item, title: same.short };
  });
  const cards = gallery(items, true).replace(/<img ([^>]*?)src="/g, '<img $1data-src="');
  return `<section class="scene" id="built"><div class="stage">
    <div class="heading"><h2>${B.title}</h2></div>
    ${cards}
  </div></section>`;
}

// Hover, focus or tap a choice to show its pane. In slides, ↑ ↓ step through the visible scene's choices.
function initUse() {
  const lifecycle = new AbortController(),
    { signal } = lifecycle;
  const openPreview = initPreviews(signal);
  // The example images start loading just before they scroll into view.
  const near = new IntersectionObserver(
    (entries) => {
      for (const { isIntersecting, target } of entries)
        if (isIntersecting) {
          near.unobserve(target);
          if (!target.getAttribute("src")) target.src = target.dataset.src;
        }
    },
    { rootMargin: "500px" },
  );
  $$("#built img[data-src]").forEach((img) => near.observe(img));
  signal.addEventListener("abort", () => near.disconnect());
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
        openPreview(panes[i]);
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
            // Tab focuses the next method, so keyboard activation can jump to the selected note.
            if (list === ".methods" && type === "click" && e.detail === 0)
              $(".source-caption [data-pane]:not([hidden]) a", section)?.focus();
          },
          { signal },
        );
    groups.push({ section, buttons, select });
  }
  document.addEventListener(
    "keydown",
    (e) => {
      const by = { ArrowUp: -1, ArrowDown: 1 }[e.key];
      if (!slides || !by || $("#picker").open || e.target.matches("input")) return;
      const g = groups.find((g) => g.buttons.includes(e.target)) || groups.find((g) => !g.section.hidden);
      if (!g) return;
      const next = g.buttons.findIndex((b) => b.getAttribute("aria-pressed") === "true") + by;
      // Past either end the key turns the slide (app.js).
      if (!g.buttons[next]) return;
      e.preventDefault();
      e.stopPropagation();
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
