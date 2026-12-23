// Finds a QR code in a picture and reads its modules.
import { fixedModules, readModules } from './qr.js';

/** Grey values 0 to 255 of an RGBA picture on a white page. */
export function toGray({ width, height, data }) {
  const gray = new Float32Array(width * height);
  for (let i = 0; i < gray.length; i++) {
    const a = data[i * 4 + 3] / 255;
    gray[i] = (0.299 * data[i * 4] + 0.587 * data[i * 4 + 1] + 0.114 * data[i * 4 + 2]) * a + 255 * (1 - a);
  }
  return { width, height, gray };
}

/** Another size, with the mean of the pixels that fall together. */
export function resize(image, width, height) {
  const out = new Float32Array(width * height), sx = image.width / width, sy = image.height / height;
  if (sx <= 1) {
    for (let y = 0; y < height; y++) for (let x = 0; x < width; x++) out[y * width + x] = image.gray[Math.floor((y + 0.5) * sy) * image.width + Math.floor((x + 0.5) * sx)];
    return { width, height, gray: out };
  }
  const middle = new Float32Array(width * image.height);
  const spans = (n, s, limit) => Array.from({ length: n }, (_, i) => {
    const from = i * s, to = Math.min(limit, (i + 1) * s), list = [];
    for (let k = Math.floor(from); k < to; k++) list.push([k, (Math.min(k + 1, to) - Math.max(k, from)) / (to - from)]);
    return list;
  });
  const xs = spans(width, sx, image.width), ys = spans(height, sy, image.height);
  for (let y = 0; y < image.height; y++) for (let x = 0; x < width; x++) { let s = 0; for (const [k, w] of xs[x]) s += image.gray[y * image.width + k] * w; middle[y * width + x] = s; }
  for (let y = 0; y < height; y++) for (const [k, w] of ys[y]) for (let x = 0; x < width; x++) out[y * width + x] += middle[k * width + x] * w;
  return { width, height, gray: out };
}

function otsu(gray) {
  const h = new Float64Array(256);
  for (const v of gray) h[Math.max(0, Math.min(255, Math.round(v)))]++;
  let sum = 0, below = 0, count = 0, best = -1, first = 127, last = 127;
  h.forEach((c, i) => { sum += c * i; });
  for (let i = 0; i < 256; i++) {
    count += h[i]; below += h[i] * i;
    const other = gray.length - count;
    if (!count || !other) continue;
    const between = count * other * (below / count - (sum - below) / other) ** 2;
    if (between > best * (1 + 1e-9)) { best = between; first = last = i; } else if (between >= best * (1 - 1e-9)) last = i;
  }
  return (first + last) / 2 + 0.5;
}

function globalDark({ gray }) {
  const t = otsu(gray), out = new Uint8Array(gray.length);
  for (let i = 0; i < out.length; i++) out[i] = gray[i] < t ? 1 : 0;
  return out;
}

function localDark({ width, height, gray }) {
  const sum = new Float64Array((width + 1) * (height + 1)), w1 = width + 1;
  for (let y = 0; y < height; y++) for (let x = 0, row = 0; x < width; x++) { row += gray[y * width + x]; sum[(y + 1) * w1 + x + 1] = sum[y * w1 + x + 1] + row; }
  const r = Math.max(8, Math.round(Math.max(width, height) / 16)), out = new Uint8Array(gray.length);
  for (let y = 0; y < height; y++) {
    const y0 = Math.max(0, y - r), y1 = Math.min(height, y + r + 1);
    for (let x = 0; x < width; x++) {
      const x0 = Math.max(0, x - r), x1 = Math.min(width, x + r + 1);
      const mean = (sum[y1 * w1 + x1] - sum[y0 * w1 + x1] - sum[y1 * w1 + x0] + sum[y0 * w1 + x0]) / ((y1 - y0) * (x1 - x0));
      out[y * width + x] = gray[y * width + x] < mean - 4 ? 1 : 0;
    }
  }
  return out;
}

// 1:1:3:1:1, each part may be off by a bit more than half a module
function looksRight(r) {
  const m = (r[0] + r[1] + r[2] + r[3] + r[4]) / 7, t = m * 0.65 + 0.35;
  return m >= 0.9 && Math.abs(r[0] - m) < t && Math.abs(r[1] - m) < t && Math.abs(r[2] - 3 * m) < 2 * t && Math.abs(r[3] - m) < t && Math.abs(r[4] - m) < t;
}

// The five runs through a dark pixel in one direction, with the middle of the inner one
function cross(dark, width, height, x, y, dx, dy, limit) {
  const at = (k) => { const px = x + dx * k, py = y + dy * k; return px < 0 || py < 0 || px >= width || py >= height ? -1 : dark[py * width + px]; };
  if (at(0) !== 1) return null;
  const walk = (dir) => {
    const runs = [0, 0, 0];
    let k = dir;
    for (let part = 0; part < 3; part++) while (at(k) === (part === 1 ? 0 : 1)) { runs[part]++; k += dir; if (runs[part] > limit) return null; }
    return runs;
  };
  const a = walk(-1), b = walk(1);
  if (!a || !b) return null;
  const runs = [a[2], a[1], a[0] + b[0] + 1, b[1], b[2]];
  return looksRight(runs) ? { middle: (b[0] - a[0]) / 2, size: runs.reduce((s, v) => s + v, 0) / 7 } : null;
}

function finders(dark, width, height) {
  const found = [], step = Math.max(1, Math.floor(height / 700));
  for (let y = 0; y < height; y += step) {
    const runs = [0, 0, 0, 0, 0];
    let color = 0;
    for (let x = 0; x <= width; x++) {
      const v = x < width ? dark[y * width + x] : 1 - color;
      if (v === color) { runs[4]++; continue; }
      if (color === 1 && looksRight(runs)) {
        const limit = runs[2] * 2 + 2, cx = Math.floor(x - runs[4] - runs[3] - runs[2] / 2);
        const v1 = cross(dark, width, height, cx, y, 0, 1, limit);
        const cy = v1 && Math.round(y + v1.middle), h = v1 && cross(dark, width, height, cx, cy, 1, 0, limit);
        if (h) {
          const p = { x: cx + h.middle + 0.5, y: y + v1.middle + 0.5, size: (h.size + v1.size) / 2, count: 1 };
          const old = found.find((f) => Math.hypot(f.x - p.x, f.y - p.y) < f.size * 2);
          if (old) { for (const k of ['x', 'y', 'size']) old[k] = (old[k] * old.count + p[k]) / (old.count + 1); old.count++; } else found.push(p);
        }
      }
      runs.shift(); runs.push(1); color = v;
    }
  }
  return found;
}

function triples(found) {
  const list = found.sort((a, b) => b.count * b.size - a.count * a.size).slice(0, 14), out = [];
  for (let i = 0; i < list.length; i++) for (let k = i + 1; k < list.length; k++) for (let l = k + 1; l < list.length; l++) {
    const three = [list[i], list[k], list[l]], sizes = three.map((f) => f.size);
    if (Math.max(...sizes) > 2 * Math.min(...sizes)) continue;
    // The corner is opposite of the longest side
    const far = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);
    const [corner, a, b] = three.map((c, n) => { const o = three.filter((_, m) => m !== n); return [far(o[0], o[1]), c, ...o]; }).sort((p, q) => q[0] - p[0])[0].slice(1);
    const la = far(corner, a), lb = far(corner, b), size = (sizes[0] + sizes[1] + sizes[2]) / 3;
    const cos = Math.abs(((a.x - corner.x) * (b.x - corner.x) + (a.y - corner.y) * (b.y - corner.y)) / la / lb);
    if (Math.min(la, lb) < size * 10 || Math.max(la, lb) / Math.min(la, lb) > 2.2 || cos > 0.6) continue;
    const turn = (a.x - corner.x) * (b.y - corner.y) - (a.y - corner.y) * (b.x - corner.x);
    const [right, down] = turn > 0 ? [a, b] : [b, a];
    out.push({ corner, right, down, size, bad: cos + Math.abs(Math.log(la / lb)) + (Math.max(...sizes) / Math.min(...sizes) - 1) });
  }
  return out.sort((a, b) => a.bad - b.bad).slice(0, 6);
}

/** Perspective: from the unit square to four points (in the order 00, 10, 11, 01). */
function square(p) {
  const [[x0, y0], [x1, y1], [x2, y2], [x3, y3]] = p;
  const dx1 = x1 - x2, dx2 = x3 - x2, dx3 = x0 - x1 + x2 - x3, dy1 = y1 - y2, dy2 = y3 - y2, dy3 = y0 - y1 + y2 - y3;
  const det = dx1 * dy2 - dx2 * dy1, g = (dx3 * dy2 - dx2 * dy3) / det, h = (dx1 * dy3 - dx3 * dy1) / det;
  const a = x1 - x0 + g * x1, b = x3 - x0 + h * x3, d = y1 - y0 + g * y1, e = y3 - y0 + h * y3;
  return (u, v) => { const w = g * u + h * v + 1; return [(a * u + b * v + x0) / w, (d * u + e * v + y0) / w]; };
}

/** From module coordinates (0 to n) to pixels. `points` are the centres of the finders and of the corner without one. */
export function mapper(points, n) {
  const f = square(points);
  return (x, y) => f((x - 3.5) / (n - 7), (y - 3.5) / (n - 7));
}

function look(image, x, y) {
  const px = Math.floor(x), py = Math.floor(y);
  return px < 0 || py < 0 || px >= image.width || py >= image.height ? NaN : image.gray[py * image.width + px];
}

function fit(image, points, n, coarse, fine) {
  const fixed = fixedModules((n - 17) / 4), places = [];
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) if (fixed[y][x] === 0 || fixed[y][x] === 1) places.push([x + 0.5, y + 0.5, fixed[y][x] ? -1 : 1]);
  const lightCount = places.filter((p) => p[2] > 0).length, darkCount = places.length - lightCount;
  // First the middle of each module. Then points near its corners: they notice a small shift
  let around = [[0, 0]];
  const score = (pts) => {
    const map = mapper(pts, n);
    let light = 0, dark = 0;
    for (const [dx, dy] of around) for (const [x, y, s] of places) { const [px, py] = map(x + dx, y + dy); let v = look(image, px, py); if (v !== v) v = 128; if (s > 0) light += v; else dark += v; }
    return (light / lightCount - dark / darkCount) / around.length;
  };
  const module = Math.hypot(points[1][0] - points[0][0], points[1][1] - points[0][1]) / (n - 7);
  let best = points, value = score(points);
  const attempt = (pts) => { const v = score(pts); if (v > value) { value = v; best = pts; return true; } return false; };
  if (coarse) {
    const start = best, reach = Math.min(12, n / 5);
    for (let y = -reach; y <= reach; y++) for (let x = -reach; x <= reach; x++) attempt(start.map((p, i) => (i === 2 ? [p[0] + x * module, p[1] + y * module] : p)));
  }
  const climb = (from, to) => {
    for (let step = module * from; step > module * to; ) {
      let better = false;
      for (let i = 0; i < 4; i++) for (const [dx, dy] of [[step, 0], [-step, 0], [0, step], [0, -step]]) better = attempt(best.map((p, k) => (k === i ? [p[0] + dx, p[1] + dy] : p))) || better;
      if (!better) step /= 2;
    }
  };
  climb(0.6, 0.06);
  if (fine) {
    around = [[-0.36, 0], [0.36, 0], [0, -0.36], [0, 0.36]];
    value = score(best);
    climb(0.5, 0.03);
  }
  return { points: best, value };
}

/** The mean grey of the middle of each module. A frame of `around` modules is measured too. */
export function sample(image, points, n, around = 0) {
  const map = mapper(points, n), out = [];
  for (let y = -around; y < n + around; y++) {
    const row = new Float32Array(n + 2 * around);
    for (let x = -around; x < n + around; x++) {
      let s = 0, c = 0;
      for (const dy of [0.3, 0.5, 0.7]) for (const dx of [0.3, 0.5, 0.7]) { const v = look(image, ...map(x + dx, y + dy)); if (v === v) { s += v; c++; } }
      row[x + around] = c ? s / c : NaN;
    }
    out.push(row);
  }
  return out;
}

function threshold(values, local) {
  const n = values.length;
  const sorted = Float32Array.from(values.flatMap((r) => Array.from(r, (v) => (v === v ? v : 255)))).sort();
  const middle = (sorted[Math.floor(sorted.length * 0.12)] + sorted[Math.floor(sorted.length * 0.88)]) / 2;
  return values.map((row, y) => Array.from(row, (v, x) => {
    if (!local) return v < middle ? 1 : 0;
    let low = 255, high = 0;
    for (let dy = -4; dy <= 4; dy++) for (let dx = -4; dx <= 4; dx++) { const w = values[y + dy]?.[x + dx]; if (w === w && w !== undefined) { if (w < low) low = w; if (w > high) high = w; } }
    return v < (low + high) / 2 ? 1 : 0;
  }));
}

const invert = (image) => ({ ...image, gray: image.gray.map((v) => 255 - v) });

/**
 * Looks for a code. Returns { found, code, points, size, inverted, values, modules }.
 * Without `code` a code was seen but not read, without `found` there was none.
 */
export function find(original, { quick = false } = {}) {
  let image = original, scale = 1;
  const longest = Math.max(image.width, image.height);
  if (longest > 1400) scale = 1400 / longest; else if (longest < 200) scale = Math.ceil(400 / longest);
  if (scale !== 1) image = resize(image, Math.round(image.width * scale), Math.round(image.height * scale));
  let seen = null;
  for (const inverted of quick ? [false] : [false, true]) {
    const picture = inverted ? invert(image) : image;
    for (const binary of [globalDark, localDark]) {
      const dark = binary(picture);
      for (const t of triples(finders(dark, picture.width, picture.height))) {
        const { corner: a, right: b, down: c } = t;
        const start = [[a.x, a.y], [b.x, b.y], [b.x + c.x - a.x, b.y + c.y - a.y], [c.x, c.y]];
        const guess = (Math.hypot(b.x - a.x, b.y - a.y) + Math.hypot(c.x - a.x, c.y - a.y)) / 2 / t.size + 7;
        const first = Math.max(1, Math.min(40, Math.round((guess - 17) / 4)));
        const fits = [0, -1, 1, -2, 2, -3, 3].map((d) => first + d).filter((v) => v >= 1 && v <= 40)
          .map((v) => ({ n: v * 4 + 17, ...fit(picture, start, v * 4 + 17, false) })).sort((p, q) => q.value - p.value).slice(0, 3);
        let good = null;
        for (const f of fits) for (const way of ['quick', 'fine', 'wide']) {
          // A wide search is only worth it where the three squares fit already
          if (way === 'wide' && clear(sample(picture, f.points, f.n)) < 0.35) break;
          const { points } = way === 'quick' ? f : way === 'fine' ? fit(picture, f.points, f.n, false, true) : fit(picture, start, f.n, true, true);
          const values = sample(picture, points, f.n);
          let best = null;
          for (const local of [false, true]) {
            const modules = threshold(values, local), code = readModules(modules);
            if (code && (!best || share(code) < share(best.code))) best = { code, modules };
          }
          const back = points.map((p) => p.map((v) => v / scale));
          const result = { found: true, ...best, points: back, size: f.n, inverted, values };
          // Wrong modules can also come from a fit that is a bit off, so the finer one gets a chance
          if (best && (!good || share(best.code) < share(good.code))) good = result;
          if (good && (way !== 'quick' || share(good.code) === 0 || quick)) return good;
          if (best) continue;
          // For a code that cannot be read, the attempt that fits best is shown
          const value = clear(values);
          if (!seen || value > seen.value) seen = { ...result, value, code: null, modules: threshold(values, false) };
        }
      }
    }
  }
  return seen && seen.value > 0.6 ? seen : { found: false };
}

// How well the fixed parts stand out, 1 for a perfect code. In noise it is far below.
function clear(values) {
  const fixed = fixedModules((values.length - 17) / 4), sums = [0, 0], counts = [0, 0], all = [];
  values.forEach((row, y) => row.forEach((v, x) => { if (v !== v) return; all.push(v); const f = fixed[y][x]; if (f === 0 || f === 1) { sums[f] += v; counts[f]++; } }));
  all.sort((a, b) => a - b);
  const range = all[Math.floor(all.length * 0.88)] - all[Math.floor(all.length * 0.12)];
  return range > 8 ? (sums[0] / counts[0] - sums[1] / counts[1]) / range : 0;
}

/** Which part of the reserve is used, 0 to 1, in the worst block. */
export const share = (code) => Math.max(...code.blocks.map((b) => b.wrong / b.allowed));
