# Editing Choreo

*Afterglow* uses one [song JSON](../frontend/app/src/features/stems/player/visuals/choreo/out-of-the-woods.json) for all 100 figures of the 235.8-second Out Of The Woods demo. Each figure combines footwork, an arm gesture, a formation and a camera shot. The [motion engine](../frontend/app/src/features/stems/player/visuals/choreo/motion.ts) solves a shared 3D skeleton. The viewer’s skin sets the costumes and the scenery. Every skin uses that same skeleton, timing and camera.

## Compare skins

In the [demo mixer](https://ktv420.web.app/demo), open the visualizer picker and select a skin under **Choreo** below Scenes. In **Watch**, click the skin name between the arrows to change looks during a move. Pause to compare exactly the same pose. The mixer saves your preference locally when storage is available. Recordings store the visualizer choice and use the viewer’s skin on replay.

| Skin | Crew | Stage |
| --- | --- | --- |
| Nova | Yellow street jacket and cap | Mountain lake, sun and rippling reflections |
| Vesper | Cat ears and violet streetwear | Lanterns drift through a twilight forest |
| Blaze | Red and white racing suit and helmet | Night circuit with starting lights and racing stripes |
| Echo | Mint robot with an animated display | Neon grid with pulsing rings and level meters |
| Midnight | Fanged bat mask and scarlet jacket | Bats fly past the moon as fog rolls over iron gates |
| NY ’26 | Basketball helmet and cream number 26 jersey | Blue and orange New York arena with twin hoops, hardwood and moving spotlights |

To compare the same figure side by side, open [Midnight](http://localhost:5174/choreo-preview.html#21/midnight) and [NY ’26](http://localhost:5174/choreo-preview.html#21/ny26) in separate tabs on the dev server. Switching a skin redraws the stage, dancers and thumbnails at the same song time.

## Try an edit

1. From `frontend/app`, run `npm run dev`. Open [the storyboard at figure 21 with Vesper](http://localhost:5174/choreo-preview.html#21/vesper) and [the local mixer](http://localhost:5174/demo). The storyboard uses simulated stem levels. Thumbnails show the midpoint of each figure and jump to its start when clicked.
2. Find **Sunburst** in the JSON. Change `arms` from `reach` to `punch` and save. The dancer now punches during the jumps. Change `move` to `shuffle` to keep the punches and change the footwork. Switch skins to check the silhouette.
3. In the mixer, choose a skin and seek to **0:52** to check the entrance against the actual stems. Vocals drive the eyes or visor, head nods and wrists. Bass lights the moon in Midnight and pulses the center circle in NY ’26. Drums drive stage lights and knee bends. Other adjusts the crew’s spacing and animates details such as bats and the crowd.
4. If you lengthen a figure, shorten the next one by the same amount to keep later cues in place. Run `npm test` to check timing and rendering.

## Figure controls

```json
{
  "name": "Sunburst",
  "duration": 2.609,
  "action": { "move": "jump", "arms": "reach", "to": [0, 0.12], "yaw": 0, "cycles": 2, "size": 1.03 },
  "camera": [0, 9, 12.4], "cut": true, "cast": "arc", "set": "fan", "light": "ember",
  "response": { "other": 1.4 }
}
```

| Field | What to change |
| --- | --- |
| `name`, `duration` | A distinct caption and a positive duration in source seconds. Start times accumulate in array order. |
| `action.move` | Footwork and body motion. Choose `step`, `bounce`, `shuffle`, `running-man`, `skate`, `kick`, `heel-toe`, `cross-step`, `knee-pop`, `lunge`, `squat`, `slide`, `twist`, `jump`, `spin`, `stomp`, `rock` or `freeze`. |
| `action.arms` | Choose `pump`, `swing`, `hit`, `wave`, `point`, `windmill`, `cross`, `robot`, `roll`, `clap`, `reach`, `frame`, `pull`, `punch`, `snap`, `sweep`, `salute` or `lock`. |
| `action.cycles` | Repetitions during this figure, from 0.125 to 8. One cycle usually pairs a left and right action. Use whole numbers for jumps and spins. |
| `action.to` | The lead’s final floor position `[x, z]`. Positive x moves right and positive z moves toward the default camera. The first figure also sets the opening position. |
| `action.yaw` | Final heading in degrees. Use 0 to face front with the camera at azimuth 0. |
| `action.mirror` | Set to `true` to swap left and right gestures and reverse spins. The destination and camera stay unchanged. Defaults to `false`. |
| `action.size` | Movement amplitude from 0.25 to 1.5. Defaults to 1. |
| `camera`, `cut` | `[azimuth, elevation, distance]` with angles in degrees. Try distance 9 for a solo or 12 for a group. Set `cut` to `true` to switch instantly. Otherwise the camera eases to its target. |
| `cast` | `solo`, `duet`, `trio`, `line`, `chevron`, `arc`, `stagger`, `circle`, `split` or `cascade`. The ensemble changes formation over the first half of the figure. |
| `set` | `lake`, `grove`, `gallery`, `fan`, `storm`, `eclipse` or `bloom`. |
| `light` | `jade`, `dawn`, `indigo`, `ember`, `lacquer`, `ice`, `plum` or `gold`. The chosen stage interprets these cues on the first frame. For example, an eclipse darkens the moon in Midnight and dims the arena in NY ’26. |
| `response` | Optional multipliers from 0 to 3 for `vocals`, `drums`, `bass` and `other`. Omitted stems use 1. Zero removes the stem’s accent while the base dance continues. |

## Register another piece

Add a JSON file with a `figures` array beside Out Of The Woods. Import it in [registry.ts](../frontend/app/src/features/stems/player/visuals/choreo/registry.ts) and add an entry with the recording IDs, title, artist, label, hint and data. The first matching ID or normalized title and artist pair wins. The demo ID is `demo-v1`. Unregistered songs hide Choreo and fall back to Highway if they inherit a Choreo selection.

Use the source recording’s timing. The mixer follows the presentation clock plus any capture offset, including after seeks and tempo changes. Keep each score below 10 MB and the engine below 1 MB. To add a skin, list its ID, label, setting and colors in [skins.ts](../frontend/app/src/features/stems/player/visuals/choreo/skins.ts). Define its geometry in [costumes.ts](../frontend/app/src/features/stems/player/visuals/choreo/costumes.ts) and its background and foreground effects in [stage.ts](../frontend/app/src/features/stems/player/visuals/choreo/stage.ts). New skins can then perform every [supported action](../frontend/app/src/features/stems/player/visuals/choreo/score.ts) without changing the song JSON.
