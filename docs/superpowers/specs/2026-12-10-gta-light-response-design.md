# GTA scene light response

Make existing musical identities easier to see in GTA 6 and GTA Party while retaining their grounded and louder styles respectively. Drums control fixtures/signs, bass controls chassis/asphalt reflections, vocals control windows/tunnel illumination (plus Party waveform ribbons), and Other controls architectural accents (plus Party frequency panels).

Add a restrained warm screen-blended scene illumination derived from the average drum-driven fixture energy at depths 24, 60 and 100. Smooth it using attack/release rates of 14/5 per second and actual playback-time deltas. Cap overlay alpha at 0.025 for GTA 6 and 0.035 for Party, preserving the final vignette. Natural gaps fade, explicit drum mute clears immediately, pause holds, and seeks/variant changes reset state. The scene remains readable without audio. This supersedes the previous prohibition on any whole-scene light response only to the small extent requested here.

Modestly strengthen existing GTA 6 bass reflections, vocal windows and concrete lighting, and Other facade/tunnel accents. In Party, slightly strengthen existing bass pool, vocal ribbon glow, and Other panel response. Keep the geometry, driving speed, and stem assignments. Analysis stays before audio effects and after gain/mute. Do not add camera shake, new scenery or normalization.

Verify isolated stems, full mix, silence/mute, pause/seek, brightness bounds, frame-rate independence of the new envelope and existing operation/portal bounds. Compare matched city and tunnel frames at compact and expanded sizes. Run the complete tests, lint and both production builds, then publish and verify the deployed asset.
