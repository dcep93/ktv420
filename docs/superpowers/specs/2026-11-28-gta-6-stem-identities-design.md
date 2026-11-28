# GTA 6: distinct musical identities

## Separate GTA Party choice — 2026-11-28

At the user's request, preserve the louder rendering from `354e47f` as **GTA Party** (`gta-party`), immediately after GTA 6 in the picker and keyboard order. GTA 6 retains its grounded correction. Restore the loud environment, car lighting, and effect painters as a separate paint variant, sharing route projection, speed, audio analysis, frame lifecycle, and seek/reset handling. Switching variants clears retained audio state. Remove Signal Loom from selectable options while retaining support for previously saved replays, following the existing retirement policy.

Verification: 446 tests passed, along with lint and the production/extension builds. Tests cover picker ordering/removal, recorded snapshot compatibility, restored party layers, rendering bounds, mute, and switching back to the unchanged GTA 6 rendering. The production Web Audio preview confirmed the restored effects and the quieter scene after switching back.

## Superseding visual correction — 2026-11-28

The user rejected the first implementation as too visually noisy and asked us to honor the original YouTube gameplay reference. The original grounded driving direction takes precedence over the oversized identities below. Reference frames at approximately 0:59 and 1:38 show concrete tunnels, white practical fixtures, open asphalt, and a purple/orange sunset. Preserve this visual hierarchy: car and road first, architecture second, reactive lighting third.

Remove waveform ribbons, equalizer panels/billboards, broad road pulses, and the expanding cyan pool. Keep music response in existing scenery: drums on practical fixtures/signs, bass in narrow asphalt/chassis reflections, vocals in city windows and a restrained concrete light wash, and Other in architectural trim and low tunnel wall lighting. Geometry does not grow with music. The sunset stays steady. Preserve centered single-car travel at 64 units/second, route, clipping, immediate mute, and seek behavior.

Implementation follows that correction directly: remove the added overlay painters, reduce reflection/halo strength, restore white tunnel lamps, and move the sky back toward the reference sunset. Verify full mix at maximum input, tunnel/city/entrance views, compact height, existing geometry/mute/seek tests, lint, and production build. The historical implementation/verification below records the rejected version, not the current visual target.

Correction verified: all 444 tests, repository lint, and production/extension builds passed. Browser screenshots at maximum input confirmed open asphalt and unobstructed architecture in tunnel/city views, plus correct compact entrance rendering. Updated the previous overlay-specific tests to retain rendering bounds and verify that the replacement concrete lighting inherits portal clipping. Revised previews are saved locally as `_codex_output/gta6-grounded-city.jpg` and `_codex_output/gta6-grounded-tunnel.jpg`.

Approved with `yesi` on 2026-11-28. The user reports that only drums are noticeable and wants every stem to be distinct, visibly important, and fun. The selected approach makes the environment perform the music through large shapes and characteristic motion, rather than only increasing brightness.

## Visual contract

| Stem | Identity | Tunnel and city treatment |
| --- | --- | --- |
| Drums | White/amber flashes and short chases | Ceiling fixtures, streetlights, and signs respond sharply to hits. Keep these localized so they cannot wash out the other stems. |
| Bass | Cyan expansion and road pulses | Broad underglow beneath the car, thick shoulder illumination, and wide pulses moving across/along the asphalt. Sustained notes hold a substantial glow. |
| Vocals | Pink flowing waveform | A prominent ribbon on each roadside continues along the tunnel walls. Actual vocal samples shape the ribbons; phrases control their size and intensity. Matching window sweeps appear outside. |
| Other | Violet/gold rising architecture | Large tunnel wall panels and building facades contain columns driven by multiple frequency bands. Different spectral content changes their relative heights rather than just coloring a generic oscillation. |

Drums flash, bass expands, vocals ripple, and Other rises and falls. Each remains identifiable without relying solely on color. Every active stem has a significant visible effect in both tunnel and city scenes, including compact height. The road and centered single car remain legible with the full mix. Preserve travel at 64 units per playback second, existing route geometry, correct portal occlusion, picker/replay identity, and baseline readability when muted.

## Audio behavior

Use audible post-effect analysis so gain, mute, solo, and effects remain meaningful. Use separate attack/release responses and fixed nonlinear sensitivity curves to make quieter material visible without normalizing every signal to full intensity. Zero input must produce zero reactive contribution. Mute clears that stem's retained envelope, pulses, waveform, and band response immediately. Onsets should be derived from audio changes; sustained bass may support rhythmic travel illumination, but must not masquerade as detected beats.

Vocal ribbons must visibly follow waveform shape with a bounded sample count and stable smoothing/alignment, not a decorative sine wave alone. Other uses several broad frequency ranges with independent envelopes. Original playback provides a composite fallback using available full-mix waveform, energy, and bands; it does not claim source separation. Seek/reset clears event history and avoids spawning an emission backlog. Paused road/time-based animation freezes; existing short light settling after transport/fader changes is allowed.

## Implementation boundaries

Keep the existing scene lifecycle and shared audio utilities. Add GTA 6-specific analysis/effect helpers where necessary rather than changing the appearance of other visualizers. Reuse analyser buffers; keep effect arrays bounded and avoid creating audio nodes. Draw new road, ribbon, and panel geometry inside the same world-depth pass and tunnel clipping as its supporting surface. Car underglow stays below the car. Reset all new state through `resetGta6`.

## Acceptance and verification

Inspect every stem solo and full mix minus each stem in both tunnel and city. Each solo should be compelling, and each mute should remove an unmistakable layer. Include quiet/strong amplitude and different Other frequency bands. Review actual pixels at compact, expanded, and narrow sizes; a test that only notices any drawing-command difference is insufficient evidence of visible importance. Preserve geometry/seek/occlusion tests and add meaningful signal-response/mute/pause tests. Check bounded drawing and local performance. Run the complete test suite, lint, and production build, then commit task-owned changes and push main for the existing hosting deployment.

No new user controls, other vehicles, camera shakes, speed modulation, external artwork, or new rendering dependencies are required.

## Completed verification

Implemented in `354e47f`. Independent specification and code-quality reviews found no actionable issues. All 444 tests passed (104 extension/scripts and 340 application tests), including 16 focused GTA 6 tests. Repository-wide lint and the production/extension builds passed; Vite retained its bundle-size advisory.

Browser review covered solo stems, full mix, each removed stem, silence, and Original fallback in matched tunnel and city views. Bass now occupies a broad cyan road area; vocals form substantial pink waveform ribbons; Other drives independently sized violet/gold panels, including supported roadside signs where buildings are sparse. Low/high frequency presets visibly change which panels rise. Compact 210px and narrow layouts retain a centered, readable car and distinct layers; entrance geometry remains clipped to the portal.

The real Web Audio preview ran through the production renderer, including playback, seek, and pause. One expanded-preview sample reported mean 3.02 ms and p95 3.50 ms for drawing commands plus analysis over 120 frames. This is a local measurement, not a cross-device performance guarantee. The full-route operation-bound regression also passed. Seek tests cover clearing retained effects, and mute/pause tests cover zero contribution and frozen propagation.

Matched comparison screenshots and verification logs are retained locally in the ignored `_codex_output` directory. Synthetic signals were used for controlled visual comparisons; reactions to individual songs will vary with their stem content and mixer levels.
