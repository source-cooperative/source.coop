// Render the opening chart from dated public totals.
function volumeHero(o, storage) {
  return `<section class="scene volume" id="overview">
 <div class="volume-layout">
  <div class="volume-copy">
   <h1>${o.title.split(" ").join(" <br>")} <br>${o.titleEnd}</h1>
   <div class="volume-numbers">
    <button class="volume-stats" type="button" aria-controls="volume-details" aria-expanded="false">
     <span><strong id="volume-bytes">—</strong>Data served</span>
     <span><strong id="volume-requests">—</strong>Requests</span>
    </button>
    <div id="volume-period">Last 28 days</div>
    <div id="volume-details" hidden></div>
   </div>
  </div>
  <div class="volume-plot">
   <canvas id="volume-chart" role="slider" aria-label="Daily data served and requests in UTC" tabindex="0"
     aria-valuemin="1" aria-valuemax="28" aria-valuenow="28"></canvas>
   <div class="volume-axis" aria-hidden="true"><span></span><span></span></div>
  </div>
 </div>
 <div class="volume-foot">
  <a class="advance" href="#storage">${icon("down")} ${storage.title}</a>
  <time id="volume-updated"></time>
 </div>
 </section>`;
}

function mountVolume(signal) {
  const { plot, vol, count, pick, shortDay } = VolumeInk;
  const chart = $("#volume-chart"),
    stats = $(".volume-stats"),
    details = $("#volume-details"),
    time = $("#volume-updated");
  const style = VolumeInk.screens.indexOf("Bayer");
  let summary,
    days,
    selected = -1,
    paint,
    frame,
    start = 0;
  function detail(open) {
    details.hidden = !open;
    stats.setAttribute("aria-expanded", String(open));
  }
  function read(i) {
    const k = i < 0 ? 27 : i;
    const label = days[k] + (k === 27 ? " so far" : "");
    $("#volume-period").textContent = i < 0 ? "Last 28 days" : label;
    $("#volume-bytes").textContent = vol(i < 0 ? summary.bytes : summary.dailyBytes[i]);
    $("#volume-requests").textContent = count(i < 0 ? summary.requests : summary.dailyRequests[i]);
    chart.setAttribute("aria-valuenow", k + 1);
    chart.setAttribute(
      "aria-valuetext",
      label + ", " + vol(summary.dailyBytes[k]) + " served, " + count(summary.dailyRequests[k]) + " requests",
    );
  }
  function select(i) {
    if (!summary || selected === i) return;
    cancelAnimationFrame(frame);
    selected = i;
    read(i);
    paint?.(style, i);
  }
  function animate(now) {
    const progress = Math.min(1, (now - start) / 660);
    paint(style, -1, progress);
    if (progress < 1) frame = requestAnimationFrame(animate);
  }
  function size() {
    if (!summary || !chart.clientWidth || !chart.clientHeight || signal.aborted) return;
    const initial = !paint;
    if (paint && chart.width === chart.clientWidth && chart.height === chart.clientHeight) return;
    cancelAnimationFrame(frame);
    paint = plot(chart, summary.dailyBytes, false);
    if (initial && !reduce.matches && selected === -1) {
      start = performance.now();
      animate(start);
    } else paint(style, selected);
  }
  const observer = new ResizeObserver(size);
  observer.observe(chart);
  reduce.addEventListener(
    "change",
    () => {
      cancelAnimationFrame(frame);
      paint?.(style, selected);
    },
    { signal },
  );
  signal.addEventListener(
    "abort",
    () => {
      observer.disconnect();
      cancelAnimationFrame(frame);
    },
    { once: true },
  );
  chart.onpointermove = chart.onpointerdown = (e) => {
    const r = chart.getBoundingClientRect();
    select(pick((e.clientX - r.left) / r.width, 28));
  };
  chart.onpointerleave = (e) => {
    if (e.pointerType === "mouse") select(-1);
  };
  chart.onblur = () => select(-1);
  chart.onfocus = () => {
    if (chart.matches(":focus-visible") && selected < 0) select(27);
  };
  chart.onkeydown = (e) => {
    if (!["ArrowLeft", "ArrowRight", "ArrowUp", "ArrowDown", "Home", "End", "Escape"].includes(e.key)) return;
    e.preventDefault();
    e.stopPropagation();
    if (e.key === "Escape") {
      chart.blur();
      return;
    }
    const step = e.key === "ArrowRight" || e.key === "ArrowUp" ? 1 : -1;
    select(e.key === "Home" ? 0 : e.key === "End" ? 27 : VolumeInk.clamp(selected + step, 0, 27));
  };
  stats.onpointerenter = (e) => {
    if (e.pointerType === "mouse") detail(true);
  };
  stats.onpointerleave = (e) => {
    if (e.pointerType === "mouse") detail(false);
  };
  stats.onfocus = () => {
    if (stats.matches(":focus-visible")) detail(true);
  };
  stats.onblur = () => detail(false);
  stats.onclick = (e) => detail(e.pointerType === "mouse" || details.hidden);
  document.addEventListener(
    "pointerdown",
    (e) => {
      if (e.target !== chart) select(-1);
      if (!stats.contains(e.target)) detail(false);
    },
    { signal },
  );
  function update(z, state) {
    const previous = summary;
    summary = z;
    days = z.dailyBytes.map((_, i) => shortDay(Date.parse(z.start) + 86400000 * i));
    $(".volume-axis span:first-child").textContent = days[0];
    $(".volume-axis span:last-child").textContent = days[27];
    time.dateTime = z.checked;
    time.textContent =
      "Updated " +
      paris(z.checked) +
      (state === "ready" ? "" : state === "updating" ? " · Updating…" : " · Last available");
    details.textContent = days[0] + " – " + days[27] + " UTC · " + z.products + " public products · Final day partial";
    read(selected);
    if (!previous) size();
    else if (previous.checked !== z.checked) {
      paint = null;
      size();
    }
  }
  const { platform } = live;
  update(platform, platform.end === new Date().toISOString().slice(0, 10) ? "ready" : "cached");
}
