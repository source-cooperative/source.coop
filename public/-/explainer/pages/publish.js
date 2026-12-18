// Publish data (publish.html). Words and examples: content/publish.js. Styles: pages/publish.css.
// Four scenes, the publisher's journey: where the files are → the data connection → share → analytics.
// Every choice on the page follows hover or focus (tap on touch); nothing needs a click.

const lockIcon =
  '<svg class="icon" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" viewBox="0 0 24 24"><path d="M7 11V7a5 5 0 0 1 10 0v4M4 11h16v11H4zM12 15v3"/></svg>';

function publishPage() {
  const T = CONTENT.publish;
  return whereScene(T.where) + connectionScene(T.connection) + shareScene(T.share) + measureScene(T.measure);
}

// 1. Connect your files. Both previews share a grid cell so the controls stay still.
function bucketPreview(d) {
  const start = d.providers.find((p) => p.id === d.cycle[0]);
  return `<div class="demo-bar"><b>${d.title}</b></div>
    <div class="demo-form">
      <span>${d.provider}</span>
      <div class="provider-cards" role="group" aria-label="${d.provider}">${d.providers
        .map(
          (p) =>
            `<button type="button" data-provider="${p.id}" aria-pressed="${p.id === start.id}">${provider(p.id)}<span>${p.label}</span></button>`,
        )
        .join("")}</div>
      <span class="field-name">${start.field}</span><b class="field-value">${start.example}</b>
    </div>`;
}

function folderPreview(d) {
  return `<div class="finder-bar">
      <span class="finder-lights" aria-hidden="true"></span>
      <svg viewBox="0 0 42 16" aria-hidden="true"><path d="M9 2 3 8l6 6M32 2l6 6-6 6"/></svg>
      <strong>${d.folder}</strong>
      <svg viewBox="0 0 42 16" aria-hidden="true"><path d="M1 1h5v5H1zM10 1h5v5h-5zM1 10h5v5H1zM10 10h5v5h-5zM21 7l3 3 3-3"/></svg>
      <svg viewBox="0 0 16 16" aria-hidden="true"><circle cx="6.5" cy="6.5" r="5.5"/><path d="m11 11 4 4"/></svg>
    </div>
    <div class="finder-files">${d.dates
      .map((date) => `<div><img src="media/planet/${date}.png" alt="">${date}.tif</div>`)
      .join("")}</div>
    <div class="finder-path">${icon("folder")} ${d.directory} <span>›</span> <i></i>${d.folder}</div>`;
}

function whereScene(w) {
  const state = (id) => `data-for="${id}" aria-hidden="${id !== w.order[0]}"`;
  const previews = { bucket: bucketPreview, local: folderPreview };
  const guideLink = ({ label, short, href }) =>
    ext(
      short ? `<span class="long-guide">${label}</span><span class="short-guide">${short}</span>` : label,
      href,
    );
  return `<section class="scene" id="where"><div class="stage">
    <div class="heading"><h1>${w.title}</h1></div>
    <div class="publish-layout">
      <div class="path-picker" role="group" aria-label="${w.pickerLabel}">${w.order
        .map(
          (id) =>
            `<button type="button" aria-pressed="${id === w.order[0]}" data-path="${id}">${icon(id === "bucket" ? "storage" : "laptop")}${w[id].choice}</button>`,
        )
        .join("")}</div>
      <div class="publish-choice" aria-live="polite">${w.order
        .map((id) => `<div ${state(id)}><p>${w[id].text}</p>${guideLink(w[id].guide)}</div>`)
        .join("")}</div>
      <div class="publish-route">${w.order.map((id) => `<figure class="publish-demo" ${state(id)} aria-label="${w[id].demo.label}">${previews[id](w[id].demo)}</figure>`).join("")}</div>
      <p class="publish-access">${w.apply.note} ${ext(w.apply.label, w.apply.href)}</p>
    </div>
    </div><a class="advance" href="#connection">${icon("down")} ${w.next}</a></section>`;
}

// 2. Data connection. The folder stays in view as its product and visibility appear.
function connectionScene(c) {
  return `<section class="scene" id="connection" data-step="0">
    <div class="conn-hold">
      <div class="conn-heading"><h2>${c.title}</h2>
        <button type="button" class="conn-more" aria-haspopup="dialog">${c.words.details} <span aria-hidden="true">+</span></button>
      </div>
      <div class="conn-diagram">
        <div class="conn-store">
          <div class="conn-picker" role="group" aria-label="${c.pickerLabel}">
            ${c.providers
              .map(
                ([id, label, name], i) =>
                  `<button type="button" data-cloud="${id}" title="${name}" aria-label="${label}" style="--order:${i}">
                <img alt="" src="media/cloud/${id}.svg" draggable="false">
              </button>`,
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
        <div class="conn-result" inert></div>
      </div>
      <div class="conn-narrative">
        <p class="sr" aria-live="polite"></p>
        <div class="conn-steps" role="group" aria-label="${c.title}">${c.steps
          .map(
            (name, i) =>
              `<button type="button" data-part-index="${i}" aria-label="${name}" title="${name}">${name}</button>`,
          )
          .join("")}</div>
      </div>
      <a class="advance" href="#share">${icon("down")} ${c.next}</a>
    </div>
    <dialog class="conn-detail" aria-labelledby="conn-detail-title">
      <button type="button" class="close" aria-label="Close">×</button>
      <div></div>
    </dialog>
  </section>`;
}

function connectionRecord(c, ex) {
  const W = c.words;
  const rows = [
    [W.provider, ex.providerLabel],
    ...ex.where,
    ...(ex.prefix ? [] : [[W.folders, ex.folders.join(", ")]]),
    [W.readOnly, ex.readOnly ? W.yes : W.no],
    [W.usedBy, ex.owner ? W.only(ex.owner) : W.anyPublisher],
    [
      W.allowed,
      c.visibilities
        .filter(([id]) => ex.allowed.includes(id))
        .map(([, label]) => label)
        .join(", "),
    ],
  ];
  return `<h2 id="conn-detail-title">${esc(ex.name)}</h2>
    <code>${esc(ex.id)}</code>
    <dl class="kv">${rows.map(([k, v]) => `<dt>${esc(k)}</dt><dd>${esc(v)}</dd>`).join("")}</dl>
    <h3>${W.products(ex.count)}</h3>
    ${ex.products.map((p, i) => `<div class="conn-mapping">${ex.prefix ? `<code>${esc(ex.folders[i])}</code>` : ""}${ext(esc(p.product), web + p.product)}</div>`).join("")}
    <p>${W.multiple}</p>
    <p>${W.private} ${ext(c.guide.label, c.guide.href)}</p>`;
}

function initConnection(c) {
  const scene = $("#connection");
  const hold = $(".conn-hold", scene);
  const clouds = $$(".conn-picker button", scene);
  const routes = $$(".conn-branches .live", scene);
  const picker = $(".conn-folder select", scene);
  const selectedExamples = new Map();
  const result = $(".conn-result", scene);
  const dialog = $(".conn-detail", scene);
  const steps = $$(".conn-steps button", scene);
  const last = steps.length - 1;
  let example,
    step = -1;
  function showStep(next) {
    step = next;
    scene.dataset.step = step;
    press(steps, steps[step]);
    result.inert = step === 0;
    $(".conn-visibility", scene).inert = step < last;
    $(".conn-narrative p", scene).textContent = [
      example.story,
      c.words.link,
      example.allowed.length === 1 ? c.words.onlyPublic : c.words.choice,
    ][step];
  }
  function showExample(i) {
    if (!c.examples[i] || example === c.examples[i]) return;
    example = c.examples[i];
    selectedExamples.set(example.provider, i);
    press(
      clouds,
      clouds.find((b) => b.dataset.cloud === example.provider),
    );
    routes.forEach((route, index) =>
      route.classList.toggle("active", clouds[index].dataset.cloud === example.provider),
    );
    const options = c.examples.flatMap((ex, index) =>
      ex.provider === example.provider
        ? [new Option(ex.products[0].publisher + " · " + (ex.prefix || ex.bucket), String(index))]
        : [],
    );
    picker.replaceChildren(...options);
    picker.hidden = options.length < 2;
    picker.value = String(i);
    const p = example.products[0];
    $(".conn-folder code", scene).textContent = example.prefix || example.bucket;
    result.innerHTML = `<div class="product">
        ${ext(`<span>source.coop/${esc(p.product)}</span>`, web + p.product, "titlebar")}
        <div class="conn-product">${mark(true)}<div><h3>${esc(p.title)}</h3><span>${esc(p.publisher)}</span></div></div>
      </div>
      <div class="conn-visibility">${c.visibilities
        .map(([id, label]) =>
          example.allowed.includes(id)
            ? `<span>${icon("tick")}${label}</span>`
            : `<span class="unavailable"><span class="sr">${c.words.unavailable}</span>${label}</span>`,
        )
        .join("")}</div>`;
    $(".conn-detail > div", scene).innerHTML = connectionRecord(c, example);
    showStep(Math.max(step, 0));
  }
  choose(clouds, (button) => {
    const id = button.dataset.cloud;
    showExample(selectedExamples.get(id) ?? c.examples.findIndex((ex) => ex.provider === id));
  });
  picker.onchange = () => showExample(+picker.value);
  $(".conn-more", scene).onclick = () => dialog.showModal();
  $(".close", dialog).onclick = () => dialog.close();
  dialog.onkeydown = (event) => event.stopPropagation();
  dialog.onclick = (event) => {
    if (event.target !== dialog) return;
    const r = dialog.getBoundingClientRect();
    if (
      event.clientX < r.left ||
      event.clientX > r.right ||
      event.clientY < r.top ||
      event.clientY > r.bottom
    )
      dialog.close();
  };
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

  // Reveal the marks once. Later selections redraw just the active branch.
  const entrance = new IntersectionObserver(
    ([entry]) => {
      if (!entry.isIntersecting) return;
      scene.classList.add("clouds-in");
      if (!reduce.matches) {
        $(".conn-branches .active", scene).animate([{ strokeDashoffset: "1" }, { strokeDashoffset: "0" }], {
          duration: 620,
          delay: 350,
          easing: "cubic-bezier(.33,0,.2,1)",
          fill: "backwards",
        });
      }
      entrance.disconnect();
    },
    { threshold: 0.45 },
  );
  entrance.observe($(".conn-picker", scene));

  // The extra scroll distance belongs to the scene. The rest of the page scrolls normally.
  function distance() {
    return scene.clientHeight - hold.offsetHeight;
  }
  function offset() {
    return parseFloat(getComputedStyle(hold).top) - scene.getBoundingClientRect().top;
  }
  function sync() {
    if (slides || distance() <= 0) return;
    const progress = Math.max(0, Math.min(1, offset() / distance()));
    const next = Math.min(last, Math.floor(progress * steps.length));
    if (next !== step) showStep(next);
  }
  function select(index) {
    if (slides || distance() <= 0) return showStep(index);
    const target = index === 0 ? 0 : (index + 0.5) / steps.length;
    scrollTo({ top: scrollY - offset() + target * distance(), behavior: "instant" });
    showStep(index);
  }
  steps.forEach((b, i) => (b.onclick = () => select(i)));
  function keys(event) {
    if (
      scene.hidden ||
      $("dialog[open]") ||
      event.target === picker ||
      event.altKey ||
      event.ctrlKey ||
      event.metaKey
    )
      return;
    if (event.key !== "ArrowUp" && event.key !== "ArrowDown") return;
    const index = step + (event.key === "ArrowDown" ? 1 : -1);
    if (!steps[index]) return;
    event.preventDefault();
    select(index);
  }
  if (slides) window.addEventListener("keydown", keys);
  else {
    window.addEventListener("scroll", sync, { passive: true });
    window.addEventListener("resize", sync);
    sync();
  }
  return {
    showExample,
    destroy() {
      layoutRoutes.disconnect();
      entrance.disconnect();
      window.removeEventListener("scroll", sync);
      window.removeEventListener("resize", sync);
      window.removeEventListener("keydown", keys);
    },
  };
}

// 3. Share the product page ------------------------------------------------------------------------
function shareScene(s) {
  return `<section class="scene compact" id="share"><div class="stage">
    <div class="heading"><h2 id="share-title">${s.title}</h2>${ext(s.guide.label, s.guide.href)}</div>
    <div class="tables">
      <table aria-labelledby="share-title" aria-describedby="share-note">
        <thead><tr>${s.columns.map((name) => `<th scope="col">${name}</th>`).join("")}</tr></thead>
        <tbody>${s.rows
          .map(
            ([level, listing, audience]) =>
              `<tr><th scope="row">${level}</th><td>${listing}</td><td>${audience}</td></tr>`,
          )
          .join("")}</tbody>
      </table>
      <p class="note" id="share-note">${s.note}</p>
    </div>
    </div><a class="advance" href="#measure">${icon("down")} ${s.next}</a></section>`;
}

// 4. Analytics -----------------------------------------------------------------------------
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
    <div class="publish-layout measure-layout">
      <div class="measure-side">
        <div class="path-picker role-picker" role="group" aria-label="${m.switchLabel}">${m.roles
          .map(
            ([id, label], i) =>
              `<button type="button" data-role="${id}" aria-pressed="${i === 0}">${i ? lockIcon : icon("browser")}${label}</button>`,
          )
          .join("")}</div>
        <p class="measure-note">${m.note}</p>
      </div>
      <div class="product measure-win">
        <div class="titlebar"><span class="usage-title">source.coop/${m.product.product}</span></div>
        <div class="measure-views">
          <div class="inside" data-view="anyone">
            <div class="panel usage">
              <div class="panel-title"><span>${m.card.title}</span><span>${m.card.window}</span></div>
              <div class="stats usage-stats">${statsFor(m, m.totals)}</div>
              <div class="usage-chart">
                <div class="usage-caption"><i></i><span>${m.card.chart(m.days.length)}</span></div>
                <div class="bars" aria-hidden="true">${m.days.map((d) => `<i style="--h:${Math.max(1.5, (d[1] / max) * 100).toFixed(2)}%"></i>`).join("")}</div>
                <input class="bars-input" type="range" min="0" max="${m.days.length - 1}" value="${m.days.length - 1}" aria-label="${m.card.chartLabel}">
                <div class="usage-range"><span>${pubDate(m.days[0][0])}</span><span>${pubDate(m.days.at(-1)[0])}</span></div>
              </div>
            </div>
          </div>
          <div class="inside off" data-view="manager" inert>
            <div class="panel usage full">
              <div class="panel-title"><span>${lockIcon}${f.tab}</span><span class="windows" role="group" aria-label="Time period">${f.windows.map((w) => `<button data-period="${w}" aria-pressed="${w === f.chosen}">${w}</button>`).join("")}</span></div>
              <div class="full-body">
                <div class="slots" aria-live="polite">${f.labels.map((label, i) => `<div class="slot"><b>${sample.stats[i]}</b><span>${label}</span></div>`).join("")}</div>
                ${f.groups.map(([label, names], g) => `<div class="ranking"><strong>${label}</strong>${names.map((name, i) => `<div><span>${name}</span><i style="--share:${sample.shares[g][i]}%"></i><b>${sample.shares[g][i]}%</b></div>`).join("")}</div>`).join("")}
              </div>
            </div>
          </div>
        </div>
      </div>
      <p class="measure-read">${m.read}</p>
    </div>
    </div>${nextPage("use")}</section>`;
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

  // 1–2. Explicit storage choices carry over. The rotating preview leaves the story still.
  const connection = initConnection(T.connection);
  function followProvider(provider) {
    const index = T.connection.examples.findIndex((ex) => ex.provider === provider);
    if (index >= 0) connection.showExample(index);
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
  let index = 0;
  function showProvider(id) {
    const p = d.providers.find((x) => x.id === id);
    press(
      cards,
      cards.find((b) => b.dataset.provider === id),
    );
    $(".field-name", where).textContent = p.field;
    $(".field-value", where).textContent = p.example;
  }
  const timer = reduce.matches
    ? null
    : setInterval(() => {
        if (where.hidden || document.hidden || !$('[data-path="bucket"][aria-pressed="true"]', where)) return;
        index = (index + 1) % d.cycle.length;
        showProvider(d.cycle[index]);
      }, 2600);
  choose(cards, (button) => {
    clearInterval(timer);
    showProvider(button.dataset.provider);
    followProvider(button.dataset.provider);
  });

  // 4. Who is looking, and the daily bars.
  const M = T.measure;
  const roles = $$(".role-picker button");
  choose(roles, (b) => {
    press(roles, b);
    for (const v of $$("[data-view]")) {
      const off = v.dataset.view !== b.dataset.role;
      v.classList.toggle("off", off);
      v.inert = off;
    }
    const manager = b.dataset.role === "manager";
    $(".usage-title").textContent = "source.coop/" + (manager ? M.full.product : M.product.product);
    $(".measure-read").textContent = manager ? M.full.notice : M.read;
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
  input.addEventListener("input", () => day(+input.value));
  input.addEventListener("focus", () => day(+input.value));
  input.addEventListener("blur", () => day(null));
  input.addEventListener("pointermove", (e) => {
    const r = input.getBoundingClientRect();
    const i = Math.min(
      bars.length - 1,
      Math.max(0, Math.floor(((e.clientX - r.left) / r.width) * bars.length)),
    );
    input.value = i;
    day(i);
  });
  input.addEventListener(
    "pointerleave",
    (e) => e.pointerType === "mouse" && document.activeElement !== input && day(null),
  );
  return () => {
    clearInterval(timer);
    connection.destroy();
  };
}

definePage("publish", { render: publishPage, init: initPublish, rail: CONTENT.publish.rail });
