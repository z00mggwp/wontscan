> **Note:** This project is no longer actively developed. The code and releases stay available.

# wontscan

One of these two codes is broken. Which one?

![Two QR codes with a red logo that look the same](docs/which.png)

<details><summary>Answer</summary>

The right one. Its logo is 36 % of the width, on the left it is 34 %. That little bit more covers so many modules that no reader can repair the code.

</details>

You cannot see it, so check it before 5,000 flyers are printed.

**[Open wontscan](https://z00mggwp.github.io/wontscan/)**, drop your picture on it. Nothing is uploaded.

![A code whose logo uses 89 % of the reserve, with the wrong modules marked](docs/report.png)

A code with a logo in it can scan fine on your screen and still fail on the wall. It has a reserve for damage, and the logo takes from it. When the logo has eaten most of it, one scratch or reflection is enough. A normal scanner only tells you "works". wontscan tells you how close it is.

## What it checks

- **The reserve.** It reads the code, works out what every module should have been, and marks the ones that are wrong. So you see what your logo costs.
- **Colours.** Too little contrast, light on dark, a transparent ground.
- **The empty border.** Text and frames that are too close.
- **The address.** `https://` missing, an address on your own network, spaces, broken Wi-Fi codes, and addresses of QR code services that stop working when the plan ends.
- **Size.** Too many modules, too few pixels, and how large to print it for a given distance.

Then it makes the picture smaller, blurred, noisy and tilted, step by step, and compares how long your code can be read with a plain black and white code of the same text.

Try it: [large logo](https://z00mggwp.github.io/wontscan/?example=logo), [pale colour](https://z00mggwp.github.io/wontscan/?example=pale), [no space](https://z00mggwp.github.io/wontscan/?example=tight).

## On the command line

For PNG files, for example in the CI of a print shop. Needs Node 20 or later, nothing else.

```
npx github:z00mggwp/wontscan flyer.png
```

The exit code is 1 if there is a serious problem. `--json` gives all numbers.

## In your own program

```js
import { check } from 'wontscan';

const r = check({ width, height, data }); // RGBA, like ImageData
r.code.text, r.share, r.contrast, r.issues
```

## How well it reads

The tests make 160 codes, all versions with all levels, with [qrcode](https://github.com/soldair/node-qrcode) and compare every module. For 200 pictures that are tilted, blurred and noisy, both this reader and [jsQR](https://github.com/cozmo/jsQR) try: 64 are read by both, 49 only here, 4 only by jsQR. The other 83 are too bad for both. No text was wrong.

## What it cannot promise

- Every phone has its own reader. The trials say how your code does **compared with a plain one**, not whether a certain phone reads it.
- It sees the file, not the print. Shiny paper, a curved bottle or thin ink are not in the picture. Print one and try it.
- The limits for contrast and print size are rules of thumb, not a certified ISO 15415 measurement.
- One code for each picture, no Micro QR.

## Help

A code that scans badly but gets a good result here is the best report. Please [open an issue](https://github.com/z00mggwp/wontscan/issues) with the picture. See [CONTRIBUTING.md](CONTRIBUTING.md).

[MIT](LICENSE). "QR Code" is a registered trademark of DENSO WAVE.
