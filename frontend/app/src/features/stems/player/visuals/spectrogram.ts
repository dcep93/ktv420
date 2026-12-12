import { analysisBytes } from './analysis';
import { beginVisualizer } from './canvas';
const HISTORY_SECONDS = 12,
  COLUMNS = 720,
  ROWS = 256;
const stops = [
  [8, 7, 24],
  [29, 19, 78],
  [59, 50, 153],
  [0, 178, 195],
  [255, 85, 144],
  [255, 188, 65],
  [255, 255, 239],
];
const palette = Array.from({ length: 256 }, (_, n) => {
  const value = Math.min(stops.length - 1.001, Math.max(0, n / 255 - 0.09) * ((stops.length - 1) / 0.91));
  const i = Math.floor(value);
  return stops[i].map((a, k) => Math.round(a + (stops[i + 1][k] - a) * (value - i)));
});
type History = {
  canvas: HTMLCanvasElement;
  context: CanvasRenderingContext2D;
  column: ImageData;
  profile: Float32Array;
  bins: number[];
  cursor: number;
  lastTime: number;
  lastWall: number;
  playing: boolean;
};
const histories = new WeakMap<HTMLCanvasElement, History>();
export function resetSpectrogram(canvas: HTMLCanvasElement) {
  histories.delete(canvas);
}
export function drawSpectrogram(canvas: HTMLCanvasElement, analyser: AnalyserNode, time: number, playing: boolean) {
  const view = beginVisualizer(canvas);
  if (!view) return;
  const { context, width, height, background, text, font } = view;
  try {
    let history = histories.get(canvas);
    if (!history) {
      const strip = document.createElement('canvas');
      strip.width = COLUMNS;
      strip.height = ROWS;
      const ctx = strip.getContext('2d')!;
      const maximum = Math.min(20000, analyser.context.sampleRate / 2);
      history = {
        canvas: strip,
        context: ctx,
        column: ctx.createImageData(1, ROWS),
        profile: new Float32Array(ROWS),
        cursor: 0,
        lastTime: time,
        playing,
        lastWall: performance.now(),
        bins: Array.from({ length: ROWS + 1 }, (_, row) =>
          Math.min(
            analyser.frequencyBinCount - 1,
            (30 * (maximum / 30) ** (1 - row / ROWS) * analyser.fftSize) / analyser.context.sampleRate,
          ),
        ),
      };
      histories.set(canvas, history);
    }
    // Pausing may reconcile the local clock by a few milliseconds. Preserve the
    // painted history; explicit seeks reset it independently of transport rounding.
    if (history.playing && !playing) history.lastTime = time;
    history.playing = playing;
    const wall = performance.now(),
      delta = time - history.lastTime;
    // Source time normally advances at 0.5–1.5x. Discontinuous jumps clear history.
    if (delta < -0.15 || delta > Math.max(0.25, ((wall - history.lastWall) / 1000) * 1.75 + 0.1)) {
      history.context.clearRect(0, 0, COLUMNS, ROWS);
      history.profile.fill(0);
      history.cursor = 0;
      history.lastTime = time;
    }
    history.lastWall = wall;
    const columns = Math.min(COLUMNS, Math.floor((Math.max(0, time - history.lastTime) * COLUMNS) / HISTORY_SECONDS));
    if (playing && columns > 0) {
      const data = analysisBytes(analyser, analyser.frequencyBinCount);
      analyser.getByteFrequencyData(data);
      for (let y = 0; y < ROWS; y++) {
        const low = history.bins[y + 1],
          high = history.bins[y],
          center = (low + high) / 2;
        const bin = Math.floor(center),
          fraction = center - bin;
        let peak = data[bin] * (1 - fraction) + data[Math.ceil(center)] * fraction;
        for (let n = Math.ceil(low); n <= high; n++) peak = Math.max(peak, data[n]);
        const i = y * 4;
        history.column.data.set(palette[Math.round(peak)], i);
        history.column.data[i + 3] = 255;
        history.profile[y] = peak / 255;
      }
      for (let n = 0; n < columns; n++) {
        history.context.putImageData(history.column, history.cursor, 0);
        history.cursor = (history.cursor + 1) % COLUMNS;
      }
      history.lastTime += (columns * HISTORY_SECONDS) / COLUMNS;
    }
    context.fillStyle = background;
    context.fillRect(0, 0, width, height);
    const left = 0,
      plotWidth = Math.max(1, width * 0.9),
      cursor = history.cursor;
    context.imageSmoothingEnabled = true;
    if (cursor < COLUMNS)
      context.drawImage(
        history.canvas,
        cursor,
        0,
        COLUMNS - cursor,
        ROWS,
        left,
        0,
        (plotWidth * (COLUMNS - cursor)) / COLUMNS,
        height,
      );
    if (cursor)
      context.drawImage(
        history.canvas,
        0,
        0,
        cursor,
        ROWS,
        left + (plotWidth * (COLUMNS - cursor)) / COLUMNS,
        0,
        (plotWidth * cursor) / COLUMNS,
        height,
      );
    context.beginPath();
    for (let row = 0; row < ROWS; row++) {
      const value = history.profile[row];
      context.lineTo(plotWidth + (width - plotWidth) * value * 0.94, (height * row) / (ROWS - 1));
    }
    context.lineTo(plotWidth, height);
    context.lineTo(plotWidth, 0);
    const live = context.createLinearGradient(plotWidth, 0, width, 0);
    live.addColorStop(0, '#42369e');
    live.addColorStop(0.5, '#33dace');
    live.addColorStop(0.86, '#ff97b3');
    context.fillStyle = live;
    context.fill();
    context.strokeStyle = '#d9f9ff';
    context.lineWidth = 1;
    context.stroke();
    context.fillStyle = text;
    context.globalAlpha = 0.82;
    context.font = font;
    for (const hz of [100, 1000, 10000]) {
      const y = height * (1 - Math.log(hz / 30) / Math.log(Math.min(20000, analyser.context.sampleRate / 2) / 30));
      context.fillText(hz < 1000 ? '100 Hz' : hz / 1000 + ' kHz', 7, y + 4);
    }
  } finally {
    context.restore();
  }
}
