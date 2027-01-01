# TrumpetAR

A virtual trumpet you play in front of a webcam, using MediaPipe hand tracking.

**[Play it in your browser →](https://rupello.github.io/trumpetar/)**

[![Watch the TrumpetAR demo on YouTube](https://img.youtube.com/vi/c0RcBM7P_kk/maxresdefault.jpg)](https://youtu.be/c0RcBM7P_kk)

▶ [Watch the demo](https://youtu.be/c0RcBM7P_kk)

Your video never leaves your computer: all the tracking runs in the browser.

## Getting started

You need [Node.js](https://nodejs.org) 24, a webcam, and a recent desktop
version of Chrome.

```bash
git clone https://github.com/rupello/trumpetar.git
cd trumpetar
npm install
npm run dev      # downloads the tracking models on first run
```

Open the address it prints, click **Start playing** and allow the camera. For the
least delay, sit in good light: many webcams halve their frame rate in the dark.

| Command | |
|---|---|
| `npm run dev` | run locally with live reload |
| `npm test` | run the tests |
| `npm run build` | type-check and build the static site into `dist/` |
| `npm run preview` | serve the built site locally |

## Playing

| | Camera | Keyboard |
|---|---|---|
| Valves 1–3 | curl right index, middle, ring finger | `J` `K` `L` |
| Blow | pinch left thumb and index finger | `Space` |
| Register | raise or lower the left hand | `1`–`6` |

Keep your right-hand fingers comfortably curved. A valve goes down when its
fingertip jumps down from wherever it was resting, and comes up when the tip jumps
back up. Keep your whole hand, including the wrist, in view.

With **Blow with: Mouth**, part your lips to blow and close them to stop.
Mouth width sets the register, from pursed (low) to a wide smile (high).
Calibration starts the first time you choose it. Click **Calibrate mouth** to redo it.

## How it works

`camera → worker (MediaPipe) → Controller → Trumpet`

- `src/tracking`: each model runs in its own worker with one frame in flight.
  If the camera is faster than the model, only the newest frame is kept.
- `src/control`: turns each frame into one `PlayState`. `JumpSwitch` switches
  a valve when the fingertip jumps relative to its knuckle, measured from a
  resting point that slowly follows the finger. Other on/off decisions use
  plain hysteresis. `Settler` delays a change only while another valve is still
  moving, so multi-valve changes make a single note.
- `src/audio`: one voice playing looped samples. Changing note while blowing
  crossfades (a slur); starting to blow plays the attack.
- `src/music`: fingerings, calculated from how far each valve lowers the pitch.

## Recorded sessions as tests

**Record session** saves the tracked landmarks (no video) as JSON. Put the file in
`tests/sessions/` and add `"expected": [60, 62, 64]`, the MIDI notes it should
play before any transposing, and `npm test` will replay it.

## Deploying to GitHub Pages

[`.github/workflows/deploy.yml`](.github/workflows/deploy.yml) tests, builds and
publishes the site on every push to `master`. To set it up once:

1. On GitHub, open **Settings → Pages**.
2. Under **Build and deployment**, set **Source** to **GitHub Actions**.
3. Push to `master`, or open **Actions → Deploy to GitHub Pages → Run workflow**.

The site appears at `https://<your-username>.github.io/<repository>/`, which for
this repository is <https://rupello.github.io/trumpetar/>. Pages serves over HTTPS,
which browsers require for camera access. Asset paths are relative, so forks and
renamed repositories work without changing any settings.

If the deploy job says the branch is not allowed to deploy, check the branch rules
under **Settings → Environments → github-pages**.

To host it elsewhere, run `npm run build` and upload `dist/` to any static host
with HTTPS.
