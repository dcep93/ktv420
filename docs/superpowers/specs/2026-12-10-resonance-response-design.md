# Resonance Plate response

Make Resonance Plate react promptly to short hits while retaining the established fixed colors, artwork geometry, cubic opacity and exclusion of Original. The current shared smoothing rate of 9 per second dulls attacks before the cubic brightness curve is applied.

Give only Resonance Plate an asymmetric envelope: attack rate 60 per second and release rate 24 per second. Use actual playback-time deltas, including at high refresh rates. Other scenes retain their existing smoothing. Preserve immediate mute clearing, paused frames and reset-on-seek behavior. Do not normalize stem levels or change audio playback.

Implementation: allow an optional response in the shared scene update, select it only for Resonance Plate, and verify the real rendering path with synthetic short hits at 30, 60 and 120 fps. Check pause, mute, seek and repeated timestamps, then run the existing suite, lint and production builds before publishing.
