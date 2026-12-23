// Render the opening chart from dated public totals.
function volumeHero(o, next) {
  return `<section class="scene volume" id="overview">
 <div class="volume-layout">
  <div class="volume-copy">
   <h1>${o.title.split(" ").join(" <br>")} <br>${o.titleEnd}</h1>
   <div class="volume-numbers">
    <button class="volume-stats" type="button" aria-controls="volume-details" aria-expanded="false">
     <span><strong id="volume-bytes">—</strong>Data served</span>
     <span><strong id="volume-requests">—</strong>Requests</span>
    </button>
    <p class="volume-span"></p>
    <div id="volume-details" hidden></div>
   </div>
  </div>
  <div class="volume-plot">
   <canvas id="volume-chart" role="slider" aria-label="Daily data served and requests in UTC" tabindex="0"
     aria-valuemin="1" aria-valuemax="28" aria-valuenow="28"></canvas>
   <div class="volume-axis" aria-hidden="true">
    <div class="volume-range"><span></span><span></span></div>
    <span class="volume-day"></span>
   </div>
  </div>
 </div>
 <a class="advance" href="#gain">${icon("down")} ${next.title}</a>
 </section>`;
}

function mountVolume(signal) {
  const { plot, vol, count, pick, shortDay } = VolumeInk;
  const chart = $("#volume-chart"),
    stats = $(".volume-stats"),
    details = $("#volume-details"),
    axis = $(".volume-axis"),
    day = $(".volume-day");
  const style = VolumeInk.screens.indexOf("Bayer");
  let summary,
    days,
    partial, // the last day was still running when the figure was made
    selected = -1,
    paint,
    frame,
    start = 0;
  const last = () => days.length - 1;
  function detail(open) {
    details.hidden = !open;
    stats.setAttribute("aria-expanded", String(open));
  }
  function read(i) {
    const k = i < 0 ? last() : i;
    const label = days[k] + (partial && k === last() ? " so far" : "");
    axis.classList.toggle("picked", i >= 0);
    // One day's numbers are on show, so the period no longer describes them.
    $(".volume-span").style.visibility = i >= 0 ? "hidden" : "";
    day.textContent = i < 0 ? "" : label;
    placeDay();
    $("#volume-bytes").textContent = vol(i < 0 ? summary.bytes : summary.dailyBytes[i]);
    $("#volume-requests").textContent = count(i < 0 ? summary.requests : summary.dailyRequests[i]);
    chart.setAttribute("aria-valuenow", k + 1);
    chart.setAttribute(
      "aria-valuetext",
      label + ", " + vol(summary.dailyBytes[k]) + " served, " + count(summary.dailyRequests[k]) + " requests",
    );
  }
  // Under the middle of its bar, without leaving the chart.
  function placeDay() {
    const room = axis.clientWidth - day.offsetWidth;
    const left = ((selected + 0.5) / days.length) * axis.clientWidth - day.offsetWidth / 2;
    day.style.left = VolumeInk.clamp(left, 0, Math.max(0, room)) + "px";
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
    if (initial && !reduce.matches && !Visits.has("overview") && selected === -1) {
      Visits.add("overview");
      start = performance.now();
      animate(start);
    } else paint(style, selected);
    placeDay();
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
    select(pick((e.clientX - r.left) / r.width, days.length));
  };
  chart.onpointerleave = (e) => {
    if (e.pointerType === "mouse") select(-1);
  };
  chart.onblur = () => select(-1);
  chart.onfocus = () => {
    if (chart.matches(":focus-visible") && selected < 0) select(last());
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
    select(e.key === "Home" ? 0 : e.key === "End" ? last() : VolumeInk.clamp(selected + step, 0, last()));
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
    // Collected just after midnight UTC, the new day has nothing to draw yet. Totals are unaffected.
    partial = !!z.dailyBytes.at(-1);
    if (!partial)
      z = {
        ...z,
        end: new Date(Date.parse(z.start) + 86400000 * (z.dailyBytes.length - 2)).toISOString().slice(0, 10),
        dailyBytes: z.dailyBytes.slice(0, -1),
        dailyRequests: z.dailyRequests.slice(0, -1),
      };
    summary = z;
    chart.setAttribute("aria-valuemax", z.dailyBytes.length);
    days = z.dailyBytes.map((_, i) => shortDay(Date.parse(z.start) + 86400000 * i));
    const range = [days[0], days[last()] + " " + z.end.slice(0, 4)];
    $$(".volume-range span").forEach((el, i) => (el.textContent = range[i]));
    $(".volume-span").textContent = "over the last " + days.length + " days";
    // The axis is hidden from screen readers, so the chart's name carries the range.
    chart.setAttribute("aria-label", "Daily data served and requests in UTC, " + range[0] + " – " + range[1]);
    details.textContent =
      z.products + " public products · UTC days\n" + (partial ? "Final day partial · " : "") +
      (state === "ready" ? "Updated " : "As of ") + paris(z.checked) + (state === "updating" ? " · Updating…" : "");
    read(selected);
    if (!previous) size();
    else if (previous.checked !== z.checked) {
      cancelAnimationFrame(frame);
      paint = null;
      size();
    }
  }
  // The saved figure first. load.js then reports a newer one, or that this is the latest it has.
  const { platform } = live;
  update(platform, paris(platform.checked) === paris(Date.now()) ? "ready" : "cached");
  window.addEventListener("platformusage", ({ detail }) => update(detail.platform, detail.state), { signal });
}
