# Musical scenes without explanatory UI

The user approved visual improvements to Rock Show, Disco Ball and Ink Tank, rejected all legends/activity indicators and rejected the proposed audio changes. Remove the previously added GTA stem key. Preserve Resonance Plate's stability and all audio DSP and pre-effect analysis routing.

Use audio-derived gestures with different timescales: percussion attacks trigger brief local accents, bass expands broad shapes, vocals move sustained shapes and leave phrase trails, and Other shapes harmonic texture. Keep each scene's identity. Rock Show uses distinct lighting banks and floor pools; Disco Ball retains steady rotation with musical glints, floor reflections and vocal trails; Ink Tank uses impact ripples, bass expansion and phrase curls. Geometry changes must remain continuous, with no whole-screen flashes.

Add bounded shared musical motion state used only by these three scenes. Fixed absolute sensitivity, fast attack / role-specific release, a slower onset reference and refractory periods distinguish new notes from sustain without tempo assumptions. Audio-driven phase and bounded recent history give continuity. Explicit mute clears the corresponding state immediately, pause freezes it, seek resets it. No song-specific values, adaptive peak normalization or automatic solo boosting.

Verify with the actual local Higher stems plus contrasting deterministic audio fixtures: sparse slow bass/percussion, sustained harmonic/vocal phrases, fast irregular percussion, and quiet/silent input. These fixtures check behavior across rhythm and density; they do not substitute for a broad listening test on real recordings. Keep reference audio and development harnesses out of published assets. Validate renderer geometry, state lifecycle, absolute level, refresh-rate behavior and work limits; run full tests, lint and build, then check deployment in Chrome.


## Completed verification

Compared both renderers against the same real Web Audio analysers in Chrome, using Higher, Yesterday (Remastered 2009), and Godzilla (feat. Juice WRLD) stems exported locally from the existing playlist. Checked opening/phrase passages, the Higher 2:05 reference, dense rhythmic passages, a reduced vocal fader, and explicit silence. The first lighting pass was too faint for quiet percussion; lowered only the percussion onset threshold and increased its local response while preserving absolute strength. No production code references any track identity or timestamps.

491 tests pass, including absolute solo/full-mix equality, quiet-percussion detection without separation-bleed impacts, sparse and fast attacks, sustained-note retrigger suppression, spectral redistribution, 30/60/120 Hz envelope timing, mute/pause/seek behavior and bounded render work. Existing tests also cover pre-effect analysis routing and the unchanged plate behavior. Lint and both production build targets are required before publishing. Browser screenshots assess visual response; this is not a claim of universal aesthetic quality across every song.
