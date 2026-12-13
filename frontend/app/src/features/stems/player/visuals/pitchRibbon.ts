import type { VisualizerInputs } from '../visualizers';
import { PAST_WINDOW_SECONDS } from '../types';
import { beginVisualizer } from './canvas';
import { PITCH_STEP, type PitchTimeline } from './pitchTimeline';
import { rememberRibbonFrame, ribbonRange, ribbonX, RIBBON_WINDOW } from './ribbonTimeline';
export type PitchRange = { low: number; high: number };
const ranges = new WeakMap<PitchTimeline, { revision: number; range: PitchRange }>();

export function pitchHeight(hz: number, range: PitchRange = { low: Math.log2(55), high: Math.log2(3520) }) {
  return Math.max(0, Math.min(1, (Math.log2(hz) - range.low) / (range.high - range.low)));
}
export function pitchOpacity(rms: number) {
  if (!Number.isFinite(rms) || rms <= 0.0015) return 0;
  const gate = Math.min(1, (rms - 0.0015) / 0.0045);
  return 0.8 * gate * gate * (3 - 2 * gate) + 0.2 * Math.max(0, Math.min(1, Math.log2(rms / 0.006) / 5));
}

// Use one register across the stem so the same note stays at the same
// height as the playhead moves. Ignore isolated extreme estimates.
export function pitchRange(timeline: PitchTimeline): PitchRange {
  const cached = ranges.get(timeline);
  if (cached?.revision === timeline.revision) return cached.range;
  const tones = timeline.pitches
    .filter((p, i) => Number.isFinite(p) && timeline.ready[i] && timeline.levels[i] >= 0.004)
    .sort();
  const low = tones[Math.floor(tones.length * 0.05)] ?? Math.log2(110);
  const high = tones[Math.floor(tones.length * 0.95)] ?? Math.log2(440);
  const center = Math.round((low + high) * 2) / 4,
    radius = Math.max(1, (high - low) / 2 + 0.35);
  const range = { low: center - radius, high: center + radius };
  ranges.set(timeline, { revision: timeline.revision, range });
  return range;
}

export function drawPitchRibbon({
  canvas,
  currentTime,
  pitchTimeline: timeline,
  pitchSemitones = 0,
  amplitudeMaximum = 1,
}: VisualizerInputs) {
  const view = beginVisualizer(canvas);
  if (!view) return;
  const { context: c, width: w, height: h, background, text, font } = view;
  try {
    c.fillStyle = background;
    c.fillRect(0, 0, w, h);
    rememberRibbonFrame(canvas, currentTime);
    const margin = Math.min(16, h / 9),
      plotHeight = h - margin * 2.5,
      shift = pitchSemitones / 12;
    const sourceRange = timeline ? pitchRange(timeline) : { low: Math.log2(110), high: Math.log2(440) };
    // Keep the source reference while allowing the transposed contour to fit.
    const range = { low: sourceRange.low + Math.min(0, shift), high: sourceRange.high + Math.max(0, shift) };
    const y = (pitch: number) => margin + ((range.high - pitch) / (range.high - range.low)) * plotHeight;
    // Octave guides use concert pitch. A4 = 440 Hz, C4 is nine semitones below it.
    const c0 = Math.log2(440) - 4 - 9 / 12;
    c.lineWidth = 1;
    c.strokeStyle = 'rgba(255,255,255,.09)';
    c.beginPath();
    c.fillStyle = text;
    c.font = font;
    for (let octave = Math.ceil(range.low - c0); octave + c0 < range.high; octave++) {
      const row = y(c0 + octave);
      c.moveTo(0, row);
      c.lineTo(w, row);
      if (plotHeight / (range.high - range.low) > 15 && row > 12) {
        c.globalAlpha = 0.6;
        c.fillText('C' + octave, 6, row - 3);
        c.globalAlpha = 1;
      }
    }
    c.stroke();
    const visible = ribbonRange(currentTime);
    const first = Math.max(0, visible.first),
      last = Math.min((timeline?.pitches.length ?? 0) - 1, visible.last);
    let available = false;
    if (timeline && last >= first) {
      // A separate level strip keeps unpitched attacks visible without
      // implying a melody. It uses the same time axis as the notes.
      const step = (w * PITCH_STEP) / RIBBON_WINDOW;
      c.fillStyle = 'rgba(255,187,149,.38)';
      const gradient = c.createLinearGradient(0, 0, w, 0);
      for (let i = first; i <= last; i++) {
        const opacity =
          timeline.ready[i] && Number.isFinite(timeline.pitches[i]) ? pitchOpacity(timeline.levels[i]) : 0;
        if (timeline.ready[i] && timeline.levels[i] > 0.0015) {
          const level = Math.sqrt(Math.min(1, timeline.levels[i] / Math.max(0.0015, amplitudeMaximum)));
          const rise = Math.min(36, h * 0.13) * level;
          c.fillRect(ribbonX(i, currentTime, w) - step / 2, h - rise, step, rise);
        }
        if (opacity)
          gradient.addColorStop(
            Math.max(0, Math.min(1, ribbonX(i, currentTime, w) / w)),
            `hsla(${timeline.hues[i]},75%,65%,${opacity})`,
          );
        available ||= !!timeline.ready[i];
      }
      c.save();
      c.beginPath();
      c.rect(0, 0, w, h - Math.min(36, h * 0.13));
      c.clip();
      c.strokeStyle = gradient;
      c.lineWidth = 2;
      c.lineCap = 'round';
      c.lineJoin = 'round';
      c.beginPath();
      // A lone estimate is not a contour. Avoid drawing vertical slides
      // between disjoint notes, and restart after each unpitched interval.
      let connected = false;
      for (let i = first; i <= last; i++) {
        if (!timeline.ready[i] || !Number.isFinite(timeline.pitches[i]) || !pitchOpacity(timeline.levels[i])) {
          connected = false;
          continue;
        }
        const x = ribbonX(i, currentTime, w),
          height = y(timeline.pitches[i] + shift);
        if (connected && Math.abs(timeline.pitches[i] - timeline.pitches[i - 1]) < 0.6) c.lineTo(x, height);
        else c.moveTo(x, height);
        connected = true;
      }
      c.stroke();
      c.restore();
    }
    if (!available) {
      c.fillStyle = text;
      c.font = font;
      c.fillText(timeline?.failed ? 'Pitch preview unavailable' : 'Preparing pitch preview…', 10, h - 16);
    }
    const now = (PAST_WINDOW_SECONDS / RIBBON_WINDOW) * w;
    c.strokeStyle = 'rgba(255,255,255,.65)';
    c.lineWidth = 1.5;
    c.beginPath();
    c.moveTo(now, 0);
    c.lineTo(now, h);
    c.stroke();
  } finally {
    c.restore();
  }
}
