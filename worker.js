import { check, tryHard } from './src/check.js';

onmessage = async ({ data: picture }) => {
  try {
    const r = check(picture), { image, find, ...rest } = r;
    postMessage({ kind: 'check', result: rest });
    if (!r.code) return;
    for await (const t of tryHard(image, find)) {
      const { width, height, gray } = t.picture;
      postMessage({ kind: 'trial', trial: { ...t, picture: { width, height, gray: Uint8ClampedArray.from(gray) } } });
    }
    postMessage({ kind: 'done' });
  } catch (e) { postMessage({ kind: 'error', message: e.message }); }
};
