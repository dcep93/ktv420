import { test } from 'node:test';
import assert from 'node:assert/strict';
import { canvasResolution } from '../stems/player/visuals/canvas';
import { analysisBytes, frequencyBin, signalRms, stereoPoint } from '../stems/player/visuals/analysis';
import { weatherRole } from '../stems/player/visuals/stemWeather';
import { mixerVisualizer, retiredVisualizers, supportsVisualizer, visualizerGroups, visualizerOptions } from '../stems/player/visualizerOptions';
test('Retina canvases sharpen small panels and bound large panel memory', () => {
  assert.deepEqual(canvasResolution(900,102,2), {width:1800,height:204});
  assert.deepEqual(canvasResolution(900,102,3), {width:1800,height:204});
  const size=canvasResolution(4000,2000,2);
  assert.ok(size.width*size.height<1_505_000);
});
test('stereo geometry distinguishes centered, side-only and one-sided audio', () => {
  assert.deepEqual(stereoPoint(.5,.5), {side:0,mid:.5});
  assert.deepEqual(stereoPoint(.5,-.5), {side:.5,mid:0});
  assert.deepEqual(stereoPoint(.5,0), {side:.25,mid:.25});
  assert.equal(signalRms(new Float32Array([.5,-.5])),.5);
});
test('analysis buffers reuse storage per analyser and sample window', () => {
  const node={} as AnalyserNode, other={} as AnalyserNode;
  assert.equal(analysisBytes(node,1024),analysisBytes(node,1024));
  assert.notEqual(analysisBytes(node,1024),analysisBytes(node,2048));
  assert.notEqual(analysisBytes(node,1024),analysisBytes(other,1024));
  assert.equal(frequencyBin(1000,48000,2048),43);
  assert.equal(frequencyBin(50000,44100,2048),1023);
});
test('the picker has seven per-stem views and all seventeen scenes', () => {
  assert.deepEqual(visualizerGroups.map(group => [group.label, group.options.length]), [['Per stem', 7], ['Scenes', 17]]);
  assert.equal(new Set(visualizerOptions.map(option => option.value)).size, 24);
  assert.equal(visualizerOptions[0].value, 'time-ribbon');
  for (const { value } of visualizerOptions) assert.equal(mixerVisualizer(value), value);
});

test('retired visualizers stay replayable and saved preferences map to visible options', () => {
  const active = new Set(visualizerOptions.map(option => option.value));
  for (const value of retiredVisualizers) {
    assert.ok(supportsVisualizer(value));
    assert.ok(!active.has(value));
    assert.ok(active.has(mixerVisualizer(value)));
  }
  assert.equal(mixerVisualizer('nebula-trails'), 'waveform-waterline');
  assert.equal(mixerVisualizer('super-time-ribbon'), 'time-ribbon');
  assert.equal(supportsVisualizer('toString'), false);
});

test('weather classifies original separately', () => {
  assert.equal(weatherRole('drums.mp3',false),'drums');
  assert.equal(weatherRole('vocals.wav',false),'vocals');
  assert.equal(weatherRole('input.mp3',true),'original');
});

test('related views stay adjacent in the picker and arrow order',()=>{
  const names = visualizerOptions.map(option=>option.value);
  for(const [first,second] of [['aquarium','scuba'],['stem-garden','hippie-mirage'],['rock-show','disco-ball'],['spectrum-safari','laser-ladders']] as const){
    const index=names.indexOf(first);
    assert.ok(index>=0);
    assert.equal(names[index+1],second);
  }
});
