import type { VisualizerInputs } from '../visualizers';
import { beginVisualizer } from './canvas';
import { createPatternAudio, updatePatternAudio } from './patternAudio';

type Sample = { time: number; levels: number[]; attacks: number[] };
const states = new WeakMap<
  HTMLCanvasElement,
  { audio: ReturnType<typeof createPatternAudio>; samples: Sample[]; sampledAt: number }
>();
export function resetTransientTrails(canvas: HTMLCanvasElement) {
  states.delete(canvas);
}
export function drawTransientTrails(input: VisualizerInputs) {
  const view = beginVisualizer(input.canvas);
  if (!view) return;
  const { context: c, width: w, height: h, background } = view;
  try {
    let state = states.get(input.canvas);
    if (!state) {
      state = { audio: createPatternAudio(), samples: [], sampledAt: -1 };
      states.set(input.canvas, state);
    }
    const revision = state.audio.revision;
    const audio = updatePatternAudio(state.audio, input);
    if (revision !== audio.revision) {
      state.samples.length = 0;
      state.sampledAt = -1;
    }
    if (input.isPlaying && audio.time - state.sampledAt >= 1 / 40) {
      state.samples.push({ time: audio.time, levels: Array.from(audio.levels), attacks: Array.from(audio.attacks) });
      state.sampledAt = audio.time;
      while (state.samples.length > 320 || (state.samples[0]?.time ?? audio.time) < audio.time - 8)
        state.samples.shift();
    }
    c.fillStyle = background;
    c.fillRect(0, 0, w, h);
    const lane = h / 3;
    const colors = ['82,207,255', '255,111,175', '255,201,87'];
    c.globalCompositeOperation = 'lighter';
    c.lineJoin = 'round';
    for (let band = 0; band < 3; band++) {
      const rgb = colors[band];
      const base = lane * (2.5 - band);
      const path = (side: number) => {
        let connected = false;
        c.beginPath();
        for (const sample of state.samples) {
          const age = audio.time - sample.time;
          const x = w * (0.955 - age / 8);
          const energy = Math.sqrt(sample.levels[band]);
          const phase = age * (3 + band * 1.4) + sample.time * 0.8 + band;
          const offset = energy * (0.41 * Math.sin(phase) + side * 0.27 * Math.cos(phase * 2.1));
          const y = base + lane * (offset + side * sample.attacks[band] * 0.39) * Math.exp(-0.12 * age);
          if (!connected) c.moveTo(x, y);
          else c.lineTo(x, y);
          connected = energy > 0.02;
        }
      };
      for (const side of [-1, 1]) {
        path(side);
        for (const [width, alpha] of [
          [0.26, 0.09],
          [0.09, 0.25],
          [0.032, 0.78],
        ]) {
          const fade = c.createLinearGradient(0, 0, w, 0);
          fade.addColorStop(0, 'rgba(' + rgb + ',0)');
          fade.addColorStop(1, 'rgba(' + rgb + ',' + alpha + ')');
          c.strokeStyle = fade;
          c.lineWidth = Math.max(0.85, lane * width);
          c.stroke();
        }
      }
      // Emit a short fan at the actual onset, leaving the decaying ridge behind it.
      let last = -1;
      for (const sample of state.samples) {
        const strength = sample.attacks[band];
        if (strength < 0.08 || sample.time - last < 0.15) continue;
        last = sample.time;
        const age = audio.time - last;
        const x = w * (0.955 - age / 8);
        const reach = lane * strength * (0.37 + 0.61 * Math.min(1, age));
        c.fillStyle = 'rgba(' + rgb + ',' + strength * Math.exp(-age * 0.42) + ')';
        for (let i = -6; i <= 6; i++) {
          const dot = Math.max(1, lane * 0.057 * (1 - age / 8));
          c.fillRect(x + Math.cos(i * 3.8) * age * lane * 0.12, base + (reach * i) / 6, dot, dot);
        }
      }
      const r = lane * (0.085 + audio.levels[band] * 0.37 + audio.attacks[band] * 0.29);
      const head = c.createRadialGradient(0.955 * w, base, 0, 0.955 * w, base, r);
      head.addColorStop(0, 'rgba(' + rgb + ',' + Math.min(1, audio.levels[band] * 1.8) + ')');
      head.addColorStop(1, 'rgba(' + rgb + ',0)');
      c.fillStyle = head;
      c.fillRect(0.955 * w - r, base - r, 2 * r, 2 * r);
    }
  } finally {
    c.restore();
  }
}
