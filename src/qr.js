// The inside of a QR code: from modules to text and back to the modules it should have had.

const EC_PER_BLOCK = {
  L: [7,10,15,20,26,18,20,24,30,18,20,24,26,30,22,24,28,30,28,28,28,28,30,30,26,28,30,30,30,30,30,30,30,30,30,30,30,30,30,30],
  M: [10,16,26,18,24,16,18,22,22,26,30,22,22,24,24,28,28,26,26,26,26,28,28,28,28,28,28,28,28,28,28,28,28,28,28,28,28,28,28,28],
  Q: [13,22,18,26,18,24,18,22,20,24,28,26,24,20,30,24,28,28,26,30,28,30,30,30,30,28,30,30,30,30,30,30,30,30,30,30,30,30,30,30],
  H: [17,28,22,16,22,28,26,26,24,28,24,28,22,24,24,30,28,28,26,28,30,24,30,30,30,30,30,30,30,30,30,30,30,30,30,30,30,30,30,30],
};
const BLOCKS = {
  L: [1,1,1,1,1,2,2,2,2,4,4,4,4,4,6,6,6,6,7,8,8,9,9,10,12,12,12,13,14,15,16,17,18,19,19,20,21,22,24,25],
  M: [1,1,1,2,2,4,4,4,5,5,5,8,9,9,10,10,11,13,14,16,17,17,18,20,21,23,25,26,28,29,31,33,35,37,38,40,43,45,47,49],
  Q: [1,1,2,2,4,4,6,6,8,8,8,10,12,16,12,17,16,18,21,20,23,23,25,27,29,34,34,35,38,40,43,45,48,51,53,56,59,62,65,68],
  H: [1,1,2,4,4,4,5,6,8,8,11,11,16,16,18,16,19,21,25,25,25,34,30,32,35,37,40,42,45,48,51,54,57,60,63,66,70,74,77,81],
};
const LEVEL_BITS = { 1: 'L', 0: 'M', 3: 'Q', 2: 'H' };

export function alignmentPositions(version) {
  if (version === 1) return [];
  const count = Math.floor(version / 7) + 2, last = version * 4 + 10;
  const step = version === 32 ? 26 : Math.ceil((last - 6) / (count - 1) / 2) * 2;
  const result = [6];
  for (let i = count - 2; i >= 0; i--) result.push(last - i * step);
  return result;
}

/** What is fixed in a code of this version: 1 dark, 0 light, -1 data, 2 format or version bits. */
export function fixedModules(version) {
  const n = version * 4 + 17, m = Array.from({ length: n }, () => new Int8Array(n).fill(-1));
  const set = (y, x, v) => { if (y >= 0 && x >= 0 && y < n && x < n) m[y][x] = v; };
  for (let i = 0; i < n; i++) { m[6][i] = m[i][6] = i % 2 ? 0 : 1; }
  for (const [cy, cx] of [[3, 3], [3, n - 4], [n - 4, 3]])
    for (let y = -4; y <= 4; y++) for (let x = -4; x <= 4; x++) {
      const d = Math.max(Math.abs(y), Math.abs(x));
      set(cy + y, cx + x, d === 2 || d === 4 ? 0 : 1);
    }
  const a = alignmentPositions(version), end = a.length - 1;
  a.forEach((cy, i) => a.forEach((cx, k) => {
    if ((i === 0 && k === 0) || (i === 0 && k === end) || (i === end && k === 0)) return;
    for (let y = -2; y <= 2; y++) for (let x = -2; x <= 2; x++) m[cy + y][cx + x] = Math.max(Math.abs(y), Math.abs(x)) === 1 ? 0 : 1;
  }));
  for (let i = 0; i < 9; i++) { if (i !== 6) { m[8][i] = 2; m[i][8] = 2; } }
  for (let i = 0; i < 8; i++) { m[8][n - 1 - i] = 2; m[n - 1 - i][8] = 2; }
  m[n - 8][8] = 1;
  if (version >= 7) for (let i = 0; i < 6; i++) for (let k = 0; k < 3; k++) { m[i][n - 11 + k] = 2; m[n - 11 + k][i] = 2; }
  return m;
}

function bch(value, bits, poly) {
  let r = value << bits;
  for (let i = 31 - Math.clz32(r); r && i >= bits; i = 31 - Math.clz32(r)) r ^= poly << (i - bits);
  return (value << bits) | r;
}

// The two places of the 15 format bits, highest bit first
function formatPlaces(n) {
  const a = [], b = [];
  for (let i = 0; i < 6; i++) a.push([8, i]);
  a.push([8, 7], [8, 8], [7, 8]);
  for (let i = 5; i >= 0; i--) a.push([i, 8]);
  for (let i = 0; i < 7; i++) b.push([n - 1 - i, 8]);
  for (let i = 7; i >= 0; i--) b.push([8, n - 1 - i]);
  return [a, b];
}

const ones = (v) => { let c = 0; while (v) { v &= v - 1; c++; } return c; };

function readFormat(modules) {
  const read = formatPlaces(modules.length).map((p) => p.reduce((v, [y, x]) => v * 2 + modules[y][x], 0));
  let best = { distance: 99 };
  for (let data = 0; data < 32; data++) {
    const code = bch(data, 10, 0x537) ^ 0x5412;
    for (const r of read) {
      const distance = ones(r ^ code);
      if (distance < best.distance) best = { distance, code, level: LEVEL_BITS[data >> 3], mask: data & 7 };
    }
  }
  return best.distance <= 3 ? best : null;
}

const MASKS = [
  (y, x) => (y + x) % 2 === 0, (y) => y % 2 === 0, (y, x) => x % 3 === 0, (y, x) => (y + x) % 3 === 0,
  (y, x) => ((y >> 1) + Math.floor(x / 3)) % 2 === 0, (y, x) => ((y * x) % 2) + ((y * x) % 3) === 0,
  (y, x) => (((y * x) % 2) + ((y * x) % 3)) % 2 === 0, (y, x) => (((y + x) % 2) + ((y * x) % 3)) % 2 === 0,
];

function dataPlaces(fixed) {
  const n = fixed.length, places = [];
  let up = true;
  for (let right = n - 1; right > 0; right -= 2) {
    if (right === 6) right = 5;
    for (let i = 0; i < n; i++) {
      const y = up ? n - 1 - i : i;
      for (const x of [right, right - 1]) if (fixed[y][x] === -1) places.push([y, x]);
    }
    up = !up;
  }
  return places;
}

// GF(256)
const EXP = new Uint8Array(512), LOG = new Uint8Array(256);
for (let i = 0, v = 1; i < 255; i++) { EXP[i] = EXP[i + 255] = v; LOG[v] = i; v = v & 128 ? (v << 1) ^ 0x11d : v << 1; }
const mul = (a, b) => (a && b ? EXP[LOG[a] + LOG[b]] : 0);
const inv = (a) => EXP[255 - LOG[a]];

/** Corrects a block in place. Returns the number of wrong codewords, or -1 if there are too many. */
export function correct(block, ec) {
  const syndromes = [];
  for (let i = 0; i < ec; i++) syndromes.push(block.reduce((s, b) => mul(s, EXP[i]) ^ b, 0));
  if (syndromes.every((s) => s === 0)) return 0;
  // Berlekamp-Massey, lowest power first
  let locator = [1], before = [1], errors = 0, shift = 1, last = 1;
  for (let i = 0; i < ec; i++) {
    let d = syndromes[i];
    for (let k = 1; k <= errors; k++) d ^= mul(locator[k] ?? 0, syndromes[i - k]);
    if (d === 0) { shift++; continue; }
    const old = locator.slice(), factor = mul(d, inv(last));
    before.forEach((c, k) => { locator[k + shift] = (locator[k + shift] ?? 0) ^ mul(c, factor); });
    for (let k = 0; k < locator.length; k++) locator[k] ??= 0;
    if (2 * errors <= i) { errors = i + 1 - errors; before = old; last = d; shift = 1; } else shift++;
  }
  if (errors > Math.floor(ec / 2)) return -1;
  const at = (poly, x) => poly.reduceRight((s, c) => mul(s, x) ^ c, 0);
  const evaluator = Array(ec).fill(0);
  for (let i = 0; i < ec; i++) for (let k = 0; k <= i && k < locator.length; k++) evaluator[i] ^= mul(locator[k], syndromes[i - k]);
  let found = 0;
  const fixed = block.slice();
  for (let i = 0; i < block.length; i++) {
    const power = block.length - 1 - i, x = EXP[(255 - (power % 255)) % 255];
    if (at(locator, x) !== 0) continue;
    let slope = 0;
    for (let k = 1; k < locator.length; k += 2) slope ^= mul(locator[k], k === 1 ? 1 : EXP[(LOG[x] * (k - 1)) % 255]);
    if (slope === 0) return -1;
    fixed[i] ^= mul(mul(EXP[power % 255], at(evaluator, x)), inv(slope));
    found++;
  }
  if (found !== errors) return -1;
  fixed.forEach((b, i) => { block[i] = b; });
  return errors;
}

const ALPHA = '0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZ $%*+-./:';

function decodeText(bytes, version) {
  let at = 0;
  const left = () => bytes.length * 8 - at;
  const take = (n) => {
    if (n > left()) throw new Error('The data ends too early.');
    let v = 0;
    for (let i = 0; i < n; i++, at++) v = v * 2 + ((bytes[at >> 3] >> (7 - (at & 7))) & 1);
    return v;
  };
  const size = version < 10 ? 0 : version < 27 ? 1 : 2, modes = [];
  let text = '', charset = null;
  while (left() >= 4) {
    const mode = take(4);
    if (mode === 0) break;
    if (mode === 1) {
      let n = take([10, 12, 14][size]);
      modes.push('numeric');
      for (; n >= 3; n -= 3) text += String(take(10)).padStart(3, '0');
      if (n === 2) text += String(take(7)).padStart(2, '0');
      if (n === 1) text += take(4);
    } else if (mode === 2) {
      let n = take([9, 11, 13][size]);
      modes.push('alphanumeric');
      for (; n >= 2; n -= 2) { const v = take(11); text += ALPHA[Math.floor(v / 45)] + ALPHA[v % 45]; }
      if (n) text += ALPHA[take(6)];
    } else if (mode === 4) {
      const n = take(size ? 16 : 8), raw = new Uint8Array(n);
      modes.push('bytes');
      for (let i = 0; i < n; i++) raw[i] = take(8);
      let name = charset ?? 'utf-8';
      try { text += new TextDecoder(name, { fatal: true }).decode(raw); } catch { text += new TextDecoder('iso-8859-1').decode(raw); }
    } else if (mode === 8) {
      const n = take([8, 10, 12][size]), raw = [];
      modes.push('kanji');
      for (let i = 0; i < n; i++) {
        const v = take(13), w = (Math.floor(v / 0xc0) << 8) | v % 0xc0, s = w + (w < 0x1f00 ? 0x8140 : 0xc140);
        raw.push(s >> 8, s & 255);
      }
      text += new TextDecoder('shift_jis').decode(new Uint8Array(raw));
    } else if (mode === 7) {
      let v = take(8);
      if (v & 128) v = v & 64 ? ((v & 31) << 16) | take(16) : ((v & 63) << 8) | take(8);
      charset = { 3: 'iso-8859-1', 20: 'shift_jis', 26: 'utf-8' }[v] ?? null;
    } else if (mode === 3) { take(16); modes.push('one of several codes'); }
    else if (mode === 5) modes.push('GS1');
    else if (mode === 9) { take(8); modes.push('GS1'); }
    else throw new Error('Unknown kind of data.');
  }
  return { text, modes };
}

/** How many bytes of data fit. */
export function capacity(version, level) {
  const total = dataPlaces(fixedModules(version)).length >> 3;
  return total - EC_PER_BLOCK[level][version - 1] * BLOCKS[level][version - 1];
}

/**
 * Reads a square of modules (1 dark, 0 light). Returns null if it is not readable, otherwise the text,
 * the blocks with { wrong, allowed } and `ideal`: the modules as they should be.
 */
export function readModules(modules) {
  const n = modules.length, version = (n - 17) / 4;
  if (!Number.isInteger(version) || version < 1 || version > 40) return null;
  const format = readFormat(modules);
  if (!format) return null;
  const { level, mask, code } = format, fixed = fixedModules(version), places = dataPlaces(fixed), flip = MASKS[mask];
  const total = places.length >> 3, words = new Uint8Array(total);
  for (let i = 0; i < total * 8; i++) { const [y, x] = places[i]; words[i >> 3] = (words[i >> 3] << 1) | (modules[y][x] ^ (flip(y, x) ? 1 : 0)); }

  const count = BLOCKS[level][version - 1], ec = EC_PER_BLOCK[level][version - 1];
  const short = Math.floor(total / count), long = total % count;
  // For each block the indices of its codewords in the stream
  const index = Array.from({ length: count }, () => []);
  let p = 0;
  for (let i = 0; i <= short - ec; i++) for (let b = 0; b < count; b++) if (i < short - ec || b >= count - long) index[b].push(p++);
  for (let i = 0; i < ec; i++) for (let b = 0; b < count; b++) index[b].push(p++);

  const blocks = [], data = [], right = new Uint8Array(words);
  for (const places of index) {
    const block = places.map((i) => words[i]), wrong = correct(block, ec);
    if (wrong < 0) return null;
    blocks.push({ wrong, allowed: ec >> 1 });
    places.forEach((i, k) => { right[i] = block[k]; });
    data.push(...block.slice(0, block.length - ec));
  }
  let content;
  try { content = decodeText(data, version); } catch { return null; }

  const ideal = fixed.map((row) => Array.from(row, (v) => (v === 1 ? 1 : 0)));
  places.forEach(([y, x], i) => { ideal[y][x] = (i < total * 8 ? (right[i >> 3] >> (7 - (i & 7))) & 1 : 0) ^ (flip(y, x) ? 1 : 0); });
  for (const place of formatPlaces(n)) place.forEach(([y, x], i) => { ideal[y][x] = (code >> (14 - i)) & 1; });
  if (version >= 7) {
    const bits = bch(version, 12, 0x1f25);
    for (let i = 0; i < 18; i++) { const a = Math.floor(i / 3), b = n - 11 + (i % 3), v = (bits >> i) & 1; ideal[a][b] = v; ideal[b][a] = v; }
  }
  return { version, level, mask, blocks, ideal, bytes: data.length, ...content };
}
