import test from 'node:test';
import assert from 'node:assert/strict';
import { find, share, toGray } from '../src/find.js';
import { draw, modulesOf } from './draw.js';

const text = 'https://example.com/menu?table=12';
const read = (options, modules = modulesOf(text)) => find(toGray(draw(modules, options)));

for (const [name, options] of Object.entries({
  plain: {}, 'one pixel for each module': { scale: 1 }, 'two pixels': { scale: 2 }, large: { scale: 40 }, 'no border': { border: 0 }, 'upside down': { angle: 180 },
  'turned by 7': { angle: 7 }, 'turned by 45': { angle: 45 }, 'turned by 100': { angle: 100 }, dots: { dots: true }, inverted: { dark: [255, 255, 255], light: [20, 20, 60] },
  'weak contrast': { dark: [150, 150, 150], light: [200, 200, 200] },
}))
  test(name, () => {
    const r = read(options);
    assert.equal(r.code?.text, text);
    assert.equal(share(r.code), 0);
    assert.equal(r.inverted, name === 'inverted');
  });

test('all versions', () => {
  for (let version = 3; version <= 40; version += 1) assert.equal(read({ scale: 5 }, modulesOf(text, { version }))?.code?.version, version);
});

test('a logo uses up the reserve', () => {
  const m = modulesOf(text, { errorCorrectionLevel: 'H' });
  const small = read({ logo: 0.15 }, m), large = read({ logo: 0.27 }, m), huge = read({ logo: 0.5 }, m);
  assert.ok(share(small.code) > 0 && share(small.code) < share(large.code), `${share(small.code)} ${large.code && share(large.code)}`);
  assert.equal(huge.found, true);
  assert.equal(huge.code, null);
});

test('no code', () => {
  assert.equal(find({ width: 300, height: 200, gray: new Float32Array(60000).fill(255) }).found, false);
  let s = 1;
  assert.equal(find({ width: 300, height: 300, gray: Float32Array.from({ length: 90000 }, () => (s = (s * 48271) % 2147483647) % 256) }).found, false);
});
