// The page this HTML file registered (pages/<page>.js, or tour.js for the overview).
const page = PAGES[here];
const navLabel = (id) => NAV.find(([p]) => p === id)[1];
// ?slides: one section at a time, without the header and footer. See "Slides" at the end of this file.
const slides = new URLSearchParams(location.search).has("slides");
const reduce = matchMedia("(prefers-reduced-motion: reduce)");
document.body.classList.toggle("slides", slides);
const home = "index.html";
const menu = $("#menu");
function toggleMenu(open) {
  menu.setAttribute("aria-expanded", open);
  $("header").classList.toggle("open", open);
}
menu.onclick = () => toggleMenu(menu.getAttribute("aria-expanded") !== "true");
document.addEventListener("click", (e) => {
  if (!menu.contains(e.target)) toggleMenu(false);
});
// Get the other pages ready, so that a click shows the next one straight away. Starts once this page has
// loaded and the browser is idle, and not at all when the reader asked to save data.
// - Chrome and Edge with a mouse, page opened by itself: they draw the pages in the nav out of sight and swap
//   them in. On a phone they only fetch the HTML, to spare its memory.
// - Everywhere else, and in a frame, where browsers ignore those rules: the files go into the browser's cache,
//   once per tab. That needs the Cache-Control headers in next.config.js.
const canRule = HTMLScriptElement.supports?.("speculationrules") && window.self === window.top;
const canDraw = canRule && matchMedia("(hover: hover)").matches;
let rules;
function writeRules() {
  rules = document.createElement("script");
  rules.type = "speculationrules";
  const nav = [{ where: { selector_matches: "header nav a:not([aria-current])" }, eagerness: "immediate" }];
  const links = 'a[href*=".html"]:not([href*=":"], [href^="/"], [aria-current], [target])';
  const others = [{ where: { selector_matches: links }, eagerness: "moderate" }];
  rules.textContent = JSON.stringify(canDraw ? { prerender: nav, prefetch: others } : { prefetch: [...nav, ...others] });
  document.head.append(rules);
}
async function fetchAhead() {
  try {
    if (sessionStorage.getItem("source-explainer-fetched")) return;
    sessionStorage.setItem("source-explainer-fetched", "1");
  } catch {}
  const have = new Set($$("script[src], link[rel=stylesheet]").map((el) => el.src || el.href));
  const get = (url) => fetch(url, { priority: "low" }).then((r) => r.text());
  for (const [id] of NAV) {
    if (id === here) continue;
    try {
      const html = new DOMParser().parseFromString(await get(id + ".html"), "text/html");
      const files = $$("script[src], link[rel=stylesheet]", html).map(
        (el) => new URL(el.getAttribute("src") || el.getAttribute("href"), location.href).href,
      );
      await Promise.all(files.filter((url) => !have.has(url) && have.add(url)).map(get));
    } catch {
      return; // Offline.
    }
  }
}
if (!slides && location.protocol !== "file:" && !navigator.connection?.saveData)
  whenShown(() => {
    const ready = () => {
      if (canRule) writeRules();
      if (!canDraw) fetchAhead();
    };
    const idle = () => (window.requestIdleCallback || setTimeout)(ready);
    if (document.readyState === "complete") idle();
    else window.addEventListener("load", idle, { once: true });
  });
$("footer").innerHTML = `<div class="foot-inner">
  <div class="foot-bar">
    <div class="foot-source"><a href="${home}" aria-label="Source Cooperative overview"><img alt="Source Cooperative" src="${logo(true, true)}"></a>
      <span>A nonprofit project of ${ext("Radiant Earth", "https://radiant.earth/")}</span>
    </div>
    <div class="foot-links">
      <a href="/">Source Cooperative</a>
      ${ext("Documentation", docs)}
    </div>
  </div>
</div>`;
// The same two next steps close every page.
$("footer").insertAdjacentHTML(
  "beforebegin",
  `<section class="closing" aria-label="Next steps">
  <a class="closing-main" ${here === "publish" ? 'href="https://forms.gle/4weS1hkRjZhQLoPE9" target="_blank" rel="noopener"' : 'href="publish.html"'}><span>${here === "publish" ? "Apply to publish" : "Connect your data"}</span>${icon(here === "publish" ? "up" : "arrow")}</a>
  <a href="${web}products" target="_blank" rel="noopener"><span>Start with featured data</span>${icon("up")}</a>
</section>`,
);
const rail = document.createElement("aside");
rail.className = "rail";
document.body.append(rail);
let active = 0,
  scenes = [],
  reveal,
  stopPage = () => {},
  entrances = new AbortController(),
  stoppedOnHide = false;
// Rail labels by scene id, from the page's content file.
const labels = page.rail;
// In slides, dir is the way we came in: 1 starts at a slide's first step, -1 at its last.
function go(i, instant = false, dir = 1) {
  if (!scenes[i]) return;
  if (slides) {
    scenes[i].classList.add("seen");
    scenes.forEach((s, j) => (s.hidden = j !== i));
    Dither.arm(scenes[i], entrances.signal);
    scrollTo(0, 0);
    history.replaceState(null, "", "#" + scenes[i].id);
    setActive(i);
    page.resetSteps?.(scenes[i], dir);
    fitSlide();
    tellStage();
    // The next slide's pictures are there before it is.
    if (scenes[i + dir] && !saveData) loadPictures(scenes[i + dir]);
  } else {
    stopJump();
    if (instant || reduce.matches) return scenes[i].scrollIntoView({ behavior: "instant" });
    setActive(i);
    jumpTo(scenes[i]);
  }
}
// A quick jump, the same time for any distance: the browser's own smooth scroll is slow on a long page.
// The dot is already on the section we are going to, and scrolling by hand takes over.
const jumpTime = 250;
let jump = 0;
function jumpTo(scene) {
  const from = scrollY,
    began = performance.now(),
    margin = parseFloat(getComputedStyle(scene).scrollMarginTop) + (parseFloat(getComputedStyle(document.documentElement).scrollPaddingTop) || 0);
  const frame = (now) => {
    const t = Math.min(1, Math.max(0, now - began) / jumpTime);
    if (t === 1) {
      scene.scrollIntoView({ behavior: "instant" });
      jump = 0;
      return syncDots();
    }
    // Measured on every frame, as sections can change height on the way.
    const end = document.documentElement.scrollHeight - innerHeight;
    const to = Math.min(end, scrollY + scene.getBoundingClientRect().top - margin);
    scrollTo({ top: from + (to - from) * (1 - (1 - t) ** 3), behavior: "instant" });
    jump = requestAnimationFrame(frame);
  };
  jump = requestAnimationFrame(frame);
}
function stopJump() {
  cancelAnimationFrame(jump);
  jump = 0;
}
// Pictures further down load at the first sign of a reader (a move, a touch, a scroll), one section
// at a time from the one on screen. The browser's own lazy loading starts too late for a quick jump,
// and all of them at once would hold up the next one. Pictures in a closed tab or view stay lazy.
const loadPictures = (scene) =>
  Promise.all(
    $$('img[loading="lazy"], img[data-src]', scene).map((img) => {
      if (img.closest("[hidden]:not(.scene)")) return;
      img.loading = "eager";
      if (img.dataset.src && !img.getAttribute("src")) img.src = img.dataset.src;
      if (!img.complete) return new Promise((done) => (img.onload = img.onerror = done));
    }),
  );
const saveData = !!navigator.connection?.saveData;
let reading = false;
async function loadAhead({ signal }) {
  const from = Math.max(0, active);
  for (const scene of [...scenes.slice(from), ...scenes.slice(0, from)]) {
    if (signal.aborted) return;
    await loadPictures(scene);
  }
}
if (!slides && !saveData) {
  const signs = ["pointermove", "touchstart", "wheel", "scroll", "keydown"];
  const begin = () => {
    for (const type of signs) window.removeEventListener(type, begin);
    reading = true;
    if (document.readyState === "complete") loadAhead(entrances);
    else window.addEventListener("load", () => loadAhead(entrances), { once: true });
  };
  for (const type of signs) window.addEventListener(type, begin, { passive: true });
  // The section a dot or link leads to goes first, while the pointer is still on its way to the click.
  const aim = (e) => {
    const link = e.target.closest?.('[data-go], main a[href^="#"]');
    const scene = link && (scenes[link.dataset.go] || document.getElementById(link.hash?.slice(1))?.closest(".scene"));
    if (scene) loadPictures(scene);
  };
  for (const type of ["pointerover", "focusin"]) document.addEventListener(type, aim, { passive: true });
}
function setActive(i) {
  active = i;
  $$(".rail [data-go]").forEach((b) => b.setAttribute("aria-current", String(+b.dataset.go === i)));
}

// Keep the dot on the section crossing the middle of the unobscured viewport.
// The same position must give the same result from either scroll direction.
function syncDots() {
  if (jump) return;
  const middle = ($("header").offsetHeight + innerHeight) / 2;
  const index = Math.max(0, scenes.findLastIndex((scene) => scene.getBoundingClientRect().top <= middle));
  if (index !== active) setActive(index);
}
const sceneSizes = slides ? null : new ResizeObserver(syncDots);
if (!slides) {
  window.addEventListener("scroll", syncDots, { passive: true });
  window.addEventListener("resize", syncDots);
  window.addEventListener("pageshow", syncDots);
  for (const type of ["wheel", "touchstart", "keydown", "pointerdown"])
    window.addEventListener(type, () => jump && (stopJump(), syncDots()), { passive: true });
}
function wireScenes() {
  document.body.classList.remove("arriving");
  sceneSizes?.disconnect();
  reveal?.disconnect();
  entrances.abort();
  entrances = new AbortController();
  document.title =
    here === "index" ? "Source Cooperative Explained" : navLabel(here) + " · Source Cooperative";
  scenes = $$(".scene");
  if (!slides) {
    rail.innerHTML = scenes
      .map((s, i) => {
        const label = esc(labels[s.id] || s.id);
        return `<button aria-label="${label}" title="${label}" data-go="${i}"></button>`;
      })
      .join("");
    active = -1;
    $$(".rail [data-go]").forEach((b) => (b.onclick = () => go(+b.dataset.go)));
  }
  reveal = new IntersectionObserver(
    (entries) => {
      for (const entry of entries)
        if (entry.isIntersecting) {
          entry.target.classList.add("seen");
          reveal.unobserve(entry.target);
        }
    },
    { rootMargin: "0px 0px -14px" },
  );
  scenes.forEach((s) => {
    sceneSizes?.observe(s);
    reveal.observe(s);
    if (!slides) Dither.arm(s, entrances.signal);
  });
  // A new product redraws the page for someone already reading it.
  if (reading) loadAhead(entrances);
  const section = document.getElementById(location.hash.slice(1))?.closest(".scene");
  const dest = scenes.indexOf(section);
  if (slides) {
    // "#last" is where Back lands when it crosses to the page before.
    const last = location.hash === "#last";
    go(last ? scenes.length - 1 : Math.max(0, dest), true, last ? -1 : 1);
  }
  else if (dest >= 0)
    ((page.sceneAnchors || []).includes(location.hash.slice(1))
      ? section
      : document.getElementById(location.hash.slice(1))
    ).scrollIntoView({ behavior: "instant" });
  if (!slides) syncDots();
}
function initMedia() {
  // Image comparisons and saved frames (views.js).
  if (typeof initCompare === "function") initCompare(document);
  for (const b of $$(".copy")) {
    b.onclick = async () => {
      try {
        await navigator.clipboard.writeText(b.dataset.copy);
        b.innerHTML = icon("tick");
        b.setAttribute("title", "Copied");
      } catch {
        b.previousElementSibling.textContent = b.dataset.copy;
        window.getSelection().selectAllChildren(b.previousElementSibling);
        b.title = "Selected for copying";
      }
      setTimeout(() => {
        b.innerHTML = icon("copy");
        b.removeAttribute("title");
      }, 1700);
    };
  }
}
const written = new Set($$("main > *"));
function render() {
  stopPage();
  // What the HTML itself holds (the overview's opening) stays.
  for (const el of $$("main > *")) if (!written.has(el)) el.remove();
  $("main").insertAdjacentHTML("beforeend", page.render());
  $("#use").innerHTML =
    product.product === ftw
      ? "Use your data <span>⌄</span>"
      : esc(product.product.split("/")[0]) + " <span>⌄</span>";
  stopPage = page.init?.() || (() => {});
  initMedia();
  wireScenes();
}
// A new product redraws the page in place, with the section on screen kept where it was.
function pickProduct() {
  const scene = scenes[active];
  const top = scene?.getBoundingClientRect().top;
  render();
  // The pages drawn ahead show the old product. The browser only drops them if the rules are gone for a moment.
  if (rules) {
    rules.remove();
    setTimeout(writeRules);
  }
  const same = scene && document.getElementById(scene.id);
  if (!same) return;
  same.classList.add("seen");
  scrollTo({ top: scrollY + same.getBoundingClientRect().top - top, behavior: "instant" });
  syncDots();
}

function start() {
  initPicker(pickProduct);
  render();
  if (page.followsIdentity) whenShown(refreshViewer);
  if (slides) return startSlides();
  window.addEventListener("keydown", (e) => {
    if (e.key === "Escape" && $("header").classList.contains("open")) toggleMenu(false);
  });
}
window.addEventListener("pagehide", () => {
  if (!page.pauseOnHide) return;
  stopPage();
  stopPage = () => {};
  stoppedOnHide = true;
});
window.addEventListener("pageshow", (e) => {
  if (!e.persisted || (slides && !onStage)) return;
  if (page.followsIdentity) refreshViewer();
  if (stoppedOnHide || initialProduct().product !== product.product) {
    stoppedOnHide = false;
    product = initialProduct();
    render();
  }
});
// Another product may have been picked since this page was drawn ahead of the click.
if (document.prerendering)
  whenShown(() => {
    if (initialProduct().product === product.product) return;
    product = initialProduct();
    render();
  });

// ---------------------------------------------------------------------------------------------
// Slides. A ?slides page draws nothing itself: it opens the same address again in a frame that is
// always 1280 × 720 (the stage) and scales that to fit, so a slide looks the same in any frame.
// The page around the stage has the controls. The two talk with postMessage, which also works
// from file:// and inside another site's frame.
const stageWidth = 1280,
  stageHeight = 720;

// The direction a key moves in, or 0. A focused control keeps the keys it needs.
function slideKey(e) {
  if (e.defaultPrevented || e.altKey || e.ctrlKey || e.metaKey) return 0;
  const at = e.target instanceof Element ? e.target : document.body;
  if (at.closest("input,textarea,select,[contenteditable]")) return 0;
  if (["Enter", " "].includes(e.key) && at.closest("a[href],button,summary,[role=button]")) return 0;
  if (e.key === " ") return e.shiftKey ? -1 : 1;
  if (["ArrowRight", "ArrowDown", "PageDown", "Enter"].includes(e.key)) return 1;
  return ["ArrowLeft", "ArrowUp", "PageUp"].includes(e.key) ? -1 : 0;
}

// Shrink a slide that is taller than the stage.
function fitSlide() {
  const scene = scenes[active];
  const scale = Math.min(1, innerHeight / scene.offsetHeight);
  scene.style.transform = scale < 1 ? `scale(${scale})` : "";
}

// Tell the page around the stage where we are, so its address and controls follow.
function tellStage(more) {
  parent.postMessage(
    { slide: { page: here, id: scenes[active].id, at: active + 1, of: scenes.length, title: document.title, ...more } },
    "*",
  );
}

// Next or previous: the step within the slide, then the slide, then the page.
function advance(dir) {
  if (page.step?.(scenes[active], dir)) return fitSlide();
  if (scenes[active + dir]) return go(active + dir, true, dir);
  const next = NAV[NAV.findIndex(([id]) => id === here) + dir];
  if (next) location.replace(next[0] + ".html?slides" + (dir < 0 ? "#last" : ""));
  else tellStage({ end: dir });
}

// The page on the stage.
function startSlides() {
  const size = new ResizeObserver(fitSlide);
  scenes.forEach((s) => size.observe(s));
  window.addEventListener("message", (e) => {
    if (e.source === parent && [1, -1].includes(e.data?.advance)) advance(e.data.advance);
  });
  window.addEventListener("keydown", (e) => {
    if (e.key === "Escape" && !e.defaultPrevented) return parent.postMessage({ exitSlides: true }, "*");
    const dir = slideKey(e);
    if (!dir) return;
    e.preventDefault();
    advance(dir);
  });
  // A mouse click should not leave the arrow keys or Space with whatever was clicked.
  document.addEventListener("click", (e) => {
    const held = document.activeElement;
    if (e.detail && !held?.matches("body,input,textarea,select")) held?.blur();
  });
  // Links to the explainer stay in the presentation. Every other link opens a new tab.
  const keep = (e) => {
    const link = e.target.closest?.("a[href]");
    const href = link?.getAttribute("href");
    if (!href || href.startsWith("#")) return;
    const [, id, hash = ""] = href.match(/^([a-z]+)\.html(#.*)?$/) || [];
    if (NAV.some(([known]) => known === id)) link.href = id + ".html?slides" + hash;
    else if (!href.includes(".html?slides")) Object.assign(link, { target: "_blank", rel: "noopener" });
  };
  document.addEventListener("click", keep, true);
  document.addEventListener("auxclick", keep, true);
  // A link to a section changes the address without a reload.
  window.addEventListener("hashchange", () => {
    const target = document.getElementById(location.hash.slice(1))?.closest(".scene");
    if (target) go(scenes.indexOf(target), true);
  });
}

// The page around the stage.
function present() {
  const embedded = window.self !== window.top;
  document.body.classList.add("presenting");
  $("main").innerHTML = `<div class="stage-box"><iframe id="slide-stage" name="source-stage" title="Slides" allow="clipboard-write"></iframe></div>
<div class="slide-controls">
  <a class="exit" ${embedded ? "hidden" : ""}>Exit slides</a>
  <button data-advance="-1" aria-label="Previous">${icon("arrow")}</button>
  <span role="status"></span>
  <button data-advance="1" aria-label="Next">${icon("arrow")}</button>
</div>`;
  const frame = $("#slide-stage"),
    exit = $(".exit"),
    place = $(".slide-controls [role=status]");
  const size = () => {
    const scale = Math.min(innerWidth / stageWidth, innerHeight / stageHeight);
    frame.style.transform = `translate(-50%, -50%) scale(${scale})`;
  };
  const send = (dir) => frame.contentWindow.postMessage({ advance: dir }, "*");
  const address = (slide) => slide.page + ".html" + (slide.query || "") + "#" + slide.id;
  frame.width = stageWidth;
  frame.height = stageHeight;
  frame.dataset.product = product.product;
  size();
  window.addEventListener("resize", size);
  window.addEventListener("message", (e) => {
    if (e.source !== frame.contentWindow) return;
    if (e.data?.exitSlides && !embedded) location.href = exit.href;
    const slide = e.data?.slide;
    if (!NAV.some(([id]) => id === slide?.page)) return;
    document.title = slide.title;
    place.textContent = slide.at + " / " + slide.of;
    exit.href = address(slide);
    for (const b of $$("[data-advance]")) b.classList.toggle("at-end", +b.dataset.advance === slide.end);
    try {
      history.replaceState(null, "", address({ ...slide, query: "?slides" }));
    } catch {} // A page opened from disk cannot change its address.
  });
  for (const b of $$("[data-advance]"))
    b.onclick = (e) => {
      send(+b.dataset.advance);
      if (e.detail) b.blur();
    };
  window.addEventListener("keydown", (e) => {
    if (e.key === "Escape" && !embedded) return (location.href = exit.href);
    const dir = slideKey(e);
    if (!dir) return;
    e.preventDefault();
    send(dir);
  });
  exit.href = here + ".html" + location.hash;
  frame.src = here + ".html?slides" + location.hash;
  // Arrow keys work straight away, without taking focus from a deck around us.
  if (!embedded) frame.onload = () => document.activeElement === document.body && frame.focus();
}

if (slides && !onStage) present();
else start();
