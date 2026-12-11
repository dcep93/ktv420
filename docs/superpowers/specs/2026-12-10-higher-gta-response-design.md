# Higher as the GTA visual reference

The user found both scenes difficult to read against the actual Higher track. GTA 6 should feel reserved; GTA Party should feel lively and make the four stem identities apparent.

## Reference and observations

Compared the currently deployed renderer with the updated renderer in Chrome using the four MP3 stems exported from the user's loaded Higher track. Both canvases read the same Web Audio analysers. The local reference audio and harness are ignored development artifacts and are not shipped. Production behavior has no track-specific timing or normalization.

Higher's intro is predominantly Other. The previous sensitivity curve gave separation bleed visible levels and compressed ordinary notes toward a sustained bright state. Measurements of the exported audio and visual comparisons covered the intro, beat entry, the user's approximately 2:05 reference, and a fuller section around 3:00. Solo and reduced-fader checks distinguish musical ownership from decorative light.

## Behavior

- Use fixed absolute sensitivity with more room between quiet bleed and normal notes. Retain the existing pre-effect, post-fader analysis connection. Solo does not normalize energy to full brightness.
- Drums: fast light accents with a smooth tail, plus restrained warm spill on the asphalt. Fixture chases remain spatial. Avoid a whole-screen compositing flash.
- Bass: a sustained cyan pool with a short note-attack accent. GTA 6 keeps it close to the car; Party grows the pool and road strips and retains traveling road pulses.
- Vocals: GTA 6 windows and concrete glow follow phrase level. Party ribbons include a bounded three-second phrase history traveling along the road, with a small real-waveform detail.
- Other: GTA 6 gets five thin violet tunnel trims and building outlines. Party keeps large purple/gold frequency panels, with more height and brightness range.
- Show a compact stem key below either scene. Preserve the car, route, camera and driving speed.
- Pause freezes animation and audio envelopes; mute clears the relevant layer immediately. Seeks clear phrase and hit histories. Envelope timing uses elapsed time rather than an assumed minimum frame duration.

## Verification

Use actual Higher stems for visual comparison, including low Other-only volume. Automated checks cover stem isolation, monotonic absolute response, quiet bleed, refresh-rate-independent envelopes, pulse decay, phrase history, pause/mute/seek, clipping, deterministic resets, and bounded canvas work. Run the repository tests, lint and production builds, then verify the deployed app in the user's Chrome tab.
