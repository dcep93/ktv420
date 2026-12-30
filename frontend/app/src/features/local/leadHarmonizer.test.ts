import 'fake-indexeddb/auto';
import { melodyForStem } from '../stems/player/effects/leadClient';
import { deleteTrack, transaction } from './library';
import assert from 'node:assert/strict';
import test from 'node:test';
import { harmonyAmplitude } from '../../../tests/harmonySignal';
import { effectIds } from '../stems/player/effects/catalog';
import { StereoEffects } from '../stems/player/effects/dsp';
import { Harmonizer } from '../stems/player/effects/harmonizer';
import { harmonyFrames } from '../stems/player/effects/harmonyTiming';
import { LeadAnalysis } from '../stems/player/effects/leadAnalysis';
import { LeadFilter, melodyStep } from '../stems/player/effects/leadFilter';

const control = (amount: number) => ({
  effect: effectIds.indexOf('lead-harmonizer'), amount, tempo: 1, bypass: 0, bpm: 120, beats: .5,
});

test('lead harmony suppresses a softer simultaneous note in both directions', () => {
  for (const rate of [44100, 48000]) {
    const x = Float32Array.from({length: rate}, (_,i) => {
      const t = 2*Math.PI*i/rate;
      return .12*Math.sin(440*t) + .03*Math.sin(261.626*t);
    });
    const map = new LeadAnalysis(rate).analyze([x, x.map(v => -v)],0,0,100);
    assert.ok(map.slice(4,-4).every(hz => Math.abs(hz-440) < 1));
    for (const amount of [0,1]) {
      const dsp = new StereoEffects(rate), c = control(amount);
      dsp.setMelody(map);
      const audio = new Float32Array(x.length);
      for (let i=0; i<x.length; i++) {
        dsp.tick(x[i],0,c,i/rate);
        assert.equal(dsp.right,0);
        audio[i] = dsp.left;
      }
      const ratio = 2 ** ((amount ? 3 : -9)/12);
      const lead = harmonyAmplitude(audio,440*ratio,rate,rate/2);
      const backing = harmonyAmplitude(audio,261.626*ratio,rate,rate/2);
      assert.ok(lead > .085 && backing < .003, JSON.stringify({rate, amount, lead, backing}));
    }
  }
});

test('a dominant overtone stays part of the sung vowel, including across analysis chunks', () => {
  for (const rate of [44100,48000,96000]) {
    const x = Float32Array.from({length: rate}, (_,i) => {
      const p = 2*Math.PI*196*i/rate;
      return .01*Math.sin(p)+.04*Math.sin(2*p)+.12*Math.sin(3*p)+.04*Math.sin(4*p)+.035*Math.sin(5*p);
    });
    const map = new LeadAnalysis(rate).analyze([x],0,0,100);
    const scan = new LeadAnalysis(rate), start = Math.floor(.45*rate);
    const first = scan.analyze([x.slice(0,Math.ceil(.55*rate))],0,0,50);
    const last = scan.analyze([x.slice(start)],start,50,50);
    assert.deepEqual([...first,...last], [...map]);
    assert.ok(map.slice(4,-4).every(hz => Math.abs(hz-196)<1));
    const layer = new Harmonizer(rate, map);
    const output = x.map((v,i) => { layer.tick(v,v,1,0,false,i/rate); return layer.left; });
    assert.ok(harmonyAmplitude(output,588*2**(4/12),rate,rate/2) > .065);
  }
});

test('no additional lookahead, transparent dry path, and no stale harmony on reset', () => {
  for (const rate of [22050,44100,48000,96000]) {
    const map = new Float32Array(100).fill(220);
    const ahead = harmonyFrames(rate);
    assert.equal(new Harmonizer(rate,map).latency,ahead);
    for (const amount of [0,1]) {
      const dsp = new StereoEffects(rate), c = control(amount);
      dsp.tick(.1,-.2,c,0);
      assert.equal(dsp.left,.1);
      dsp.setMelody(map);
      const at = Math.round(rate*.25);
      let peak = 0, frame = -1;
      for (let i=0; i<rate/2; i++) {
        const v = i === at-ahead ? .3 : 0;
        dsp.tick(0,0,c,i/rate,v,0);
        if (Math.abs(dsp.left)>peak) { peak=Math.abs(dsp.left); frame=i; }
      }
      assert.ok(peak>.005 && Math.abs(frame-at)<=2, JSON.stringify({rate,peak,frame,at}));
      dsp.resetHarmony();
      const neutral = control(.5);
      for (let i=0; i<2*ahead; i++) {
        dsp.tick(.1,-.1,neutral,i/rate);
        assert.equal(dsp.left,.1);
        assert.equal(dsp.right,-.1);
      }
      dsp.resetHarmony();
      for (let i=0; i<2*ahead; i++) {
        dsp.tick(0,0,c,i/rate);
        assert.equal(dsp.left,0);
      }
    }
  }
});

test('pitch map follows the stronger voice as it changes, respects rests, source time and pitch shift', () => {
  const rate = 48000;
  const x = Float32Array.from({length:rate*3}, (_,i) => {
    const t = 2*Math.PI*i/rate;
    if (i>=2*rate) return 0;
    return (i<rate ? .12 : .03)*Math.sin(220*t)+(i<rate ? .03 : .12)*Math.sin(330*t);
  });
  const map = new LeadAnalysis(rate).analyze([x],0,0,Math.ceil(3/melodyStep));
  assert.ok(map.slice(5,95).every(hz=>Math.abs(hz-220)<1));
  assert.ok(map.slice(105,195).every(hz=>Math.abs(hz-330)<1));
  assert.ok(map.slice(205).every(hz=>hz===0));
  const layer = new LeadFilter(rate,map);
  layer.tick(0,0,1.25,2);
  assert.ok(Math.abs(layer.hz-660)<1);
  layer.tick(0,0,.25,.5);
  assert.ok(Math.abs(layer.hz-110)<1);
});

test('cached pitch maps belong to one recording and are removed with it', async () => {
  const id = crypto.randomUUID(), blob = new Blob(['synthetic stem']);
  const key = ['lead-v1', id, await crypto.subtle.digest('SHA-256', await blob.arrayBuffer())];
  const map = new Float32Array(100).fill(440);
  await transaction(['settings'],'readwrite',tx => {tx.objectStore('settings').put(map,key);});
  const load = () => melodyForStem(id,blob,{duration:1} as AudioBuffer,new AbortController().signal);
  assert.deepEqual(await load(),map);
  await deleteTrack(id);
  const cached = await transaction(['settings'],'readonly',(tx,done) => {
    const request = tx.objectStore('settings').get(key);
    request.onsuccess = () => done(request.result);
  });
  assert.equal(cached,undefined);
  await assert.rejects(melodyForStem(id,blob,{duration:1} as AudioBuffer,AbortSignal.abort()), {name:'AbortError'});
});
