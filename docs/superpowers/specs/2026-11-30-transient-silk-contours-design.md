# Transient Trails, Moiré Silk, and Contour Drift

Approved by the user's `yesi` on November 30, 2026, including remaining planning and implementation checkpoints.

Add one Signal choice, Transient Trails, and two Patterns choices, Moiré Silk and Contour Drift. Each uses the existing post-gain analyser of its own stem. Preserve existing choices, defaults, keyboard ordering conventions, saved settings and replay support. No audio graph changes or additional dependencies.

Transient Trails shows eight seconds of actual sampled frequency-band history, low (30–250 Hz), mid (250–2000 Hz), and high (2000–16000 Hz, limited by Nyquist). Soft traces show sustained energy; positive spectral changes create bright attack marks. This is a rhythm view, not a beat/BPM estimator. History storage is bounded; gaps are not filled with invented attacks.

Moiré Silk overlays two soft, closely spaced curved meshes. Bass bends the weave, mids change relative angle, highs brighten iridescent threads. Density stays bounded at compact and expanded sizes; avoid subpixel lines and flashing color changes.

Contour Drift draws a top-down scalar field with interpolated contour lines, multiple hills and valleys, indigo/turquoise/gold color, slow drift, bass-driven elevation and mid-driven distortion. Attacks excite a decaying ripple. Use a bounded grid with marching squares rather than pixel-by-pixel full-resolution processing.

Use small renderer modules and shared per-canvas analysis state. Reuse analyser buffers, smooth band levels with transport-time deltas, hold geometry and audio values on pause, reset history on seek, track changes, visualizer switches and visibility restoration. A silent input contributes no attack marks; patterns settle toward their subdued idle artwork. Canvas state must be balanced and Retina sizing must use the existing canvas helper. Missing canvas contexts return safely.

Verification: meaningful synthetic frequency/onset and pause/reset tests, existing whole-catalog finite-geometry checks, full tests/lint/build, and browser preview using production renderers at compact and expanded sizes. Inspect silence, pause/resume, seek, independent sources and render cost. Commit task-owned changes and push main under workspace defaults.

Alternatives considered: a chroma wheel overlaps Pitch Ribbon, while additional radial fractals overlap the existing mandalas. The approved trio adds rhythmic information, mesh interference and topographic geometry.

## Verification completed

- `npm test`: 104 extension/script tests and 365 application tests passed (469 total).
- `npm run lint` and `npm run build`: passed, including website and extension builds. Vite reports the existing large main-bundle advisory.
- Browser preview used the production renderer dispatch with synthetic Web Audio stems at 102 px and 360 px heights. Drums showed repeated three-band attacks; sustained bass stayed in the low lane; muted bass stopped adding marks; paused transport held artwork and explicit seek cleared history. No browser console errors.
- Representative 120-frame samples for all three new renderers together: compact mean 1.61 ms / p95 2.20 ms; expanded mean 1.37 ms / p95 1.80 ms. These measure drawing commands plus analysis on this machine, not a cross-device frame-rate guarantee.
- Existing finite-geometry audit covers the new renderers at 360×102 and 1400×800, including timeline jumps and canvas-state balance. FFT, pause, isolation and sustained-tone behavior have focused tests.
