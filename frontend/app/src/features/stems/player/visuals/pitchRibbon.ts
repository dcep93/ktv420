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
  const tones: number[] = [];
  for (const line of [timeline.pitches, ...(timeline.harmony ?? [])]) {
    for (let i = 0; i < line.length; i++)
      if (Number.isFinite(line[i]) && timeline.ready[i] && timeline.levels[i] >= 0.004) tones.push(line[i]);
  }
  tones.sort((a, b) => a - b);
  const low = tones[Math.floor(tones.length * 0.05)] ?? Math.log2(110);
  const high = tones[Math.floor(tones.length * 0.95)] ?? Math.log2(440);
  const center = Math.round((low + high) * 2) / 4,
    radius = Math.max(1, (high - low) / 2 + 0.35);
  const range = { low: center - radius, high: center + radius };
  ranges.set(timeline, { revision: timeline.revision, range });
  return range;
}

// Percussion shares the same time axis. Each band has its own baseline,
// so a cymbal tail stays visible over a repeating kick.
function drawDrums(
  c: CanvasRenderingContext2D,
  timeline: PitchTimeline,
  first: number,
  last: number,
  x: (i: number) => number,
  h: number,
  step: number,
  maximum: number,
) {
  const colors = ['#79dce7', '#ffa096', '#ffe299'];
  timeline.drums!.forEach((band, n) => {
    const base = h * (0.96 - 0.32 * n);
    c.fillStyle = colors[n];
    for (let i = first; i <= last; i++) {
      if (!timeline.ready[i]) continue;
      const level = band[i] / maximum;
      if (level < 0.005) continue;
      const height = h * 0.29 * Math.min(1, Math.sqrt(level * (1 + n)));
      c.globalAlpha = Math.min(1, 0.19 + Math.sqrt(level) * 1.55);
      c.fillRect(x(i) - step / 2, base - height, step + 0.25, height);
    }
  });
  c.globalAlpha = 1;
}

// Connect simultaneous notes by pitch, even when their relative loudness
// changes. Only link nearby points, so a chord change leaves no steep slashes.
function drawHarmony(
  c: CanvasRenderingContext2D,
  timeline: PitchTimeline,
  first: number,
  last: number,
  x: (i: number) => number,
  y: (pitch: number) => number,
) {
  const voices = [timeline.pitches, ...timeline.harmony!];
  c.strokeStyle = '#e7b9ff';
  c.lineWidth = 1.9;
  c.lineCap = 'round';
  c.beginPath();
  for (let i = first + 1; i <= last; i++) {
    if (!timeline.ready[i] || !timeline.ready[i - 1] || timeline.levels[i] < 0.003) continue;
    for (const line of voices) {
      const pitch = line[i];
      if (!Number.isFinite(pitch)) continue;
      let nearest = NaN,
        delta = 1.25 / 12;
      for (const prev of voices) {
        const d = Math.abs(pitch - prev[i - 1]);
        if (d < delta) {
          nearest = prev[i - 1];
          delta = d;
        }
      }
      if (!Number.isFinite(nearest)) continue;
      c.moveTo(x(i - 1), y(nearest));
      c.lineTo(x(i), y(pitch));
    }
  }
  c.stroke();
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
    const sourceRange =
      timeline && !timeline.drums ? pitchRange(timeline) : { low: Math.log2(110), high: Math.log2(440) };
    // Keep the source reference while allowing the transposed contour to fit.
    const range = { low: sourceRange.low + Math.min(0, shift), high: sourceRange.high + Math.max(0, shift) };
    const y = (pitch: number) => margin + ((range.high - pitch) / (range.high - range.low)) * plotHeight;
    if (!timeline?.drums) {
      const c0 = Math.log2(440) - 4 - 9 / 12;
      c.lineWidth = 1;
      c.strokeStyle = 'rgba(255,255,255,.09)';
      c.beginPath();
      for (let octave = Math.ceil(range.low - c0); octave + c0 < range.high; octave++) {
        const row = y(c0 + octave);
        c.moveTo(0, row);
        c.lineTo(w, row);
      }
      c.stroke();
    }
    const xAt = (index: number) => ribbonX(index, currentTime, w, PITCH_STEP);
    const visible = ribbonRange(currentTime, PITCH_STEP);
    const first = Math.max(0, visible.first),
      last = Math.min((timeline?.pitches.length ?? 0) - 1, visible.last);
    let available = false;
    const step = (w * PITCH_STEP) / RIBBON_WINDOW;
    if (timeline?.drums && last >= first) {
      available = timeline.ready.subarray(first, last + 1).some(Boolean);
      drawDrums(c, timeline, first, last, xAt, h, step, Math.max(0.0015, amplitudeMaximum));
    } else if (timeline && last >= first) {
      // A separate level strip keeps unpitched attacks visible without
      // implying a melody. It uses the same time axis as the notes.
      c.fillStyle = 'rgba(255,187,149,.38)';
      const gradient = c.createLinearGradient(0, 0, w, 0);
      for (let i = first; i <= last; i++) {
        const opacity =
          timeline.ready[i] && Number.isFinite(timeline.pitches[i]) ? pitchOpacity(timeline.levels[i]) : 0;
        if (timeline.ready[i] && timeline.levels[i] > 0.0015) {
          const level = Math.sqrt(Math.min(1, timeline.levels[i] / Math.max(0.0015, amplitudeMaximum)));
          const rise = Math.min(36, h * 0.13) * level;
          c.fillRect(xAt(i) - step / 2, h - rise, step, rise);
        }
        if (opacity && !timeline.harmony)
          gradient.addColorStop(Math.max(0, Math.min(1, xAt(i) / w)), `hsla(${timeline.hues[i]},75%,65%,${opacity})`);
        available ||= !!timeline.ready[i];
      }
      c.save();
      c.beginPath();
      c.rect(0, 0, w, h - Math.min(36, h * 0.13));
      c.clip();
      if (timeline.harmony) {
        drawHarmony(c, timeline, first, last, xAt, (pitch) => y(pitch + shift));
      } else {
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
          const x = xAt(i),
            height = y(timeline.pitches[i] + shift);
          if (connected && Math.abs(timeline.pitches[i] - timeline.pitches[i - 1]) < 2.5 / 12) c.lineTo(x, height);
          else c.moveTo(x, height);
          connected = true;
        }
        c.stroke();
      }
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
