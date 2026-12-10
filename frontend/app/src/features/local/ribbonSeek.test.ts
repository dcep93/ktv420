import test from 'node:test';
import assert from 'node:assert/strict';
import { drawTimeRibbon, resetTimeRibbon } from '../stems/player/visuals/timeRibbon';
import { drawPitchRibbon } from '../stems/player/visuals/pitchRibbon';
import { ribbonSeekTime, ribbonX } from '../stems/player/visuals/ribbonTimeline';
import type { VisualizerInputs } from '../stems/player/visualizers';

function fixture() {
  const context = new Proxy({}, {
    get: (_target, key) => key === 'createLinearGradient' || key === 'createRadialGradient'
      ? () => ({ addColorStop() {} }) : () => {},
    set: () => true,
  });
  const canvas = {
    width: 1000, height: 200, clientWidth: 500, offsetWidth: 502, clientLeft: 1,
    getBoundingClientRect: () => ({ left: 100, width: 1004 }),
    getContext: () => context,
  } as unknown as HTMLCanvasElement;
  const analyser = {
    fftSize: 128, frequencyBinCount: 64,
    getByteFrequencyData(data: Uint8Array) { data.fill(0); },
    getByteTimeDomainData(data: Uint8Array) { data.fill(128); },
  } as unknown as AnalyserNode;
  const inputs: VisualizerInputs = {
    canvas, analyser, currentTime: 30, duration: 60, isPlaying: false,
    sampleRate: 44100, visualizerType: 'time-ribbon', amplitudeEnvelope: new Array(1200).fill(.5),
  };
  const clientX = (fraction: number) => 100 + 2 * (1 + fraction * 500);
  return { canvas, inputs, clientX };
}

for (const mode of ['time-ribbon', 'super-time-ribbon', 'pitch-ribbon'] as const) {
  test(`${mode} seeks to the painted source sample, including CSS scaling and borders`, () => {
    const { canvas, inputs, clientX } = fixture();
    const draw = mode === 'pitch-ribbon' ? drawPitchRibbon : drawTimeRibbon;
    draw({ ...inputs, visualizerType: mode });
    for (const sourceTime of [25, 30, 35, 40, 45]) {
      const fraction = ribbonX(sourceTime / .05, 30, 1000) / 1000;
      assert.equal(ribbonSeekTime(canvas, clientX(fraction), 60), sourceTime);
    }
    // A seek resets animation state and updates React before the canvas repaints.
    // Another click on the unchanged picture must still select the same sample.
    resetTimeRibbon(canvas);
    assert.equal(ribbonSeekTime(canvas, clientX(.5), 60), 35);
    assert.equal(ribbonSeekTime(canvas, clientX(.5), 60), 35);
    draw({ ...inputs, visualizerType: mode, currentTime: 35, isPlaying: true });
    assert.equal(ribbonSeekTime(canvas, clientX(.5), 60), 40);
  });
}

test('ribbon clicks use each canvas frame independently and clamp to the playable track', () => {
  const a = fixture(), b = fixture();
  assert.equal(ribbonSeekTime(a.canvas, a.clientX(.5), 60), null);
  drawTimeRibbon({ ...a.inputs, currentTime: 0 });
  drawTimeRibbon({ ...b.inputs, currentTime: 59 });
  assert.equal(ribbonSeekTime(a.canvas, a.clientX(-1), 60), 0);
  assert.equal(ribbonSeekTime(a.canvas, a.clientX(.5), 60), 5);
  assert.equal(ribbonSeekTime(b.canvas, b.clientX(1), 60), 60);
  assert.equal(ribbonSeekTime(b.canvas, b.clientX(2), 60), 60);
  Object.assign(a.canvas, { clientWidth: 0 });
  assert.equal(ribbonSeekTime(a.canvas, a.clientX(.5), 60), null);
});
