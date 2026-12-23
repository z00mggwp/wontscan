# Contributing

```
npm ci
npm test
python -m http.server 8000 --bind 127.0.0.1   # then open http://localhost:8000
```

- `src/qr.js`: modules to text and back
- `src/find.js`: finds the code in a picture
- `src/check.js`: the rules and their words
- `src/trials.js`: far, blurred, dark, tilted
- `index.html`, `app.js`, `worker.js`: the page. There is no build step

A new rule needs a test in `tests/check.test.js` that shows that it speaks up for the mistake and stays quiet for a plain code.
