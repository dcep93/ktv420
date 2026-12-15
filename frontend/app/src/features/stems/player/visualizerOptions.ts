import { type VisualizerType } from "./types";

type VisualizerOption = { value: VisualizerType; label: string; hint: string };

export const visualizerGroups: Array<{ label: string; options: VisualizerOption[] }> = [
  { label: "Signal", options: [
    { value: "time-ribbon", label: "Time Ribbon", hint: "Amplitude Timeline" },
    { value: "super-time-ribbon", label: "Super Time Ribbon", hint: "Prismatic trails & beat sparks" },
    { value: "pitch-ribbon", label: "Pitch Ribbon", hint: "Clear notes and volume" },
    { value: "waveform-waterline", label: "Waveform Waterline", hint: "Oscilloscope" },
    { value: "nebula-trails", label: "Nebula Trails", hint: "Glowing waveform" },
    { value: "ripple-weave", label: "Ripple Weave", hint: "Braided Ribbons" },
    { value: "opal-current", label: "Opal Current", hint: "Opalescent Waves" },
    { value: "stereo-bloom", label: "Stereo Bloom", hint: "Left / right image" },
    { value: "spectrum-safari", label: "Spectrum Safari", hint: "Linear frequency spectrum" },
    { value: "laser-ladders", label: "Laser Ladders", hint: "Peaks by logarithmic band" },
    { value: "mirror-peaks", label: "Mirror Peaks", hint: "Symmetric Bars" },
    { value: "hollow-echoes", label: "Hollow Echoes", hint: "Stacked Pillars" },
    { value: "pulse-grid", label: "Pulse Grid", hint: "Energy Matrix" },
    { value: "cascade-horizon", label: "Cascade Horizon", hint: "Layered Terrain" },
    { value: "spectrogram", label: "Spectrogram", hint: "Frequency history" },
    { value: "transient-trails", label: "Transient Trails", hint: "Rhythm & frequency-band attacks" },
  ] },
  { label: "Scenes", options: [
    { value: "highway", label: "Highway", hint: "Vocals light the sun, bass lights the road" },
    { value: "gta-6", label: "GTA 6", hint: "A sunset drive through tunnels and the city" },
    { value: "gta-party", label: "GTA Party", hint: "Waveform ribbons, neon panels, and pulsing roads" },
    { value: "beach", label: "Beach", hint: "Sunlit surf and a changing sky" },
    { value: "stem-weather", label: "Stem Weather", hint: "Rolling thunderclouds" },
    { value: "night-city", label: "Night City", hint: "Harbor lights" },
    { value: "stem-garden", label: "Stem Garden", hint: "The mix grows a garden" },
    { value: "hippie-mirage", label: "Hippie Mirage", hint: "Singing sun and dancing mushrooms" },
    { value: "stem-orbit", label: "Orbit", hint: "The mix becomes a solar system" },
    { value: "aquarium", label: "Aquarium", hint: "A living underwater mix" },
    { value: "scuba", label: "Scuba", hint: "Aruba reef" },
    { value: "ink-tank", label: "Ink Tank", hint: "Bouncing squares & corner hits" },
    { value: "rock-show", label: "Rock Show", hint: "Sweeping concert lights" },
    { value: "disco-ball", label: "Disco Ball", hint: "Turning mirrors and scattered light" },
    { value: "kaleidoscope", label: "Kaleidoscope", hint: "Mirrored Lenses" },
    { value: "glassworks", label: "Glassworks", hint: "The mix lights stained glass" },
    { value: "resonance-plate", label: "Resonance Plate", hint: "Frequency becomes sand" },
  ] },
  { label: "Patterns", options: [
    { value: "contour-drift", label: "Contour Drift", hint: "Living topographic contours" },
    { value: "ember-mandala", label: "Ember Mandala", hint: "Radiant Petals" },
    { value: "prism-bloom", label: "Prism Bloom", hint: "Radiant Arcs" },
    { value: "prismatic-turbine", label: "Prismatic Turbine", hint: "Whirling Shards" },
    { value: "luminous-orbit", label: "Luminous Orbit", hint: "Layered Rings" },
    { value: "aurora-radar", label: "Aurora Radar", hint: "Radial Sweep" },
    { value: "echo-lantern", label: "Echo Lantern", hint: "Glowing Ripples" },
    { value: "solstice-waves", label: "Solstice Waves", hint: "Solar Horizon" },
  ] },
];

// Keyboard cycling follows the same order as the grouped picker.
export const visualizerOptions = visualizerGroups.flatMap(group => group.options);

// Retired picker entries still render faithfully in saved replays.
export function supportsVisualizer(value: string): value is VisualizerType {
  return value === "moire-silk" || value === "ectoplasm" || value === "delay-pedal" || value === "signal-loom" || visualizerOptions.some(option => option.value === value);
}
