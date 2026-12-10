// Dev-only integration check: real Player, silent audio, manually delivered frames.
import { createRoot } from 'react-dom/client';
import Player from './src/features/stems/player/Player';
import { encodeFloat32Wav } from './src/features/local/audio/wav';
import type { MixerControl, MixerSnapshot } from './src/features/local/recording';
import type { RecordingEvent } from './src/features/stems/player/types';
import './src/styles/theme.css';
import './src/index.css';
if (!import.meta.env.DEV) throw new Error('Development fixture only');
const frames = new Map<number, FrameRequestCallback>();
let frameId = 0;
window.requestAnimationFrame = callback => { frames.set(++frameId, callback); return frameId; };
window.cancelAnimationFrame = id => { frames.delete(id); };
const settle = () => new Promise(resolve => setTimeout(resolve, 40));
async function paint() {
  const pending = [...frames.values()]; frames.clear();
  pending.forEach(callback => callback(performance.now()));
  await settle();
}
const samples = new Float32Array(44100 * 60);
const blob = new Blob([encodeFloat32Wav({ left: samples, right: samples, sampleRate: 44100 })], { type: 'audio/wav' });
const names = ['input', 'vocals'];
const record = { md5: 'ribbon-seek-check', files: names.map(name => ({ name: `${name}.mp3`, path: `ribbon-seek-check/${name === 'input' ? 'input' : 'output'}/${name}.mp3`, blob })) };
const settings: MixerSnapshot = { tempo: 1, pitch: 0, visualizer: 'time-ribbon', spotlight: null,
  stems: names.map(name => ({ name: `${name}.mp3`, input: name === 'input', volume: 1, mute: name === 'input', deafen: false, effect: 'wah', value: .5 })) };
let controls: MixerControl | null = null;
const seeks: RecordingEvent[] = [];
const onControls = (value: MixerControl | null) => { controls = value; };
const onEvent = (event: RecordingEvent) => { if (event.type === 'seek_commit') seeks.push(event); };
async function run() {
  const output = document.querySelector('output')!;
  output.textContent = 'Running…';
  try {
    for (let tries = 0; !controls?.ready && tries < 250; tries++) await settle();
    if (!controls?.ready) throw new Error('Player did not become ready');
    const check = (actual: number, expected: number, label: string) => {
      if (Math.abs(actual - expected) > .001) throw new Error(`${label}: expected ${expected}, got ${actual}`);
    };
    const click = async (fraction: number, expected: number) => {
      const canvas = document.querySelector('canvas')!;
      const rect = canvas.getBoundingClientRect();
      const clientX = rect.left + (canvas.clientLeft + fraction * canvas.clientWidth) * rect.width / canvas.offsetWidth;
      canvas.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true, clientX, clientY: rect.top + 30 }));
      await settle();
      check(seeks.at(-1)!.trackTimeSeconds, expected, 'Recorded seek');
      if (!controls!.playing()) check(controls!.position(), expected, 'Playback position');
    };
    for (const visualizer of ['time-ribbon', 'super-time-ribbon', 'pitch-ribbon'] as const) {
      controls.apply({ ...settings, visualizer }); await settle();
      await controls.seek(30); await settle(); await paint(); await paint();
      await click(.5, 35);
      await click(.5, 35); // React updated to 35, but the visible frame is still at 30.
      await paint();
      await click(.5, 40);
      await controls.seek(0); await settle(); await paint();
      await click(0, 0);
      await controls.seek(59); await settle(); await paint();
      await click(1, 60);
      await controls.seek(30); await settle(); await paint();
      // Let playback and React's state diverge from the still-visible frame.
      await controls.play(); await settle();
      await click(.5, 35);
      await click(.5, 35);
      controls.pause(); await settle();
    }
    output.textContent = `PASS: ${seeks.length} canvas seeks across all three ribbons; repeated clicks, repaint, playback and track boundaries.`;
  } catch (error) { output.textContent = `FAIL: ${String(error)}`; }
}
createRoot(document.getElementById('root')!).render(<main style={{ padding: 24 }}>
  <h1>Ribbon seek regression</h1><button onClick={() => void run()}>Run checks</button><output style={{ display: 'block' }}>Ready to check</output>
  <Player record={record} title="Silent seek fixture" initialSettings={settings} masterVolume={0} isRecording
    onControls={onControls} onRecordingEvent={onEvent} />
</main>);
