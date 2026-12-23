// Panels and pictures come in through a 1-bit dither, the first time a section is seen.
// Titles and text outside them never wait. A section seen before is drawn finished straight away.
const Dither = (() => {
  const CELL = 4, // CSS pixels per dither dot
    SWEEP = 520, // ms for one panel
    STAGGER = 90; // ms between panels that arrive together
  // The panels of each page, by section. Anything with its own build-up (the bucket scene, the
  // memberships, the connection, the range request) is left out and asks Visits itself.
  const PANELS = {
    index: {
      storage: ".target",
      product: ".win",
      people: ".sample-page, .file-browser",
      reuse: ".compare, .forecast",
    },
    use: { viewers: ".window", ways: ".source-tools, [data-lane=cloud] .copyline", built: ".compare, .forecast" },
    accounts: { service: "img" },
    publish: { where: ".publish-demo, .finder, .upload-page", measure: ".measure-win" },
    hood: { parts: ".part" },
  };
  const bayer = [
    0, 32, 8, 40, 2, 34, 10, 42, 48, 16, 56, 24, 50, 18, 58, 26, 12, 44, 4, 36, 14, 46, 6, 38, 60, 28, 52, 20, 62, 30,
    54, 22, 3, 35, 11, 43, 1, 33, 9, 41, 51, 19, 59, 27, 49, 17, 57, 25, 15, 47, 7, 39, 13, 45, 5, 37, 63, 31, 55, 23,
    61, 29, 53, 21,
  ];
  const INK = 0xff1b1a12; // #121a1b, as ABGR
  // Paint a dot wherever strength(x, y), from 0 to 1, passes the Bayer screen. The rest stays clear.
  function screen(canvas, w, h, strength, color = INK) {
    if (canvas.width !== w) canvas.width = w;
    if (canvas.height !== h) canvas.height = h;
    if (!w || !h) return;
    const ctx = canvas.getContext("2d"),
      img = ctx.createImageData(w, h),
      pixels = new Uint32Array(img.data.buffer);
    for (let y = 0; y < h; y++)
      for (let x = 0; x < w; x++)
        if (strength(x, y) > (bayer[(y & 7) * 8 + (x & 7)] + 0.5) / 64) pixels[y * w + x] = color;
    ctx.putImageData(img, 0, 0);
  }

  // The colour behind a panel, which its cover is made of.
  function behind(el) {
    for (let e = el.parentElement; e; e = e.parentElement) {
      const [r, g, b, a = 1] = getComputedStyle(e).backgroundColor.match(/[\d.]+/g).map(Number);
      if (a) return ((255 << 24) | (b << 16) | (g << 8) | r) >>> 0;
    }
    return 0xffeaebef;
  }

  // The element an absolutely placed child of el's section is measured from, or null for the page.
  // (offsetParent also stops at table cells, which position nothing.)
  function anchor(el) {
    for (let e = el.parentElement; e && e !== document.body; e = e.parentElement) {
      const { position, transform } = getComputedStyle(e);
      if (position !== "static" || transform !== "none") return e;
    }
    return null;
  }
  // Take a cover off a panel, from the top down.
  function uncover(panel, delay, signal) {
    const host = anchor(panel),
      cover = document.createElement("canvas"),
      color = behind(panel);
    cover.className = "dither-cover";
    cover.setAttribute("aria-hidden", "true");
    let began, frame;
    const end = () => {
      cancelAnimationFrame(frame);
      cover.remove();
    };
    function draw(now) {
      began ??= now + delay;
      const p = Math.max(0, (now - began) / SWEEP);
      const W = panel.offsetWidth + 2,
        H = panel.offsetHeight + 2;
      if (p >= 1 || !panel.isConnected || W < 3) return end();
      const w = Math.ceil(W / CELL),
        h = Math.ceil(H / CELL),
        band = h * 0.6,
        front = (1 - (1 - p) ** 1.6) * (h + band);
      const at = panel.getBoundingClientRect(),
        from = host?.getBoundingClientRect() || { left: -scrollX, top: -scrollY },
        // Slides may be shrunk. offsetWidth is rounded, so a hair off 1 is 1.
        ratio = host ? from.width / host.offsetWidth : 1,
        scale = Math.abs(ratio - 1) < 0.005 ? 1 : ratio;
      Object.assign(cover.style, {
        left: (at.left - from.left) / scale - (host?.clientLeft || 0) - 1 + "px",
        top: (at.top - from.top) / scale - (host?.clientTop || 0) - 1 + "px",
        width: w * CELL + "px",
        height: h * CELL + "px",
        clipPath: `inset(0 ${w * CELL - W}px ${h * CELL - H}px 0)`,
      });
      screen(cover, w, h, (x, y) => 1 - (front - y) / band, color);
      frame = requestAnimationFrame(draw);
    }
    (host || document.body).append(cover);
    draw(performance.now());
    panel.classList.remove("dither-wait");
    signal.addEventListener("abort", end, { once: true });
  }

  // Get a section ready. Its panels wait unseen until they scroll in.
  function arm(scene, signal) {
    if (reduce.matches || Visits.has(scene.id)) return;
    scene.classList.add("first");
    const selector = PANELS[here]?.[scene.id];
    const panels = selector ? $$(selector, scene).filter((p) => p.checkVisibility({ opacityProperty: true, visibilityProperty: true })) : [];
    if (!panels.length) return;
    const play = (list) => {
      Visits.add(scene.id);
      scene.classList.add("drawn");
      list.forEach((p, i) => {
        near.unobserve(p);
        // The lines into the catalog arrive first.
        if (p.matches(".dither-wait")) uncover(p, i * STAGGER + (p.matches(".target") ? 260 : 0), signal);
      });
    };
    const near = new IntersectionObserver(
      (entries) => {
        const list = entries.filter((e) => e.isIntersecting).map((e) => e.target);
        if (list.length) play(list);
      },
      { threshold: 0.12 },
    );
    for (const p of panels) {
      p.classList.add("dither-wait");
      near.observe(p);
    }
    const now = () => play(panels);
    // The keyboard can reach a panel before it scrolls in.
    scene.addEventListener("focusin", (e) => panels.some((p) => p.contains(e.target)) && now(), { signal });
    reduce.addEventListener("change", () => panels.forEach((p) => p.classList.remove("dither-wait")), { signal });
    signal.addEventListener("abort", () => near.disconnect(), { once: true });
  }
  // Start a section's own build-up as the reader gets to it: its title is past the middle of the
  // window and the drawing is coming in below. Waiting for most of the drawing would mean scrolling
  // the title away first in a low window, then back up.
  function reach(drawing, run, signal) {
    const title = $(".heading", drawing.closest(".scene"));
    const near = new IntersectionObserver(
      ([entry]) => {
        const passed = title.getBoundingClientRect().top < innerHeight * 0.6;
        if (!entry.isIntersecting || !(entry.intersectionRatio >= 0.7 || (passed && entry.intersectionRatio >= 0.15))) return;
        near.disconnect();
        run();
      },
      { threshold: Array.from({ length: 20 }, (_, i) => (i + 1) / 20) },
    );
    near.observe(drawing);
    signal.addEventListener("abort", () => near.disconnect(), { once: true });
  }
  return { screen, arm, reach };
})();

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
      try {
        // Another tab may have added to it since.
        store.setItem(key, JSON.stringify([...new Set([...(JSON.parse(store.getItem(key)) || []), ...list])]));
      } catch {}
    },
  };
})();
