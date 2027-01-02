// Chrome can draw a page out of sight before its link is clicked (app.js, writeRules). Nothing may start,
// be counted or call a server until it is shown. Scroll observers, frames and animations wait by themselves.
const whenShown = (run) =>
  document.prerendering ? document.addEventListener("prerenderingchange", () => run(), { once: true }) : run();

// Which sections this browser has already shown, so that each plays its entrance once.
// Slides keep their own list, which starts again with every presentation.
// ?replay forgets everything first: the next look at each section is a first one again.
const Visits = (() => {
  const query = new URLSearchParams(location.search),
    inSlides = query.has("slides"),
    key = inSlides ? "source-explainer-slides" : "source-explainer-seen",
    name = (id) => document.body.dataset.page + "/" + id;
  let list = new Set(),
    store = null;
  // Storage can be blocked in a private window or inside another site. The page then remembers by itself.
  try {
    store = inSlides ? sessionStorage : localStorage;
    // The page around the slides opens first, and starts the presentation.
    if (query.has("replay") || (inSlides && window.name !== "source-stage")) store.removeItem(key);
    list = new Set(JSON.parse(store.getItem(key)) || []);
  } catch {}
  return {
    has: (id) => list.has(name(id)),
    add(id) {
      if (list.has(name(id))) return;
      list.add(name(id));
      whenShown(() => {
        try {
          // Another tab may have added to it since.
          store.setItem(key, JSON.stringify([...new Set([...(JSON.parse(store.getItem(key)) || []), ...list])]));
        } catch {}
      });
    },
  };
})();

// The overview's opening is in its HTML, so it shows before app.js has run. Say early on when it
// should not: around the slides, and on the way to a later section.
{
  const slides = new URLSearchParams(location.search).has("slides"),
    onStage = window.name === "source-stage" && window.self !== window.top;
  document.body?.classList.toggle("slides", slides);
  document.body?.classList.toggle("presenting", slides && !onStage);
  document.body?.classList.toggle("arriving", !(slides && !onStage) && !["", "#overview", "#main"].includes(location.hash));
}

// The header is in the HTML too. A product chosen on an earlier page is named in it before it first
// shows, so nothing moves when context.js has loaded.
function nameChoice() {
  try {
    const chosen =
      window.self === window.top || window.name === "source-stage"
        ? JSON.parse(sessionStorage.getItem("source-explainer-product"))?.product
        : window.frameElement.dataset.product;
    if (chosen && chosen !== "ftw/global-data-2e") document.getElementById("use").firstChild.data = chosen.split("/")[0] + " ";
  } catch {}
}
