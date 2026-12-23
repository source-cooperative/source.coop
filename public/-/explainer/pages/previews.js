// Real extracts of public files, and the viewers that draw them.
// samples.js (text, tables and observations) loads after the first paint. The four big ones are gzipped .bin files, each
// loaded when its format opens. Until then, and if it never arrives, a still of the same view stays in place.
const sampleDir = "media/samples/";
const tableSpecs = {
  fields: ["Field boundaries", ["Field ID", "Area m²", "Perimeter m", "Score"]],
  scenes: ["Maxar imagery", ["Platform", "Collection", "Date", "GSD m", "Cloud %"]],
  ports: ["Inland ports", ["Port ID", "ISO3", "Longitude", "Latitude"]],
  lakes: ["data_12_lakes.csv", ["Lake", "Depth", "Longitude", "Latitude"]],
};
// Name, min, max, first value, step, readout, and the word after ↔. The stills show the first value.
const controls = {
  mesh: ["Rotate the scan", 0, 360, 35, 1, (n) => n + "°", "rotation"],
  elevation: ["Highlight water deeper than", 0, 6000, 2000, 100, (n) => "> " + n.toLocaleString("en-US") + " m", "depth"],
  weather: ["Forecast lead time", 0, 48, 6, 1, (n) => "+" + n + " h", "time"],
};
const PDF_PAGES = 7;
const sampleCaptions = {
  mesh: "Smithsonian",
  paris: "Paris",
  elevation: "GEBCO · Ocean depth",
  weather: "Air temperature · 27 May 18:00 UTC",
  ocean: "Sea surface temperature · 1 Jan 2012",
  photo: "Matopiba · 2018",
  pdf: "RapidAI4EO",
  md: "README · Text excerpt",
  txt: "Plain text",
  stac: "Planet · Disaster releases",
  catalog: "Catalog · 45 records",
};
// Pixel sizes of the stills.
const stills = { mesh: [720, 720], paris: [1536, 1024], elevation: [675, 337], weather: [150, 133] };
const stillURL = (k) => sampleDir + k + ".webp";
const oceanColors = ["#558bff", "#49dbe9", "#fff4a8", "#ff974d", "#ff4949"];

function previewBody(k) {
  const filter = `<input class="filter" type="search" placeholder="Filter rows" aria-label="Filter ${esc(tableSpecs[k]?.[0] || sampleCaptions[k])}">`;
  const name = esc(tableSpecs[k]?.[0] || sampleCaptions[k]);
  if (tableSpecs[k])
    return `<div class="table-tools">${filter}<span></span></div>
    <div class="scrollable" tabindex="0" role="region" aria-label="${name}"><table><thead><tr>${tableSpecs[k][1].map((h, i) => `<th><button data-sort="${i}">${h}</button></th>`).join("")}</tr></thead><tbody></tbody></table></div>`;
  if (k === "stac" || k === "catalog")
    return `<div class="table-tools">${filter}<span></span></div><div class="scrollable records" tabindex="0" role="region" aria-label="${name}"></div>`;
  if (k === "md" || k === "txt")
    return `<div class="scrollable document ${k}" tabindex="0" role="region" aria-label="${name}"></div>`;
  if (k === "pdf")
    return `<div class="scrollable paper" tabindex="0" role="region" aria-label="${name}">${Array.from({ length: PDF_PAGES }, (_, i) =>
      `<img ${i ? "data-src" : 'loading="lazy" src'}="${sampleDir}rapid-${i + 1}.webp" width="778" height="1100" alt="RapidAI4EO documentation, page ${i + 1}">`).join("")}</div>`;
  if (k === "photo")
    return `<img src="${sampleDir}matopiba.jpg" loading="lazy" width="800" height="450" alt="Satellite image of Matopiba in 2018" class="photo" draggable="false">`;
  if (k === "ocean")
    return `<div class="ocean-map">
      <img src="${stillURL("elevation")}" loading="lazy" width="675" height="337" alt="" draggable="false">
      <svg viewBox="0 0 675 337" role="img" aria-label="NOAA sea surface temperature observations around the world on 1 January 2012"></svg>
    </div>
    <span class="heat" hidden>0°C <i style="background:linear-gradient(90deg,${oceanColors.join(",")})"></i> 32°C</span>
    <span class="reading" hidden></span>`;
  // The first format is on screen at once. The others are hidden, so their stills wait.
  const [w, h] = stills[k];
  return `<img class="still" src="${stillURL(k)}" ${k === "mesh" ? "" : 'loading="lazy" '}width="${w}" height="${h}" alt="${name}" draggable="false"><canvas aria-hidden="true" hidden></canvas>${k === "weather" ? '<span class="heat">15°C <i></i> 33°C</span><span class="reading" hidden></span>' : ""}`;
}
function previewFooter(k) {
  if (k === "paris" || k === "photo" || k === "ocean")
    return `<span>${sampleCaptions[k]}</span>
      <span class="zoom-hint">Scroll to zoom · Drag to pan</span>
      <div class="zoom-tools" role="group" aria-label="Zoom">
        <button aria-label="Zoom out">−</button>
        <button title="Reset view" aria-label="Reset view"></button>
        <button aria-label="Zoom in">+</button>
      </div>`;
  const c = controls[k];
  const moves = c ? c[6] : k === "pdf" ? "pages" : tableSpecs[k] ? "rows" : "";
  return `<span>${tableSpecs[k]?.[0] || sampleCaptions[k]}</span>${moves ? `<span class="scroll-hint"><i aria-hidden="true">↔</i> ${moves}</span>` : ""}${c || k === "pdf" ? `<output>${c ? c[5](c[3]) : "1 / " + PDF_PAGES}</output>` : ""}`;
}

// Loading ------------------------------------------------------------------------------------------
// One request per file. A failed one is forgotten, so opening the format again retries it.
const requests = new Map();
function once(k, start) {
  if (!requests.has(k)) {
    const request = start();
    requests.set(k, request);
    request.catch(() => requests.delete(k));
  }
  return requests.get(k);
}
const loadTables = () =>
  once("tables", () => new Promise((done, fail) => {
    const script = document.createElement("script");
    script.src = sampleDir + "samples.js";
    script.onload = () => done(window.samples);
    script.onerror = () => {
      script.remove();
      fail(Error("samples.js did not load"));
    };
    document.head.append(script);
  }));
const unpack = (k) =>
  once(k, async () => {
    const res = await fetch(sampleDir + k + ".bin");
    if (!res.ok) throw Error(k + ": " + res.status);
    return new Response(res.body.pipeThrough(new DecompressionStream("gzip"))).arrayBuffer();
  });

// Wheel, drag, hover and keys ------------------------------------------------------------------------
// ↔ moves through time, depth, rotation or rows. ↕ belongs to the page, except over a map that can still zoom.
const PAUSE = 200; // ms without a wheel event: the next one starts a new gesture
const wheel = { last: -PAUSE, fresh: true, screen: null };
// Remember where each gesture began, so a page scroll that passes over a map is not caught by it.
function watchWheel(signal) {
  window.addEventListener("wheel", (e) => {
    wheel.fresh = e.timeStamp - wheel.last > PAUSE;
    wheel.last = e.timeStamp;
    if (wheel.fresh) {
      wheel.screen = e.target.closest?.(".screen") || null;
      wheel.sideways = wheel.released = false;
    }
  }, { capture: true, passive: true, signal });
}
const wheelUnit = (e, screen) => (e.deltaMode === 1 ? 16 : e.deltaMode === 2 ? screen.clientHeight : 1);
// Calls move(px) for a horizontal gesture. Trackpad fingers moving right go forward.
function bindSideways(screen, signal, move) {
  screen.addEventListener("wheel", (e) => {
    if (wheel.screen !== screen || e.ctrlKey || e.metaKey) return;
    const sideways = Math.abs(e.deltaX) > Math.abs(e.deltaY);
    if (!sideways) {
      // The small vertical drift of a horizontal swipe should not move the page.
      if (wheel.sideways && Math.abs(e.deltaY) <= 4) e.preventDefault();
      return;
    }
    wheel.sideways = true;
    e.preventDefault();
    move(-e.deltaX * wheelUnit(e, screen));
  }, { passive: false, signal });
}
// Calls move(dx, dy, pressed) as a mouse moves over the screen or anything drags it.
// touch-action: pan-y (use.css) leaves vertical swipes to the page.
function bindPointer(screen, signal, move) {
  let last, start, dragging = false;
  const end = () => void (last = start = null);
  const on = (type, fn) => screen.addEventListener(type, fn, { signal });
  on("pointerdown", (e) => {
    if (e.button || !e.isPrimary || e.target.matches("input")) return;
    last = start = e;
    dragging = false;
  });
  on("pointermove", (e) => {
    if (!e.isPrimary) return;
    const from = last;
    last = e;
    if (!from) return;
    // A press becomes a drag after 4px, so buttons and links inside still click.
    const dx = start && Math.abs(e.clientX - start.clientX), dy = start && Math.abs(e.clientY - start.clientY);
    if (start && !dragging && Math.hypot(dx, dy) > 4) {
      if (e.pointerType === "touch" && dy > dx) return end(); // a vertical swipe is the page's
      dragging = true;
      screen.setPointerCapture(e.pointerId);
    }
    if (!start || dragging) move(e.clientX - from.clientX, e.clientY - from.clientY, dragging);
  });
  for (const type of ["pointerup", "pointercancel", "pointerleave"]) on(type, end);
  on("click", (e) => {
    if (!dragging) return;
    dragging = false;
    e.preventDefault();
    e.stopPropagation();
  });
  screen.addEventListener("dragstart", (e) => e.preventDefault(), { signal });
  // In slides the arrow keys turn the page. A click must not move them into the viewer.
  if (slides) on("mousedown", (e) => {
    if (!e.target.matches("input")) e.preventDefault();
  });
}
// step(-1 | 1), or step(-Infinity | Infinity) for Home and End.
function bindKeys(el, signal, step) {
  el.addEventListener("keydown", (e) => {
    const by = { ArrowLeft: -1, ArrowRight: 1, Home: -Infinity, End: Infinity }[e.key];
    if (!by || e.target !== el || e.ctrlKey || e.metaKey || e.altKey) return;
    e.preventDefault();
    e.stopPropagation();
    step(by);
  }, { signal });
}

// Tables, records, text and PDF --------------------------------------------------------------------
function stepRow(list, table, ticks) {
  const rows = table.rows;
  if (!rows.length) return;
  const old = $("tr.active", table);
  const height = rows[0].getBoundingClientRect().height;
  const middle = (list.clientHeight - height * 2) / 2;
  const index = old?.sectionRowIndex ?? (list.scrollTop ? Math.round((list.scrollTop + middle) / height) : 0);
  const row = rows[Math.max(0, Math.min(rows.length - 1, index + ticks))];
  old?.classList.remove("active");
  row.classList.add("active");
  list.scrollTop = row.sectionRowIndex * height - middle;
}
function initList(pane, signal) {
  const screen = $(".screen", pane), list = $(".scrollable", pane), table = $("tbody", pane);
  const k = pane.dataset.sample, paper = k === "pdf";
  let remainder = 0;
  bindSideways(screen, signal, (px) => {
    if (!table) return void (list.scrollTop += px * (paper ? 2.5 : 1));
    if (wheel.fresh || px * remainder < 0) remainder = 0;
    remainder += px / 16;
    const ticks = Math.trunc(remainder);
    remainder -= ticks;
    if (ticks) stepRow(list, table, ticks);
  });
  bindPointer(screen, signal, (dx, dy, pressed) => {
    if (!pressed) return;
    $("tr.active", list)?.classList.remove("active");
    list.scrollTop += dx * (paper ? 4 : 2) - dy;
  });
  bindKeys(list, signal, (by) => {
    if (table) return stepRow(list, table, by);
    if (!isFinite(by)) return void (list.scrollTop = by < 0 ? 0 : list.scrollHeight);
    const page = list.scrollHeight / PDF_PAGES;
    list.scrollTop = paper ? (Math.round(list.scrollTop / page) + by) * page : list.scrollTop + by * 60;
  });
  if (paper) {
    const output = $("output", pane);
    list.addEventListener("scroll", () => {
      const middle = list.scrollTop + list.clientHeight / 2;
      output.textContent = Math.min(PDF_PAGES, 1 + Math.floor((middle / list.scrollHeight) * PDF_PAGES)) + " / " + PDF_PAGES;
    }, { signal, passive: true });
    return () => $$("[data-src]", list).forEach((img) => {
      img.src = img.dataset.src;
      img.removeAttribute("data-src");
    });
  }
  let filled = false;
  return () => loadTables().then((samples) => {
    if (filled || signal.aborted) return;
    filled = true;
    if (k === "md" || k === "txt") list.innerHTML = documentText(k, samples);
    else attachRecords(pane, k, samples[k].slice());
  }).catch(() => {
    // The file itself is still one click away.
    if (!filled && !signal.aborted && !$(".missing", list))
      list.insertAdjacentHTML("beforeend", `<p class="missing">${ext(CONTENT.overview.people.view, $(".titlebar", pane).href)}</p>`);
  });
}
function documentText(k, samples) {
  if (k === "txt") return esc(samples.txt);
  const text = samples.md
    .slice(samples.md.indexOf("# Fields"), samples.md.indexOf("## "))
    .replace(/<!--.*?-->/g, "")
    .replace(/\[(.*?)\]\(.*?\)/g, "$1")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
  return esc(text)
    .replace(/^# (.*)/, "<h3>$1</h3>")
    .replace(/\*\*(.+?)\*\*/g, "<strong>$1</strong>")
    .replace(/\x60(.*?)\x60/g, "<code>$1</code>");
}
function attachRecords(pane, k, rows) {
  const input = $(".filter", pane),
    count = $(".table-tools span", pane),
    list = $(".scrollable", pane);
  const isTable = !!tableSpecs[k];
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
            : `<details><summary>${esc(r.id || r.title)}</summary><pre>${esc(JSON.stringify(r, null, 2))}</pre></details>`,
        )
        .join("");
    list.scrollTop = 0;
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

// Renderers ------------------------------------------------------------------------------------------
// Geometry is already clipped and grids are downsampled during extraction.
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
  function draw(angle) {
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
  }
  draw.tilt = (dy) => (tilt = Math.max(-1.5, Math.min(1.5, tilt + dy * 0.009)));
  return draw;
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

// Maps and photos -----------------------------------------------------------------------------------
function initOcean(screen, signal) {
  const points = $("svg", screen), reading = $(".reading", screen);
  // Give a fingertip a wider target without covering neighboring measurements.
  function nearest(e) {
    const matrix = points.getScreenCTM();
    let best = 16, match;
    for (const point of points.children) {
      const { x, y } = new DOMPoint(point.cx.baseVal.value, point.cy.baseVal.value).matrixTransform(matrix);
      const distance = Math.hypot(x - e.clientX, y - e.clientY);
      if (distance < best) {
        best = distance;
        match = point;
      }
    }
    return match;
  }
  function inspect(e) {
    if (e.type === "pointerover" && e.pointerType !== "mouse") return;
    const point = e.pointerType === "touch" ? nearest(e) : e.target;
    const temperature = point?.dataset.temp;
    reading.hidden = !temperature;
    if (!temperature) return;
    const r = screen.getBoundingClientRect();
    reading.textContent = temperature + " °C";
    reading.style.left = Math.min(r.width - reading.offsetWidth - 6, e.clientX - r.left + 10) + "px";
    reading.style.top = Math.max(6, e.clientY - r.top - 36) + "px";
  }
  screen.addEventListener("pointerover", inspect, { signal });
  screen.addEventListener("pointerdown", inspect, { signal });
  screen.addEventListener("pointerleave", (e) => {
    if (e.pointerType === "mouse") reading.hidden = true;
  }, { signal });
  return () => loadTables().then(({ ocean }) => {
    if (signal.aborted || points.childElementCount) return;
    // GEBCO is a global lon/lat grid. Show only measured points, all from the same UTC instant.
    points.innerHTML = ocean.map(([, lon, lat, temp]) => {
      const x = (lon + 180) * 675 / 360, y = (90 - lat) * 337 / 180;
      const t = Math.max(0, Math.min(32, temp)) / 8, i = Math.min(3, Math.floor(t));
      const color = `color-mix(in srgb, ${oceanColors[i]}, ${oceanColors[i + 1]} ${(t - i) * 100}%)`;
      return `<circle cx="${x}" cy="${y}" fill="${color}" data-temp="${temp.toFixed(1)}"/>`;
    }).join("");
    $(".heat", screen).hidden = false;
    $(".missing", screen)?.remove();
  }).catch(() => {
    if (!signal.aborted && !$(".missing", screen))
      screen.insertAdjacentHTML("beforeend", '<span class="missing">Temperature readings unavailable</span>');
  });
}

// Keep the point under the cursor (or between two fingertips) still while zooming.
// The map fills the window. The photo starts with its entire extent visible.
function initZoom(pane, signal, resize, painters) {
  const screen = $(".screen", pane);
  const [out, reset, into] = $$(".zoom-tools button", pane);
  const map = pane.dataset.sample === "paris";
  const initial = map ? 1.45 : 1, most = 4;
  let zoom = initial, x = 0, y = 0, frame;
  const image = $("img", screen);
  const ocean = $(".ocean-map", screen);
  let drawMap;
  const clamp = (v, limit) => Math.max(-limit, Math.min(limit, v));

  function paint() {
    frame = null;
    const w = screen.clientWidth, h = screen.clientHeight;
    if (!w || !h) return;
    const label = Math.round(zoom * 100) + "%";
    reset.textContent = label;
    reset.setAttribute("aria-label", "Reset view, currently " + label);
    out.disabled = zoom === 1;
    into.disabled = zoom === most;
    const sw = ocean ? 675 : image.width, sh = ocean ? 337 : image.height;
    const scale = (map ? Math.max : Math.min)(w / sw, h / sh) * zoom;
    x = clamp(x, Math.max(0, (sw * scale - w) / 2));
    y = clamp(y, Math.max(0, (sh * scale - h) / 2));
    if (drawMap) drawMap(w, h, scale, x, y);
    else (ocean || image).style.transform = `translate(${x}px,${y}px) scale(${zoom})`;
    if (ocean) {
      // Keep measurements distinct as the map zooms in.
      ocean.style.setProperty("--point-radius", (w < 500 ? 3.5 : 5) / scale + "px");
      $(".reading", screen).hidden = true;
    }
  }
  function change(factor, cx = 0, cy = 0, dx = 0, dy = 0) {
    const next = Math.max(1, Math.min(most, zoom * factor));
    if (next === zoom && !dx && !dy) return;
    x = cx + (x - cx) * next / zoom + dx;
    y = cy + (y - cy) * next / zoom + dy;
    zoom = next;
    if (!frame) frame = requestAnimationFrame(paint);
  }
  const fromCentre = (e) => {
    const r = screen.getBoundingClientRect();
    return [e.clientX - r.left - r.width / 2, e.clientY - r.top - r.height / 2];
  };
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
  bindKeys(screen, signal, (by) => isFinite(by) && change(1, 0, 0, -40 * by));

  bindSideways(screen, signal, (px) => change(1, 0, 0, -px));
  screen.addEventListener("wheel", (e) => {
    const pinch = e.ctrlKey; // how browsers report a trackpad pinch
    if (e.metaKey || (!pinch && (wheel.screen !== screen || Math.abs(e.deltaX) > Math.abs(e.deltaY)))) return;
    if (!pinch) {
      // At a limit the page scrolls again, from the next gesture on.
      if (wheel.fresh) wheel.released = e.deltaY > 0 ? zoom === 1 : zoom === most;
      if (wheel.released || wheel.sideways) return;
    }
    e.preventDefault();
    const amount = e.deltaY * wheelUnit(e, screen) * (pinch ? 0.01 : 0.0025);
    change(Math.exp(-clamp(amount, 0.7)), ...fromCentre(e));
  }, { passive: false, signal });

  const pointers = new Map();
  let tap = null, moved = 0;
  screen.onpointerdown = (e) => {
    if (e.button !== 0 || pointers.size >= 2) return;
    screen.setPointerCapture(e.pointerId);
    pointers.set(e.pointerId, e);
    moved = pointers.size > 1 ? Infinity : 0;
  };
  screen.onlostpointercapture = (e) => pointers.delete(e.pointerId);
  screen.onpointermove = (e) => {
    const prev = pointers.get(e.pointerId);
    if (!prev) return;
    const dx = e.clientX - prev.clientX, dy = e.clientY - prev.clientY;
    moved += Math.abs(dx) + Math.abs(dy);
    pointers.set(e.pointerId, e);
    // The first pixels of a swipe may still turn out to be the page scrolling.
    if (pointers.size === 1) return void (e.pointerType === "touch" && moved < 10 ? 0 : change(1, 0, 0, dx, dy));
    const other = [...pointers.values()].find((p) => p.pointerId !== e.pointerId);
    const distance = (p) => Math.hypot(p.clientX - other.clientX, p.clientY - other.clientY);
    const [ax, ay] = fromCentre(prev), [bx, by] = fromCentre(other);
    change(distance(e) / Math.max(1, distance(prev)), (ax + bx) / 2, (ay + by) / 2, dx / 2, dy / 2);
  };
  // Double tap or double click zooms in, and back out from the closest view.
  screen.onpointerup = (e) => {
    if (moved > 8 || !pointers.has(e.pointerId)) return void (tap = null);
    if (tap && e.timeStamp - tap.timeStamp < 320 && Math.hypot(e.clientX - tap.clientX, e.clientY - tap.clientY) < 30) {
      tap = null;
      if (zoom === most) reset.click();
      else change(2, ...fromCentre(e));
    } else tap = e;
  };
  // Two fingers always belong to the map.
  for (const type of ["touchstart", "touchmove"])
    screen.addEventListener(type, (e) => {
      if (e.touches.length > 1 && e.cancelable) e.preventDefault();
    }, { passive: false, signal });
  if (slides) screen.addEventListener("mousedown", (e) => e.preventDefault(), { signal });

  painters.set(screen, paint);
  resize.observe(screen);
  signal.addEventListener("abort", () => cancelAnimationFrame(frame));
  if (ocean) return initOcean(screen, signal);
  if (!map) return () => {};
  return () => unpack("paris").then((data) => {
    if (signal.aborted || drawMap) return;
    const canvas = $("canvas", screen);
    drawMap = parisRenderer(canvas, data);
    paint();
    canvas.hidden = false;
    image.hidden = true;
  }).catch(() => {}); // the still zooms and pans too
}

// 3D model, ocean depth and forecast ------------------------------------------------------------------
function initValue(pane, signal, resize, painters) {
  const k = pane.dataset.sample;
  const [label, min, max, first, step, format] = controls[k];
  const screen = $(".screen", pane), canvas = $("canvas", pane), output = $("output", pane);
  const turns = k === "mesh", span = max - min;
  let position = first, value = first, draw = null, frame;
  function paint() {
    frame = null;
    if (draw && screen.clientWidth) draw(value);
  }
  const request = () => (frame ||= requestAnimationFrame(paint));
  function move(by) {
    if (!draw) return;
    position = turns ? (((position + by) % span) + span) % span : Math.max(min, Math.min(max, position + by));
    const next = Math.round(position / step) * step;
    if (next === value) return;
    value = next;
    describe();
    request();
  }
  function describe() {
    output.textContent = format(value);
    screen.setAttribute("aria-valuenow", value);
    screen.setAttribute("aria-valuetext", format(value));
  }
  function start(data) {
    draw = turns ? meshRenderer(canvas, data) : rasterRenderer(canvas, k, data);
    if (!draw) return; // no WebGL
    // Only now can the value change. Before that this is a picture.
    for (const [name, v] of Object.entries({ role: "slider", tabindex: 0, "aria-label": label, "aria-valuemin": min, "aria-valuemax": max }))
      screen.setAttribute(name, v);
    pane.classList.add("live");
    describe();
    canvas.hidden = false;
    draw(value);
    $(".still", screen).hidden = true;
    bindSideways(screen, signal, (px) => move((px / 960) * span));
    bindPointer(screen, signal, (dx, dy, pressed) => {
      if (turns && pressed) {
        draw.tilt(dy);
        request();
        move(dx);
      } else move((dx / screen.clientWidth) * span * (turns ? 0.5 : 1));
    });
    bindKeys(screen, signal, (by) => {
      if (isFinite(by)) move(by * step * (turns ? 5 : 1));
      else move((by < 0 ? min : max) - position);
    });
    painters.set(canvas, paint);
    resize.observe(canvas);
  }
  signal.addEventListener("abort", () => cancelAnimationFrame(frame));
  let waiting = turns; // the 1.6 MB model opens the page as a picture and loads on first contact
  return function open() {
    if (!window.DecompressionStream) return;
    if (waiting) {
      waiting = false;
      const area = pane.closest(".scene"), cues = ["pointermove", "pointerdown", "focusin", "keydown"];
      const load = () => {
        for (const cue of cues) area.removeEventListener(cue, load);
        if (!signal.aborted) open();
      };
      for (const cue of cues) area.addEventListener(cue, load, { signal, passive: true });
      return;
    }
    return unpack(k).then((data) => {
      if (!signal.aborted && !draw) start(data);
    }).catch(() => {}); // the still stays
  };
}

// Returns open(pane), called each time a format is chosen.
function initPreviews(signal) {
  const painters = new Map(), openers = new Map();
  const resize = new ResizeObserver((entries) => {
    for (const entry of entries) if (entry.contentRect.width) painters.get(entry.target)?.();
  });
  signal.addEventListener("abort", () => resize.disconnect());
  watchWheel(signal);
  for (const pane of $$(".window .pane")) {
    const k = pane.dataset.sample;
    const init = controls[k] ? initValue : $(".zoom-tools", pane) ? initZoom : initList;
    openers.set(pane, init(pane, signal, resize, painters));
  }
  const open = (pane) => openers.get(pane)?.();
  // Reaching for the list is the cue to fetch what the next hover will show.
  $(".formats").addEventListener("pointerenter", () => {
    loadTables().catch(() => {});
    for (const k in stills) new Image().src = stillURL(k);
    for (const file of ["matopiba.jpg", "rapid-1.webp"]) new Image().src = sampleDir + file;
  }, { signal, once: true });
  // The first format swaps its still for the model once the page itself has settled, or on the first touch.
  const first = $(".window .pane"), start = () => open(first);
  $(".window").addEventListener("pointerenter", start, { signal, once: true });
  $(".window").addEventListener("focusin", start, { signal, once: true });
  const { saveData, effectiveType = "4g" } = navigator.connection || {};
  if (!saveData && effectiveType === "4g") {
    const idle = () => (window.requestIdleCallback || setTimeout)(() => signal.aborted || start());
    whenShown(() => {
      if (document.readyState === "complete") idle();
      else window.addEventListener("load", idle, { signal, once: true });
    });
  }
  return open;
}
