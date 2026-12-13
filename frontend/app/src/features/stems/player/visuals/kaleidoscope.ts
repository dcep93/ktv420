import { beginVisualizer } from './canvas';
import { createKaleidoscopeMotion, kaleidoscopePose, updateKaleidoscopeMotion } from './kaleidoscopeMotion';
import { createMusicalMotion, musicalRoles, updateMusicalMotion } from './musicalMotion';
import { color, type StemVoice } from './stemScene';

const states = new WeakMap<
  HTMLCanvasElement,
  { motion: ReturnType<typeof createKaleidoscopeMotion>; music: ReturnType<typeof createMusicalMotion> }
>();
export function resetKaleidoscope(canvas: HTMLCanvasElement) {
  states.delete(canvas);
}

// A single shared lens even on devices without WebGL2.
export function drawKaleidoscope(canvas: HTMLCanvasElement, voices: StemVoice[], time: number, playing: boolean) {
  const view = beginVisualizer(canvas);
  if (!view) return;
  const { context: c, width: w, height: h } = view;
  try {
    let state = states.get(canvas);
    if (!state) {
      state = { motion: createKaleidoscopeMotion(), music: createMusicalMotion() };
      states.set(canvas, state);
    }
    const { motion, music } = state;
    updateMusicalMotion(music, voices, time, playing);
    const energy = Math.max(...Object.values(music.levels));
    updateKaleidoscopeMotion(motion, time * 0.43, playing, energy > 0, energy, music.levels.bass);
    const pose = kaleidoscopePose(motion);
    c.fillStyle = '#111332';
    c.fillRect(0, 0, w, h);
    c.translate(w / 2, h / 2);
    c.rotate(pose.rotation);
    const size = Math.min(w, h) * pose.scale;
    for (let i = 0; i < 24; i++) {
      c.rotate(Math.PI / 12);
      for (let j = 0; j < 8; j++) {
        const role = musicalRoles[j % 4],
          r = size * (j + 1) * 0.131;
        const bend = motion.phase + j * 0.85;
        c.fillStyle = color(role, music.levels[role] * 0.61);
        c.strokeStyle = j % 2 ? '#a98765' : '#5a919d';
        c.beginPath();
        c.ellipse(r, 0, size * 0.128, r * (0.15 + 0.08 * Math.sin(bend)), 0.32 * Math.sin(bend), 0, Math.PI * 2);
        c.fill();
        c.stroke();
      }
    }
  } finally {
    c.restore();
  }
}
