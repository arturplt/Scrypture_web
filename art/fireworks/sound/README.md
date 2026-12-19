# Firework sound bank

The 21 original mono WAVs use 32 kHz, 16-bit PCM. Choose one of three variants for each event. The runtime bank and manifest are in public/assets/Fireworks/audio. Load and decode the WAV once when needed. Route through the game's existing volume and mute controls. Leave headroom for overlapping effects.

Use the animation type as the clip key. Schedule lift at takeoff and the named burst 0.8 seconds later. The crossette already includes its secondary break. For an isolated burst, skip lift. Each bank entry has a 20 ms guard after it. Exclude that guard from playback.

```js
function cue(ctx, output, buffer, manifest, name, when, variant = 0) {
  const { offsetMs, durationMs } = manifest.clips[name][variant]
  const source = ctx.createBufferSource()
  source.buffer = buffer
  source.connect(output)
  source.start(when, offsetMs / 1000, durationMs / 1000)
  return source
}
```

Run python3 art/fireworks/sound/build.py with NumPy installed to regenerate the WAVs and audio index using the visual atlas manifest. The MP4 demonstrates one variant per effect.
