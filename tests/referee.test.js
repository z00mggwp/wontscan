// The same bad pictures for this reader and for jsQR. What jsQR reads must be read here too, nearly always.
import test from 'node:test';
import assert from 'node:assert/strict';
import jsQR from 'jsqr';
import { find } from '../src/find.js';
import { blur, noise, plain, tilt } from '../src/trials.js';
import { modulesOf } from './draw.js';

test('200 bad pictures', (t) => {
  let state = 99, both = 0, ours = 0, theirs = 0, wrong = 0;
  const random = () => (state = (state * 48271) % 2147483647) / 2147483647;
  for (let i = 0; i < 200; i++) {
    const text = 'https://example.com/' + 'abc123/'.repeat(1 + Math.floor(random() * 12));
    let p = plain(modulesOf(text, { errorCorrectionLevel: 'LMQH'[Math.floor(random() * 4)] }));
    p = tilt(p, random() * 50);
    p = blur(p, 0.5 + random() * 3.5);
    p = noise(p, random() * 28);
    const data = new Uint8ClampedArray(p.gray.length * 4);
    p.gray.forEach((v, k) => data.set([v, v, v, 255], k * 4));
    const a = find(p, { quick: true }).code?.text, b = jsQR(data, p.width, p.height)?.data;
    if (a && a !== text) wrong++;
    if (a && b) both++; else if (a) ours++; else if (b) theirs++;
  }
  t.diagnostic(`both ${both}, only this one ${ours}, only jsQR ${theirs}, wrong text ${wrong}`);
  assert.equal(wrong, 0);
  assert.ok(theirs <= 6, `${theirs} only read by jsQR`);
});
