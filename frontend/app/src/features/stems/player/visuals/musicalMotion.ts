import { bandLevel, visualRms, waveform } from './analysis';
import { stemRole, type StemVoice } from './stemScene';

// Follow individual syllables before the slower scene-wide smoothing.
// A short release bridges waveform ripples but leaves space between words.
export function vocalLight(previous: number, vocals: number, dt: number) {
  const target = Number.isFinite(vocals) ? Math.min(1, Math.max(0, vocals * 1.3)) : 0;
  // A newly audible stem can arrive at the same timestamp as the last frame.
  if (dt < 0 || dt > .5 || (dt === 0 && previous === 0)) return target;
  const rate = target > previous ? 48 : 22;
  return previous + (target - previous) * (1 - Math.exp(-rate * dt));
}

export const musicalRoles = ['drums', 'bass', 'vocals', 'other'] as const;
export type MusicalRole = typeof musicalRoles[number];
const historySize = 96;
const levels = () => ({ drums: 0, bass: 0, vocals: 0, other: 0 });
function gesture(eventLimit=8) {
  return { phase: 0, reference: 0, armed: true, lastHit: -Infinity,
    times: new Float64Array(eventLimit), strengths: new Float32Array(eventLimit), count: 0,
    history: new Float32Array(historySize) };
}
export function createMusicalMotion(drumHistory=8) {
  return { levels: levels(), targets: levels(), gestures: { drums: gesture(drumHistory), bass: gesture(), vocals: gesture(), other: gesture() },
    texture: new Float32Array(3), time: 0, lastTime: -1, tick: -1, head: 0 };
}
export type MusicalMotion = ReturnType<typeof createMusicalMotion>;
function clear(g: ReturnType<typeof gesture>) {
  g.phase = g.reference = g.count = 0; g.armed = true; g.lastHit = -Infinity;
  g.times.fill(0); g.strengths.fill(0); g.history.fill(0);
}
/** Fixed absolute response; neither solo status nor a running peak scales brightness. */
export function updateMusicalMotion(s: MusicalMotion, voices: readonly StemVoice[], time: number, playing: boolean) {
  time = Number.isFinite(time) ? Math.max(0, time) : 0;
  const reset = s.lastTime < 0 || time < s.lastTime || time - s.lastTime > .5;
  const dt = reset ? 0 : Math.min(.1, Math.max(0, time - s.lastTime));
  s.lastTime = time;
  if (reset) { s.time = time; s.tick = -1; s.head = 0; s.texture.fill(0); }
  if (playing) s.time = time;
  const enabled = new Set<MusicalRole>();
  for (const role of musicalRoles) s.targets[role] = 0;
  const texture = [0, 0, 0];
  for (const voice of voices) {
    if (!voice.audible) continue;
    const role = stemRole(voice.name, voice.input), roles = role === 'original' ? musicalRoles : [role as MusicalRole];
    roles.forEach(r => enabled.add(r));
    if (!playing && !reset) continue;
    const rms = visualRms(voice.analyser, waveform(voice.analyser), voice.stereoRms);
    const level = Math.pow(1 - Math.exp(-8 * rms), 1.25);
    roles.forEach(r => { s.targets[r] = Math.min(1, s.targets[r] + level); });
    if (role === 'other' || role === 'original') {
      [[100, 500], [500, 2500], [2500, 10000]].forEach(([lo, hi], i) => {
        texture[i] = Math.min(1, texture[i] + level * bandLevel(voice.analyser, lo, hi));
      });
    }
  }
  for (const role of musicalRoles) {
    const g = s.gestures[role], target = s.targets[role];
    if (reset || !enabled.has(role)) { clear(g); s.levels[role] = 0; }
    if (!enabled.has(role)) continue;
    if (!playing && !reset) continue;
    const attack = role === 'drums' ? 55 : role === 'bass' ? 20 : 13;
    const release = role === 'drums' ? 24 : role === 'bass' ? 4.5 : 5;
    s.levels[role] += (target - s.levels[role]) * (reset ? 1 : 1 - Math.exp(-dt * (target > s.levels[role] ? attack : release)));
    const onset = target - g.reference;
    const interval = role === 'drums' ? .1 : role === 'vocals' ? .45 : .25;
    if (onset < (role === 'drums' ? .006 : .025)) g.armed = true;
    // A slow reference detects an attack across refresh rates, not one frame's delta.
    if (!reset && dt > 0 && g.armed && onset > (role === 'drums' ? .012 : .055) && time - g.lastHit >= interval) {
      if (g.count === g.times.length) { g.times.copyWithin(0, 1); g.strengths.copyWithin(0, 1); g.count--; }
      g.times[g.count] = time; g.strengths[g.count++] = Math.min(1, target * .65 + onset * .8);
      g.lastHit = time; g.armed = false;
    }
    g.reference += (target - g.reference) * (reset ? 1 : 1 - Math.exp(-dt * 8));
    g.phase += s.levels[role] * dt * (role === 'bass' ? .8 : 1.6);
    let count = 0;
    for (let i = 0; i < g.count; i++) if (time - g.times[i] < 3) {
      g.times[count] = g.times[i]; g.strengths[count++] = g.strengths[i];
    }
    g.count = count;
  }
  for (let i = 0; i < 3; i++) {
    if (!enabled.has('other')) s.texture[i] = 0;
    else if (playing || reset) s.texture[i] += (texture[i] - s.texture[i]) * (reset ? 1 : 1 - Math.exp(-dt * 10));
  }
  const tick = Math.floor(time * 30);
  if ((playing || reset) && tick !== s.tick) {
    const steps = s.tick < 0 ? 1 : Math.min(historySize, Math.max(1, tick - s.tick));
    for (let step = 0; step < steps; step++) {
      s.head = (s.head + 1) % historySize;
      for (const role of musicalRoles) s.gestures[role].history[s.head] = s.levels[role];
    }
    s.tick = tick;
  }
}
export function musicalPulse(s: MusicalMotion, role: MusicalRole, decay = 12) {
  const g = s.gestures[role]; let pulse = 0;
  for (let i = 0; i < g.count; i++) {
    const age = Math.max(0, s.time - g.times[i]);
    pulse = Math.max(pulse, g.strengths[i] * (1 - Math.exp(-age * 100)) * Math.exp(-age * decay) * 1.8);
  }
  return Math.min(1, pulse);
}
export function musicalHistory(s: MusicalMotion, role: MusicalRole, age: number) {
  const offset = Math.max(0, Math.min(historySize - 1, age * 30)), whole = Math.floor(offset), fraction = offset - whole;
  const at = (n: number) => s.gestures[role].history[(s.head - n + historySize) % historySize];
  return at(whole) * (1 - fraction) + at(Math.min(historySize - 1, whole + 1)) * fraction;
}
