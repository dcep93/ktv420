# Editing Choreo

[Paper Wings](../frontend/app/src/features/stems/player/visuals/choreo/paper-wings.json) is an ordered list of 100 figures for the 235.8-second demo recording. The piece starts with a solitary paper crane, brings in a red partner and a full ensemble, loses them in a storm, then returns to the lake.

## Try an edit

1. From `frontend/app`, run `npm run dev`. Open [the storyboard](http://localhost:5174/choreo-preview.html) and [the mixer](http://localhost:5174/demo) in separate tabs.
2. Jump to [figure 21](http://localhost:5174/choreo-preview.html#21), **Sunburst**. The thumbnail shows the middle of the figure. Clicking it cues the start. The storyboard uses simulated levels, so it works without audio.
3. In the JSON, change Sunburst’s `cast` from `crown` to `spiral`, or increase the last camera number to pull back. Save. The storyboard remembers the last figure in the URL. In the mixer, select **Choreo → Paper Wings** and seek to 0:52 to check the entrance against the real stems.
4. To lengthen a figure without shifting everything after the next one, subtract the same amount from the next duration. Keep the full piece at 235.8 seconds. Run `npm test` to check the score and renderer.

## Figure controls

```json
{
  "name": "Sunburst",
  "duration": 2.609,
  "action": { "move": "unfurl", "to": [0.05, 0.34, 0.42], "yaw": 88 },
  "camera": [0, 10, 9.4], "cut": true, "cast": "crown", "set": "fan", "light": "ember",
  "response": { "other": 1.4 }
}
```

| Field | What to change |
| --- | --- |
| `name`, `duration` | A distinct storyboard caption and a positive duration in source seconds. Start times are cumulative. |
| `action.move` | Use `glide`, `rise`, `sweep`, `dive`, `bow`, `flutter`, `leap`, `wheel`, `spin`, `roll`, `loop`, `slalom`, `hover`, `fold`, `unfurl`, `skip`, `sway` or `suspend`. |
| `action.to` | The final [x, y, z] position. Positive values go right, up and toward the default camera. A crane spans roughly four units with wings open. The first pose is also the starting pose. |
| `action.yaw` | Final heading in degrees. At zero the beak points right. At 90 it faces the default camera. |
| `action.size` | Optional accent strength from −2 to 2. Defaults to 1. A negative value reverses a turn. Spins and rolls complete a whole revolution. |
| `camera` | [azimuth in degrees, elevation in degrees, distance]. Try distances from 7 for a close-up to 12 for a wide shot. |
| `cut` | Optional. Set to true for an instant camera cut. Otherwise the camera eases to its target over the figure. The dancers continue from the previous pose. |
| `cast` | `solo`, `duet`, `echo`, `line`, `chevron`, `carousel`, `spiral`, `crown`, `cascade` or `cross`. The ensemble changes formation over the first half of the figure. |
| `set` | `lake`, `grove`, `gallery`, `fan`, `storm`, `eclipse` or `bloom`. |
| `light` | `jade`, `dawn`, `indigo`, `ember`, `lacquer`, `ice`, `plum` or `gold`. Lighting and set changes happen on the first frame. |
| `response` | Optional visual multipliers from 0 to 3 for `vocals`, `drums`, `bass` and `other`. Omitted stems use 1. Zero removes that stem’s accent. The base dance continues. |

The top-level `wingPeriod` is the number of source seconds per wing stroke. The demo uses 1.304348 seconds. Figures mostly span two strokes, with shorter exchanges on the accents and extra time for the opening and release. The mixer uses its presentation clock plus any capture offset. Tempo changes and seeking therefore stay in song time. A recording stores the visualizer selection and uses the current registered score on replay.

## Register another piece

Add a JSON file beside Paper Wings and an entry in [registry.ts](../frontend/app/src/features/stems/player/visuals/choreo/registry.ts). Use stable recording IDs where available. The first matching ID or exact normalized title and artist pair wins. Case, Unicode normalization and extra whitespace are ignored. A different edit with identical credits may need its own ID and custom timing. The demo ID is `demo-v1`. A saved Choreo selection falls back to Highway on an unregistered song.

The JSON contains directions only. TypeScript projects hinged 3D meshes onto the existing canvas over layered stage scenery. The current vocabulary stages paper cranes. To introduce another subject or set, extend [the score vocabulary](../frontend/app/src/features/stems/player/visuals/choreo/score.ts), [motion](../frontend/app/src/features/stems/player/visuals/choreo/motion.ts), [meshes](../frontend/app/src/features/stems/player/visuals/choreo/crane.ts) or [scenery](../frontend/app/src/features/stems/player/visuals/choreo/stage.ts). Keep each score below 10 MB and the engine below 1 MB. No animation files, textures or music are embedded in this score.
