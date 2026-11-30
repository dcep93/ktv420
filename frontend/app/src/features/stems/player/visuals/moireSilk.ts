import type { VisualizerInputs } from '../visualizers';
import { beginVisualizer } from './canvas';
import { createPatternAudio, updatePatternAudio } from './patternAudio';
const states = new WeakMap<HTMLCanvasElement, ReturnType<typeof createPatternAudio>>();
export function resetMoireSilk(canvas: HTMLCanvasElement) { states.delete(canvas); }
export function drawMoireSilk(input: VisualizerInputs) {
  const view = beginVisualizer(input.canvas); if (!view) return;
  const { context: c, width: w, height: h } = view;
  try {
    let state = states.get(input.canvas);
    if (!state) { state = createPatternAudio(); states.set(input.canvas, state); }
    const { levels: [bass, mid, high], phase: t } = updatePatternAudio(state, input);
    const background = c.createLinearGradient(0, 0, w, h);
    background.addColorStop(0, '#11152d'); background.addColorStop(.5, '#21132e'); background.addColorStop(1, '#071f2a');
    c.fillStyle = background; c.fillRect(0, 0, w, h);
    const radius = Math.hypot(w, h) * .62, spacing = Math.max(5, radius / 65);
    c.save(); c.beginPath(); c.rect(0, 0, w, h); c.clip(); c.translate(w / 2, h / 2);
    for (let layer = 0; layer < 2; layer++) {
      c.save(); c.rotate((layer ? -.13 : .1) + Math.sin(t * .23) * .09 + (layer ? 1 : -1) * mid * .16);
      const gradient = c.createLinearGradient(-radius, -h / 2, radius, h / 2);
      gradient.addColorStop(0, layer ? '#d69adf' : '#55bfbf');
      gradient.addColorStop(.5, layer ? '#e9c8a2' : '#89d6e4'); gradient.addColorStop(1, layer ? '#8b82d4' : '#578fb9');
      c.strokeStyle = gradient; c.lineWidth = 1.25; c.globalAlpha = .27 + high * .32;
      c.beginPath();
      for (let line = -radius; line <= radius; line += spacing) {
        for (let point = 0; point <= 48; point++) {
          const x = -radius + radius * 2 * point / 48;
          const y = line + Math.sin(x / radius * 4 + line / radius * 2 + t * (layer ? -.6 : .5)) * Math.min(h, w) * (.09 + bass * .2)
            + Math.cos(x / radius * 2 - t * .35) * Math.sin(line / radius * 3) * h * .08;
          if (point === 0) c.moveTo(x, y); else c.lineTo(x, y);
        }
      }
      c.stroke(); c.restore();
    }
    c.restore();
  } finally { c.restore(); }
}
