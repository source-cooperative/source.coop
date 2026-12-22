// Draw a 28-day usage chart at the current pixel density.
const VolumeInk = (() => {
  const sum = (a) => a.reduce((s, n) => s + n, 0),
    clamp = (x, lo = 0, hi = 1) => Math.max(lo, Math.min(x, hi));
  const count = (n) => Intl.NumberFormat("en-US", { notation: "compact", maximumFractionDigits: 2 }).format(n);
  const vol = (n) => {
    const i = clamp(Math.floor(Math.log10(Math.max(1, n)) / 3), 0, 6);
    return +(n / 1000 ** i).toFixed(i > 4 ? 2 : 1) + " " + ["B", "KB", "MB", "GB", "TB", "PB", "EB"][i];
  };

  const shortDay = (v) => new Date(v).toLocaleDateString("en-GB", { day: "numeric", month: "short", timeZone: "UTC" });
  const pick = (x, n) => clamp(Math.floor(x * n), 0, n - 1);
  const bayer = [
    0, 32, 8, 40, 2, 34, 10, 42, 48, 16, 56, 24, 50, 18, 58, 26, 12, 44, 4, 36, 14, 46, 6, 38, 60, 28, 52, 20, 62, 30,
    54, 22, 3, 35, 11, 43, 1, 33, 9, 41, 51, 19, 59, 27, 49, 17, 57, 25, 15, 47, 7, 39, 13, 45, 5, 37, 63, 31, 55, 23,
    61, 29, 53, 21,
  ];

  // Each screen thresholds the same vertical ramp. Grain is anchored to the pixel
  // grid so scrubbing or animating a column never causes it to sparkle.
  const screens = ["Halftone", "Grain", "Hatch", "Stepped", "Scanlines", "Bayer", "Mezzotint", "Solid"];
  function noise(x, y) {
    let n = Math.imul(x + 19, 374761393) + Math.imul(y + 71, 668265263);
    n = Math.imul(n ^ (n >>> 13), 1274126177);
    return ((n ^ (n >>> 16)) >>> 0) / 4294967296;
  }
  function mask(type, w, h, scale) {
    const field = new Uint8Array(w * h),
      pitch = scale * 2;
    for (let y = 0; y < h; y++)
      for (let x = 0; x < w; x++) {
        let threshold;
        switch (type) {
          case 0: {
            const dx = (((x + (Math.floor(y / pitch) % 2) * scale) % pitch) + 0.5) / pitch - 0.5,
              dy = ((y % pitch) + 0.5) / pitch - 0.5;
            threshold = Math.min(0.99, Math.PI * (dx * dx + dy * dy) * 0.88);
            if (dx * dx + dy * dy > 0.25) threshold = 1 - (0.5 - Math.abs(dx)) * (0.5 - Math.abs(dy)) * 6;
            break;
          }
          case 1:
            threshold = noise(x, y);
            break;
          case 2:
            threshold = (((x + y) % pitch) + 0.5) / pitch;
            break;
          case 3:
            threshold = (bayer[(Math.floor(y / scale) & 7) * 8 + (Math.floor(x / scale) & 7)] + 0.5) / 64;
            break;
          case 4:
            threshold = ((y % scale) + 0.5) / scale;
            break;
          case 5:
            threshold = (bayer[(y & 7) * 8 + (x & 7)] + 0.5) / 64;
            break;
          case 6:
            threshold = noise(x, y) * 0.43 + noise(x >> 1, y >> 1) * 0.35 + noise(x >> 2, y >> 2) * 0.22;
            break;
          default:
            threshold = 0;
        }
        field[y * w + x] = Math.min(254, Math.floor(threshold * 255));
      }
    return field;
  }
  function plot(canvas, values, dark, swatch = false) {
    const w = (canvas.width = canvas.clientWidth),
      h = (canvas.height = canvas.clientHeight);
    if (!w || !h) return () => {};
    const ctx = canvas.getContext("2d", { alpha: false }),
      img = ctx.createImageData(w, h),
      pixels = new Uint32Array(img.data.buffer);
    const [bg, ink] = dark ? [0xff1b1a12, 0xffeaebef] : [0xffeaebef, 0xff1b1a12];
    const gap = swatch ? 0 : Math.max(1, Math.round(w / 330)),
      dx = (w + gap) / values.length;
    const peak = Math.max(1, ...values);
    const scale = swatch ? 3 : clamp(Math.round(dx * 0.14), 2, 5);
    let type = -1,
      field;
    return (style, selected = -1, entry = 1, running = false) => {
      if (type !== style) {
        type = style;
        field = mask(type, w, h, scale);
      }
      pixels.fill(bg);
      values.forEach((v, i) => {
        const factor = 1 - (1 - clamp((entry - (0.32 * i) / values.length) / 0.68)) ** 3;
        const x0 = Math.round(i * dx),
          x1 = Math.round((i + 1) * dx) - gap;
        const top = h - Math.round(((h * v) / peak) * factor);
        const dim = selected >= 0 && (running ? i > selected : i !== selected);
        for (let y = top; y < h; y++) {
          const a = (y - top) / (h - top);
          let strength = 1 - 0.86 * Math.pow(a, 1.08);
          if (style === 3) strength = 0.96 - 0.77 * a;
          if (style === 4) strength = 1 - 0.65 * a;
          if (style === 6) strength = 0.2 + 0.8 * strength;
          if (style === 7) strength = 1;
          if (y - top < Math.max(1, scale / 2) && !swatch) strength = 1;
          if (selected === i) strength = 1;
          if (dim) {
            strength *= running ? 0.27 : 0.52;
            if (style === 4 || style === 2 || style === 0)
              strength = Math.max(strength, 0.54 / (style === 4 ? scale : scale * 2));
            if (style === 6) strength = 0.26 + strength * 0.49;
          }
          const cut = Math.round(strength * 255);
          const start = y * w + x0,
            end = y * w + x1;
          if (cut === 255) pixels.fill(ink, start, end);
          else if (style === 7 || dim) {
            for (let k = start; k < end; k++)
              if ((style === 7 ? bayer[(y & 7) * 8 + (k % w & 7)] * 4 : field[k]) < cut) pixels[k] = ink;
          } else for (let k = start; k < end; k++) if (field[k] < cut) pixels[k] = ink;
        }
      });
      ctx.putImageData(img, 0, 0);
    };
  }

  const at = (x, y) => (bayer[(y & 7) * 8 + (x & 7)] + 0.5) / 64;
  const INK = 0xff1b1a12;
  // Paint ink wherever strength(x, y), from 0 to 1, passes the Bayer screen. The rest stays clear.
  function screen(canvas, w, h, strength) {
    if (canvas.width !== w) canvas.width = w;
    if (canvas.height !== h) canvas.height = h;
    if (!w || !h) return;
    const ctx = canvas.getContext("2d"),
      img = ctx.createImageData(w, h),
      pixels = new Uint32Array(img.data.buffer);
    for (let y = 0; y < h; y++)
      for (let x = 0; x < w; x++) if (strength(x, y) > at(x, y)) pixels[y * w + x] = INK;
    ctx.putImageData(img, 0, 0);
  }
  // A bucket in side view, lit from the left, with an open rim.
  function bucket(canvas) {
    const w = canvas.width,
      h = canvas.height,
      cx = (w - 1) / 2,
      rim = h * 0.17,
      top = rim + 1,
      bottom = h - 2,
      foot = h * 0.1;
    const outer = w / 2 - 1.5;
    screen(canvas, w, h, (x, y) => {
      const dx = x - cx;
      const lip = Math.hypot(dx / outer, (y - top) / rim);
      if (lip <= 1) return lip > 0.93 ? 1 : 0.92 - 0.5 * ((y - top) / rim + 1) * 0.5;
      const down = (y - top) / (bottom - foot - top);
      const half = outer * (1 - 0.24 * clamp(down));
      if (y < top || Math.abs(dx) > half) return 0;
      const floor = bottom - foot + foot * Math.sqrt(Math.max(0, 1 - (dx / half) ** 2));
      if (y > floor) return 0;
      if (Math.abs(dx) > half - 1.6 || y > floor - 1.6) return 1;
      const side = dx / half;
      return clamp(0.1 + 0.36 * (side + 0.55) ** 2 + 0.12 * down, 0.04, 0.96);
    });
  }

  return { sum, pick, clamp, shortDay, vol, count, plot, screens, screen, bucket };
})();
