// Dev-only integration check. The player is muted and receives test signals only.
import { useState } from 'react';
import { createRoot } from 'react-dom/client';
import Player from './src/features/stems/player/Player';
import { CHORD_ANALYZER_VERSION } from './src/features/stems/player/chordAnalyzer';
import { getCachedChordTimeline } from './src/features/stems/services/indexedDbClient';
import { encodeFloat32Wav } from './src/features/local/audio/wav';
import type { Lyrics } from './src/features/local/lyrics';
import type { MixerControl, MixerSnapshot } from './src/features/local/recording';
import type { RecordingEvent } from './src/features/stems/player/types';
import './src/styles/theme.css';
import './src/index.css';
if (!import.meta.env.DEV) throw new Error('Development fixture only');
// The live preview uses the browser clock. Checks control redraws so a second
// click can deliberately arrive before the frame from the first seek.
const params = new URLSearchParams(location.search);
const live = params.has('live');
const instrumentalPreview = live && params.has('instrumental');
const frames = new Map<number, FrameRequestCallback>();
if (!live) {
  let frameId = 0;
  window.requestAnimationFrame = callback => { frames.set(++frameId, callback); return frameId; };
  window.cancelAnimationFrame = id => { frames.delete(id); };
}
const settle = () => new Promise(resolve => setTimeout(resolve, 40));
async function paint() {
  const pending = [...frames.values()]; frames.clear();
  pending.forEach(callback => callback(performance.now()));
  await settle();
}
// Checks use a sustained Am calibration signal and one vocal pitch. The live
// instrumental preview separates test signals with gaps and has no vocal stem.
function testSignal(input: boolean) {
  const sampleRate = 44100, samples = new Float32Array(sampleRate * 60);
  for (let i = 0; i < samples.length; i++) {
    const seconds = i / sampleRate;
    if (instrumentalPreview && seconds % 8 >= 6) continue;
    const a = seconds * 2 * Math.PI * (instrumentalPreview && seconds % 16 >= 8 ? 1.5 : 1);
    samples[i] = .08 * (Math.sin(220 * a) + (input || instrumentalPreview ? Math.sin(261.63 * a) + Math.sin(329.63 * a) : 0));
  }
  return new Blob([encodeFloat32Wav({ left: samples, right: samples, sampleRate })], { type: 'audio/wav' });
}
const names = ['input', instrumentalPreview ? 'other' : 'vocals'];
const md5 = instrumentalPreview ? 'ribbon-seek-instrumental' : 'ribbon-seek-tones';
const record = { md5, files: names.map(name => ({
  name: `${name}.mp3`, path: `${md5}/${name === 'input' ? 'input' : 'output'}/${name}.mp3`,
  blob: testSignal(name === 'input'),
})) };
const lrc = `[00:00]Lanterns flicker in the rain
[00:05]Traffic hums beneath the train
[00:10]I catch a glimpse of turning wheels
[00:14]A window frames a strip of sky
[00:18][Chorus]
[00:19]We meet beneath the corner light
[00:23]Watch the river catch the sun
[00:27]Take the long way back tonight
[00:32]
[00:35]Two shadows racing up the stairs
[00:41]Blue rooftops in the morning air
[00:46]Footsteps echo down the hall
[00:51]The city wakes beyond the wall
[00:56]`;
const settings: MixerSnapshot = { tempo: 1, pitch: 0, visualizer: live ? 'ink-tank' : 'time-ribbon', spotlight: null,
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
        check(controls!.playing?.() === playing, `${ending}: preserve playback state`);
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
function checkboxes(name: string, scope: ParentNode = document) {
  return [...scope.querySelectorAll<HTMLInputElement>('input[type="checkbox"]')].filter(input =>
    (input.getAttribute('aria-label') ?? input.labels?.[0]?.textContent?.trim()) === name);
}

function checkHarmonyControls(open: boolean) {
  const overlay = document.querySelector('.lyric-overlay.lyric-sheet');
  const toggles = checkboxes('Chords');
  if (toggles.length !== Number(!!overlay) ||
      (overlay && (!overlay.querySelector('.lyric-meta')?.contains(toggles[0]) || toggles[0].checked !== open))) {
    throw Error('Chords must appear exactly once in the lyrics overlay header and nowhere else');
  }
  const sheet = document.querySelector('.lyric-sheet[aria-label="Chord sheet"]');
  if (document.querySelector('[aria-label="Detected chord"], .lyric-meta strong')) {
    throw Error('The current chord must not be repeated in the overlay header');
  }
  if (sheet?.querySelector('.lyric-tools')) throw Error('Lyric editing must be hidden on the chord sheet');
  if (overlay && !open && (!overlay.querySelector('[title="Reset lyric timing"]') ||
      !overlay.querySelector('.lyric-tools')?.textContent.includes('Replace LRC'))) {
    throw Error('Plain lyrics must retain timing and LRC controls');
  }
  const scans = [...document.querySelectorAll('button')].filter(button =>
    /^(Analyze harmony|Re-run harmony scan|Cancel scan)$/.test(button.textContent.trim()));
  if (open !== !!sheet || scans.length !== Number(open)) {
    throw Error('Scan controls must appear only on the chord sheet');
  }
  if (sheet && (!sheet.contains(scans[0]) || scans[0].textContent.trim() !== 'Re-run harmony scan')) {
    throw Error('Missing rescan button inside the chord sheet');
  }
  if (/harmony|scan canceled|no clear chords/i.test(document.querySelector('.player-song-heading')?.textContent ?? '')) {
    throw Error('Harmony status must not appear in the Mixer heading');
  }
}

async function run(setMissing: (missing: boolean) => void) {
  const output = document.querySelector('output')!;
  output.textContent = 'Running…';
  const startCount = seeks.length;
  try {
    for (let tries = 0; !controls?.ready && tries < 250; tries++) await settle();
    if (!controls?.ready || !controls.playing) throw new Error('Player did not become ready');
    // Check the worker result directly so the idle Mixer needs no visible harmony UI.
    for (let tries = 0; ; tries++) {
      checkHarmonyControls(false);
      const cached = await getCachedChordTimeline(md5);
      if (cached?.analyzerVersion === CHORD_ANALYZER_VERSION && cached.timeline[0]?.chord === 'Am') break;
      if (tries >= 150) throw Error('Expected automatic harmony before opening Lyrics or Chords');
      await new Promise(resolve => setTimeout(resolve, 100));
    }
    const checkbox = (name: string, scope: ParentNode = document) => checkboxes(name, scope)[0];
    const toggle = async (name: string, checked: boolean, scope: ParentNode = document) => {
      const input = checkbox(name, scope);
      if (!input || input.disabled) throw Error(`Missing or disabled ${name} checkbox`);
      if (input.checked !== checked) input.click();
      await settle(); await paint();
      if (checkbox(name, scope)?.checked !== checked) throw Error(`${name} did not toggle`);
    };
    const pitch = 'canvas[aria-label="Vocals Pitch Ribbon"]';
    const track = '.player-track-row__canvas canvas';
    const scene = '.combined-visualizer canvas[role="button"]';
    await toggle('Lyrics', false);
    if (checkbox('Chords')) throw Error('Chords should be hidden without lyrics');
    const check = (actual: number, expected: number, label: string) => {
      if (Math.abs(actual - expected) > .001) throw new Error(`${label}: expected ${expected}, got ${actual}`);
    };
    const click = async (fraction: number, expected: number, selector = track) => {
      const canvas = document.querySelector<HTMLCanvasElement>(selector);
      if (!canvas) throw Error(`Missing canvas ${selector}`);
      const before = seeks.length;
      const rect = canvas.getBoundingClientRect();
      const clientX = rect.left + (canvas.clientLeft + fraction * canvas.clientWidth) * rect.width / canvas.offsetWidth;
      canvas.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true, clientX, clientY: rect.top + 30 }));
      await settle();
      check(seeks.length, before + 1, 'Each ribbon click records one seek');
      check(seeks.at(-1)!.trackTimeSeconds, expected, 'Recorded seek');
      if (!controls!.playing?.()) check(controls!.position(), expected, 'Playback position');
    };
    for (const visualizer of ['time-ribbon', 'super-time-ribbon', 'pitch-ribbon'] as const) {
      controls.apply({ ...settings, visualizer }); await settle();
      document.querySelector(track)?.scrollIntoView({ block: 'nearest' });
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
    await toggle('Lyrics', true);
    checkHarmonyControls(false);
    if (controls.snapshot().visualizer !== 'pitch-ribbon' || !document.querySelector(track) ||
        !document.querySelector(pitch)) throw Error('Lyrics replaced the signal view');
    await toggle('Lyrics', false);
    controls.apply({ ...settings, visualizer: 'ink-tank',
      stems: settings.stems.map(stem => ({ ...stem, mute: true })) });
    await settle();
    await controls.seek(10); await settle(); await paint();
    const original = document.querySelector(scene);
    const compactHeight = original?.getBoundingClientRect().height;
    await toggle('Lyrics', true);
    checkHarmonyControls(false);
    if (!original || document.querySelector(scene) !== original || controls.snapshot().visualizer !== 'ink-tank') {
      throw Error('Lyrics replaced Ink Tank');
    }
    const overlay = document.querySelector('.lyric-overlay');
    if (!overlay?.querySelector(pitch) || overlay.querySelectorAll('canvas').length !== 1) {
      throw Error('Lyrics must include just the vocal Pitch Ribbon');
    }
    const checkCompactScene = () => {
      const canvas = original.getBoundingClientRect();
      const sheet = overlay.getBoundingClientRect();
      if (canvas.height !== compactHeight || sheet.top < canvas.top || sheet.bottom > canvas.bottom) {
        throw Error('Lyrics must fit inside the compact scene without resizing it');
      }
    };
    checkCompactScene();
    overlay.querySelector(pitch)!.scrollIntoView({ block: 'nearest' }); await settle(); await paint();
    await click(.5, 15, pitch);
    await click(.5, 15, pitch);
    await paint(); await paint();
    await click(.5, 20, pitch);
    await paint(); await paint();
    const line = document.querySelector<HTMLButtonElement>('.lyric[aria-current="true"]');
    if (!line?.textContent?.replace(/\s+/g, '').includes('cornerlight') || overlay.textContent?.includes('[Chorus]')) {
      throw Error('Timed lyrics must follow seeks and omit section headings');
    }
    line.click(); await settle();
    check(controls.position(), 19.2, 'Lyric seek with crop and timing correction');
    await toggle('Chords', true);
    const annotation = '.lyric[aria-current="true"] .lyric-chord';
    for (let i = 0; i < 250 && !document.querySelector(annotation); i++) await settle();
    if (document.querySelector(annotation)?.textContent?.trim() !== 'Am') throw Error('Missing analyzed chord over active lyric');
    checkCompactScene();
    checkHarmonyControls(true);
    const enterWatch = async () => {
      const watch = [...document.querySelectorAll<HTMLButtonElement>('.scene-nav button')].find(b => b.textContent === 'Watch');
      if (!watch) throw Error('Missing Watch button on Ink Tank');
      watch.click(); await settle(); await paint();
      const panel = document.querySelector('.watch-controls');
      if (!panel) throw Error('Missing Watch controls');
      return panel;
    };
    const returnToMixer = async (panel: Element) => {
      const mixer = [...panel.querySelectorAll('button')].find(b => b.textContent === 'Mixer');
      if (!mixer) throw Error('Missing Mixer button');
      mixer.click(); await settle(); await paint();
    };
    const panel = await enterWatch();
    checkHarmonyControls(true);
    if (!checkbox('Lyrics', panel)?.checked) throw Error('Watch did not preserve Lyrics');
    await toggle('Chords', false);
    checkHarmonyControls(false);
    if (document.querySelector('.lyric-chord')) throw Error('Chords still visible');
    await toggle('Lyrics', false, panel);
    if (document.querySelector('.lyric-overlay') || checkbox('Chords') || document.querySelector(scene) !== original) {
      throw Error('Watch did not return to Ink Tank');
    }
    await returnToMixer(panel);
    check(controls.position(), 19.2, 'Toggling lyrics, chords and Watch must preserve position');
    setMissing(true); await settle();
    const watchPanel = await enterWatch();
    await toggle('Lyrics', true, watchPanel);
    checkHarmonyControls(false);
    const timeline = '[aria-label="Chord timeline"]';
    const active = document.querySelector<HTMLButtonElement>(`${timeline} button[aria-current="true"]`);
    if (checkbox('Chords') || !active?.textContent?.includes('Am')) {
      throw Error('Missing lyrics should show the active chord timeline automatically');
    }
    const before = seeks.length;
    active.click(); await settle(); await paint();
    check(seeks.length, before + 1, 'A chord click records one seek');
    check(controls.position(), 0, 'Chord seek uses source time without lyric or crop offsets');
    await returnToMixer(watchPanel);
    checkHarmonyControls(false);
    if (!document.querySelector(timeline) || checkbox('Chords') || document.querySelector(scene) !== original) {
      throw Error('Mixer did not keep the chord timeline on Ink Tank');
    }
    await toggle('Lyrics', false);
    if (document.querySelector(timeline)) throw Error('Chord timeline remained after hiding Lyrics');
    controls.apply(settings); await settle(); await paint();
    const ribbonCount = seeks.length - startCount;
    await checkSlider();
    output.textContent = `PASS · ${ribbonCount} seeks across ribbons, lyrics and the chord timeline. Automatic harmony, Ink Tank, Watch and slider checks passed.`;
  } catch (error) { output.textContent = `FAIL: ${String(error)}`; }
  finally { setMissing(false); }
}
export function Fixture() {
  const [expanded, setExpanded] = useState(false);
  const [missing, setMissing] = useState(instrumentalPreview);
  const [lyrics, setLyrics] = useState<Lyrics>({ source: 'local', offsetMs: 300, lrc });
  return <main style={{ padding: 'clamp(10px, 3vw, 24px)' }}>
    {!live && <>
      <h1>Ribbon seek regression</h1><button onClick={() => void run(setMissing)}>Run checks</button>
      <output style={{ display: 'block' }}>Ready to check</output>
      <a href="?live">Live lyrics preview</a> · <a href="?live&instrumental">Instrumental preview</a>
    </>}
    <Player record={record} title="Corner Light" initialSettings={settings} masterVolume={0} mediaPlayback={false} isRecording={!live}
      lyrics={missing ? null : lyrics} onSaveLyrics={async value => {
        setLyrics(value);
        setMissing(false);
      }}
      trackMetadata={{crop:'0.1-0'}} combinedVisualizerExpanded={expanded} onCombinedVisualizerExpandedChange={setExpanded}
      onControls={onControls} onRecordingEvent={onEvent} />
  </main>;
}
createRoot(document.getElementById('root')!).render(<Fixture />);
