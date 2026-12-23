#!/usr/bin/env node
// wontscan FILE.png...  Checks PNG pictures. The exit code is 1 if one of them has a serious problem.
import { readFileSync } from 'node:fs';
import { check } from './src/check.js';
import { readPng } from './src/png.js';

const files = process.argv.slice(2).filter((a) => !a.startsWith('--')), json = process.argv.includes('--json');
if (!files.length) {
  console.error('wontscan FILE.png... [--json]\n\nChecks QR codes before you print them. Exit code: 0 fine or only hints, 1 a serious problem, 2 a file cannot be read.');
  process.exit(2);
}
let exit = 0;
const all = [];
for (const file of files) {
  let r;
  try { r = check(readPng(readFileSync(file))); } catch (e) { console.error(`${file}: ${e.message}`); exit = 2; continue; }
  if (exit < 2 && r.issues.some((i) => i.level === 'bad')) exit = 1;
  if (json) { all.push({ file, text: r.code?.text ?? null, version: r.code?.version, level: r.code?.level, reserveUsed: r.share, contrast: r.contrast, border: r.border, issues: r.issues }); continue; }
  console.log(`${file}: ${r.code ? r.code.text : 'not readable'}`);
  if (r.code) console.log(`  ${r.size} x ${r.size} modules, error correction ${r.code.level}, ${Math.round(r.share * 100)} % of the reserve used, contrast ${Math.round(r.contrast * 100)} %`);
  for (const i of r.issues) console.log(`  ${{ bad: 'PROBLEM', warn: 'WARNING', note: 'NOTE   ' }[i.level]} ${i.title}\n          ${i.why}\n          ${i.fix}`);
  if (!r.issues.length) console.log('  Nothing to complain about.');
}
if (json) console.log(JSON.stringify(all, null, 2));
process.exitCode = exit;
