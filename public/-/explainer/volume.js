// The opening chart, from dated public totals. Runs as soon as its HTML is there, before the
// deferred scripts, so it uses nothing from them. It stays for as long as the page does.
function utcDay(d) {
  return Math.floor(new Date(d).getTime() / 86400000);
}

function mountVolume() {
  const $ = (s) => document.querySelector(s);
  const { plot, vol, count, pick, shortDay } = VolumeInk;
  const chart = $("#volume-chart"),
    stats = $(".volume-stats"),
    details = $("#volume-details"),
    bars = $(".volume-bars"),
    axis = $(".volume-axis"),
    day = $(".volume-day");
  const style = VolumeInk.screens.indexOf("Bayer");
  const greeting = $(".volume-new-year");
  let greetingTimer;
  let summary,
    days,
    selected = -1,
    paint,
    described = false;
  const last = () => days.length - 1;
  function detail(open) {
    details.hidden = !open;
    stats.setAttribute("aria-expanded", String(open));
  }
  function read(i) {
    const k = i < 0 ? last() : i;
    const label = days[k];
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
    if (selected < 0) return;
    const room = axis.clientWidth - day.offsetWidth;
    const left = ((selected + 0.5) / days.length) * axis.clientWidth - day.offsetWidth / 2;
    day.style.left = VolumeInk.clamp(left, 0, Math.max(0, room)) + "px";
  }
  // Only a completed January 1 gets a marker. Follow it as the window rolls.
  function placeNewYear() {
    const i = days.indexOf("1 Jan");
    clearTimeout(greetingTimer);
    // A saved chart can outlive its 28-day window.
    const now = Date.now();
    const age = utcDay(now) - (utcDay(summary.start) + i);
    greeting.hidden = i < 0 || age < 1 || age > days.length;
    if (greeting.hidden) return;
    greetingTimer = setTimeout(placeNewYear, (utcDay(now) + 1) * 86400000 - now);
    const values = summary.dailyBytes;
    const center = ((i + 0.5) / days.length) * chart.width;
    const height = Math.round((chart.height * values[i]) / Math.max(1, ...values));
    greeting.style.setProperty("--center", Math.floor(center) + "px");
    greeting.style.setProperty("--top", chart.height - height + "px");
  }
  function select(i) {
    if (!summary || selected === i) return;
    selected = i;
    read(i);
    paint?.(style, i);
  }
  // The chart is drawn once, finished. The first time, CSS slides it up from its axis: the browser
  // can do that on its own thread, so it stays smooth while the rest of the page is being built.
  function rise() {
    if (Visits.has("overview")) return;
    Visits.add("overview");
    bars.classList.add("rising");
    chart.addEventListener("animationend", () => bars.classList.remove("rising"), { once: true });
  }
  function size() {
    if (!chart.clientWidth || !chart.clientHeight) return;
    if (paint && chart.width === chart.clientWidth && chart.height === chart.clientHeight) return;
    if (!paint) rise();
    draw();
  }
  function draw() {
    paint = plot(chart, summary.dailyBytes, false);
    paint(style, selected);
    placeDay();
    placeNewYear();
  }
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
  document.addEventListener("pointerdown", (e) => {
    if (e.target !== chart) select(-1);
    if (!stats.contains(e.target)) detail(false);
  });
  function update(z, state) {
    const previous = summary;
    summary = z;
    chart.setAttribute("aria-valuemax", z.dailyBytes.length);
    days = z.dailyBytes.map((_, i) => shortDay(Date.parse(z.start) + 86400000 * i));
    const range = [days[0], days[last()] + " " + z.end.slice(0, 4)];
    document.querySelectorAll(".volume-range span").forEach((el, i) => (el.textContent = range[i]));
    $(".volume-span").textContent = "over the last " + days.length + " days";
    // The axis is hidden from screen readers, so the chart's name carries the range.
    chart.setAttribute("aria-label", "Daily data served and requests in UTC, " + range[0] + " – " + range[1]);
    // Only seen on hover, so the first picture does not wait for it.
    if (previous) describe(state);
    else setTimeout(() => described || describe(utcDay(z.checked) === utcDay(Date.now()) ? "ready" : "cached"));
    read(selected);
    // Redrawn in place. If the chart is still sliding in, it carries on.
    if (paint && previous.checked !== z.checked) draw();
  }
  function describe(state) {
    const z = summary;
    described = true;
    const checked = new Date(z.checked).toLocaleDateString("en-GB", { timeZone: "UTC", dateStyle: "medium" });
    details.textContent =
      z.products + " public products · UTC days\n" +
      (state === "ready" ? "Updated " : "As of ") + checked + (state === "updating" ? " · Updating…" : "");
  }
  // The saved figure first. load.js then reports a newer one, or that this is the latest it has.
  const { platform } = window.EXPLAINER_DATA;
  update(platform);
  window.addEventListener("platformusage", ({ detail }) => update(detail.platform, detail.state));
  size();
  new ResizeObserver(size).observe(chart);
}
// The page around the slides has no opening of its own.
if (!document.body.classList.contains("presenting")) mountVolume();
