# Stem volume control curve

Approved with `yesi` on 2026-11-30. The request concerns individual stem faders, including Original, rather than the master listening-volume control.

## Behavior

Give the audible attenuation range more slider travel. Keep the 0–2 slider domain, 0.01 steps, exact silence at zero, unity at the midpoint (value 1), and the existing +16 dB maximum. Above unity, preserve the current boost curve. Below unity, use squared amplitude: a slider value of 0.2 (10% travel) produces gain 0.04 (−27.96 dB); 0.6 (30%) produces gain 0.36 (−8.87 dB).

Retain the existing recording/storage gain encoding and audio-rendering function. That encoding has a −64 dB lower limit for nonzero values. To avoid either invalid stored values or a flat region near silence, the bottom 2.5% of total travel (slider values 0–0.05) uses a short linear segment in the stored decibel coordinate, joining the squared curve exactly at 0.05. Zero remains exact mute; the existing subaudible discontinuity between zero and the −64 dB floor remains. Every nonzero slider step has a distinct gain. There is no change to the audible examples above.

## Integration and compatibility

Add a small pure module translating in both directions between displayed positions and persisted volume values. TrackRow reads through the inverse mapping and sends displayed positions to Player. Player converts through a wrapper around the existing linkedVolumes function: calculate inverse linking in displayed coordinates, then translate only changed tracks back to stored coordinates. Protected and inactive tracks retain their exact values. Preserve clamping, discarded movement at bounds, current-position-based rapid edits, muted-track behavior, and double-click reset to unity.

Audio playback, recording snapshots, inherited settings, historical replay and offline export continue consuming the existing stored values and logarithmic gain function. Old mixes sound identical; their handles move to positions representing those same gains on the new control scale. New recordings store translated values and therefore also play correctly using the existing recording format and export engine. No migration or extension release is needed. Master listening volume is unchanged.

## Verification and delivery

Test the example levels, monotonicity, endpoints, continuity at both joins, slider and legacy-value round trips, unchanged legacy gain behavior, linked movement, saturation and reversal, protected/stale values, rapid edits, reset, and rejected invalid edits. Exercise the real Player volume fixture in a browser, including snapshot save/replay and double-click reset. Run the full repository tests, ESLint and production builds. Review the changes, commit task-owned files on main, push normally, and verify the hosting workflow.

## Self-review

The representation boundary is explicit: slider positions exist only in controls and linking; stored values remain authoritative for audio, settings, recording and export. The near-silence tail resolves the existing encoding floor without altering old recordings or creating a dead zone. Scope is confined to individual volume control ergonomics.
