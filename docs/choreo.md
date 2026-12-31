# Editing Afterglow

*Afterglow* is a 100-cue concert light show for the 235.8-second Out Of The Woods demo. Each venue has a fixed camera and backdrop. A shared [lighting score](../frontend/app/src/features/stems/player/visuals/choreo/out-of-the-woods.json) moves seven banks of five lights, two floor fans, a back line and a row of footlights.

## Watch a passage

From `frontend/app`, run `npm run dev`. In the [local mixer](http://localhost:5174/demo), pick **Choreo** below Scenes and choose a venue. In **Watch**, click the venue between the arrows to change it without moving the playhead. The viewer’s choice is saved locally and applies on replay.

The [silent storyboard](http://localhost:5174/choreo-preview.html) uses simulated stem levels. Each thumbnail shows the middle of a cue. Click to play from its start, then use the stem switches to isolate an accent. Use the mixer to judge the timing with real audio.

| Passage | What to look for |
| --- | --- |
| [Opening · Garden](http://localhost:5174/choreo-preview.html#1/ny26) | A narrow pool of blue light asks a question. Two banks answer from opposite sides of the arena. |
| [0:52 · Fox Theatre](http://localhost:5174/choreo-preview.html#21/blaze) | The light folds inward, then opens into amber wings between the curtains. |
| [2:00 · Lagoon](http://localhost:5174/choreo-preview.html#51/echo) | Floating lights form a crown. Dotted arches rise above the reflections on the water. |
| [2:55 · Vesper](http://localhost:5174/choreo-preview.html#76/vesper) | The rig drops to a single searchlight among the trees. A second light answers. |
| [3:08 · Midnight](http://localhost:5174/choreo-preview.html#81/midnight) | The banks open in front of a moonlit arcade, then gather for one last contraction. |
| [3:34 · Nova](http://localhost:5174/choreo-preview.html#93/nova) | A second fan opens across the mountain sky. The show peaks at 3:36.782 and tapers to darkness. |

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
| `power` | Intensity from 0 to 1. Higher values bring in the floor fans. Values above 0.84 add the final starburst. |
| `pan` | Optional horizontal offset from −1 to 1. The default is centered. |
| `hit` | Set to true for an instant change of color and intensity on entry. The default is a crossfade. |
| `response` | Optional multipliers from 0 to 3 for vocals, drums, bass and other. Each defaults to 1. Zero removes that accent while the programmed motion continues. |

Vocals shape the center lights, accompaniment moves the outer banks, bass spreads the floor fans and drums flash the back line and footlights. The rig breathes over 16 beats. The mixer uses the presentation clock plus the capture offset, so changing playback speed or seeking keeps the rig on the source timeline.

## Extend the show

To register a song, add a JSON score and an entry in [registry.ts](../frontend/app/src/features/stems/player/visuals/choreo/registry.ts). The first matching recording ID or normalized title and artist pair wins. Unregistered tracks hide Choreo and fall back to Highway if they inherit it.

For a new venue, add its ID, label, setting and accent colors to [skins.ts](../frontend/app/src/features/stems/player/visuals/choreo/skins.ts). Keep scenery in [stage.ts](../frontend/app/src/features/stems/player/visuals/choreo/stage.ts), fixture motion in [motion.ts](../frontend/app/src/features/stems/player/visuals/choreo/motion.ts) and light rendering in [lights.ts](../frontend/app/src/features/stems/player/visuals/choreo/lights.ts). The backdrop is cached per canvas, size and skin. Run `npm test` to check score validation, seeking, stem response and rendering across viewport shapes.
