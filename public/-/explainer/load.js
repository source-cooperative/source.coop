// Daily usage. The page first draws the saved figure in snapshot.js. After it has loaded, this
// asks the server for a newer one and passes it on as a "platformusage" event on window:
//   detail { platform, state }, state "ready" | "updating" | "cached".
// Without the endpoint (static hosting, file://) the saved figure stays and no event is sent.
const parisDay = new Intl.DateTimeFormat("en-GB", {
  timeZone: "Europe/Paris",
  day: "numeric",
  month: "short",
  year: "numeric",
});
const paris = (d) => parisDay.format(new Date(d));

// 28 consecutive UTC days whose daily counts add up to the totals.
function validUsage(z) {
  const count = (n) => Number.isSafeInteger(n) && n >= 0;
  const adds = (days, total) =>
    Array.isArray(days) && days.length === 28 && days.every(count) && days.reduce((a, b) => a + b, 0) === total;
  const day = /^\d{4}-\d\d-\d\d$/;
  return (
    !!z &&
    day.test(z.start) &&
    day.test(z.end) &&
    Date.parse(z.end) - Date.parse(z.start) === 27 * 86400000 &&
    Number.isFinite(Date.parse(z.checked)) &&
    [z.products, z.requests, z.bytes, z.downloads].every(count) &&
    z.products > 0 &&
    adds(z.dailyBytes, z.bytes) &&
    adds(z.dailyRequests, z.requests)
  );
}

(() => {
  // Only the local server has a daily figure so far. On source.coop this address would render a
  // "not found" page on every visit. See README.md, "Updating the figure every day in production".
  if (!["127.0.0.1", "localhost"].includes(location.hostname)) return;
  const data = window.EXPLAINER_DATA;
  let timer,
    loading = false,
    askedOn;
  // Time left until the Paris date changes, including the 23 and 25 hour days.
  function untilMidnight() {
    const now = Date.now(),
      today = paris(now);
    let lo = now,
      hi = now + 26 * 3600000;
    while (hi - lo > 500) {
      const mid = (lo + hi) / 2;
      if (paris(mid) === today) lo = mid;
      else hi = mid;
    }
    return hi - now + 1000;
  }
  async function check() {
    // In slides, only the page on the stage shows the figure.
    if (loading || document.body.classList.contains("presenting")) return;
    loading = true;
    clearTimeout(timer);
    askedOn = paris(Date.now());
    let wait = untilMidnight();
    try {
      const response = await fetch("/daily-usage.json", { cache: "no-store", signal: AbortSignal.timeout(8000) });
      if (!response.ok) throw Error("No daily figure");
      const answer = await response.json();
      // The local server wraps the figure as { summary, state }. A plain file is the figure itself.
      const { byProduct, ...platform } = answer.summary || answer;
      if (!validUsage(platform)) throw Error("Incomplete daily figure");
      if (Date.parse(platform.checked) >= Date.parse(data.platform.checked)) data.platform = platform;
      const state =
        answer.state === "updating"
          ? "updating"
          : paris(data.platform.checked) === askedOn
            ? "ready"
            : "cached";
      // A full collection takes several minutes. Look again until it is in.
      if (state === "updating") wait = Math.min(wait, 30000);
      else if (state === "cached") wait = Math.min(wait, 3600000);
      dispatchEvent(new CustomEvent("platformusage", { detail: { platform: data.platform, state } }));
    } catch {
      // Keep the figure on screen.
    } finally {
      loading = false;
      timer = setTimeout(check, wait);
    }
  }
  // Timers stop while a laptop sleeps, so compare dates when the page is looked at again.
  const resume = () => {
    if (askedOn && !document.hidden && paris(Date.now()) !== askedOn) check();
  };
  addEventListener("focus", resume);
  addEventListener("pageshow", resume);
  document.addEventListener("visibilitychange", resume);
  if (document.readyState === "complete") check();
  else addEventListener("load", check, { once: true });
})();
