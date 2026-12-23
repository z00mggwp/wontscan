import test from 'node:test';
import assert from 'node:assert/strict';
import QRCode from 'qrcode';
import { readModules, capacity } from '../src/qr.js';

const make = (text, options) => {
  const { modules } = QRCode.create(text, options), n = modules.size;
  return Array.from({ length: n }, (_, y) => Array.from({ length: n }, (_, x) => (modules.get(y, x) ? 1 : 0)));
};

test('reads all versions and levels of another program, and finds the same modules', () => {
  for (let version = 1; version <= 40; version++)
    for (const level of 'LMQH') {
      const text = 'x'.repeat(Math.max(1, capacity(version, level) - 4));
      const modules = make(text, { version, errorCorrectionLevel: level });
      const r = readModules(modules);
      assert.ok(r, `${version}${level}`);
      assert.equal(r.text, text);
      assert.equal(r.level, level);
      assert.deepEqual(r.ideal, modules, `modules of ${version}${level}`);
    }
});

test('all masks and kinds of text', () => {
  for (let maskPattern = 0; maskPattern < 8; maskPattern++)
    for (const text of ['0123456789012', 'HTTPS://EXAMPLE.COM/A', 'https://example.com/ğüşiöç?a=1', '12', '7', 'A'])
      assert.equal(readModules(make(text, { maskPattern }))?.text, text);
});

test('counts wrong codewords up to the limit', () => {
  const modules = make('https://example.com/menu', { version: 5, errorCorrectionLevel: 'H' });
  let state = 7;
  const random = (n) => (state = (state * 48271) % 2147483647) % n;
  for (let round = 0; round < 200; round++) {
    const m = modules.map((r) => r.slice());
    const flips = random(26);
    for (let i = 0; i < flips; i++) { const y = 9 + random(19), x = 9 + random(19); m[y][x] ^= 1; }
    const r = readModules(m);
    if (!r) { assert.ok(flips > 11, `${flips} flips are few enough`); continue; }
    assert.deepEqual(r.ideal, modules);
    assert.ok(r.blocks.reduce((s, b) => s + b.wrong, 0) <= flips);
  }
});
