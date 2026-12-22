// The overview's moving parts: the bucket scene, the product window and the file previews.
// Set by initOverview() for the slide keys, see page.step below.
let anatomy = null;

// The raw listing turns into the product page once, in about 3 seconds, the first time it is seen.
// Hovering the bucket shows the listing again. Hovering an addition points at it in the page.
function mountGain(signal) {
  const root = $(".gain"),
    T = CONTENT.overview.gain;
  const id = T.products[product.product] ? product.product : ftw,
    g = T.products[id];
  const wash = $(".gain-wash", root),
    pageEl = $(".gain-page", root),
    map = $(".gain-map", root),
    veil = $("canvas", map),
    images = $$("img", map),
    chart = $(".gain-usage canvas", root),
    number = $(".gain-usage strong", root),
    bucket = $(".gain-bucket", root);
  const items = $$("[data-gain]", root);
  const parts = Object.fromEntries($$("[data-gain-part]", root).map((el) => [el.dataset.gainPart, el]));
  const days = g.requests || live.ftw.days.map((d) => d[1]);
  const total = VolumeInk.sum(days);
  const start = Date.parse(g.start || live.ftw.days[0][0]);
  $(".gain-usage small", root).textContent =
    VolumeInk.shortDay(start) + " – " + VolumeInk.shortDay(start + (days.length - 1) * 86400000);
  const drawing = $("canvas", bucket);
  drawing.width = drawing.clientWidth;
  drawing.height = drawing.clientHeight;
  VolumeInk.bucket(drawing);

  const CELL = 4; // CSS pixels per dither dot
  const ease = (x) => 1 - (1 - VolumeInk.clamp(x)) ** 2;
  let paint, paintedAt, frame, began, mapBegan, visible;
  let done = false;
  const appear = (name, on = true) => {
    parts[name].classList.toggle("on", on);
    items.find((b) => b.dataset.gain === name).classList.toggle("on", on);
  };
  function drawUsage(progress) {
    const key = chart.clientWidth + "x" + chart.clientHeight;
    if (paintedAt !== key) {
      paintedAt = key;
      paint = VolumeInk.plot(chart, days, true);
    }
    paint(VolumeInk.screens.indexOf("Bayer"), -1, progress);
    number.textContent = pubCount(Math.round(total * ease(progress)));
  }
  function drawVeil(progress) {
    const w = Math.ceil(map.clientWidth / CELL),
      h = Math.ceil(map.clientHeight / CELL);
    VolumeInk.screen(veil, w, h, (x, y) => 1.5 - progress * 2 + 0.5 * (y / h));
  }
  // The front moves down the frame. Above it the page is solid, across it the ink thickens.
  function drawWash(progress) {
    const H = wash.clientHeight,
      band = H * 0.42,
      front = progress * (H + band);
    VolumeInk.screen(wash, Math.ceil(wash.clientWidth / CELL), Math.ceil(H / CELL), (x, y) => (front - y * CELL) / band);
    pageEl.style.clipPath = `inset(0 0 ${Math.max(0, H - front + band)}px 0)`;
  }
  function finish() {
    if (done) return;
    done = true;
    cancelAnimationFrame(frame);
    root.classList.add("done");
    pageEl.style.clipPath = "";
    for (const name in parts) appear(name);
    drawUsage(1);
  }
  function tick(now) {
    began ??= now;
    const t = now - began;
    drawWash(ease((t - 700) / 1000));
    if (t > 1000) appear("url");
    if (t > 1350) appear("title");
    // Wait for the picture rather than uncover an empty box.
    if (t > 1700 && (images.every((i) => i.complete) || t > 4000)) {
      mapBegan ??= now;
      appear("map");
    }
    if (mapBegan) drawVeil((now - mapBegan) / 700);
    if (t > 2250) {
      appear("usage");
      drawUsage(VolumeInk.clamp((t - 2250) / 650));
    }
    if (t > 3000 && mapBegan && now - mapBegan > 720) finish();
    else frame = requestAnimationFrame(tick);
  }
  const load = () => images.forEach((img) => (img.src ||= img.dataset.src));
  const near = new IntersectionObserver(
    ([entry]) => {
      if (!entry.isIntersecting) return;
      load();
      near.disconnect();
    },
    { rootMargin: "60px" },
  );
  const seen = new IntersectionObserver(
    ([entry]) => {
      visible = entry.isIntersecting;
      if (!visible || done || began) return;
      load();
      if (reduce.matches) return finish();
      drawVeil(0);
      frame = requestAnimationFrame(tick);
    },
    { threshold: innerWidth < 800 ? 0.45 : 0.7 },
  );
  near.observe(root);
  seen.observe($(".gain-frame", root));
  const size = new ResizeObserver(() => done && drawUsage(1));
  size.observe(chart);
  reduce.addEventListener("change", () => began && finish(), { signal });

  function raw(on) {
    if (on) {
      load();
      finish();
    }
    root.classList.toggle("raw", on);
    bucket.setAttribute("aria-pressed", String(on));
  }
  function point(name) {
    if (name) {
      load();
      finish();
    }
    root.classList.toggle("has-sel", !!name);
    for (const key in parts) parts[key].classList.toggle("is-sel", key === name);
    for (const b of items) b.classList.toggle("is-sel", b.dataset.gain === name);
  }
  const hover = (el, enter, leave) => {
    // A pointer at rest can meet the scene while it scrolls in. Only movement counts.
    el.addEventListener("pointermove", (e) => e.pointerType === "mouse" && enter());
    el.addEventListener("pointerleave", (e) => e.pointerType === "mouse" && leave());
    el.addEventListener("focus", () => el.matches(":focus-visible") && enter());
    el.addEventListener("blur", leave);
  };
  hover(bucket, () => raw(true), () => raw(false));
  bucket.addEventListener("click", (e) => {
    if (e.pointerType !== "mouse") raw(!root.classList.contains("raw"));
  });
  for (const b of items) {
    const name = b.dataset.gain;
    hover(b, () => point(name), () => point(null));
    b.addEventListener("click", () => point(name));
    hover(parts[name], () => done && point(name), () => point(null));
  }
  signal.addEventListener(
    "abort",
    () => {
      near.disconnect();
      seen.disconnect();
      size.disconnect();
      cancelAnimationFrame(frame);
    },
    { once: true },
  );
}

function initOverview() {
  const el = $;
  const lifecycle = new AbortController();
  const { signal } = lifecycle;
  if ($("#volume-chart")) mountVolume(signal);
  mountGain(signal);
  const T = CONTENT.overview.anatomy;
  const C = {
    parts: T.groups.flatMap((g, group) => g.parts.map(([id, label, by]) => ({ id, label, by, group }))),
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
  const usage = CONTENT.overview.gain.products[product.product];
  if (usage?.totals)
    EX.analytics = {
      window: usage.requests.length + " days",
      requests: pubCount(usage.totals.requests),
      downloads: pubCount(usage.totals.downloads),
      served: pubBytes(usage.totals.bytes),
      countries: String(usage.totals.countries),
    };
  // A part the chosen product lacks comes from the example, and says so.
  const example = (missing, label) => (missing ? T.example + " · " + label : label);
  const noFiles = !EX.files.length,
    noUsage = !EX.analytics;
  if (noFiles) Object.assign(EX, { files: T.ftw.files, file: T.ftw.file, folder: T.ftw.folder });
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
  var an = EX.analytics || T.ftw.analytics;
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
        P(
            "files",
            h(
              "div.panel",
              null,
              h("div.panel-title", example(noFiles, EX.folder.replace(/\/$/, "").split("/").join(" / "))),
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

                  // The docs suggest stating the license in the README, which travels with the data.
                  return /^readme\.md$/i.test(x.name) ? P("license", row) : row;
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
              h("div.panel-title", example(noUsage, T.analytics + " · " + an.window)),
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
  if (an.period) win.querySelector('[data-part="analytics"]').title = an.period || "";
  initFileComparison(product);
  C.parts = C.parts.filter(({ id }) => win.querySelector('[data-part="' + id + '"]'));

  const by = (name) => h("i.by-" + name, { "aria-hidden": "true" });
  let state = 0, // The group on show, an index in T.groups. -1 shows the whole window.
    pointed = null; // The part or group under the pointer or focus
  const tour = el(".tour");
  const buttons = [],
    labels = [];
  function show() {
    const group = pointed?.group ?? state;
    const ids = pointed?.id
      ? [pointed.id]
      : C.parts.filter((part) => part.group === group).map((part) => part.id);
    buttons.forEach((b, i) => {
      b.setAttribute("aria-pressed", String(pointed?.id === C.parts[i].id));
      b.classList.toggle("lit", ids.includes(C.parts[i].id));
    });
    labels.forEach((l, i) => l.setAttribute("aria-pressed", String(i === group)));
    win.classList.toggle("has-sel", ids.length > 0);
    win.classList.toggle("one", !!pointed?.id);
    win.querySelectorAll("[data-part]").forEach((n) => {
      n.classList.toggle("is-sel", ids.includes(n.dataset.part));
      n.classList.toggle("holds", !ids.includes(n.dataset.part) && ids.some((i) => n.querySelector(`[data-part="${i}"]`)));
    });
  }
  function point(to) {
    if (pointed === to) return;
    pointed = to;
    show();
  }
  function setState(i) {
    if (state === i) return;
    state = i;
    show();
  }
  function wire(node, to) {
    node.addEventListener("pointermove", (e) => {
      e.stopPropagation();
      if (e.pointerType === "mouse") point(to);
    });
    node.addEventListener("click", (e) => {
      e.stopPropagation();
      point(to);
    });
    node.addEventListener("focus", () => point(to));
  }
  C.parts.forEach((part) => {
    part.button = h("button.feature", { type: "button", "aria-pressed": "false" }, by(part.by), part.label);
    buttons.push(part.button);
    wire(part.button, part);
    const region = win.querySelector('[data-part="' + part.id + '"]');
    region.classList.add("from-" + part.by);
    wire(region, part);
  });
  T.groups.forEach((g, group) => {
    const own = C.parts.filter((part) => part.group === group);
    const label = h("button.group-label", { type: "button", "aria-pressed": "false" }, g.label);
    const whole = { group };
    wire(label, whole);
    labels.push(label);
    el(".parts").append(h("div.part-group", { role: "group", "aria-label": g.label }, label, own.map((part) => part.button)));
  });
  tour.append(
    h("p.managers", null, T.managed, Object.entries(T.managers).map(([name, label]) => h("span", null, by(name), label))),
  );
  tour.addEventListener("pointerleave", (e) => e.pointerType === "mouse" && point(null));
  tour.addEventListener("focusout", (e) => !tour.contains(e.relatedTarget) && point(null));

  const section = $("#product"),
    hold = $(".hold", section);
  const header = $("header");
  function track() {
    if (slides || section.classList.contains("static")) return;
    const span = section.offsetHeight - hold.offsetHeight;
    const pos = (header.offsetHeight - section.getBoundingClientRect().top) / Math.max(span, 1);
    const next = pos >= 0.5 ? 1 : 0;
    if (next !== state) pointed = null;
    setState(next);
  }
  function measure() {
    if (slides) return;
    const isStatic = reduce.matches || hold.offsetHeight > innerHeight - header.offsetHeight + 2;
    section.classList.toggle("static", isStatic);
    if (isStatic) setState(-1);
    track();
  }
  if (slides) section.classList.add("static");
  anatomy = {
    step(dir) {
      const next = state + dir;
      if (!T.groups[next]) return false;
      pointed = null;
      setState(next);
      return true;
    },
    reset(dir) {
      pointed = null;
      state = dir < 0 ? T.groups.length - 1 : 0;
      show();
    },
  };
  show();
  const resize = new ResizeObserver(measure);
  resize.observe(hold);
  addEventListener("resize", measure, { signal });
  addEventListener("scroll", track, { passive: true, signal });
  measure();

  // A provider and a product stored there light up together.
  const rows = $$("#catalog .branch");
  const providers = $$(".providers button");
  function showProvider(id) {
    for (const b of providers) b.setAttribute("aria-pressed", String(b.dataset.provider === id));
    for (const row of rows) row.classList.toggle("matched", row.dataset.provider === id);
  }
  for (const node of [...providers, ...rows]) {
    const show = () => showProvider(node.dataset.provider);
    node.addEventListener("pointermove", (e) => e.pointerType === "mouse" && show());
    node.addEventListener("focus", show);
    node.addEventListener("click", show);
  }
  showProvider($("#catalog .matched").dataset.provider);

  return () => {
    lifecycle.abort();
    resize.disconnect();
    anatomy = null;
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
  // Slides: the anatomy has two steps, in the bucket then on Source.
  step: (scene, dir) => (scene.id ?? scene) === "product" && !!anatomy?.step(dir),
  resetSteps(scene, dir) {
    if ((scene.id ?? scene) === "product") anatomy?.reset(dir);
  },
  // Links to these ids scroll to their whole scene.
  sceneAnchors: ["software", "catalog"],
});
