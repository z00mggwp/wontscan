// Makes the code harder to read, step by step, and compares it with a plain black and white code of the same text.
import { find, mapper, resize } from './find.js';

const PX = 8, BORDER = 4;

/** The code straight from the front, 8 pixels for each module, with what is around it. */
export function straighten(image, points, n) {
  const map = mapper(points, n), size = (n + 2 * BORDER) * PX, gray = new Float32Array(size * size);
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
    const [px, py] = map((x + 0.5) / PX - BORDER, (y + 0.5) / PX - BORDER).map(Math.floor);
    // What is outside of the picture counts as white paper
    gray[y * size + x] = px < 0 || py < 0 || px >= image.width || py >= image.height ? 255 : image.gray[py * image.width + px];
  }
  return { width: size, height: size, gray };
}

export function plain(modules) {
  const size = (modules.length + 2 * BORDER) * PX, gray = new Float32Array(size * size);
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) gray[y * size + x] = modules[Math.floor(y / PX) - BORDER]?.[Math.floor(x / PX) - BORDER] ? 0 : 255;
  return { width: size, height: size, gray };
}

export function blur(image, sigma) {
  const r = Math.ceil(sigma * 2.5), kernel = [];
  for (let i = -r; i <= r; i++) kernel.push(Math.exp(-(i * i) / (2 * sigma * sigma)));
  const sum = kernel.reduce((a, b) => a + b);
  const pass = (from, step, along, across, stride) => {
    const to = new Float32Array(from.length);
    for (let a = 0; a < across; a++) for (let i = 0; i < along; i++) {
      let s = 0;
      for (let k = -r; k <= r; k++) s += from[a * stride + Math.max(0, Math.min(along - 1, i + k)) * step] * kernel[k + r];
      to[a * stride + i * step] = s / sum;
    }
    return to;
  };
  const { width, height } = image;
  return { width, height, gray: pass(pass(image.gray, 1, width, height, width), width, height, width, 1) };
}

export function noise(image, sigma) {
  let state = 4711;
  const random = () => (state = (state * 48271) % 2147483647) / 2147483647;
  // One value for four pixels, or it would only be noise for the eye
  const w = Math.ceil(image.width / 4), h = Math.ceil(image.height / 4), n = Float32Array.from({ length: w * h }, () => (random() + random() + random() + random() - 2) * 1.73 * sigma);
  return { ...image, gray: image.gray.map((v, i) => Math.max(0, Math.min(255, 128 + (v - 128) * 0.5 + n[Math.floor(i / image.width / 4) * w + Math.floor((i % image.width) / 4)]))) };
}

export function tilt(image, degrees) {
  const { width, height } = image, a = (degrees * Math.PI) / 180, distance = 2.2, out = new Float32Array(width * height).fill(200);
  for (let y = 0; y < height; y++) for (let x = 0; x < width; x++) {
    const u = (x + 0.5) / width - 0.5, v = (y + 0.5) / height - 0.5;
    const d = u / (Math.cos(a) - (u * Math.sin(a)) / distance), w = v * (1 + (d * Math.sin(a)) / distance);
    const px = Math.floor((d + 0.5) * width), py = Math.floor((w + 0.5) * height);
    if (px >= 0 && py >= 0 && px < width && py < height) out[y * width + x] = image.gray[py * width + px];
  }
  return { width, height, gray: out };
}

export const TRIALS = [
  { id: 'far', name: 'From far away', steps: [4, 3, 2.5, 2, 1.7, 1.5, 1.3], unit: 'pixels for each module',
    apply: (image, step) => { const size = Math.round((image.width / PX) * step); return resize(image, size, size); } },
  { id: 'blur', name: 'Out of focus', steps: [0.3, 0.45, 0.6, 0.75, 0.9, 1.05], unit: 'modules of blur', apply: (image, step) => blur(image, step * PX) },
  { id: 'dark', name: 'In bad light', steps: [10, 20, 30, 40, 50, 60, 75], unit: 'of noise', apply: noise },
  { id: 'tilt', name: 'From the side', steps: [20, 35, 45, 55, 62, 68], unit: 'degrees', apply: tilt },
];

const survived = (trial, image, text) => {
  let n = 0;
  for (const step of trial.steps) { if (find(trial.apply(image, step), { quick: true }).code?.text !== text) break; n++; }
  return n;
};

/** One trial: how many steps this code and a plain one survive. `pause` lets a page breathe in between. */
export async function* tryHard(image, found, pause = async () => {}) {
  const flat = straighten(found.inverted ? { ...image, gray: image.gray.map((v) => 255 - v) } : image, found.points, found.size), best = plain(found.code.ideal);
  for (const trial of TRIALS) {
    await pause();
    const yours = survived(trial, flat, found.code.text);
    await pause();
    const possible = Math.max(yours, survived(trial, best, found.code.text));
    // The picture shows the last step that a plain code can take
    yield { id: trial.id, name: trial.name, yours, possible, steps: trial.steps, unit: trial.unit, picture: trial.apply(flat, trial.steps[Math.max(0, possible - 1)]) };
  }
}
