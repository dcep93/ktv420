import { resizeVisualizer } from './src/features/stems/player/visuals/canvas';
import { drawCinema } from './src/features/stems/player/visuals/cinema/render';
import { drawCombinedVisualizer } from './src/features/stems/player/visuals/combinedVisualizers';
const canvas = document.querySelector<HTMLCanvasElement>('#scene')!;
const output = document.querySelector('output')!;
const voices = ['drums', 'vocals', 'bass', 'other'].map((name, i) => ({
  name,
  input: false,
  audible: true,
  analyser: {
    fftSize: 1024,
    frequencyBinCount: 512,
    context: { sampleRate: 48000 },
    getByteFrequencyData: (data: Uint8Array) => data.fill(156),
    getFloatTimeDomainData: (data: Float32Array) => data.fill(0.08 * (1 + Math.sin(performance.now() * 0.012 + i))),
  } as unknown as AnalyserNode,
}));
// Read the rendered WebGL scene, including its real stem envelopes. Use the
// same canvas in both layouts and hold scene time fixed across comparisons.
function checkNightCity() {
  const view = document.createElement('canvas');
  const ctx = view.getContext('2d', { willReadFrequently: true })!;
  view.height = 346;
  const draw = (drums: number, vocals: number) => {
    const stems = [drums, vocals].map((value, i) => ({
      ...voices[i],
      analyser: { fftSize: 2048, getFloatTimeDomainData: (a: Float32Array) => a.fill(value) } as unknown as AnalyserNode,
    }));
    drawCinema('night-city', view, [], 1.9, true);
    drawCinema('night-city', view, stems, 1.96, true);
    drawCinema('night-city', view, stems, 2, true);
  };
  const red = (x: number, y: number, w: number, h: number) => {
    const pixels = ctx.getImageData(x, y, w, h).data;
    let sum = 0;
    for (let i = 0; i < pixels.length; i += 4) sum += pixels[i];
    return sum / (w * h);
  };
  for (const width of [616, 1884]) {
    view.width = width;
    draw(0, 0);
    const moon = ctx.getImageData(Math.round(width * .164) - 14, 42, 28, 28).data;
    const xs = new Set<number>(), ys = new Set<number>();
    for (let i = 0; i < 28 * 28; i++) if (moon[i * 4] > 200) {
      xs.add(i % 28); ys.add(Math.floor(i / 28));
    }
    if (xs.size < 17 || Math.abs(xs.size - ys.size) > 1) throw Error('Night City moon distorted');
    const crown = () => red(width / 2 - 16, 106, 10, 30);
    const river = () => red(0, 235, width, 50);
    const dark = crown(), still = river();
    draw(0, .13);
    if (dark > 45 || crown() < dark + 65) throw Error('Chrysler vocal lighting lost contrast');
    draw(.13, 0);
    if (crown() > dark + 2 || river() < still + 7) throw Error('Night City drum reflections missing or spilling into the crown');
  }
  return 'Night City resize and lighting passed | ';
}
resizeVisualizer(canvas);
if (drawCinema('night-city', canvas, [], 0, false)) {
  try { output.textContent = checkNightCity(); }
  catch (error) { output.textContent = String(error); throw error; }
}
const next = () => new Promise<number>((resolve) => requestAnimationFrame(resolve));
for (const type of ['beach', 'aquarium','scuba', 'highway', 'gta-6', 'gta-party', 'stem-weather', 'night-city', 'kaleidoscope'] as const) {
  const start = await next();
  let gpu = false,
    end = start;
  for (let i = 0; i < 95; i++) {
    end = await next();
    gpu = drawCinema(type, canvas, voices, 20 + (end - start) / 1000, true);
    if (!gpu) drawCombinedVisualizer(type, canvas, voices, 20 + (end - start) / 1000, true);
  }
  const sky = document.querySelector<HTMLCanvasElement>('.scene-sky');
  output.textContent +=
    type +
    ' ' +
    (gpu ? 'GPU ' + sky?.width + '×' + sky?.height : 'Canvas') +
    ' ' +
    Math.round(95000 / (end - start)) +
    ' fps | ';
}
const sky = document.querySelector<HTMLCanvasElement>('.scene-sky');
const loss = sky?.getContext('webgl2')?.getExtension('WEBGL_lose_context');
if (loss) {
  loss.loseContext();
  await next();
  drawCombinedVisualizer('beach', canvas, voices, 15, true);
  output.textContent += document.querySelector('.scene-sky') ? 'loss failed' : 'lost → Canvas';
  loss.restoreContext();
  await next();
  await next();
  if (drawCinema('gta-party', canvas, voices, 22, true)) output.textContent += ' → restored';
}
