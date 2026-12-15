import { type VisualizerType } from "./types";

type VisualizerOption = { value: VisualizerType; label: string; hint: string };

export const visualizerGroups = [
  { label: "Per stem", options: [
    { value: "time-ribbon", label: "Time Ribbon", hint: "Amplitude Timeline" },
    { value: "pitch-ribbon", label: "Pitch Ribbon", hint: "Clear notes and volume" },
    { value: "waveform-waterline", label: "Waveform Waterline", hint: "Oscilloscope" },
    { value: "spectrum-safari", label: "Spectrum Safari", hint: "Linear frequency spectrum" },
    { value: "laser-ladders", label: "Laser Ladders", hint: "Peaks by logarithmic band" },
    { value: "hollow-echoes", label: "Hollow Echoes", hint: "Stacked Pillars" },
    { value: "contour-drift", label: "Contour Drift", hint: "Living topographic contours" },
  ] },
  { label: "Scenes", options: [
    { value: "highway", label: "Highway", hint: "Vocals light the sun, bass lights the road" },
    { value: "gta-6", label: "GTA 6", hint: "A sunset drive through tunnels and the city" },
    { value: "gta-party", label: "GTA Party", hint: "Waveform ribbons, neon panels, and pulsing roads" },
    { value: "night-city", label: "Night City", hint: "Harbor lights" },
    { value: "stem-orbit", label: "Orbit", hint: "The mix becomes a solar system" },
    { value: "stem-weather", label: "Stem Weather", hint: "Rolling thunderclouds" },
    { value: "beach", label: "Beach", hint: "Sunlit surf and a changing sky" },
    { value: "aquarium", label: "Aquarium", hint: "A living underwater mix" },
    { value: "scuba", label: "Scuba", hint: "Aruba reef" },
    { value: "ink-tank", label: "Ink Tank", hint: "Bouncing squares & corner hits" },
    { value: "stem-garden", label: "Stem Garden", hint: "The mix grows a garden" },
    { value: "hippie-mirage", label: "Hippie Mirage", hint: "Singing sun and dancing mushrooms" },
    { value: "rock-show", label: "Rock Show", hint: "Sweeping concert lights" },
    { value: "disco-ball", label: "Disco Ball", hint: "Turning mirrors and scattered light" },
    { value: "kaleidoscope", label: "Kaleidoscope", hint: "Mirrored Lenses" },
    { value: "glassworks", label: "Glassworks", hint: "The mix lights stained glass" },
    { value: "resonance-plate", label: "Resonance Plate", hint: "Frequency becomes sand" },
  ] },
] as const;

type PickerVisualizer = (typeof visualizerGroups)[number]["options"][number]["value"];

// Mixer arrows follow the picker. Watch cycles through just the scenes.
export const visualizerOptions: VisualizerOption[] = visualizerGroups.flatMap<VisualizerOption>(group => group.options);

// Only migrate saved mixer choices. A replay keeps the renderer it recorded.
const replacements = {
  "super-time-ribbon": "time-ribbon",
  "nebula-trails": "waveform-waterline",
  "ripple-weave": "waveform-waterline",
  "opal-current": "waveform-waterline",
  "stereo-bloom": "waveform-waterline",
  "mirror-peaks": "laser-ladders",
  "pulse-grid": "laser-ladders",
  "cascade-horizon": "contour-drift",
  spectrogram: "spectrum-safari",
  "transient-trails": "time-ribbon",
  "ember-mandala": "contour-drift",
  "prism-bloom": "contour-drift",
  "prismatic-turbine": "contour-drift",
  "luminous-orbit": "contour-drift",
  "aurora-radar": "spectrum-safari",
  "echo-lantern": "contour-drift",
  "solstice-waves": "waveform-waterline",
  "moire-silk": "contour-drift",
  ectoplasm: "contour-drift",
  "delay-pedal": "hollow-echoes",
  "signal-loom": "resonance-plate",
} satisfies Record<Exclude<VisualizerType, PickerVisualizer>, PickerVisualizer>;

export const retiredVisualizers = Object.keys(replacements) as (keyof typeof replacements)[];

function isRetired(value: string): value is keyof typeof replacements {
  return Object.hasOwn(replacements, value);
}

export function supportsVisualizer(value: string): value is VisualizerType {
  return isRetired(value) || visualizerOptions.some(option => option.value === value);
}

export function mixerVisualizer(value?: string): VisualizerType {
  if (value && isRetired(value)) return replacements[value];
  return visualizerOptions.find(option => option.value === value)?.value ?? visualizerOptions[0].value;
}
