// Publish data (publish.html). Words and examples: content/publish.js. Styles: pages/publish.css.
// Three scenes, the publisher's journey: where the files are → the data connection → analytics.
// Every choice on the page follows hover or focus (tap on touch); nothing needs a click.

const lockIcon =
  '<svg class="icon" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" viewBox="0 0 24 24"><path d="M7 11V7a5 5 0 0 1 10 0v4M4 11h16v11H4zM12 15v3"/></svg>';

function publishPage() {
  const T = CONTENT.publish;
  return whereScene(T.where) + connectionScene(T.connection) + measureScene(T.measure);
}

const cloudLogo = (id) =>
  `<img class="provider" data-logo="${id}" alt="" src="${PROVIDERS[id].logo}" width="48" height="48" draggable="false">`;

// 1. Connect your files. Both previews share a grid cell so the controls stay still.
const fieldName = (p) => p.field || PROVIDERS[p.id].bucket;
function bucketPreview(d) {
  const start = d.providers[0];
  return `<div class="demo-bar"><b>${d.title}</b></div>
    <div class="demo-form">
      <span>${d.provider}</span>
      <div class="provider-cards" role="group" aria-label="${d.provider}">${d.providers
        .map(
          (p) =>
            `<button type="button" data-provider="${p.id}" aria-pressed="${p === start}">${cloudLogo(p.id)}<span>${PROVIDERS[p.id].name}</span></button>`,
        )
        .join("")}</div>
      <span class="field-name">${fieldName(start)}</span><b class="field-value">${esc(start.example)}</b>
    </div>`;
}

// The folder on your computer, and the menu on the product page that uploads it. A drawing: nothing here responds.
function uploadPreview(d) {
  const badge = (n) => (n ? `<i class="nth">${n}</i>` : "");
  return `<div class="finder" aria-hidden="true"><div class="finder-bar">
      <span class="finder-lights"></span><strong>${d.folder}</strong>
    </div>
    <div class="finder-files">${d.dates
      .map(
        (date) =>
          `<div><img src="media/planet/${date}.webp" alt="" width="200" height="200" loading="lazy">${date}.tif</div>`,
      )
      .join("")}</div></div>
    <div class="upload-page" aria-hidden="true">
      <div class="upload-url">${d.page}</div>
      <div class="upload-card"><b>${d.card}</b><span class="upload-lock">${badge(1)}${lockIcon}<svg viewBox="0 0 12 8"><path d="M1 1l5 5 5-5"/></svg></span></div>
      <div class="upload-menu">${d.menu
        .map((item, i) =>
          `<span>${icon(item.icon)}${item.label}${item.step !== d.menu[i - 1]?.step ? badge(item.step) : ""}</span>`,
        )
        .join("")}</div>
    </div>`;
}

function whereScene(w) {
  const state = (id) => `data-for="${id}" aria-hidden="${id !== w.order[0]}"`;
  const previews = { bucket: bucketPreview, local: uploadPreview };
  return `<section class="scene" id="where"><div class="stage">
    <div class="heading"><h1>${w.title}</h1></div>
    <div class="publish-layout">
      <div class="path-picker" role="group" aria-label="${w.pickerLabel}">${w.order
        .map(
          (id) =>
            `<button type="button" aria-pressed="${id === w.order[0]}" data-path="${id}">${w[id].choice}</button>`,
        )
        .join("")}</div>
      <div class="publish-choice" aria-live="polite">${w.order
        .map((id) => `<div ${state(id)}><p>${w[id].text}</p>${ext(w[id].guide.label, w[id].guide.href)}</div>`)
        .join("")}</div>
      <div class="publish-route">${w.order.map((id) => `<figure class="publish-demo" ${state(id)} role="${id === "local" ? "img" : "group"}" aria-label="${w[id].demo.label}">${previews[id](w[id].demo)}</figure>`).join("")}</div>
    </div>
    </div><a class="advance" href="#connection">${icon("down")} ${w.next}</a></section>`;
}

// 2. Data connection. The files, the product they appear in, then the facts, each drawn in its final place.
const CONNECTION_STEPS = 3;
function connectionScene(c) {
  return `<section class="scene" id="connection" data-step="0"><div class="stage">
    <div class="heading"><h2>${c.title}</h2></div>
    <div class="conn-diagram">
      <div class="conn-store">
        <div class="conn-picker" role="group" aria-label="${c.pickerLabel}">
          ${c.providers
            .map(
              (id) =>
                `<button type="button" data-cloud="${id}">${cloudLogo(id)}<span>${PROVIDERS[id].name}</span></button>`,
            )
            .join("")}
          <svg class="conn-branches" aria-hidden="true">
            ${c.providers.map(() => '<path class="live" pathLength="1"/>').join("")}
          </svg>
        </div>
        <label class="conn-folder">${icon("folder")}<code></code>
          <svg viewBox="0 0 12 8" aria-hidden="true"><path d="M1 1l5 5 5-5"/></svg>
          <select aria-label="${c.exampleLabel}"></select>
        </label>
      </div>
      <div class="conn-wire" aria-hidden="true">${icon("link")}</div>
      <div class="conn-result"></div>
    </div>
    <div class="conn-facts"><dl aria-live="polite"></dl>
      <p class="footnote">${c.note} ${ext(c.guide.label, c.guide.href)}</p>
    </div>
    </div><a class="advance" href="#measure">${icon("down")} ${c.next}</a></section>`;
}

let connectionView;
function initConnection(c) {
  const scene = $("#connection");
  const clouds = $$(".conn-picker button", scene);
  const routes = $$(".conn-branches .live", scene);
  const picker = $(".conn-folder select", scene);
  const result = $(".conn-result", scene);
  const facts = $(".conn-facts", scene);
  const selectedExamples = new Map();
  const last = CONNECTION_STEPS - 1;
  const timers = [];
  let example,
    step = 0;
  function showStep(next) {
    step = next;
    scene.dataset.step = step;
    result.inert = step < 1;
    facts.inert = step < last;
  }
  function showExample(i) {
    if (!c.examples[i] || example === c.examples[i]) return;
    example = c.examples[i];
    const { provider: id, prefix, bucket } = example;
    selectedExamples.set(id, i);
    press(
      clouds,
      clouds.find((b) => b.dataset.cloud === id),
    );
    routes.forEach((route, index) => route.classList.toggle("active", clouds[index].dataset.cloud === id));
    const options = c.examples.flatMap((ex, index) =>
      ex.provider === id ? [new Option(ex.publisher + " · " + (ex.prefix || ex.bucket), String(index))] : [],
    );
    picker.replaceChildren(...options);
    picker.hidden = options.length < 2;
    picker.value = String(i);
    $(".conn-folder code", scene).textContent = prefix || bucket;
    result.innerHTML = `<div class="product">
        ${ext(`<span>source.coop/${esc(example.product)}</span>`, web + example.product, "titlebar")}
        <div class="conn-product">${mark(true)}<div><h3>${esc(example.title)}</h3><span>${esc(example.publisher)}</span></div></div>
        <div class="conn-state">${tag()}<a href="${c.visibility.href}">${c.visibility.label}</a></div>
      </div>`;
    const F = c.facts;
    $("dl", facts).innerHTML = [
      [PROVIDERS[id].bucket, bucket],
      [F.files, example.readOnly ? F.readOnly : F.writable],
      [F.usedBy, example.owner ? F.only(example.owner) : F.anyPublisher],
      [F.products, example.count],
    ]
      .map(([k, v]) => `<div><dt>${esc(k)}</dt><dd>${esc(v)}</dd></div>`)
      .join("");
  }
  choose(clouds, (button) => {
    const id = button.dataset.cloud;
    showExample(selectedExamples.get(id) ?? c.examples.findIndex((ex) => ex.provider === id));
  });
  picker.onchange = () => showExample(+picker.value);
  showExample(0);

  // Draw in CSS pixels so the bends stay round and the stroke stays even at any width.
  // On wide screens CSS turns this same drawing sideways.
  const layoutRoutes = new ResizeObserver(([entry]) => {
    const { width, height } = entry.contentRect;
    const center = width / 2;
    const mid = height / 2;
    const radius = Math.max(0, Math.min(18, mid - 10, width / 6));
    routes.forEach((route, i) => {
      const start = ((i + 0.5) * width) / routes.length;
      const bend = Math.sign(center - start) * radius;
      const turn = bend
        ? `V${mid - radius} q0 ${radius} ${bend} ${radius} H${center - bend} q${bend} 0 ${bend} ${radius}`
        : "";
      route.setAttribute("d", `M${start} 8 ${turn} V${height - 8}`);
    });
  });
  layoutRoutes.observe($(".conn-branches", scene));

  // The page draws once, in place, when the drawing comes into view. Slides move through the same steps by key.
  const entrance = new AbortController();
  const draw = () => {
    Visits.add("connection");
    for (let i = 1; i <= last; i++) timers.push(setTimeout(() => showStep(i), 110 * i));
  };
  const finished = reduce.matches || Visits.has("connection");
  showStep(!slides && finished ? last : 0);
  if (!slides && !finished) Dither.reach($(".conn-diagram", scene), draw, entrance.signal);
  connectionView = {
    showExample,
    step(dir) {
      if (step + dir < 0 || step + dir > last) return false;
      showStep(step + dir);
      return true;
    },
    reset: (dir) => showStep(dir < 0 ? last : 0),
    destroy() {
      layoutRoutes.disconnect();
      entrance.abort();
      timers.forEach(clearTimeout);
    },
  };
  return connectionView;
}

// 3. Analytics -----------------------------------------------------------------------------
function statsFor(m, point) {
  return m.card.stats
    .map(
      ([k, label]) =>
        `<div class="stat"><b data-stat="${k}">${k === "bytes" ? pubBytes(point[k]) : pubCount(point[k])}</b><span>${label}</span></div>`,
    )
    .join("");
}
function measureScene(m) {
  const max = Math.max(1, ...m.days.map((d) => d[1]));
  const f = m.full;
  const sample = f.samples[f.chosen];
  return `<section class="scene compact" id="measure"><div class="stage">
    <div class="heading"><h2>${m.title}</h2></div>
    <div class="measure-layout">
      <div class="path-picker role-picker" role="group" aria-label="${m.switchLabel}">${m.roles
        .map(
          ([id, label], i) =>
            `<button type="button" data-role="${id}" aria-pressed="${i === 0}">${label}</button>`,
        )
        .join("")}</div>
      <figure class="measure-chart">
        <div class="product measure-win">
          <div class="titlebar"><span class="usage-title">source.coop/${m.product.product}</span><span class="usage-mock" hidden>${f.notice}</span></div>
          <div class="measure-views">
            <div class="inside" data-view="anyone">
              <div class="panel usage">
                <div class="panel-title"><span>${m.card.title}</span><span>${m.card.window}</span></div>
                <div class="stats usage-stats">${statsFor(m, m.totals)}</div>
                <div class="usage-chart">
                  <div class="usage-caption"><i></i><span>${m.card.chart(m.days.length)}</span></div>
                  <div class="bars" aria-hidden="true">${m.days.map((d) => `<i style="--h:${Math.max(1.5, (d[1] / max) * 100).toFixed(2)}%"></i>`).join("")}</div>
                  <div class="bars-input" role="slider" tabindex="0" aria-valuemin="0" aria-valuemax="${m.days.length - 1}" aria-valuenow="${m.days.length - 1}" aria-label="${m.card.chartLabel}"></div>
                  <div class="usage-range"><span>${pubDate(m.days[0][0])}</span><span>${pubDate(m.days.at(-1)[0])}</span></div>
                </div>
              </div>
            </div>
            <div class="inside off" data-view="manager" inert>
              <div class="panel usage full">
                <div class="panel-title"><span>${lockIcon}${f.tab}</span><span class="windows" role="group" aria-label="Time period">${f.windows.map((w) => `<button data-period="${w}" aria-pressed="${w === f.chosen}">${w}</button>`).join("")}</span></div>
                <div class="full-body">
                  ${f.tabs
                    .map(
                      ([tab, labels], t) => `<div class="slots"><strong>${tab}</strong>${labels
                        .map(
                          (label, i) =>
                            `<div class="slot"><span>${label}</span><b>${sample.stats[i + (t ? f.tabs[0][1].length : 0)]}</b></div>`,
                        )
                        .join("")}</div>`,
                    )
                    .join("")}
                  ${f.groups.map(([label, names], g) => `<div class="ranking"><strong>${label}</strong>${names.map((name, i) => `<div><span>${name}</span><i style="--share:${sample.shares[g][i]}%"></i><b>${sample.shares[g][i]}%</b></div>`).join("")}</div>`).join("")}
                </div>
              </div>
            </div>
          </div>
        </div>
        <figcaption class="footnote">
          <span class="measure-help">
            <button type="button" aria-label="${m.helpLabel}" aria-describedby="measure-tip"><span aria-hidden="true">?</span></button>
            <span id="measure-tip" role="tooltip" hidden>${m.help.anyone}</span>
          </span>
          ${m.note}
        </figcaption>
      </figure>
    </div>
    </div></section>`;
}

// Behaviour ----------------------------------------------------------------------------------------
// Hover, focus or tap selects. A stationary pointer does not select when a slide appears under it.
function choose(buttons, select) {
  for (const b of buttons) {
    b.addEventListener("pointermove", (e) => e.pointerType === "mouse" && select(b));
    b.addEventListener("focus", () => select(b));
    b.addEventListener("click", () => select(b));
  }
}
const press = (buttons, chosen) =>
  buttons.forEach((b) => b.setAttribute("aria-pressed", String(b === chosen)));

function initPublish() {
  const T = CONTENT.publish;

  // 1–2. A chosen storage carries over to the drawing. The rotating preview leaves it still.
  const connection = initConnection(T.connection);
  function followProvider(provider) {
    connection.showExample(T.connection.examples.findIndex((ex) => ex.provider === provider));
  }
  const where = $("#where");
  const paths = $$(".path-picker button", where);
  choose(paths, (b) => {
    if (b.getAttribute("aria-pressed") === "true") return;
    press(paths, b);
    if (b.dataset.path === "local")
      connection.showExample(T.connection.examples.findIndex((ex) => ex.id === T.connection.localExample));
    else followProvider($(".provider-cards [aria-pressed=true]", where).dataset.provider);
    for (const panel of $$("[data-for]", where)) {
      panel.setAttribute("aria-hidden", String(panel.dataset.for !== b.dataset.path));
    }
  });

  const d = T.where.bucket.demo;
  const cards = $$(".provider-cards button", where);
  let index = 0,
    timer;
  function showProvider(id) {
    index = d.providers.findIndex((p) => p.id === id);
    press(cards, cards[index]);
    $(".field-name", where).textContent = fieldName(d.providers[index]);
    $(".field-value", where).textContent = d.providers[index].example;
  }
  // The providers take turns only while the form is on screen, until one is chosen.
  const rotation = new IntersectionObserver(([entry]) => {
    clearInterval(timer);
    if (entry.isIntersecting)
      timer = setInterval(() => {
        if (document.hidden || !$('[data-path="bucket"][aria-pressed="true"]', where)) return;
        showProvider(d.providers[(index + 1) % d.providers.length].id);
      }, 2600);
  });
  if (!reduce.matches) rotation.observe($(".provider-cards", where));
  function stopRotation() {
    rotation.disconnect();
    clearInterval(timer);
  }
  choose(cards, (button) => {
    stopRotation();
    showProvider(button.dataset.provider);
    followProvider(button.dataset.provider);
  });

  // 3. Who is looking, and the daily bars.
  const M = T.measure;
  const help = $(".measure-help");
  const trigger = $("button", help);
  const tip = $("#measure-tip");
  const hideTip = () => { tip.hidden = true; };
  help.addEventListener("pointerenter", (e) => {
    if (e.pointerType === "mouse") tip.hidden = false;
  });
  help.addEventListener("pointerleave", (e) => {
    if (e.pointerType === "mouse" && !trigger.matches(":focus-visible")) hideTip();
  });
  trigger.addEventListener("focus", () => {
    if (trigger.matches(":focus-visible")) tip.hidden = false;
  });
  trigger.addEventListener("blur", hideTip);
  trigger.addEventListener("click", () => { tip.hidden = !tip.hidden; });
  function dismissTip(e) {
    if (tip.hidden) return;
    if (e.type === "pointerdown" && !help.contains(e.target)) hideTip();
    if (e.key === "Escape") {
      e.preventDefault();
      hideTip();
    }
  }
  document.addEventListener("keydown", dismissTip);
  document.addEventListener("pointerdown", dismissTip);
  const roles = $$(".role-picker button");
  choose(roles, (b) => {
    if (b.getAttribute("aria-pressed") === "true") return;
    hideTip();
    tip.textContent = M.help[b.dataset.role];
    press(roles, b);
    for (const v of $$("[data-view]")) {
      const off = v.dataset.view !== b.dataset.role;
      v.classList.toggle("off", off);
      v.inert = off;
    }
    const manager = b.dataset.role === "manager";
    $(".usage-title").textContent = "source.coop/" + (manager ? M.full.product : M.product.product);
    $(".usage-mock").hidden = !manager;
  });
  const periods = $$(".windows button");
  choose(periods, (b) => {
    if (b.getAttribute("aria-pressed") === "true") return;
    press(periods, b);
    const sample = M.full.samples[b.dataset.period];
    $$(".slot b").forEach((el, i) => (el.textContent = sample.stats[i]));
    $$(".ranking i").forEach((bar, i) => {
      const value = sample.shares.flat()[i] + "%";
      bar.style.setProperty("--share", value);
      bar.nextElementSibling.textContent = value;
    });
  });
  const chart = $(".usage-chart"),
    input = $(".bars-input"),
    bars = $$(".bars i");
  function day(i) {
    const point =
      i == null
        ? M.totals
        : Object.fromEntries(
            ["requests", "downloads", "bytes", "countries"].map((k, j) => [k, M.days[i][j + 1]]),
          );
    for (const el of $$("[data-stat]", chart.parentNode)) {
      const k = el.dataset.stat;
      el.textContent = k === "bytes" ? pubBytes(point[k]) : pubCount(point[k]);
    }
    bars.forEach((bar, j) => bar.classList.toggle("on", j === i));
    chart.classList.toggle("hovering", i != null);
    $(".usage-caption span", chart).textContent =
      i == null ? M.card.chart(M.days.length) : pubDate(M.days[i][0]);
    if (i != null)
      input.setAttribute(
        "aria-valuetext",
        pubDate(M.days[i][0]) + ": " + pubCount(M.days[i][1]) + " requests",
      );
  }
  let at = bars.length - 1; // the day the keyboard is on
  const show = (i) => {
    at = Math.max(0, Math.min(bars.length - 1, i));
    input.setAttribute("aria-valuenow", at);
    day(at);
  };
  input.addEventListener("focus", () => show(at));
  input.addEventListener("keydown", (e) => {
    const to = { ArrowLeft: at - 1, ArrowDown: at - 1, ArrowRight: at + 1, ArrowUp: at + 1, Home: 0, End: bars.length - 1 }[e.key];
    if (to === undefined) return;
    e.preventDefault();
    e.stopPropagation();
    show(to);
  });
  input.addEventListener("blur", () => day(null));
  input.addEventListener("pointermove", (e) => {
    const r = input.getBoundingClientRect();
    show(Math.floor(((e.clientX - r.left) / r.width) * bars.length));
  });
  input.addEventListener(
    "pointerleave",
    (e) => e.pointerType === "mouse" && document.activeElement !== input && day(null),
  );
  return () => {
    document.removeEventListener("keydown", dismissTip);
    document.removeEventListener("pointerdown", dismissTip);
    stopRotation();
    connection.destroy();
  };
}

definePage("publish", {
  render: publishPage,
  init: initPublish,
  rail: CONTENT.publish.rail,
  step: (scene, dir) => scene.id === "connection" && connectionView.step(dir),
  resetSteps: (scene, dir) => scene.id === "connection" && connectionView.reset(dir),
});
