import test from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import QRCode from 'qrcode';

test('the command', async () => {
  const dir = mkdtempSync(join(tmpdir(), 'wontscan-'));
  try {
    const good = join(dir, 'good.png'), pale = join(dir, 'pale.png'), other = join(dir, 'other.png');
    await QRCode.toFile(good, 'https://example.com/a', { scale: 8 });
    await QRCode.toFile(pale, 'https://example.com/a', { scale: 8, color: { dark: '#dddddd' } });
    writeFileSync(other, 'hello');
    const run = (...a) => spawnSync(process.execPath, ['cli.js', ...a], { encoding: 'utf8' });
    const a = run(good), b = run(good, pale, '--json'), c = run(other), d = run();
    assert.equal(a.status, 0, a.stderr);
    assert.match(a.stdout, /https:\/\/example.com\/a[\s\S]*Nothing to complain/);
    assert.equal(b.status, 1);
    assert.deepEqual(JSON.parse(b.stdout).map((r) => r.issues.map((i) => i.id)), [[], ['contrast']]);
    assert.equal(c.status, 2);
    assert.match(c.stderr, /not a PNG/);
    assert.equal(d.status, 2);
  } finally { rmSync(dir, { recursive: true }); }
});
