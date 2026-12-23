// Draws codes for the tests, without a picture library.
import QRCode from 'qrcode';

export function modulesOf(text, options = {}) {
  const { modules } = QRCode.create(text, { errorCorrectionLevel: 'M', ...options }), n = modules.size;
  return Array.from({ length: n }, (_, y) => Array.from({ length: n }, (_, x) => (modules.get(y, x) ? 1 : 0)));
}

/** options: scale, border, dark, light, angle (degrees), dots, logo (share of the width), paper (outside of the border) */
export function draw(modules, { scale = 8, border = 4, dark = [0, 0, 0], light = [255, 255, 255], angle = 0, dots = false, logo = 0, extra = 0, alpha = 255 } = {}) {
  const n = modules.length, inner = (n + 2 * border) * scale, turn = (angle * Math.PI) / 180;
  const size = Math.ceil(inner * (Math.abs(Math.cos(turn)) + Math.abs(Math.sin(turn)))) + 2 * extra, data = new Uint8ClampedArray(size * size * 4);
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
    const dx = x + 0.5 - size / 2, dy = y + 0.5 - size / 2;
    const mx = (dx * Math.cos(turn) + dy * Math.sin(turn)) / scale + n / 2, my = (-dx * Math.sin(turn) + dy * Math.cos(turn)) / scale + n / 2;
    const ix = Math.floor(mx), iy = Math.floor(my);
    let on = modules[iy]?.[ix] === 1;
    const eye = (iy < 7 && (ix < 7 || ix >= n - 7)) || (iy >= n - 7 && ix < 7);
    if (dots && !eye) on = on && Math.hypot(mx - ix - 0.5, my - iy - 0.5) < 0.45;
    let color = on ? dark : light;
    if (logo && Math.max(Math.abs(mx - n / 2), Math.abs(my - n / 2)) < (n * logo) / 2) color = [230, 60, 40];
    data.set([...color, on ? 255 : alpha], (y * size + x) * 4);
  }
  return { width: size, height: size, data };
}
