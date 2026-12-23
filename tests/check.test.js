import test from 'node:test';
import assert from 'node:assert/strict';
import { check, checkText, tryHard } from '../src/check.js';
import { draw, modulesOf } from './draw.js';

const text = 'https://example.com/menu';
const ids = (options, m = modulesOf(text)) => check(draw(m, options)).issues.map((i) => `${i.id}:${i.level}`).filter((i) => !i.startsWith('text'));

test('a plain code has no issues', () => assert.deepEqual(ids({}), []));
test('each design mistake is found alone', () => {
  assert.deepEqual(ids({ dark: [255, 255, 255], light: [0, 0, 80] }), ['inverted:bad']);
  assert.deepEqual(ids({ dark: [250, 215, 90] }), ['contrast:bad']);
  assert.deepEqual(ids({ dark: [20, 60, 140] }), []);
  assert.deepEqual(ids({ scale: 2 }), ['pixels:warn']);
  assert.deepEqual(ids({ border: 0 }), ['cropped:note']);
  assert.deepEqual(ids({ alpha: 0 }), ['transparent:warn']);
  assert.deepEqual(ids({}, modulesOf('x'.repeat(300))), ['dense:warn']);
});
test('something beside the code', () => {
  const p = draw(modulesOf(text)), n = p.width;
  for (let y = 60; y < n - 60; y++) for (let x = n - 28; x < n; x++) p.data.set([0, 0, 0, 255], (y * n + x) * 4);
  const r = check(p);
  assert.deepEqual(r.issues.map((i) => i.id), ['border']);
  assert.equal(r.border.left, 4);
  assert.ok(r.border.right < 2);
});
test('wrong modules are where the logo is', () => {
  const r = check(draw(modulesOf(text, { errorCorrectionLevel: 'H' }), { logo: 0.25 }));
  assert.ok(r.wrong.length > 5 && r.wrong.every(([x, y]) => Math.abs(x - r.size / 2) < r.size * 0.16 && Math.abs(y - r.size / 2) < r.size * 0.16));
});
test('the text', () => {
  const level = (t) => checkText(t).map((i) => i.level).join();
  for (const good of [text, 'hello', 'WIFI:T:WPA;S:Cafe;P:a\\;b;;', 'WIFI:T:nopass;S:Cafe;;', 'tel:+4912345', 'mailto:a@example.com', 'BEGIN:VCARD', 'Version 1.2']) assert.equal(level(good), '', good);
  for (const bad of ['', 'www.example.com', 'example.com/menu', 'http://192.168.1.5/menu', 'https://localhost:3000', 'WIFI:T:WPA;P:x;;', 'WIFI:T:WPA;S:Cafe;;']) assert.equal(level(bad), 'bad', bad);
  for (const warn of ['https://example.com ', 'http://example.com', 'https://qrco.de/abc', 'https://www.bit.ly/x', 'WIFI:T:WPA;S:Cafe;P:a;b;']) assert.equal(level(warn), 'warn', warn);
});
test('a plain code takes as much as a plain code, a bad one less', async () => {
  const run = async (options, m) => { const r = check(draw(m, options)), out = {}; for await (const t of tryHard(r.image, r.find)) out[t.id] = [t.yours, t.possible]; return out; };
  const m = modulesOf(text, { errorCorrectionLevel: 'M' });
  const good = await run({}, m), pale = await run({ dark: [190, 190, 190], logo: 0.15 }, m);
  for (const [a, b] of Object.values(good)) { assert.equal(a, b); assert.ok(a >= 2); }
  assert.ok(pale.dark[0] < pale.dark[1]);
  assert.ok(pale.far[0] < pale.far[1]);
});
