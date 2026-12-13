import type { VisualizerInputs } from '../visualizers';
import { PAST_WINDOW_SECONDS } from '../types';
import { beginVisualizer } from './canvas';
import { DRUM_CONTEXT } from './pitchDrums';
import { PITCH_STEP, type PitchTimeline } from './pitchTimeline';
import { rememberRibbonFrame, ribbonRange, ribbonX, RIBBON_WINDOW } from './ribbonTimeline';
export type PitchRange = { low: number; high: number };

export function pitchHeight(hz: number, range: PitchRange = { low: Math.log2(55), high: Math.log2(3520) }) {
  return Math.max(0, Math.min(1, (Math.log2(hz) - range.low) / (range.high - range.low)));
}
export function pitchOpacity(rms: number) {
  if (!Number.isFinite(rms) || rms <= 0.0015) return 0;
  const gate = Math.min(1, (rms - 0.0015) / 0.0045);
  return 0.8 * gate * gate * (3 - 2 * gate) + 0.2 * Math.max(0, Math.min(1, Math.log2(rms / 0.006) / 5));
}

// Fixed musical registers, even when the first chunk is a rest or a seek
// loads the chorus first. Leave the margins for notes outside the usual range.
const register = (low: number, octaves: number) => ({ low: Math.log2(low), high: Math.log2(low) + octaves });
const ranges = { bass: register(27.5, 3), vocals: register(82.41, 3.5), other: register(55, 5) };
export function pitchRange(timeline: PitchTimeline): PitchRange {
  return timeline.role === 'bass' ? ranges.bass : timeline.role === 'vocals' ? ranges.vocals : ranges.other;
}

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
  const [kick, snare, top, tail] = timeline.drums!;
  const size = Math.min(h * 0.14, Math.max(3, step * 2.65));
  const high = h * 0.23,
    middle = h * 0.5,
    low = h * 0.76;
  c.fillStyle = 'rgba(255,255,255,.08)';
  for (const row of [low, high]) c.fillRect(0, row, (step * RIBBON_WINDOW) / PITCH_STEP, 1);
  for (let i = first; i <= last; i++) {
    if (!timeline.ready[i]) continue;
    const at = x(i);
    if (kick[i] > 0.045 * maximum) {
      const strength = Math.min(1, Math.sqrt(kick[i] / maximum));
      const r = size * (0.49 + 0.51 * strength);
      c.fillStyle = '#65e5f1';
      c.globalAlpha = 0.46 + 0.54 * strength;
      c.beginPath();
      c.arc(at, low, r, 0, 2 * Math.PI);
      c.fill();
    }
    if (snare[i] > 0.061 * maximum) {
      c.globalAlpha = Math.min(0.93, 0.4 + (snare[i] * 1.55) / maximum);
      c.fillStyle = '#ff9d94';
      c.fillRect(at - size * 0.35, middle - size * 0.72, size * 0.7, size * 1.44);
    }
    if (top[i] > 0.013 * maximum) {
      const strength = Math.min(1, Math.sqrt((5 * top[i]) / maximum));
      if (!tail[i]) {
        c.globalAlpha = 0.19 + 0.42 * strength;
        c.fillStyle = '#ffdb83';
        c.fillRect(at - 1, high - size * 0.46, 2, size * 0.92);
        continue;
      }
      const end = at + tail[i] * step;
      const trail = c.createLinearGradient(at, 0, end, 0);
      trail.addColorStop(0, '#ffbc57bb');
      trail.addColorStop(1, '#ffc55200');
      c.globalAlpha = 0.65 + 0.35 * strength;
      c.fillStyle = trail;
      c.beginPath();
      c.moveTo(at, high - size * 0.64);
      c.lineTo(end, high);
      c.lineTo(at, high + size * 0.64);
      c.fill();
      c.fillStyle = '#ffe69b';
      c.beginPath();
      for (let j = 0; j < 8; j++) {
        const a = (j * Math.PI) / 4,
          r = (j % 2 ? 0.49 : 1.86) * size * (0.7 + 0.3 * strength);
        c.lineTo(at + Math.cos(a) * r, high + Math.sin(a) * r);
      }
      c.fill();
    }
  }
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
  c.lineCap = 'round';
  // Keep quieter chord tones behind the most prominent line.
  for (const line of voices.slice().reverse()) {
    const lead = line === timeline.pitches;
    c.strokeStyle = lead ? '#efcaff' : '#c0a6f7aa';
    c.lineWidth = lead ? 2.8 : 1.8;
    c.beginPath();
    for (let i = first + 1; i <= last; i++) {
      if (!timeline.ready[i] || !timeline.ready[i - 1] || timeline.levels[i] < 0.003) continue;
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
      // A two-sample fragment is barely a pixel at mixer size.
      if (!voices.some((row) => Math.abs(row[i - 2] - nearest) < 1.25 / 12 || Math.abs(row[i + 1] - pitch) < 1.25 / 12))
        continue;
      c.moveTo(x(i - 1), y(nearest));
      c.lineTo(x(i), y(pitch));
    }
    c.stroke();
  }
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
    const margin = h * 0.08,
      plotHeight = h * 0.745,
      shift = pitchSemitones / 12;
    const range = timeline ? pitchRange(timeline) : ranges.other;
    const y = (pitch: number) => {
      const distance = (range.high - pitch) / (range.high - range.low);
      // Extend smoothly into the spare margin for transposition and outliers.
      if (distance < 0) return margin * Math.exp((distance * plotHeight) / margin);
      if (distance > 1)
        return margin + plotHeight + margin * 0.5 * (1 - Math.exp(((1 - distance) * plotHeight * 2) / margin));
      return margin + distance * plotHeight;
    };
    if (timeline && !timeline.drums) {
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
      drawDrums(c, timeline, Math.max(0, first - DRUM_CONTEXT), last, xAt, h, step, Math.max(0.0015, amplitudeMaximum));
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
          gradient.addColorStop(Math.max(0, Math.min(1, xAt(i) / w)), `hsla(${timeline.hues[i]},80%,72%,${opacity})`);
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
        c.lineWidth = timeline.role === 'vocals' ? 3.4 : 2;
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
