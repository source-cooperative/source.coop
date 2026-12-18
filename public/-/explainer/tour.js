// The seven parts come in three groups (content/overview.js). A group label highlights its parts.
function initOverview() {
  const el = $;
  const lifecycle = new AbortController();
  const { signal } = lifecycle;
  if ($("#volume-chart")) mountVolume(signal);
  const T = CONTENT.overview.anatomy;
  const C = {
    parts: T.groups.flatMap((g, group) => g.parts.map(([id, label]) => ({ id, label, group }))),
  };
  const EX =
    product.product === ftw
      ? T.ftw
      : {
          account: product.product.split("/")[0],
          product: product.product.split("/")[1],
          title: product.title,
          description: product.description,
          publisher: product.publisher,
          visibility: T.ftw.visibility,
          folder: T.sampleFolder,
          file: archive().name,
          files: product.files.map(([path, size]) => ({ name: path.split("/").pop(), size: units(size) })),
        };
  function h(sel, attrs) {
    var parts = sel.split("."),
      el = document.createElement(parts[0] || "div");
    if (parts.length > 1) el.className = parts.slice(1).join(" ");
    var i = 1;
    if (attrs && typeof attrs === "object" && !attrs.nodeType && !Array.isArray(attrs)) {
      Object.keys(attrs).forEach(function (k) {
        if (k === "on")
          Object.keys(attrs.on).forEach(function (e) {
            el.addEventListener(e, attrs.on[e]);
          });
        else if (attrs[k] !== null && attrs[k] !== undefined && attrs[k] !== false)
          el.setAttribute(k, attrs[k]);
      });
      i = 2;
    }
    for (; i < arguments.length; i++) add(el, arguments[i]);
    return el;
  }
  function add(el, c) {
    if (c === null || c === undefined || c === false) return;
    if (Array.isArray(c))
      c.forEach(function (x) {
        add(el, x);
      });
    else el.appendChild(c.nodeType ? c : document.createTextNode(String(c)));
  }

  function P(id, node) {
    node.dataset.part = id;
    return node;
  }
  var an = EX.analytics;
  var win = h(
    "div.win",
    null,
    h(
      "div.win-bar",
      null,
      h(
        "span.win-url",
        null,
        h("span", "source.coop / "),
        P("id", h("b", null, EX.account + " / " + EX.product)),
      ),
    ),
    h(
      "div.win-body",
      null,
      h(
        "div",
        null,
        P("title", h("h3", EX.title)),
        EX.description && P("description", h("p.win-desc", EX.description)),
        EX.files.length > 0 &&
          P(
            "files",
            h(
              "div.panel",
              null,
              h("div.panel-title", EX.folder.replace(/\/$/, "").split("/").join(" / ")),
              h(
                "div.file-rows",
                null,
                EX.files.map(function (x) {
                  var row = h(
                    "div.file-row" + (x.name === EX.file ? ".is-hero" : ""),
                    null,
                    h("span", null, h("span.ico", x.dir ? "▸" : "·"), x.name),
                    h("span", x.size || ""),
                  );

                  return row;
                }),
              ),
            ),
          ),
      ),
      h(
        "div",
        null,
        h(
          "div.panel",
          null,
          h("div.panel-title.dimmable", T.details),
          h(
            "dl.kv",
            null,
            h("dt.dimmable", T.visibility),
            P("visibility", h("dd", null, h("i.dot"), EX.visibility)),
            h("dt.dimmable", T.publisher),
            P("publisher", h("dd", EX.publisher)),
          ),
        ),
        an &&
          P(
            "analytics",
            h(
              "div.panel",
              null,
              h("div.panel-title", T.analytics + " · " + an.window),
              h(
                "div.stats",
                null,
                ["requests", "downloads", "served", "countries"].map((k) =>
                  h("div.stat", null, h("b", an[k]), h("span", T.stats[k])),
                ),
              ),
            ),
          ),
      ),
    ),
  );

  el(".tour").append(win);
  if (an) win.querySelector('[data-part="analytics"]').title = an.period;
  initFileComparison(product);
  C.parts = C.parts.filter(({ id }) => win.querySelector('[data-part="' + id + '"]'));
  let timer;
  function pause() {
    clearInterval(timer);
    timer = null;
  }
  const buttons = C.parts.map(({ id, label }, i) => {
    const btn = h("button.feature", { type: "button", "data-id": id, "aria-pressed": "false" }, label);
    const pick = () => {
      pause();
      select(i);
    };
    btn.addEventListener("click", pick);
    btn.addEventListener("focus", pick);
    btn.addEventListener("pointermove", (e) => {
      if (e.pointerType === "mouse") pick();
    });
    const region = win.querySelector('[data-part="' + id + '"]');
    region.addEventListener("click", pick);
    region.addEventListener("pointermove", (e) => {
      if (e.pointerType === "mouse") pick();
    });
    return btn;
  });
  // Group labels: hover or focus one to light up all of its parts at once.
  const labels = [];
  T.groups.forEach((g, group) => {
    const own = buttons.filter((_, i) => C.parts[i].group === group);
    if (!own.length) return;
    const label = h("button.group-label", { type: "button", "aria-pressed": "false" }, g.label);
    const pickGroup = () => {
      pause();
      selected = undefined;
      light(C.parts.filter((part) => part.group === group).map((part) => part.id), label);
    };
    label.addEventListener("focus", pickGroup);
    label.addEventListener("click", pickGroup);
    label.addEventListener("pointermove", (e) => {
      if (e.pointerType === "mouse") pickGroup();
    });
    labels.push(label);
    el(".parts").append(h("div.part-group", { role: "group", "aria-label": g.label }, label, own));
  });
  let selected;
  function light(ids, label = null) {
    buttons.forEach((button) => button.setAttribute("aria-pressed", ids.includes(button.dataset.id)));
    labels.forEach((l) => l.setAttribute("aria-pressed", l === label));
    win.classList.toggle("has-sel", ids.length > 0);
    win.querySelectorAll("[data-part]").forEach((n) => n.classList.toggle("is-sel", ids.includes(n.dataset.part)));
  }
  function select(i) {
    if (i === selected) return;
    selected = i;
    light(C.parts[i] ? [C.parts[i].id] : []);
  }

  const section = $("#product"),
    hold = $(".hold", section);
  const header = $("header");
  let visible = false;
  function track() {
    if (slides || section.classList.contains("static")) return;
    const span = section.offsetHeight - hold.offsetHeight;
    const pos = (header.offsetHeight - section.getBoundingClientRect().top) / Math.max(span, 1);
    select(
      span > 0 && pos >= -0.06 && pos < 1.04
        ? Math.min(buttons.length - 1, Math.max(0, Math.floor(pos * buttons.length)))
        : -1,
    );
  }
  function measure() {
    if (slides) return;
    const isStatic = reduce.matches || hold.offsetHeight > innerHeight - header.offsetHeight + 2;
    if (isStatic && !section.classList.contains("static")) select(-1);
    section.classList.toggle("static", isStatic);
    track();
  }
  function tourSlide() {
    pause();
    if (!slides || !visible || reduce.matches || document.hidden) return;
    select(0);
    timer = setInterval(() => {
      if (selected === buttons.length - 1) {
        pause();
        select(-1);
      } else select(selected + 1);
    }, 1800);
  }
  if (slides) {
    section.classList.add("static");
    document.addEventListener(
      "keydown",
      (event) => {
        if (!visible || $("#picker").open || !["ArrowUp", "ArrowDown"].includes(event.key)) return;
        event.preventDefault();
        pause();
        const step = event.key === "ArrowDown" ? 1 : -1;
        select(
          selected == null || selected === -1
            ? step === 1
              ? 0
              : buttons.length - 1
            : (selected + step + buttons.length) % buttons.length,
        );
      },
      { signal },
    );
  }
  const resize = new ResizeObserver(measure);
  resize.observe(hold);
  addEventListener("resize", measure, { signal });
  addEventListener("scroll", track, { passive: true, signal });
  measure();

  // Vertical pointer position chooses a provider. Leave the last choice in place.
  const examples = $$("#catalog .branch");
  const providers = examples.map((row) => [row.dataset.provider, $(".cloud", row).textContent]);
  const branch = $(".cloud-example"),
    label = $(".provider-name"),
    symbol = $(".cloud-logo");
  let current = 0;
  function showProvider(index) {
    const next = (index + providers.length) % providers.length;
    if (next === current) return;
    examples[current].classList.remove("matched");
    examples[next].classList.add("matched");
    current = next;
    const [id, name] = providers[current];
    label.textContent = name;
    label.setAttribute("aria-label", name + ". Show another cloud provider");
    symbol.innerHTML = provider(id);
  }
  examples.forEach((row, i) => {
    row.onpointerenter = row.onfocus = () => showProvider(i);
  });
  branch.onpointermove = (event) => {
    if (event.pointerType === "touch" || event.buttons) return;
    const rect = branch.getBoundingClientRect();
    const zone = Math.floor(((event.clientY - rect.top) / rect.height) * providers.length);
    showProvider(Math.max(0, Math.min(providers.length - 1, zone)));
  };
  label.onclick = () => showProvider(current + 1);
  label.onkeydown = (event) => {
    if (!["ArrowUp", "ArrowDown"].includes(event.key)) return;
    event.preventDefault();
    event.stopPropagation();
    showProvider(current + (event.key === "ArrowDown" ? 1 : -1));
  };

  const watcher = new IntersectionObserver(
    ([entry]) => {
      visible = entry.isIntersecting;
      tourSlide();
    },
    { threshold: 0.1 },
  );
  watcher.observe(section);
  document.addEventListener("visibilitychange", tourSlide, { signal });
  reduce.addEventListener(
    "change",
    () => {
      measure();
      tourSlide();
    },
    { signal },
  );
  return () => {
    lifecycle.abort();
    resize.disconnect();
    watcher.disconnect();
    pause();
  };
}

// Both previews select a real file and share one copyable endpoint.
function initFileComparison(p) {
  const buttons = $$(".access-pair [data-file-index]");
  const preview = $(".field-preview");
  const code = $("#software code");
  const copy = $("#software .copy");
  function select(button) {
    if (button.classList.contains("chosen")) return;
    const index = button.dataset.fileIndex;
    for (const other of buttons) {
      const current = other.dataset.fileIndex === index;
      other.classList.toggle("chosen", current);
      other.setAttribute("aria-pressed", String(current));
    }
    if (preview) preview.innerHTML = fieldPreview(p, index);
    const { url, display } = fileAddress(p, index);
    code.innerHTML = display;
    code.title = copy.dataset.copy = url;
    copy.innerHTML = icon("copy");
    copy.removeAttribute("title");
  }
  for (const button of buttons) {
    // A stationary pointer can enter a row when the slide appears. Only movement selects a file.
    button.onpointermove = (event) => {
      if (event.pointerType === "mouse") select(button);
    };
    button.onfocus = button.onclick = () => select(button);
  }
}

definePage("index", {
  render: overview,
  init: initOverview,
  rail: CONTENT.overview.rail,
  followsProduct: true,
  // Links to these ids scroll to their whole scene.
  sceneAnchors: ["software", "catalog"],
});
