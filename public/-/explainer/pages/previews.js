// Local public file extracts. All renderers work without cookies or a network.
const tableSpecs = {
  ocean: ["Sea surface · NOAA", ["Time (UTC)", "Longitude", "Latitude", "Temp °C"]],
  fields: ["Field boundaries", ["Field ID", "Area m²", "Perimeter m", "Score"]],
  scenes: ["Maxar imagery", ["Platform", "Collection", "Date", "GSD m", "Cloud %"]],
  ports: ["Inland ports", ["Port ID", "ISO3", "Longitude", "Latitude"]],
  lakes: ["data_12_lakes.csv", ["Lake", "Depth", "Longitude", "Latitude"]],
};
const controls = {
  mesh: ["Rotate the scan", 0, 360, 35, 1, (n) => n + "°"],
  elevation: ["Highlight water deeper than", 0, 6000, 2000, 100, (n) => "> " + n.toLocaleString("en-US") + " m"],
  weather: ["Forecast lead time", 0, 48, 6, 1, (n) => "+" + n + " h"],
  pdf: ["Document page", 1, 7, 1, 1, (n) => n + " / 7"],
};
const sampleCaptions = {
  mesh: "Smithsonian · Drag to rotate",
  paris: "Paris",
  elevation: "GEBCO · Ocean depth",
  weather: "Air temperature",
  photo: "Matopiba · 2018",
  pdf: "RapidAI4EO",
  md: "README · Text excerpt",
  txt: "Plain text",
  stac: "Planet · Disaster releases",
  catalog: "Catalog · 45 records",
};
function previewBody(k) {
  const filter = `<input class="filter" type="search" placeholder="Filter rows" aria-label="Filter ${esc(tableSpecs[k]?.[0] || sampleCaptions[k])}">`;
  if (tableSpecs[k])
    return `<div class="table-tools">${filter}<span></span></div>
    <div class="scrollable"><table><thead><tr>${tableSpecs[k][1].map((h, i) => `<th><button data-sort="${i}">${h}</button></th>`).join("")}</tr></thead><tbody></tbody></table></div>`;
  if (k === "stac" || k === "catalog")
    return `<div class="table-tools">${filter}<span></span></div><div class="scrollable records"></div>`;
  if (k === "md" || k === "txt") {
    const md = k === "md";
    const text = md
      ? samples.md
          .slice(samples.md.indexOf("# Fields"), samples.md.indexOf("## "))
          .replace(/<!--.*?-->/g, "")
          .replace(/\[(.*?)\]\(.*?\)/g, "$1")
          .trim()
      : samples.txt;
    return `<div tabindex="0" class="scrollable document ${k}">${
      md
        ? esc(text)
            .replace(/^# (.*)/, "<h3>$1</h3>")
            .replace(/\*\*(.+?)\*\*/g, "<strong>$1</strong>")
            .replace(/\x60(.*?)\x60/g, "<code>$1</code>")
        : esc(text)
    }</div>`;
  }
  if (k === "pdf")
    return `<div class="scrollable paper" tabindex="0"><img src="media/samples/rapid-1.jpg" alt="RapidAI4EO documentation, page 1"></div>`;
  if (k === "photo")
    return `<img src="media/samples/matopiba.jpg" alt="Satellite image of Matopiba in 2018" class="photo">`;
  return `<canvas aria-label="${sampleCaptions[k]}"></canvas>${k === "weather" ? '<span class="heat">15°C <i></i> 33°C</span><span class="reading" hidden></span>' : ""}`;
}
function previewFooter(k) {
  if (k === "paris" || k === "photo")
    return `<span>${sampleCaptions[k]}</span>
      <span class="zoom-hint">Scroll to zoom · Drag to pan</span>
      <div class="zoom-tools" role="group" aria-label="Zoom">
        <button aria-label="Zoom out">−</button>
        <button title="Reset view" aria-label="Reset view"></button>
        <button aria-label="Zoom in">+</button>
      </div>`;
  const c = controls[k];
  const action = { weather: "time", elevation: "depth", mesh: "rotation", pdf: "pages" }[k];
  const hint = action || tableSpecs[k] ? `<span class="scroll-hint">Scroll ↔ for ${action || "rows"}</span>` : "";
  return `<span>${tableSpecs[k]?.[0] || sampleCaptions[k]}</span>${hint}${c ? `<input type="range" min="${c[1]}" max="${c[2]}" value="${c[3]}" step="${c[4]}" aria-label="${c[0]}"><output>${c[5](c[3])}</output>` : ""}`;
}

function showPosition(pane, progress) {
  const tab = $('.formats [data-pick="' + pane.dataset.pane + '"]');
  tab.style.setProperty("--progress", Math.max(0, Math.min(1, progress)) * 100 + "%");
}

function updateTrack(view, range) {
  const position = (+range.value - +range.min) / (+range.max - +range.min);
  range.style.setProperty("--position", position * 100 + "%");
  if (view.dataset.sample) showPosition(view, position);
}

function stepRow(view, list, table, ticks) {
  const rows = table.rows;
  if (!rows.length) return;
  const old = $("tr.active", table);
  const height = rows[0].getBoundingClientRect().height;
  const index = old?.sectionRowIndex ?? Math.round(list.scrollTop / height);
  const row = rows[Math.max(0, Math.min(rows.length - 1, index + ticks))];
  old?.classList.remove("active");
  row.classList.add("active");
  list.scrollTop = row.sectionRowIndex * height - (list.clientHeight - height * 2) / 2;
  showPosition(view, (row.sectionRowIndex + 1) / rows.length);
}

// Keep wheel gestures inside the visual, including when a control reaches its limit.
// Accumulate small trackpad deltas before stepping a discrete value.
function bindPreviewScroll(view, signal, zoom) {
  const range = $('input[type="range"]', view);
  const list = $(".scrollable", view);
  const table = $("tbody", view);
  let remainder = 0, last = 0;
  function setValue(value) {
    const before = range.value;
    range.value = value;
    if (range.value !== before) range.dispatchEvent(new Event("input", { bubbles: true }));
  }
  if (range) {
    range.addEventListener("input", () => updateTrack(view, range), { signal });
    updateTrack(view, range);
    range.addEventListener("pointermove", (e) => {
      if (e.pointerType !== "mouse" || e.buttons) return;
      const box = range.getBoundingClientRect();
      const fraction = (e.clientX - box.left) / box.width;
      setValue(+range.min + fraction * (+range.max - +range.min));
    }, { signal });
  }
  view.addEventListener("wheel", (e) => {
    if (e.metaKey || (e.ctrlKey && !zoom)) return;
    const horizontal = Math.abs(e.deltaX) > Math.abs(e.deltaY);
    // Let tables and documents scroll natively. CSS contains their overscroll.
    if (list?.contains(e.target) && (!horizontal || list.scrollWidth > list.clientWidth)) {
      if (table && !horizontal) $("tr.active", table)?.classList.remove("active");
      return;
    }
    e.preventDefault();
    const unit = e.deltaMode === 1 ? 16 : e.deltaMode === 2 ? view.clientHeight : 1;
    const delta = unit * (horizontal ? -e.deltaX : e.deltaY);
    if (zoom) {
      if (horizontal && !e.ctrlKey) return zoom(1, 0, 0, -delta, 0);
      const r = $(".screen", view).getBoundingClientRect();
      const amount = e.deltaY * unit * (e.ctrlKey ? 0.01 : 0.0025);
      zoom(Math.exp(-Math.max(-0.7, Math.min(0.7, amount))), e.clientX - r.left - r.width / 2, e.clientY - r.top - r.height / 2);
      return;
    }
    if (list && (!horizontal || (!range && !table))) {
      list.scrollTop += delta;
      return;
    }
    if (!range && !table) return;
    if (e.timeStamp - last > 180 || delta * remainder < 0) remainder = 0;
    last = e.timeStamp;
    const step = range ? Number(range.step || 1) : 1;
    const steps = range ? (+range.max - +range.min) / step : 60;
    // A normal wheel notch should also turn a page in short documents.
    remainder += delta * Math.max(12, steps) / 960;
    const ticks = Math.trunc(remainder);
    if (!ticks) return;
    remainder -= ticks;
    if (table) return stepRow(view, list, table, ticks);
    let value = +range.value + ticks * step;
    if (view.dataset.sample === "mesh") value = (value % (steps + 1) + steps + 1) % (steps + 1);
    setValue(value);
  }, { passive: false, signal });
}
function attachRecords(pane, k) {
  const input = $(".filter", pane),
    count = $(".table-tools span", pane),
    list = $(".scrollable", pane);
  const rows = samples[k].slice();
  const isTable = !!tableSpecs[k];
  if (isTable) list.onscroll = () => {
    if (!$("tr.active", list)) showPosition(pane, list.scrollTop / Math.max(1, list.scrollHeight - list.clientHeight));
  };
  function update() {
    const query = input.value.toLowerCase().trim();
    const result = query ? rows.filter((row) => Object.values(row).join(" ").toLowerCase().includes(query)) : rows;
    count.textContent = result.length + (isTable ? " sample rows" : " records");
    if (isTable)
      $("tbody", list).innerHTML = result
        .map((row) => `<tr>${row.map((v) => `<td>${esc(v)}</td>`).join("")}</tr>`)
        .join("");
    else
      list.innerHTML = result
        .map((r) =>
          k === "stac"
            ? ext(
                esc(r.title.replace(/^Planet Crisis Response — /, "")),
                web + "planet/disasterdata/" + filePath(r.href.slice(2)),
              )
            : `<details><summary>${esc(r.id)}</summary><pre>${esc(JSON.stringify(r, null, 2))}</pre></details>`,
        )
        .join("");
    list.scrollTop = 0;
    if (isTable) showPosition(pane, 0);
    if (k === "catalog" && list.firstChild) list.firstChild.open = true;
  }
  input.oninput = update;
  for (const button of $$("[data-sort]", pane))
    button.onclick = () => {
      const i = +button.dataset.sort,
        th = button.parentElement;
      const desc = th.getAttribute("aria-sort") === "ascending";
      $$("th", pane).forEach((el) => el.removeAttribute("aria-sort"));
      th.setAttribute("aria-sort", desc ? "descending" : "ascending");
      const cmp = new Intl.Collator("en", { numeric: true });
      rows.sort((a, b) => (desc ? -1 : 1) * (isFinite(a[i]) && isFinite(b[i]) ? a[i] - b[i] : cmp.compare(a[i], b[i])));
      update();
    };
  update();
}

// Decode once. Geometry is already clipped and grids are downsampled during extraction.
const unpacked = new Map();
async function unpack(k) {
  if (!unpacked.has(k)) {
    const bytes = Uint8Array.from(atob(samples[k]), (c) => c.charCodeAt(0));
    const stream = new Blob([bytes]).stream().pipeThrough(new DecompressionStream("gzip"));
    unpacked.set(k, new Response(stream).arrayBuffer());
  }
  return unpacked.get(k);
}
function meshRenderer(canvas, data) {
  const gl = canvas.getContext("webgl2", { antialias: true, alpha: false });
  if (!gl) return null;
  const program = gl.createProgram();
  function shader(type, src) {
    const s = gl.createShader(type);
    gl.shaderSource(s, "#version 300 es\n" + src);
    gl.compileShader(s);
    gl.attachShader(program, s);
  }
  shader(
    gl.VERTEX_SHADER,
    `
    layout(location=0) in vec3 position;
    layout(location=1) in vec3 normal;
    uniform vec3 view;
    out vec3 n;
    vec3 rotate(vec3 p){
      vec2 a=cos(view.xy), b=sin(view.xy);
      p.xz=mat2(a.x,-b.x,b.x,a.x)*p.xz;
      p.yz=mat2(a.y,b.y,-b.y,a.y)*p.yz;
      return p;
    }
    void main(){
      vec3 v=rotate(vec3(position.x,-position.y,-position.z))*1.13;
      gl_Position=vec4(v.x/view.z,v.y,-v.z*.7,1.);
      n=rotate(vec3(normal.x,-normal.y,-normal.z));
    }`,
  );
  shader(
    gl.FRAGMENT_SHADER,
    `
    precision mediump float;
    in vec3 n;
    out vec4 color;
    void main(){
      vec3 v=normalize(n);
      float diffuse=max(0.,dot(v,normalize(vec3(-.5,.9,.65))));
      float light=.25+.7*diffuse+.1*max(0.,v.z);
      color=vec4(vec3(.99,.94,.84)*light,1.);
    }`,
  );
  gl.linkProgram(program);
  gl.useProgram(program);
  const view = gl.getUniformLocation(program, "view");
  function buffer(type, values) {
    gl.bindBuffer(type, gl.createBuffer());
    gl.bufferData(type, values, gl.STATIC_DRAW);
  }
  const n = 119694;
  buffer(gl.ARRAY_BUFFER, new Uint8Array(data, 0, 9 * n));
  gl.vertexAttribPointer(0, 3, gl.SHORT, true, 0, 0);
  gl.vertexAttribPointer(1, 3, gl.BYTE, true, 0, 6 * n);
  gl.enableVertexAttribArray(0);
  gl.enableVertexAttribArray(1);
  buffer(gl.ELEMENT_ARRAY_BUFFER, new Uint8Array(data, 9 * n));
  gl.enable(gl.DEPTH_TEST);
  gl.clearColor(18 / 255, 26 / 255, 27 / 255, 1);
  let tilt = -0.45;
  return (angle, dx, dy) => {
    tilt = Math.max(-1.5, Math.min(1.5, tilt + (dy || 0) * 0.009));
    const ratio = canvas.clientWidth / Math.max(1, canvas.clientHeight);
    const width = Math.max(360, Math.round(720 * ratio));
    if (canvas.width !== width || canvas.height !== 720) {
      canvas.height = 720;
      canvas.width = width;
    }
    gl.viewport(0, 0, canvas.width, canvas.height);
    gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
    gl.uniform3f(view, (angle * Math.PI) / 180, tilt, ratio);
    gl.drawElements(gl.TRIANGLES, 450000, gl.UNSIGNED_INT, 0);
  };
}
function parisRenderer(canvas, data) {
  const ctx = canvas.getContext("2d");
  const paths = Object.entries(JSON.parse(new TextDecoder().decode(data))).map(([k, p]) => [k, new Path2D(p)]);
  const colors = {
    park: "#284b3e",
    buildings: "#63716a",
    water: "#77adc1",
    path: "#8f9a90",
    minor_road: "#c3c4b5",
    major_road: "#f4d8a1",
  };
  const widths = { path: 0.8, minor_road: 1.75, major_road: 4.25 };
  return (width, height, scale, x, y) => {
    if (canvas.width !== width * 2) canvas.width = width * 2;
    if (canvas.height !== height * 2) canvas.height = height * 2;
    ctx.setTransform(2 * scale, 0, 0, 2 * scale, width + 2 * x - scale * 1536, height + 2 * y - scale * 1024);
    ctx.fillStyle = "#3f514b";
    ctx.fillRect(0, 0, 1536, 1024);
    for (const [k, path] of paths) {
      if (widths[k]) {
        ctx.lineWidth = widths[k];
        ctx.strokeStyle = colors[k];
        ctx.stroke(path);
      } else {
        ctx.fillStyle = colors[k];
        ctx.fill(path);
      }
    }
  };
}
// Keep the point under the cursor (or between two fingertips) still while zooming.
// The map fills the window. The photo starts with its entire extent visible.
function initZoom(pane, signal, resize, painters) {
  const screen = $(".screen", pane);
  const [out, reset, into] = $$(".zoom-tools button", pane);
  const map = pane.dataset.sample === "paris";
  const initial = map ? 1.45 : 1;
  let zoom = initial, x = 0, y = 0, frame;
  let image = $("img", screen), drawMap;
  const clamp = (v, limit) => Math.max(-limit, Math.min(limit, v));

  function paint() {
    frame = null;
    const w = screen.clientWidth, h = screen.clientHeight;
    if (!w || !h) return;
    const label = Math.round(zoom * 100) + "%";
    showPosition(pane, (zoom - 1) / 3);
    reset.textContent = label;
    reset.setAttribute("aria-label", "Reset view, currently " + label);
    out.disabled = zoom === 1;
    into.disabled = zoom === 4;
    const sw = image ? image.naturalWidth : 1536, sh = image ? image.naturalHeight : 1024;
    if (!sw || !sh) return;
    const fit = map ? Math.max : Math.min;
    const scale = fit(w / sw, h / sh) * zoom;
    x = clamp(x, Math.max(0, (sw * scale - w) / 2));
    y = clamp(y, Math.max(0, (sh * scale - h) / 2));
    if (image) image.style.transform = "translate(" + x + "px," + y + "px) scale(" + zoom + ")";
    else drawMap?.(w, h, scale, x, y);
  }
  function change(factor, cx = 0, cy = 0, dx = 0, dy = 0) {
    const next = Math.max(1, Math.min(4, zoom * factor));
    if (next === zoom && !dx && !dy) return;
    x = cx + (x - cx) * next / zoom + dx;
    y = cy + (y - cy) * next / zoom + dy;
    zoom = next;
    if (!frame) frame = requestAnimationFrame(paint);
  }
  out.onclick = () => change(1 / 1.25);
  into.onclick = () => change(1.25);
  reset.onclick = () => {
    zoom = initial;
    x = y = 0;
    paint();
  };
  pane.onkeydown = (e) => {
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    if (e.key === "+" || e.key === "=") change(1.25);
    else if (e.key === "-") change(1 / 1.25);
    else if (e.key === "0") reset.click();
    else return;
    e.preventDefault();
  };
  bindPreviewScroll(pane, signal, change);

  const pointers = new Map();
  screen.onpointerdown = (e) => {
    if (e.button !== 0 || pointers.size >= 2) return;
    screen.setPointerCapture(e.pointerId);
    pointers.set(e.pointerId, e);
  };
  screen.onlostpointercapture = (e) => pointers.delete(e.pointerId);
  screen.onpointermove = (e) => {
    const prev = pointers.get(e.pointerId);
    if (!prev) return;
    const dx = e.clientX - prev.clientX, dy = e.clientY - prev.clientY;
    pointers.set(e.pointerId, e);
    if (pointers.size === 1) return change(1, 0, 0, dx, dy);
    const other = [...pointers.values()].find((p) => p.pointerId !== e.pointerId);
    const distance = (p) => Math.hypot(p.clientX - other.clientX, p.clientY - other.clientY);
    const r = screen.getBoundingClientRect();
    const cx = (prev.clientX + other.clientX - r.width) / 2 - r.left;
    const cy = (prev.clientY + other.clientY - r.height) / 2 - r.top;
    change(distance(e) / Math.max(1, distance(prev)), cx, cy, dx / 2, dy / 2);
  };

  painters.set(screen, paint);
  resize.observe(screen);
  signal.addEventListener("abort", () => cancelAnimationFrame(frame));
  if (image) image.onload = paint;
  else {
    const canvas = $("canvas", screen);
    unpack("paris").then((data) => {
      if (signal.aborted) return;
      drawMap = parisRenderer(canvas, data);
      paint();
    }).catch(() => {
      if (signal.aborted) return;
      image = new Image();
      image.className = "backup";
      image.alt = "Paris";
      image.onload = paint;
      canvas.replaceWith(image);
      image.src = media + "paris13.webp";
    });
  }
}

function rasterRenderer(canvas, k, data) {
  const sea = k === "elevation",
    grid = sea ? new Int16Array(data) : new Uint8Array(data);
  const ctx = canvas.getContext("2d");
  canvas.width = sea ? 675 : 150;
  canvas.height = sea ? 337 : 133;
  const pixels = ctx.createImageData(canvas.width, canvas.height),
    n = pixels.data.length / 4;
  const ramp = sea
    ? [
        [128, 207, 219],
        [60, 146, 180],
        [30, 82, 129],
        [12, 39, 68],
      ]
    : [
        [58, 97, 157],
        [107, 190, 195],
        [245, 230, 174],
        [238, 143, 78],
        [163, 49, 56],
      ];
  let hour = 0, updateReading;
  if (!sea) {
    const reading = $(".reading", canvas.parentElement);
    const caption = $(".meta > span", canvas.closest(".pane"));
    let cell;
    updateReading = () => {
      const time = new Date(Date.UTC(2026, 4, 27, 12 + hour));
      caption.textContent = "Air temperature · " + time.getUTCDate() + " May " + String(time.getUTCHours()).padStart(2, "0") + ":00 UTC";
      if (!reading.hidden) reading.textContent = grid[hour * n + cell] / 4 + " °C";
    };
    canvas.onpointermove = canvas.onpointerdown = (e) => {
      const r = canvas.getBoundingClientRect();
      const scale = Math.min(r.width / canvas.width, r.height / canvas.height);
      const x = Math.floor((e.clientX - r.left - r.width / 2) / scale + canvas.width / 2);
      const y = Math.floor((e.clientY - r.top - r.height / 2) / scale + canvas.height / 2);
      reading.hidden = x < 0 || x >= canvas.width || y < 0 || y >= canvas.height;
      if (reading.hidden) return;
      cell = y * canvas.width + x;
      reading.textContent = grid[hour * n + cell] / 4 + " °C";
      reading.style.left = Math.min(r.width - 86, e.clientX - r.left + 10) + "px";
      reading.style.top = Math.max(6, e.clientY - r.top - 34) + "px";
    };
    canvas.onpointerleave = (e) => {
      if (e.pointerType === "mouse") reading.hidden = true;
    };
  }
  return (value) => {
    if (!sea) {
      hour = value;
      updateReading();
    }
    for (let i = 0; i < n; i++) {
      const v = grid[i + (sea ? 0 : n * value)];
      const a = Math.max(0, Math.min(0.99999, sea ? -v / 8000 : (v - 60) / 72)) * (ramp.length - 1);
      const b = Math.floor(a);
      for (let j = 0; j < 3; j++)
        pixels.data[4 * i + j] =
          sea && v >= -value
            ? (v > 0 ? 99 + Math.min(95, v / 35) : 39) + [0, 10, 9][j]
            : ramp[b][j] + (a - b) * (ramp[b + 1][j] - ramp[b][j]);
      pixels.data[4 * i + 3] = 255;
    }
    ctx.putImageData(pixels, 0, 0);
  };
}

function initPreviews(signal) {
  const painters = new Map();
  const resize = new ResizeObserver((entries) => {
    for (const entry of entries) if (entry.contentRect.width) painters.get(entry.target)?.();
  });
  signal.addEventListener("abort", () => resize.disconnect());
  for (const card of $$("#built .compare, #built .forecast")) bindPreviewScroll(card, signal);
  for (const pane of $$(".window .pane")) {
    const k = pane.dataset.sample;
    if (k === "paris" || k === "photo") {
      initZoom(pane, signal, resize, painters);
      continue;
    }
    bindPreviewScroll(pane, signal);
    if ($(".filter", pane)) {
      attachRecords(pane, k);
      continue;
    }
    const input = $("input", pane);
    if (!input) continue;
    let draw;
    const canvas = $("canvas", pane);
    const paint = (dx, dy) => {
      const value = +input.value;
      $("output", pane).textContent = controls[k][5](value);
      input.setAttribute("aria-valuetext", controls[k][5](value));
      if (!canvas || canvas.clientWidth) draw?.(value, dx, dy);
    };
    input.oninput = () => paint();
    if (k === "pdf") {
      const img = $("img", pane);
      draw = (n) => {
        img.src = "media/samples/rapid-" + n + ".jpg";
        img.alt = "RapidAI4EO documentation, page " + n;
        img.parentElement.scrollTop = 0;
      };
      for (let i = 2; i <= 7; i++) new Image().src = "media/samples/rapid-" + i + ".jpg";
    } else {
      const fallback = () => {
        if (signal.aborted) return;
        // The archived renderings have discrete steps and a different HRRR run.
        const [label, prefix, min, max, initial, format] = {
          mesh: ["Smithsonian · Rotate", "angle", 0, 35, 6, (i) => i * 10 + "°"],
          elevation: ["GEBCO · Ocean depth", "depth", 0, 2, 1, (i) => controls.elevation[5](i * 2000)],
          weather: ["Air temperature · 23 Oct 2026, 18 UTC", "hrrr", 0, 8, 1, (i) => "+" + i * 6 + " h"],
        }[k];
        $(".meta > span", pane).textContent = label;
        $(".heat", pane)?.remove();
        const img = new Image();
        img.alt = label;
        img.className = "backup";
        canvas.replaceWith(img);
        Object.assign(input, { min, max, step: 1, value: initial });
        input.oninput = () => {
          img.src = media + prefix + input.value + ".webp";
          const caption = format(+input.value);
          $("output", pane).textContent = caption;
          input.setAttribute("aria-valuetext", caption);
        };
        input.dispatchEvent(new Event("input"));
      };
      if (!window.DecompressionStream) {
        fallback();
        continue;
      }
      unpack(k)
        .then((data) => {
          if (signal.aborted) return;
          draw = k === "mesh" ? meshRenderer(canvas, data) : rasterRenderer(canvas, k, data);
          if (!draw) {
            fallback();
            return;
          }
          painters.set(canvas, paint);
          resize.observe(canvas);
          paint();
        })
        .catch(fallback);
      if (k === "mesh") {
        let last;
        canvas.onpointerdown = (e) => {
          canvas.setPointerCapture(e.pointerId);
          last = e;
        };
        canvas.onlostpointercapture = () => (last = null);
        canvas.onpointermove = (e) => {
          if (!last || last.pointerId !== e.pointerId) return;
          const dx = e.clientX - last.clientX,
            dy = e.clientY - last.clientY;
          input.value = (+input.value + dx + 360) % 360;
          last = e;
          updateTrack(pane, input);
          paint(dx, dy);
        };
      }
    }
  }
  return (pane) => painters.get($("canvas", pane))?.();
}
