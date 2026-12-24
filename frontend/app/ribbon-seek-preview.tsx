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
const sliderProbe = {
  get controls() { return controls; },
  get seeks() { return seeks; },
  paint,
};
Object.assign(window, { sliderProbe });
async function checkSlider() {
  const slider = document.querySelector<HTMLInputElement>('[aria-label="Playback position"]')!;
  const setValue = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')!.set!;
  const pointer = (type: string, pointerId = 1) => slider.dispatchEvent(new PointerEvent(type, {
    bubbles: true, pointerId, isPrimary: true, button: 0,
  }));
  const input = async (value: number) => {
    setValue.call(slider, String(value));
    slider.dispatchEvent(new Event('input', { bubbles: true }));
    await settle();
  };
  const check = (condition: boolean, message: string) => { if (!condition) throw new Error(message); };
  const reset = async (playing = false) => {
    controls!.pause(); await settle();
    await controls!.seek(10); await settle();
    if (playing) { await controls!.play(); await settle(); }
    await paint();
  };
  // Synthetic events have no active browser pointer. Native capture/drag behavior
  // is checked separately with actual browser mouse input using sliderProbe.
  const capture = slider.setPointerCapture;
  slider.setPointerCapture = () => {};
  try {
    for (const playing of [false, true]) {
      for (const ending of ['pointerup', 'pointercancel', 'lostpointercapture', 'blur', 'window-blur']) {
        await reset(playing);
        const count = seeks.length;
        slider.focus(); pointer('pointerdown'); await input(39.3); await paint();
        check(Number(slider.value) === 39.3, 'Animation must preserve the drag preview');
        check(controls!.position() < 15, 'Dragging must defer the seek until completion');
        pointer('pointerup', 2);
        check(seeks.length === count, 'Another pointer must not finish the drag');
        if (ending === 'blur') slider.blur();
        else if (ending === 'window-blur') window.dispatchEvent(new Event('blur'));
        else pointer(ending);
        await settle(); await paint();
        check(Math.abs(controls!.position() - 39.3) < 1, `${ending}: preview and playback must agree`);
        check(controls!.playing() === playing, `${ending}: preserve playback state`);
        check(seeks.length === count + 1, `${ending}: record one seek`);
        pointer('pointerup'); pointer('lostpointercapture'); slider.blur();
        check(seeks.length === count + 1, `${ending}: completion must be idempotent`);
      }
    }
    await reset();
    for (const target of [0, 60, 20.1]) {
      await input(target); await paint();
      check(controls!.position() === target, 'Non-pointer input must seek immediately, including boundaries');
    }
    await controls!.seek(30); await settle(); await paint();
    const count = seeks.length;
    pointer('pointerdown'); pointer('pointerup'); await paint();
    check(controls!.position() === 30 && seeks.length === count, 'An unchanged drag must not replay an old input');
  } finally {
    slider.setPointerCapture = capture;
  }
}
async function run() {
  const output = document.querySelector('output')!;
  output.textContent = 'Running…';
  try {
    for (let tries = 0; !controls?.ready && tries < 250; tries++) await settle();
    if (!controls?.ready) throw new Error('Player did not become ready');
    const check = (actual: number, expected: number, label: string) => {
      if (Math.abs(actual - expected) > .001) throw new Error(`${label}: expected ${expected}, got ${actual}`);
    };
    const click = async (fraction: number, expected: number, which = 0) => {
      const canvas = document.querySelectorAll('canvas')[which];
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
    controls.apply({ ...settings, visualizer: 'karaoke',
      stems: settings.stems.map(stem => ({ ...stem, mute: true })) });
    await settle();
    await controls.seek(10); await settle(); await paint(); await paint();
    if (document.querySelectorAll('.vocal-guides canvas').length !== 2) throw Error('Missing vocal guides');
    await click(.5, 15, 0);
    await paint(); await paint();
    await click(.5, 20, 1);
    await paint(); await paint();
    const line = document.querySelector<HTMLButtonElement>('.lyric[aria-current]');
    if (line?.textContent !== 'Second cue') throw Error('Timed lyric did not advance');
    line.click(); await settle();
    check(controls.position(), 19.2, 'Lyric seek with crop and timing correction');
    controls.apply(settings); await settle(); await paint();
    const ribbonCount = seeks.length;
    await checkSlider();
    output.textContent = `PASS: ${ribbonCount} seeks across three ribbons and Karaoke; slider release, cancel, lost capture, focus loss, keyboard-style input and boundaries, paused and playing.`;
  } catch (error) { output.textContent = `FAIL: ${String(error)}`; }
}
createRoot(document.getElementById('root')!).render(<main style={{ padding: 24 }}>
  <h1>Ribbon seek regression</h1><button onClick={() => void run()}>Run checks</button><output style={{ display: 'block' }}>Ready to check</output>
  <Player record={record} title="Silent seek fixture" initialSettings={settings} masterVolume={0} isRecording
    lyrics={{source:'local', offsetMs:300, lrc:'[00:05]First cue\n[00:19]Second cue'}}
    trackMetadata={{crop:'0.1-0'}} combinedVisualizerExpanded={false} onCombinedVisualizerExpandedChange={() => {}}
    onControls={onControls} onRecordingEvent={onEvent} />
</main>);
