import type { VisualizerInputs } from '../visualizers';
import { beginVisualizer } from './canvas';
import { createPatternAudio, updatePatternAudio } from './patternAudio';
const COLS = 48, ROWS = 20;
const states = new WeakMap<HTMLCanvasElement, { audio: ReturnType<typeof createPatternAudio>; field: Float32Array }>();
export function resetContourDrift(canvas: HTMLCanvasElement) { states.delete(canvas); }
export function drawContourDrift(input: VisualizerInputs) {
  const view = beginVisualizer(input.canvas); if (!view) return;
  const { context: c, width: w, height: h } = view;
  try {
    let state = states.get(input.canvas);
    if (!state) { state = { audio: createPatternAudio(), field: new Float32Array((COLS + 1) * (ROWS + 1)) }; states.set(input.canvas, state); }
    const { levels: [bass, mid, high], attacks, phase: t } = updatePatternAudio(state.audio, input);
    const pulse = Math.max(...attacks), field = state.field;
    const background = c.createLinearGradient(0, 0, w, h);
    background.addColorStop(0, '#101329'); background.addColorStop(.6, '#0c2533'); background.addColorStop(1, '#20172e');
    c.fillStyle = background; c.fillRect(0, 0, w, h);
    for (let row = 0; row <= ROWS; row++) for (let col = 0; col <= COLS; col++) {
      const x = col / COLS * 6, y = row / ROWS * 3;
      const warp = Math.sin(x * 1.1 + t * .3) * (.2 + mid * .4);
      const dx = x - 2.1 - Math.sin(t * .23) * .65, dy = y - 1.3 - Math.cos(t * .2) * .4;
      const distance = Math.hypot(dx, dy);
      field[row * (COLS + 1) + col] = Math.sin(x * 1.5 + t * .25) * .36
        + Math.cos(y * 2.2 + warp - t * .18) * .3 + Math.sin(x * .7 - y * 1.6 + t * .13) * .25
        + Math.exp(-(dx * dx + dy * dy) * 1.2) * (.6 + bass * .9)
        + Math.sin(distance * 9 - t * 3) * pulse * .13 * Math.exp(-distance * .5);
    }
    for (let level = 0; level < 9; level++) {
      const threshold = -.85 + level * .25;
      c.strokeStyle = level > 5 ? `hsla(${43 - (level - 6) * 5},75%,${62 + high * 12}%,.8)`
        : `hsla(${228 - level * 10},${48 + level * 5}%,${40 + level * 5}%,.85)`;
      c.lineWidth = level % 3 === 0 ? 1.7 : 1.05; c.beginPath();
      for (let row = 0; row < ROWS; row++) for (let col = 0; col < COLS; col++) {
        const i = row * (COLS + 1) + col;
        const values = [field[i], field[i + 1], field[i + COLS + 2], field[i + COLS + 1]];
        const corners = [[col, row], [col + 1, row], [col + 1, row + 1], [col, row + 1]];
        const crossings: number[][] = [];
        for (let edge = 0; edge < 4; edge++) {
          const next = (edge + 1) % 4, a = values[edge], b = values[next];
          if ((a >= threshold) === (b >= threshold)) continue;
          const f = (threshold - a) / (b - a);
          crossings.push([(corners[edge][0] + f * (corners[next][0] - corners[edge][0])) * w / COLS,
            (corners[edge][1] + f * (corners[next][1] - corners[edge][1])) * h / ROWS]);
        }
        // Resolve saddle cells consistently using their center elevation.
        if (crossings.length === 4 && (values.reduce((a, b) => a + b, 0) / 4 >= threshold) === (values[0] >= threshold)) crossings.push(crossings.shift()!);
        for (let n = 0; n + 1 < crossings.length; n += 2) {
          c.moveTo(crossings[n][0], crossings[n][1]); c.lineTo(crossings[n + 1][0], crossings[n + 1][1]);
        }
      }
      c.stroke();
    }
  } finally { c.restore(); }
}
