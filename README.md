# TrumpetAR

A virtual trumpet you play in front of a webcam, using MediaPipe hand tracking.

```bash
npm install
npm run dev      # downloads the tracking models on first run
npm test
npm run build    # static site in dist/
```

Cameras only work on `localhost` or over HTTPS.

## Playing

| | Camera | Keyboard |
|---|---|---|
| Valves 1–3 | curl right index, middle, ring finger | `J` `K` `L` |
| Blow | pinch left thumb and index finger | `Space` |
| Register | raise or lower the left hand | `1`–`6` |

**Calibrate valves** learns your own finger range in about six seconds. With
**Blow with: Mouth**, part your lips to blow and close them to stop.
Mouth width sets the register, from pursed (low) to a wide smile (high).
Calibration starts the first time you choose it. Click **Calibrate mouth** to redo it.

## How it works

`camera → worker (MediaPipe) → Controller → Trumpet`

- `src/tracking`: each model runs in its own worker with one frame in flight.
  If the camera is faster than the model, only the newest frame is kept.
- `src/control`: turns each frame into one `PlayState`. Every on/off decision
  has hysteresis. `Settler` delays a change only while another valve is still
  moving, so multi-valve changes make a single note.
- `src/audio`: one voice playing looped samples. Changing note while blowing
  crossfades (a slur); starting to blow plays the attack.
- `src/music`: fingerings, calculated from how far each valve lowers the pitch.

## Recorded sessions as tests

**Record session** saves the tracked landmarks (no video) as JSON. Put the file in
`tests/sessions/` and add `"expected": [60, 62, 64]`, the MIDI notes it should
play before any transposing, and `npm test` will replay it.
