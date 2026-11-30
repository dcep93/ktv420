import type { VisualizerInputs } from '../visualizers';
import { beginVisualizer } from './canvas';
import { createPatternAudio, updatePatternAudio } from './patternAudio';

type Sample = { time: number; levels: number[]; attacks: number[] };
const states = new WeakMap<HTMLCanvasElement, { audio: ReturnType<typeof createPatternAudio>; samples: Sample[]; sampledAt: number }>();
export function resetTransientTrails(canvas: HTMLCanvasElement) { states.delete(canvas); }
export function drawTransientTrails(input: VisualizerInputs) {
  const view = beginVisualizer(input.canvas); if (!view) return;
  const { context: c, width: w, height: h, background, text } = view;
  try {
    let state = states.get(input.canvas);
    if (!state) { state = { audio: createPatternAudio(), samples: [], sampledAt: -1 }; states.set(input.canvas, state); }
    const revision = state.audio.revision;
    const audio = updatePatternAudio(state.audio, input);
    if (revision !== audio.revision) { state.samples.length = 0; state.sampledAt = -1; }
    if (input.isPlaying && audio.time - state.sampledAt >= 1 / 40) {
      state.samples.push({ time: audio.time, levels: Array.from(audio.levels), attacks: Array.from(audio.attacks) });
      state.sampledAt = audio.time;
      while (state.samples.length > 320 || (state.samples[0]?.time ?? audio.time) < audio.time - 8) state.samples.shift();
    }
    c.fillStyle = background; c.fillRect(0, 0, w, h);
    const left = Math.min(45, w * .18), plot = Math.max(1, w - left - 8), lane = h / 3;
    const colors = ['255,178,105', '125,225,217', '203,162,255'];
    for (let band = 0; band < 3; band++) {
      const y = lane * (2.5 - band);
      c.strokeStyle = 'rgba(170,175,205,.12)'; c.lineWidth = 1;
      c.beginPath(); c.moveTo(left, y); c.lineTo(w - 8, y); c.stroke();
      for (let tick = 0; tick <= 8; tick++) {
        c.fillStyle = 'rgba(170,175,205,.12)'; c.fillRect(left + plot * tick / 8, y - lane * .38, 1, lane * .76);
      }
      for (const sample of state.samples) {
        const age = audio.time - sample.time; if (age < 0 || age > 8) continue;
        const x = left + plot * (1 - age / 8), level = sample.levels[band], attack = sample.attacks[band];
        if (level < .008 && attack < .008) continue;
        const size = Math.max(1, level * lane * .38);
        c.fillStyle = `rgba(${colors[band]},${.08 + level * .3})`;
        c.fillRect(x, y - size, Math.max(1, plot / 320), size * 2);
        if (attack > .035) {
          c.fillStyle = `rgba(${colors[band]},${Math.min(.95, attack * .95)})`;
          const reach = lane * (.12 + attack * .32);
          c.fillRect(x, y - reach, 1 + attack * 2, reach * 2);
        }
      }
      c.fillStyle = text; c.globalAlpha = .75;
      c.fillText(['low', 'mid', 'high'][band], 5, y + 4); c.globalAlpha = 1;
    }
    c.fillStyle = 'rgba(238,221,255,.5)'; c.fillRect(w - 8, 5, 1, Math.max(1, h - 10));
  } finally { c.restore(); }
}
