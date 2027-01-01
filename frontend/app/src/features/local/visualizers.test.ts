import { test } from 'node:test';
import assert from 'node:assert/strict';
import { drawVisualizer } from '../stems/player/visualizers';
import { applyVisualizerResize, canvasResolution, requestVisualizerResize } from '../stems/player/visuals/canvas';
import { analysisBytes, createStereoTap, createVisualBranch, frequencyBin, signalRms, stereoPoint } from '../stems/player/visuals/analysis';
import { weatherRole } from '../stems/player/visuals/stemWeather';
import { visualizerGroups, visualizerOptions } from '../stems/player/visualizerOptions';
test('Retina canvases sharpen small panels and bound large panel memory', () => {
  assert.deepEqual(canvasResolution(900,102,2), {width:1800,height:204});
  assert.deepEqual(canvasResolution(900,102,3), {width:1800,height:204});
  const size=canvasResolution(4000,2000,2);
  assert.ok(size.width*size.height<1_505_000);
});
test('a new canvas is sized before paint and later resizes wait for a replacement frame', t => {
  const globals = {
    window: { devicePixelRatio: 1 },
    getComputedStyle: () => ({ getPropertyValue: () => '', fontFamily: 'sans-serif' }),
  };
  for (const [key, value] of Object.entries(globals)) {
    const old = Object.getOwnPropertyDescriptor(globalThis, key);
    Object.defineProperty(globalThis, key, { configurable: true, value });
    t.after(() => {
      if (old) Object.defineProperty(globalThis, key, old);
      else Reflect.deleteProperty(globalThis, key);
    });
  }
  const node = { clientWidth: 650, clientHeight: 330, width: 300, height: 150 };
  const canvas = node as HTMLCanvasElement;
  requestVisualizerResize(canvas);
  assert.deepEqual([canvas.width, canvas.height], [650, 330]);
  node.clientHeight = 440;
  requestVisualizerResize(canvas);
  assert.equal(canvas.height, 330);
  applyVisualizerResize(canvas);
  assert.equal(canvas.height, 440);
});
test('stereo geometry distinguishes centered, side-only and one-sided audio', () => {
  assert.deepEqual(stereoPoint(.5,.5), {side:0,mid:.5});
  assert.deepEqual(stereoPoint(.5,-.5), {side:.5,mid:0});
  assert.deepEqual(stereoPoint(.5,0), {side:.25,mid:.25});
  assert.equal(signalRms(new Float32Array([.5,-.5])),.5);
});
test('Stereo Bloom and the player can unmount in either order without disconnecting each other', () => {
  for (const playerFirst of [true, false]) {
    const nodes: Set<unknown>[] = [];
    function createNode() {
      const outputs = new Set<unknown>();
      nodes.push(outputs);
      return {
        context, gain: { value: 1 }, delayTime: { value: 0 },
        connect(target: unknown) { outputs.add(target); return target; },
        disconnect(target?: unknown) {
          if (target === undefined) outputs.clear();
          else if (!outputs.delete(target)) throw new DOMException('Destination is not connected', 'InvalidAccessError');
        },
      };
    }
    const context = {
      createGain: createNode, createDelay: createNode, createAnalyser: createNode,
      createChannelSplitter: createNode, destination: {},
    };
    const branch = createVisualBranch(createNode() as unknown as GainNode, .006);
    const tap = createStereoTap(branch.analyser);
    const [first, second] = playerFirst ? [branch, tap] : [tap, branch];
    first.dispose();
    second.dispose();
    assert.ok(nodes.every(outputs => outputs.size === 0));
    first.dispose();
    second.dispose();
  }
});

test('analysis buffers reuse storage per analyser and sample window', () => {
  const node={} as AnalyserNode, other={} as AnalyserNode;
  assert.equal(analysisBytes(node,1024),analysisBytes(node,1024));
  assert.notEqual(analysisBytes(node,1024),analysisBytes(node,2048));
  assert.notEqual(analysisBytes(node,1024),analysisBytes(other,1024));
  assert.equal(frequencyBin(1000,48000,2048),43);
  assert.equal(frequencyBin(50000,44100,2048),1023);
});
test('the picker groups all 40 visuals into Signal and Scenes', () => {
  assert.deepEqual(visualizerGroups.map(group => [group.label, group.options.length]), [['Signal', 24], ['Scenes', 16]]);
  assert.equal(visualizerOptions[0].value, 'time-ribbon');
  assert.equal(visualizerGroups[0].options.at(-1)?.value, 'transient-trails');
  assert.equal(visualizerOptions.length,40);
  assert.equal(new Set(visualizerOptions.map(v=>v.value)).size,visualizerOptions.length);
});

test('weather classifies the original track separately', () => {
  assert.equal(weatherRole('drums.mp3',false),'drums');
  assert.equal(weatherRole('vocals.wav',false),'vocals');
  assert.equal(weatherRole('input.mp3',true),'original');
});

test('related visualizers stay adjacent in the picker and arrow order', () => {
  const names = visualizerOptions.map(option => option.value);
  for (const group of [
    ['time-ribbon', 'super-time-ribbon', 'pitch-ribbon'],
    ['waveform-waterline', 'nebula-trails', 'stereo-bloom', 'ripple-weave', 'opal-current'],
    ['opal-current', 'solstice-waves', 'cascade-horizon', 'spectrum-safari'],
    ['spectrum-safari', 'laser-ladders', 'mirror-peaks', 'hollow-echoes', 'pulse-grid', 'spectrogram'],
    ['spectrogram', 'contour-drift', 'aurora-radar'],
    ['aurora-radar', 'luminous-orbit', 'prism-bloom', 'echo-lantern', 'ember-mandala', 'prismatic-turbine', 'transient-trails', 'highway'],
    ['beach', 'aquarium', 'scuba', 'ink-tank', 'stem-garden'],
    ['rock-show', 'disco-ball'],
  ] as const) {
    const index = names.indexOf(group[0]);
    assert.deepEqual(names.slice(index, index + group.length), group);
  }
});

test('Laser Ladders clears even lingering low bins immediately on mute', () => {
  const fills: number[][] = [];
  const context = {
    save() {}, restore() {}, setTransform() {}, clearRect() {},
    createLinearGradient: () => ({ addColorStop() {} }),
    fillRect(...rect: number[]) { if (rect[3] > 0) fills.push(rect); },
  };
  const canvas = { width: 640, height: 100, getContext: () => context } as unknown as HTMLCanvasElement;
  const analyser = {
    frequencyBinCount: 1024,
    getByteFrequencyData(data: Uint8Array) { data[0] = 255; data[150] = 128; },
  } as unknown as AnalyserNode;
  for (const muted of [false, true, true, false]) {
    fills.length = 0;
    drawVisualizer({ analyser, canvas, visualizerType: 'laser-ladders', muted,
      currentTime: 1, duration: 10, sampleRate: 48000, isPlaying: true });
    assert.deepEqual(fills[0], [0, 0, 640, 100]);
    if (muted) assert.equal(fills.length, 1);
    else assert.ok(fills.slice(1).some(([x]) => x === 0));
  }
});
