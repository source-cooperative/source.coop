// The page this HTML file registered (pages/<page>.js, or tour.js for the overview).
const page = PAGES[here];
const navLabel = (id) => NAV.find(([p]) => p === id)[1];
const slides = new URLSearchParams(location.search).has("slides");
const reduce = matchMedia("(prefers-reduced-motion: reduce)");
document.body.classList.toggle("slides", slides);
const home = "index.html" + (slides ? "?slides" : "");
$("header").innerHTML =
  `<a class="home-link" href="${home}" aria-label="Source Cooperative overview"><picture><source media="(max-width: 540px)" srcset="${logo()}"><img src="${logo(false, true)}" class="brand" alt="Source Cooperative"></picture><span>${esc(navLabel("index"))}</span></a>
<nav aria-label="Explore Source">${NAV.map(
    ([id]) => `<a href="${id}.html" ${here === id ? 'aria-current="page"' : ""}>${esc(navLabel(id))}</a>`,
  ).join("")}</nav>
<div class="tools"><button id="use">Use your data <span>⌄</span></button><button id="menu" aria-label="Menu" aria-expanded="false">${icon("menu")}</button></div>`;
const menu = $("#menu");
function toggleMenu(open) {
  menu.setAttribute("aria-expanded", open);
  $("header").classList.toggle("open", open);
}
menu.onclick = () => toggleMenu(menu.getAttribute("aria-expanded") !== "true");
document.addEventListener("click", (e) => {
  if (!menu.contains(e.target)) toggleMenu(false);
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
const rail = document.createElement("aside");
rail.className = "rail";
document.body.append(rail);
let active = 0,
  scenes = [],
  reveal,
  stopPage = () => {},
  stoppedOnHide = false;
// Rail labels by scene id, from the page's content file.
const labels = page.rail;
function go(i, instant = false) {
  if (!scenes[i]) return;
  if (slides) {
    scenes[i].classList.add("seen");
    scenes.forEach((s, j) => (s.hidden = j !== i));
    scrollTo(0, 0);
    history.replaceState(null, "", "#" + scenes[i].id);
    setActive(i);
  } else
    scenes[i].scrollIntoView({ behavior: instant || reduce.matches ? "instant" : "smooth", block: "start" });
}
function setActive(i) {
  active = i;
  $$(".rail [data-go]").forEach((b) => b.setAttribute("aria-current", String(+b.dataset.go === i)));
  if (slides) {
    $("#prev").disabled = !i;
    $("#next").disabled = i === scenes.length - 1;
    $("#position").textContent = i + 1 + " / " + scenes.length;
  }
}
function exitSlides() {
  const url = new URL(location.href);
  url.searchParams.delete("slides");
  url.hash = scenes[active].id;
  location.href = url.href;
}

// Keep the dot on the section crossing the middle of the unobscured viewport.
// The same position must give the same result from either scroll direction.
function syncDots() {
  const middle = ($("header").offsetHeight + innerHeight) / 2;
  const index = Math.max(0, scenes.findLastIndex((scene) => scene.getBoundingClientRect().top <= middle));
  if (index !== active) setActive(index);
}
const sceneSizes = slides ? null : new ResizeObserver(syncDots);
if (!slides) {
  window.addEventListener("scroll", syncDots, { passive: true });
  window.addEventListener("resize", syncDots);
  window.addEventListener("pageshow", syncDots);
}
function wireScenes() {
  sceneSizes?.disconnect();
  reveal?.disconnect();
  document.title =
    here === "index" ? "Source Cooperative Explained" : navLabel(here) + " · Source Cooperative";
  if (slides)
    for (const link of $$("header a[href], main a[href]")) {
      const href = link.getAttribute("href");
      if (/^[a-z]+\.html(#|$)/.test(href)) link.setAttribute("href", href.replace(".html", ".html?slides"));
    }
  scenes = $$(".scene");
  rail.innerHTML = slides
    ? `<button id="prev" aria-label="Previous slide">←</button><span id="position" role="status"></span><button id="next" aria-label="Next slide">→</button>`
    : scenes
        .map(
          (s, i) => `<button aria-label="${esc(labels[s.id] || s.id)}" title="${esc(labels[s.id] || s.id)}" data-go="${i}"></button>`,
        )
        .join("");
  if (slides) {
    $("#prev").onclick = () => go(active - 1);
    $("#next").onclick = () => go(active + 1);
    $$(".advance").forEach(
      (a) =>
        (a.onclick = (e) => {
          e.preventDefault();
          go(active + 1);
        }),
    );
  } else {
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
  });
  const section = document.getElementById(location.hash.slice(1))?.closest(".scene");
  const dest = scenes.indexOf(section);
  if (slides) go(Math.max(0, dest), true);
  else if (dest >= 0)
    ((page.sceneAnchors || []).includes(location.hash.slice(1))
      ? section
      : document.getElementById(location.hash.slice(1))
    ).scrollIntoView({ behavior: "instant" });
  if (!slides) syncDots();
}
function initMedia() {
  for (const frame of $$(".compare")) {
    const range = $("input", frame);
    const engage = () => frame.classList.add("engaged");
    range.addEventListener("pointerdown", engage);
    range.addEventListener("focus", engage);
    range.oninput = (e) => {
      if (e) engage();
      frame.style.setProperty("--pct", range.value + "%");
      $(".left", frame).style.opacity = +range.value < 26 ? 0 : 1;
      $(".right", frame).style.opacity = +range.value > 74 ? 0 : 1;
      range.setAttribute("aria-valuetext", 100 - range.value + "% " + $(".right", frame).textContent);
    };
    range.oninput();
  }
  // Frame sliders (views.js frames()): swap the saved image and name the step.
  for (const input of $$("input[data-frames]")) {
    const card = input.closest("article"),
      steps = JSON.parse(input.dataset.labels);
    input.oninput = () => {
      const i = +input.value;
      $("img", card).src = input.dataset.frames + i + ".webp";
      const label = steps[i - +input.min];
      $("output", card).textContent = label;
      input.setAttribute("aria-valuetext", label);
    };
    input.oninput();
  }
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
function render() {
  stopPage();
  $("main").innerHTML = page.render();
  $("#use").innerHTML =
    product.product === ftw
      ? "Use your data <span>⌄</span>"
      : esc(product.product.split("/")[0]) + " <span>⌄</span>";
  stopPage = page.init?.() || (() => {});
  initMedia();
  wireScenes();
}
initPicker(() => {
  if (!page.followsProduct) {
    location.href = home;
    return;
  }
  const roleTop = $("#roles h2")?.getBoundingClientRect().top;
  const keepRoles = scenes[active]?.id === "roles" || (roleTop >= 0 && roleTop < innerHeight);
  history.replaceState(null, "", location.pathname + location.search + (keepRoles ? "#roles" : ""));
  render();
  if (!keepRoles) go(0, true);
});
render();
if (page.followsIdentity) refreshViewer();
window.addEventListener("keydown", (e) => {
  if ($("#picker").open || e.altKey || e.ctrlKey || e.metaKey) return;
  if (e.key === "Escape") {
    if ($("header").classList.contains("open")) toggleMenu(false);
    else if (slides) exitSlides();
    return;
  }
  if (!slides || e.target.matches("input,textarea,select")) return;
  if (["ArrowLeft", "ArrowRight"].includes(e.key)) {
    e.preventDefault();
    go(active + (e.key === "ArrowRight" ? 1 : -1));
  }
});
window.addEventListener("pagehide", () => {
  if (!page.pauseOnHide) return;
  stopPage();
  stopPage = () => {};
  stoppedOnHide = true;
});
window.addEventListener("pageshow", (e) => {
  if (e.persisted && page.followsIdentity) refreshViewer();
  if (e.persisted && (stoppedOnHide || initialProduct().product !== product.product)) {
    stoppedOnHide = false;
    product = initialProduct();
    render();
  }
});

// An in-page URL change does not reload the walkthrough.
if (slides)
  window.addEventListener("hashchange", () => {
    const target = document.getElementById(location.hash.slice(1))?.closest(".scene");
    const index = scenes.indexOf(target);
    if (index >= 0) go(index, true);
  });
