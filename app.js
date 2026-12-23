import { mapper } from './src/find.js';
import { printWidth } from './src/check.js';

const $ = (id) => document.getElementById(id);
const el = (tag, attributes = {}, ...children) => { const e = Object.assign(document.createElement(tag), attributes); e.append(...children); return e; };
let worker, picture, result, waiting;

function say(text) {
  $('message').textContent = text;
  $('message').hidden = false;
  clearTimeout(waiting);
  waiting = setTimeout(() => { $('message').hidden = true; }, 6000);
}

async function load(source) {
  $('message').hidden = true;
  const url = typeof source === 'string' ? source : URL.createObjectURL(source), image = new Image();
  try { image.src = url; await image.decode(); } catch { say('This file cannot be opened as a picture. PNG, JPG, WebP and SVG work.'); return; } finally { if (url !== source) URL.revokeObjectURL(url); }
  let width = image.naturalWidth || 1000, height = image.naturalHeight || 1000;
  // An SVG has no size of its own, and more than 2000 pixels only take time
  const svg = source.type === 'image/svg+xml', factor = svg ? 1000 / Math.max(width, height) : Math.min(1, 2000 / Math.max(width, height));
  width = Math.max(1, Math.round(width * factor)); height = Math.max(1, Math.round(height * factor));
  const canvas = el('canvas', { width, height }), context = canvas.getContext('2d', { willReadFrequently: true });
  context.drawImage(image, 0, 0, width, height);
  picture = canvas;
  result = null;
  worker?.terminate();
  worker = new Worker('./worker.js', { type: 'module' });
  worker.onmessage = ({ data }) => ({ check: () => show(data.result), trial: () => showTrial(data.trial), done() {}, error: () => say(data.message) })[data.kind]();
  worker.onerror = () => say('The check could not be started. Please use a current browser.');
  worker.postMessage(context.getImageData(0, 0, width, height));
}

function show(r) {
  result = r;
  const bad = r.issues.filter((i) => i.level === 'bad').length, warn = r.issues.filter((i) => i.level === 'warn').length;
  $('verdict').textContent = !r.found ? 'No code found.' : !r.code ? 'It does not scan.' : bad ? 'Do not print this yet.' : warn ? 'It scans, but it could be better.' : 'Good to print.';
  $('text').textContent = r.code?.text ?? '';
  $('facts').replaceChildren(...(r.code ? [
    ['Reserve used', `${Math.round(r.share * 100)} %`], ['Contrast', `${Math.round(r.contrast * 100)} %`], ['Modules', `${r.size} x ${r.size}`], ['Error correction', r.code.level],
  ] : []).map(([name, value]) => el('div', {}, el('dt', { textContent: name }), el('dd', { textContent: value }))));
  $('issues').replaceChildren(...r.issues.map((i) => el('li', { className: i.level },
    el('div', {}, el('h3', { textContent: i.title }), el('p', { textContent: i.why }), el('p', { className: 'fix', textContent: i.fix })))));
  $('trials-part').hidden = $('print-part').hidden = !r.code;
  $('trials').replaceChildren(...['From far away', 'Out of focus', 'In bad light', 'From the side'].map((name) => el('div', {}, el('div', { className: 'waiting' }), el('h3', { textContent: name }), el('p', { className: 'quiet', textContent: 'Trying…' }))));
  const n = r.wrong?.length ?? 0;
  $('overlay-label').hidden = !n;
  $('overlay-label').lastElementChild.textContent = `Mark the ${n} ${n === 1 ? 'module that is' : 'modules that are'} wrong`;
  $('start').hidden = true;
  $('report').hidden = false;
  paint(); size();
  scrollTo(0, 0);
}

function paint() {
  const canvas = $('picture'), scale = Math.max(1, Math.ceil(900 / Math.max(picture.width, picture.height)));
  canvas.width = picture.width * scale; canvas.height = picture.height * scale;
  const c = canvas.getContext('2d');
  c.imageSmoothingEnabled = false;
  c.drawImage(picture, 0, 0, canvas.width, canvas.height);
  canvas.setAttribute('aria-label', `Your picture${result.wrong?.length ? `, with ${result.wrong.length} wrong modules` : ''}`);
  if (!result.wrong?.length || !$('overlay').checked) return;
  const map = mapper(result.points, result.size);
  const quad = (x, y, inset) => { c.beginPath(); for (const [dx, dy] of [[inset, inset], [1 - inset, inset], [1 - inset, 1 - inset], [inset, 1 - inset]]) c.lineTo(...map(x + dx, y + dy).map((v) => v * scale)); c.closePath(); };
  for (const [x, y] of result.wrong) { quad(x, y, 0); c.fillStyle = '#fff'; c.fill(); quad(x, y, 0.12); c.fillStyle = '#d6006c'; c.fill(); }
}

const ORDER = ['far', 'blur', 'dark', 'tilt'];
function showTrial(t) {
  const { width, height, gray } = t.picture, canvas = el('canvas', { width, height }), data = new ImageData(width, height);
  gray.forEach((v, i) => { data.data.fill(v, i * 4, i * 4 + 3); data.data[i * 4 + 3] = 255; });
  canvas.getContext('2d').putImageData(data, 0, 0);
  const steps = el('div', { className: 'steps' }, ...t.steps.map((_, i) => el('i', { className: i < t.yours ? 'yours' : i < t.possible ? 'possible' : '' })));
  steps.setAttribute('aria-hidden', 'true');
  const words = t.yours >= t.possible ? 'As good as a plain code' : t.yours === 0 ? 'Not even the easiest step' : `${t.yours} of ${t.possible} steps`;
  $('trials').children[ORDER.indexOf(t.id)].replaceChildren(canvas, el('h3', { textContent: t.name }), steps, el('p', { textContent: words }));
}

function size() {
  const cm = Number($('distance').value);
  $('width').textContent = result?.code && cm > 0 ? `${(printWidth(result.size, cm) / 10).toFixed(1)} cm` : '…';
}

$('file').onchange = (e) => { if (e.target.files[0]) load(e.target.files[0]); e.target.value = ''; };
$('overlay').onchange = paint;
$('distance').oninput = size;
$('again').onclick = () => { worker?.terminate(); $('report').hidden = true; $('start').hidden = false; $('file').focus(); };
for (const b of document.querySelectorAll('[data-example]')) b.onclick = () => load(`examples/${b.dataset.example}.png`);
const example = new URLSearchParams(location.search).get('example');
if (['logo', 'pale', 'tight', 'plain'].includes(example)) load(`examples/${example}.png`);
addEventListener('dragover', (e) => { e.preventDefault(); $('drop').classList.add('over'); });
addEventListener('dragleave', (e) => { if (!e.relatedTarget) $('drop').classList.remove('over'); });
addEventListener('drop', (e) => { e.preventDefault(); $('drop').classList.remove('over'); const f = e.dataTransfer.files[0]; if (f) load(f); });
addEventListener('paste', (e) => { const f = [...e.clipboardData.files][0]; if (f) load(f); });
