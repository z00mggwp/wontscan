// Reads PNG files with what Node has on board.
import { inflateSync } from 'node:zlib';

export function readPng(file) {
  if (file.length < 33 || file.readUInt32BE(0) !== 0x89504e47) throw new Error('This is not a PNG file. The web page also takes JPG, WebP and SVG.');
  let at = 8, head, palette, clear;
  const parts = [];
  while (at + 8 <= file.length) {
    const size = file.readUInt32BE(at), type = file.toString('latin1', at + 4, at + 8), body = file.subarray(at + 8, at + 8 + size);
    if (type === 'IHDR') head = { width: body.readUInt32BE(0), height: body.readUInt32BE(4), depth: body[8], color: body[9], interlaced: body[12] };
    if (type === 'PLTE') palette = body;
    if (type === 'tRNS') clear = body;
    if (type === 'IDAT') parts.push(body);
    if (type === 'IEND') break;
    at += size + 12;
  }
  const { width, height, depth, color, interlaced } = head;
  if (interlaced) throw new Error('Interlaced PNG files are not supported. Please save it without.');
  if (width * height > 1e8) throw new Error('The picture is too large.');
  const channels = { 0: 1, 2: 3, 3: 1, 4: 2, 6: 4 }[color], bpp = Math.max(1, (channels * depth) >> 3), line = Math.ceil((width * channels * depth) / 8);
  const raw = inflateSync(Buffer.concat(parts)), rows = Buffer.alloc(line * height), data = new Uint8ClampedArray(width * height * 4);
  if (raw.length < (line + 1) * height) throw new Error('The file is not complete.');
  for (let y = 0; y < height; y++) {
    const filter = raw[y * (line + 1)];
    for (let i = 0; i < line; i++) {
      const a = i >= bpp ? rows[y * line + i - bpp] : 0, b = y ? rows[(y - 1) * line + i] : 0, c = i >= bpp && y ? rows[(y - 1) * line + i - bpp] : 0;
      const p = a + b - c, pa = Math.abs(p - a), pb = Math.abs(p - b), pc = Math.abs(p - c);
      const guess = [0, a, b, (a + b) >> 1, pa <= pb && pa <= pc ? a : pb <= pc ? b : c][filter];
      rows[y * line + i] = raw[y * (line + 1) + 1 + i] + guess;
    }
  }
  const max = 2 ** depth - 1;
  const value = (y, i) => {
    if (depth === 8) return rows[y * line + i];
    if (depth === 16) return rows[y * line + i * 2];
    return (rows[y * line + ((i * depth) >> 3)] >> (8 - depth - ((i * depth) & 7))) & max;
  };
  for (let y = 0; y < height; y++) for (let x = 0; x < width; x++) {
    const o = (y * width + x) * 4, v = value(y, x * channels);
    if (color === 3) { data.set(palette.subarray(v * 3, v * 3 + 3), o); data[o + 3] = clear?.[v] ?? 255; continue; }
    const g = depth < 8 ? (v * 255) / max : v;
    if (channels < 3) { data[o] = data[o + 1] = data[o + 2] = g; data[o + 3] = channels === 2 ? value(y, x * 2 + 1) : clear && depth <= 8 && clear.readUInt16BE(0) === v ? 0 : 255; }
    else { for (let k = 0; k < 3; k++) data[o + k] = value(y, x * channels + k); data[o + 3] = channels === 4 ? value(y, x * 4 + 3) : 255; }
  }
  return { width, height, data };
}
