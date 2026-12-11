# Resonance Plate response

Make Resonance Plate follow the music with stable artwork between hits, retaining the established fixed colors, artwork geometry, cubic opacity and exclusion of Original. The initial responsiveness change used attack/release rates of 60/24 per second; user feedback found that too flashy.

Give only Resonance Plate an asymmetric envelope: attack rate 24 per second and release rate 3 per second. The gentler rise softens isolated hits; the longer release sustains the artwork through short gaps. With cubic opacity, a 100 ms silent gap retains about 41% of its previous brightness, and sustained silence still fades to darkness. Use actual playback-time deltas, including at high refresh rates. Other scenes retain their existing smoothing. Preserve immediate mute clearing, paused frames, reset-on-seek behavior and the pre-effect analysis signal. Do not normalize stem levels or change audio playback.

Verify the real rendering path with isolated and rapidly repeated short hits, gradual release to silence, and consistent timing at 30, 60 and 120 fps. Check pause, mute, seek and repeated timestamps, then run the existing suite, lint and production builds before publishing.
