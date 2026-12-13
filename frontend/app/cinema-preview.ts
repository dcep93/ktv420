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
resizeVisualizer(canvas);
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
