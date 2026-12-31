# Editing Afterglow

*Afterglow* is a 100-cue ballet for two airborne lights set to the 235.8-second Out Of The Woods demo. Blue dips, jumps and hangs in the air. Amber answers a little late. The pair part, find each other and evade the rig. In the last chorus, 56 lights take up the opening leap in a wave from the center of the stage. The camera and scenery stay still in all six venues.

## Watch a passage

From `frontend/app`, run `npm run dev`. In the [local mixer](http://localhost:5174/demo), pick **Choreo** below Scenes and choose a venue. In **Watch**, click the venue between the arrows to change it without moving the playhead. The viewer’s choice is saved locally and applies on replay.

The [silent storyboard](http://localhost:5174/choreo-preview.html) uses simulated stem levels. Choose one of ten chapters or click a thumbnail to start at its cue. Use **K** to play or pause, **F** to toggle Watch, and the left and right arrows to step through cues. Hold **Shift** with an arrow to jump between chapters. Toggle stems to isolate accents. Use the mixer to check the timing against the recording.

| Passage | What to look for |
| --- | --- |
| [Opening · Garden](http://localhost:5174/choreo-preview.html#1/ny26) | Blue drops close to the floor before taking off. Watch how long it hangs at the top. |
| [0:52 · Fox Theatre](http://localhost:5174/choreo-preview.html#21/blaze) | The banks open into amber wings between the curtains. |
| [1:18 · Midnight](http://localhost:5174/choreo-preview.html#34/midnight) | Blue dances alone again. |
| [2:00 · Lagoon](http://localhost:5174/choreo-preview.html#51/echo) | The pair reunite above the water and a second sunrise fills the stage. |
| [2:23 · Garden](http://localhost:5174/choreo-preview.html#63/ny26) | The outer banks begin to chase the leads. Their beams fall just behind each turn. |
| [2:55 · Vesper](http://localhost:5174/choreo-preview.html#76/vesper) | In near darkness, blue tries the first leap again. Look for the stillness before the rig returns. |
| [3:34 · Nova](http://localhost:5174/choreo-preview.html#93/nova) | The opening leap travels across the sky. The score reaches full power at 3:36.782. |
| [3:47 · Fox Theatre](http://localhost:5174/choreo-preview.html#98/blaze) | The leads turn one last time. At 3:49.825 they meet and descend together as the band drops out. |

## Shape the duet

The [lighting score](../frontend/app/src/features/stems/player/visuals/choreo/out-of-the-woods.json) keeps positions and brightness on separate tracks. The optional `duet` object uses beats measured from the first downbeat. To locate a beat in the source, use `seconds = downbeat + beat * 60 / bpm`. The rig’s figures use seconds.

| Field | Format |
| --- | --- |
| `duet.paths` | Each row is `[beat, blueX, blueHeight, amberX, amberHeight]`. Horizontal positions run from −48 to 48 percent of the playing width, with 0 at center. Heights run from 0 near the floor to 100 overhead. |
| `duet.levels` | Each row is `[beat, blue, amber, rig, bloom]`. Levels run from 0 to 1. The rig level dims the surrounding banks. Bloom brings in the final fan. |
| `duet.reprise` | Beat when the fan starts to repeat blue’s opening movement. In Afterglow this is beat 326. |

Give each track at least two rows with strictly increasing beats. Repeat a coordinate on consecutive rows to hold it still. For example, keep the horizontal position constant while lowering the height to drop straight down. To merge the beams, match both positions **and** their incoming motion. Check between the marks as well as on them.

[duet.ts](../frontend/app/src/features/stems/player/visuals/choreo/duet.ts) interpolates the paths. [flight.ts](../frontend/app/src/features/stems/player/visuals/choreo/flight.ts) draws the moving lights, trails, reflections and reprise. Each frame samples recent positions from the score, so a seek reconstructs the trails immediately.

## Change a cue

```json
{"name": "Sunburst", "duration": 2.609, "pattern": "wings", "color": "solar", "power": 0.69, "hit": true}
```

Try changing `wings` to `weave` at cue 21. The amber banks now pass through each other. Remove `hit` to make the color and intensity fade in. The fixtures still take time to move either way.

| Field | Meaning |
| --- | --- |
| `bpm`, `downbeat` | The score’s beat rate and first downbeat in source seconds. Afterglow uses a 92 BPM pulse with eighth-note accents and a 0.26-second pickup. |
| `figures` | Ordered list of cues. Each needs a name and a positive duration in source seconds. To preserve later cues, offset a duration change in the next cue. |
| `pattern` | Choose `solitary`, `duet`, `columns`, `fold`, `wings`, `weave`, `focus`, `sweep`, `crown` or `burst`. |
| `color` | Choose `polar`, `orchid`, `ruby`, `dusk`, `jade`, `solar`, `prism` or `dawn`. |
| `power` | Intensity from 0 to 1. Higher values bring in the floor fans. For scores without a duet, values above 0.84 add the final starburst. |
| `pan` | Optional horizontal offset from −1 to 1. The default is centered. |
| `pursuit` | Blend from 0 to 1 toward aiming the outer banks at the lead positions 0.44 beats earlier. Defaults to 0. |
| `hit` | Set to true for an instant change of color and intensity on entry. The default is a crossfade. |
| `response` | Optional multipliers from 0 to 3 for vocals, drums, bass and other. Each defaults to 1. Zero removes that accent while the programmed motion continues. |

Vocals shape the center lights, accompaniment moves the outer banks, bass spreads the floor fans and drums flash the back line and footlights. The rig breathes over 16 beats. The mixer uses the presentation clock plus the capture offset, so changing playback speed or seeking keeps the rig on the source timeline.

## Extend the show

To register a song, add a JSON score and an entry in [registry.ts](../frontend/app/src/features/stems/player/visuals/choreo/registry.ts). The first matching recording ID or normalized title and artist pair wins. Unregistered tracks hide Choreo and fall back to Highway if they inherit it.

For a new venue, add its ID, label, setting and accent colors to [skins.ts](../frontend/app/src/features/stems/player/visuals/choreo/skins.ts). Keep scenery in [stage.ts](../frontend/app/src/features/stems/player/visuals/choreo/stage.ts), fixture motion in [motion.ts](../frontend/app/src/features/stems/player/visuals/choreo/motion.ts) and light rendering in [lights.ts](../frontend/app/src/features/stems/player/visuals/choreo/lights.ts). The backdrop is cached per canvas, size and skin. Run `npm test` to check score validation, seeking, stem response and rendering across viewport shapes.
