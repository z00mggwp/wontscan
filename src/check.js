// What is wrong with a code, in words.
import { find, sample, share, toGray } from './find.js';
import { capacity } from './qr.js';

export { tryHard } from './trials.js';
export { toGray } from './find.js';

const percent = (v) => `${Math.round(v * 100)} %`;
const median = (list) => { const s = list.filter((v) => v === v).sort((a, b) => a - b); return s.length ? s[s.length >> 1] : NaN; };
// From the number in the file to the light that the paper gives back
const light = (v) => ((v / 255 + 0.055) / 1.055) ** 2.4;

const SERVICES = ['qrco.de', 'q-r.to', 'l.ead.me', 'me-qr.com', 'scnv.io', 'qr.io', 'flowcode.com', 'bit.ly', 'tinyurl.com', 't.ly', 'rebrand.ly', 'is.gd', 'cutt.ly'];

/** What the text of the code says. Returns a list of { level, title, why, fix }. */
export function checkText(text) {
  const out = [], add = (level, title, why, fix) => out.push({ level, title, why, fix });
  if (text === '') add('bad', 'The code is empty', 'It has no text in it.', 'Make it again with an address.');
  else if (text !== text.trim()) add('warn', 'There is a space or a new line around the text', 'Some phones then show it as text and not as a link.', 'Make the code again without it.');
  const trimmed = text.trim();
  if (/^wifi:/i.test(trimmed)) {
    const fields = {};
    for (const m of trimmed.slice(5).matchAll(/([A-Z]\w*):((?:\\.|[^;\\])*);/gi)) fields[m[1].toUpperCase()] = m[2];
    if (!fields.S) add('bad', 'The Wi-Fi name is missing', 'A Wi-Fi code needs S: with the name of the network.', 'Write WIFI:T:WPA;S:name;P:password;;');
    else if (!trimmed.endsWith(';;')) add('warn', 'The Wi-Fi code does not end with ;;', 'Usually that means that a character like ; or : in the name or password is not escaped.', 'Write \\; \\: \\, and \\\\ for these characters.');
    else if (/^(wpa|wep|sae)/i.test(fields.T ?? '') && !fields.P) add('bad', 'The Wi-Fi password is missing', `The network is marked as ${fields.T}, but there is no P: field.`, 'Add P: with the password.');
    return out;
  }
  let url = null;
  if (/^https?:/i.test(trimmed)) { try { url = new URL(trimmed); } catch { add('bad', 'The address is broken', 'A phone cannot open it.', 'Check it for typing errors.'); } }
  else if (/^(www\.|[a-z0-9-]+(\.[a-z0-9-]+)*\.(com|net|org|io|de|fr|es|it|uk|tr|nl|eu|app|dev|shop)(\/|$))/i.test(trimmed))
    add('bad', 'The address has no https:// in front', 'Many phones show it as text or search for it, and do not open it.', `Use https://${trimmed}`);
  if (url) {
    const host = url.hostname.toLowerCase(), plain = host.replace(/^www\./, '');
    if (host === 'localhost' || /\.(local|localhost|test|internal|lan)$/.test(host) || /^(127\.|10\.|192\.168\.|169\.254\.|172\.(1[6-9]|2\d|3[01])\.)/.test(host) || host === '[::1]')
      add('bad', 'The address only works on your own network', `Nobody else can open ${host}.`, 'Use the public address.');
    else if (SERVICES.some((s) => plain === s || plain.endsWith(`.${s}`)))
      add('warn', `The code leads to ${plain} first`, 'If that service stops, or your plan with it ends, every printed code is dead. You cannot change that afterwards.', 'For print, put your own address into the code, for example yoursite.com/menu, and redirect it yourself.');
    else if (url.protocol === 'http:') add('warn', 'The address starts with http://', 'Some browsers warn before they open it.', 'Use https:// if the site has it.');
  }
  return out;
}

/** The smallest width in millimetres, without the border, for a distance in centimetres. A rule of thumb. */
export function printWidth(size, distance = 30) {
  return Math.ceil(size * Math.max(0.4, (distance * 10) / 290));
}

/**
 * Checks an RGBA picture. Returns { found, code, share, issues, wrong, ... }.
 * `wrong` holds the modules that differ from what they should be, as [x, y].
 */
export function check(picture) {
  const image = toGray(picture), f = find(image), issues = [];
  const add = (id, level, title, why, fix) => issues.push({ id, level, title, why, fix });
  if (!f.found) {
    add('none', 'bad', 'There is no QR code to be seen', 'The three squares in the corners are missing, covered or too small. A reader looks for them first.', 'Leave the three squares plain, and use a larger picture.');
    return { found: false, issues, image };
  }
  const { size: n, points, code, inverted } = f;
  const values = sample(image, points, n, 4), at = (y, x) => values[y + 4][x + 4];
  const truth = code ? code.ideal : f.modules, dark = [], bright = [];
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) (truth[y][x] ? dark : bright).push(at(y, x));
  const d = median(dark), l = median(bright), contrast = Math.abs(light(l) - light(d));
  const wrong = [];
  if (code) for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) if (code.ideal[y][x] !== f.modules[y][x]) wrong.push([x, y]);
  const used = code ? share(code) : 1;

  if (!code) add('unreadable', 'bad', 'The squares are there, but the rest cannot be read', 'Too many modules are covered, changed or unclear. The reserve of the code is not enough.', 'Make the logo smaller, or make the code again with error correction H.');
  else if (used > 0.6) add('reserve', 'bad', `${percent(used)} of the reserve is gone before it is printed`, 'A code can repair some damage. Here the design uses it up, so a scratch, a fold or a reflection is enough to stop it.', code.level === 'H' ? 'Make the logo smaller.' : `Make the logo smaller, or use error correction H instead of ${code.level}.`);
  else if (used > 0.3) add('reserve', 'warn', `${percent(used)} of the reserve is used by the design`, 'It still scans, but it can take less dirt and damage.', code.level === 'H' ? 'A slightly smaller logo helps.' : `A smaller logo helps, or error correction H instead of ${code.level}.`);

  if (inverted) add('inverted', 'bad', 'Light on dark', 'The standard wants dark modules on a light ground. Some apps and older phones do not read it the other way round.', 'Swap the colours, or put the code on a light field.');
  if (contrast < 0.4) add('contrast', 'bad', `The contrast is only ${percent(contrast)}`, 'In dim light a camera cannot tell the two colours apart.', 'Make the dark colour darker. Yellow, orange and light grey do not work on white.');
  else if (contrast < 0.55) add('contrast', 'warn', `The contrast is ${percent(contrast)}`, 'It works in good light. Printing and a shiny surface take some of it away.', 'Make the dark colour darker.');

  // The empty border: for each side, how many rows are as light as the ground
  const threshold = (d + l) / 2, clean = (v) => v !== v || (inverted ? v < threshold : v > threshold);
  const sides = { top: (k, i) => at(-k, i), bottom: (k, i) => at(n - 1 + k, i), left: (k, i) => at(i, -k), right: (k, i) => at(i, n - 1 + k) }, border = {};
  let cropped = 0;
  for (const [name, get] of Object.entries(sides)) {
    let rows = 0;
    for (let k = 1; k <= 4; k++) {
      let ok = 0, outside = 0;
      for (let i = 0; i < n; i++) { const v = get(k, i); if (v !== v) outside++; if (clean(v)) ok++; }
      if (outside > n / 2) { cropped = Math.max(cropped, 5 - k); }
      if (ok < n * 0.95) break;
      rows = k;
    }
    border[name] = rows;
  }
  const least = Math.min(...Object.values(border)), narrow = Object.keys(border).filter((k) => border[k] < 4);
  if (least < 2) add('border', 'bad', 'There is something right beside the code', `The code needs an empty border of 4 modules. At the ${narrow.join(' and ')} there ${least === 0 ? 'is nothing' : 'is only one'}.`, 'Move text, lines and frames away.');
  else if (least < 4) add('border', 'warn', 'The empty border is narrow', `It should be 4 modules wide. At the ${narrow.join(' and ')} there are ${least}.`, 'Move text, lines and frames away.');
  if (cropped >= 2) add('cropped', 'note', 'The picture ends close to the code', `${cropped} of the 4 modules of the empty border are not in the picture.`, 'Leave that much space around it in your layout, in the colour of the ground.');

  let clear = 0;
  for (let i = 3; i < picture.data.length; i += 4) if (picture.data[i] < 128) clear++;
  if (clear > (picture.data.length / 4) * 0.2) add('transparent', 'warn', 'The ground is transparent', 'On a dark page or a photo the code disappears. It was checked on white.', 'Put a white field behind it.');

  const pixels = Math.hypot(points[1][0] - points[0][0], points[1][1] - points[0][1]) / (n - 7);
  if (pixels < 3) add('pixels', 'warn', 'The picture is small', `Each module has only ${pixels.toFixed(1)} pixels. It gets blurred when it is made larger.`, 'Save it as SVG, or at least ten times larger.');
  if (code) {
    if (code.version >= 10) add('dense', code.version >= 15 ? 'bad' : 'warn', `${n} x ${n} modules are a lot`, `There are ${code.text.length} characters in it. The more there are, the smaller each module gets.`, `Shorten the text. An address with 30 characters needs 29 x 29 with error correction M.`);
    checkText(code.text).forEach((i, k) => add(`text${k}`, i.level, i.title, i.why, i.fix));
  }
  const order = { bad: 0, warn: 1, note: 2 };
  issues.sort((a, b) => order[a.level] - order[b.level]);
  return { found: true, code, inverted, size: n, points, share: used, contrast, border, pixels, wrong, issues, image, find: f, free: code ? capacity(code.version, code.level) - code.bytes : 0 };
}
