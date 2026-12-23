// Makes the pictures in examples/. node tools/examples.js
import { writeFileSync } from 'node:fs';
import { crc32, deflateSync } from 'node:zlib';
import { draw, modulesOf } from '../tests/draw.js';

function png({ width, height, data }) {
  const raw = Buffer.alloc((width * 4 + 1) * height);
  for (let y = 0; y < height; y++) Buffer.from(data.buffer, y * width * 4, width * 4).copy(raw, y * (width * 4 + 1) + 1);
  const part = (type, body) => { const b = Buffer.concat([Buffer.from(type), body]), o = Buffer.alloc(b.length + 8); o.writeUInt32BE(body.length); b.copy(o, 4); o.writeUInt32BE(crc32(b), b.length + 4); return o; };
  const head = Buffer.alloc(13); head.writeUInt32BE(width); head.writeUInt32BE(height, 4); head[8] = 8; head[9] = 6;
  return Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), part('IHDR', head), part('IDAT', deflateSync(raw)), part('IEND', Buffer.alloc(0))]);
}
const url = 'https://example.com/menu';
const save = (name, picture) => writeFileSync(new URL(`../examples/${name}.png`, import.meta.url), png(picture));
save('logo', draw(modulesOf(url, { errorCorrectionLevel: 'Q' }), { scale: 16, logo: 0.31, dots: true, dark: [22, 40, 92] }));
save('pale', draw(modulesOf('www.example.com/menu'), { scale: 16, dark: [244, 176, 60], light: [255, 250, 240] }));
save('plain', draw(modulesOf(url), { scale: 16 }));
const tight = draw(modulesOf('https://qrco.de/spring-offer'), { scale: 16 });
for (let y = 0; y < tight.height; y++) for (let x = 0; x < tight.width; x++) if (y > tight.height - 56 || x > tight.width - 56) tight.data.set([120, 20, 40, 255], (y * tight.width + x) * 4);
save('tight', tight);
// Two codes that look the same: the logo is 34 % and 36 % of the width. Only the left one can be read
const pair = [0.34, 0.36].map((logo) => draw(modulesOf(url, { errorCorrectionLevel: 'Q' }), { scale: 8, logo, dots: true, dark: [22, 40, 92] }));
const w = pair[0].width, gap = 24, both = { width: 2 * w + gap, height: w, data: new Uint8ClampedArray((2 * w + gap) * w * 4) };
pair.forEach((p, i) => { for (let y = 0; y < w; y++) both.data.set(p.data.subarray(y * w * 4, (y + 1) * w * 4), (y * both.width + i * (w + gap)) * 4); });
writeFileSync(new URL('../docs/which.png', import.meta.url), png(both));
