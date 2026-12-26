# Blightmind Audio Credits & Swap-Slot Guide (D24)

## 1. Procedural DSP Sound Effects (`assets/audio/sfx/*.wav`)

All 33 baseline SFX assets in `assets/audio/sfx/` are generated offline by [`tools/audio/make_sfx.mjs`](../../tools/audio/make_sfx.mjs) using zero-dependency Node.js PCM DSP synthesis:

- **Format**: Mono 16-bit PCM WAV, `22050 Hz` sample rate (~452 KB total across all 33 cues).
- **Synthesis Method**:
  - Filtered envelopes (`expEnv`, one-pole low-pass and band-pass IIR filters)
  - Shaped noise bursts (bowstring friction, cloth dodge, dissolving ash, glass scatter, organic membrane)
  - Resonant harmonic plucks, FM chimes, and damped sub-bass thuds (soft `tanh` saturation, zero DC offset, 2 ms attack / 14 ms cosine tail fade to prevent clicks/pops).
- **License**: Original studio-generated assets (CC0 / MIT-compatible within Blightmind).
- **Regenerate**:
  ```bash
  node tools/audio/make_sfx.mjs
  ```

## 2. Procedural Ambience & 60 bpm Deep-Pulse (`src/systems/AudioSystem.ts`)

Runtime atmosphere is synthesized on the Web Audio API graph inside `src/systems/AudioSystem.ts`:

- **Ruin Wind & Drone**: Looping pre-generated brown/pink noise buffer routed through a low-pass filter, paired with warm detuned triangle/sine sub-drones.
- **Sparse Synth Motifs**: Throttled *Hyper Light Drifter*-inspired minor/suspended (Dsus2 / D minor 9) soft triangle/sine phrases (`7–14 s` intervals) with zero per-frame allocations.
- **60 bpm Deep-Pulse (`1.0 Hz`)**: Low sub-heartbeat (`48 Hz -> 34 Hz` damped pulse through a `120 Hz` LPF) scaled smoothly by proximity (`0` in peaceful Hollow Haven -> `1` near unpurified Blight Arteries, inside `DungeonScene`, or during Blight Night).

## 3. CC0 Swap-Slot Instructions (`D24`)

Blightmind's audio pipeline is built for drop-in replacement with external CC0 or bespoke composer audio without touching gameplay code:

### Swapping SFX Cues
1. Drop any `.wav` (or `.ogg`/`.mp3`) file into `assets/audio/sfx/<key>.wav` matching one of the 33 registered keys in `src/config/AssetManifest.ts` (e.g., `sfx_release_full.wav`, `sfx_boss_roar.wav`).
2. `PreloadScene` loads the updated file automatically via `AssetManifest.ts`, and `AudioSystem.playSfx(key)` prefers the loaded Phaser audio asset whenever decoded.
3. Record any external CC0 pack attribution in the **External CC0 Attributions** table below.

### Swapping Music / Ambience Beds
1. Register your CC0 track in `src/config/AssetManifest.ts` as `{ key: 'music_overworld', type: 'audio', path: 'assets/audio/music/overworld.ogg' }` (or `.wav`/`.mp3`).
2. Call `audioSystem.setMusicSlot({ key: 'music_overworld', volume: 0.7, loop: true })` (or pass a procedural preset `'title' | 'overworld' | 'dungeon' | 'boss' | 'victory'`).
3. `AudioSystem` automatically ducks/crossfades procedural ambience cleanly and routes the swapped track through the `ambienceVolume * masterVolume` bus.

## 4. External CC0 Attributions

| Asset / Cue | Source / Author | License | Notes |
| :--- | :--- | :--- | :--- |
| `sfx_*.wav` (33 baseline cues) | Blightmind Studio (`tools/audio/make_sfx.mjs`) | Studio Original / CC0 | Deterministic PCM DSP synthesis |
| Procedural Ambience & 60 bpm Deep-Pulse | Blightmind Studio (`src/systems/AudioSystem.ts`) | Studio Original / CC0 | WebAudio synth bed; swappable via `setMusicSlot()` |
| `public/fonts/PixelifySans-*.ttf` (Regular, Medium, SemiBold, Bold) | Stefie Justprince (via Google Fonts) | SIL Open Font License (OFL) 1.1 | Bundled locally for crisp pixel UI typography (`D22`) |
