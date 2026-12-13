import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createMusicalMotion, updateMusicalMotion, musicalRoles, musicalPulse, musicalHistory } from '../stems/player/visuals/musicalMotion';
import type { StemVoice } from '../stems/player/visuals/stemScene';
function source(name: string) {
  const control = { rms: 0, high: false };
  const voice: StemVoice = { name, input: name === 'original', audible: true, analyser: {
    fftSize: 2048, frequencyBinCount: 1024, context: { sampleRate: 48000 },
    getFloatTimeDomainData(data: Float32Array) { data.fill(control.rms); },
    getByteFrequencyData(data: Uint8Array) { data.fill(0); for(let i=0;i<data.length;i++)if(control.high ? i>120 : i<100)data[i]=180; },
  } as AnalyserNode };
  return { control, voice };
}
test('musical gestures isolate stems, remain absolute when soloed, and preserve quiet detail', () => {
  for (const role of musicalRoles) {
    const src = source(role), values: number[] = [];
    for (const rms of [0,.002,.02,.08,.2]) {
      src.control.rms = rms; const s = createMusicalMotion(); updateMusicalMotion(s,[src.voice],0,true);
      values.push(s.levels[role]);
      for(const other of musicalRoles)if(other!==role)assert.equal(s.levels[other],0);
      const mix = musicalRoles.filter(r=>r!==role).map(r=>{const v=source(r);v.control.rms=.2;return v.voice;});
      const full = createMusicalMotion();updateMusicalMotion(full,[src.voice,...mix],0,true);
      assert.equal(full.levels[role],s.levels[role]);
    }
    assert.equal(values[0],0);assert.ok(values[1]<.01);
    for(let i=1;i<values.length;i++)assert.ok(values[i]>values[i-1]);
  }
});
test('sustained notes do not retrigger percussion; sparse and fast attacks stay distinct', () => {
  for(const spacing of [.25,.5,1.3]) {
    const src=source('drums'), s=createMusicalMotion();let hits=0,last=-Infinity;
    for(let frame=0;frame<60*8;frame++) {
      const t=frame/60;src.control.rms=t<.5?0:.18*Math.exp(-((t-.5)%spacing)*35);
      updateMusicalMotion(s,[src.voice],t,true);
      if(s.gestures.drums.lastHit!==last){hits++;last=s.gestures.drums.lastHit;}
      assert.ok(s.gestures.drums.count<=8);
    }
    assert.ok(hits>=Math.floor(7/spacing)-1,`${spacing}s: ${hits} attacks`);
  }
  const src=source('drums'),s=createMusicalMotion();updateMusicalMotion(s,[src.voice],0,true);
  src.control.rms=.2;
  for(let frame=1;frame<=120;frame++)updateMusicalMotion(s,[src.voice],frame/60,true);
  assert.equal(s.gestures.drums.count,1);
  assert.ok(musicalPulse(s,'drums')<.00001);
});
test('pause holds gestures, mute clears all history, and seeks reset without invented impacts', () => {
  const src=source('original'),s=createMusicalMotion();updateMusicalMotion(s,[src.voice],0,true);src.control.rms=.16;
  for(let frame=1;frame<=60;frame++)updateMusicalMotion(s,[src.voice],frame/60,true);
  const phases=musicalRoles.map(r=>s.gestures[r].phase),history=s.gestures.vocals.history.slice();
  assert.ok(musicalHistory(s,'vocals',.4)>0);
  src.control.rms=0;updateMusicalMotion(s,[src.voice],1,false);
  assert.deepEqual(musicalRoles.map(r=>s.gestures[r].phase),phases);assert.deepEqual(s.gestures.vocals.history,history);
  src.voice.audible=false;updateMusicalMotion(s,[src.voice],1,false);
  for(const role of musicalRoles){assert.equal(s.levels[role],0);assert.equal(s.gestures[role].count,0);assert.ok(s.gestures[role].history.every(x=>x===0));}
  src.voice.audible=true;src.control.rms=.16;updateMusicalMotion(s,[src.voice],.5,true);
  const fresh=createMusicalMotion();updateMusicalMotion(fresh,[src.voice],.5,true);assert.deepEqual(s,fresh);
});
test('envelope timing is stable at 30, 60 and 120 Hz and texture follows spectral changes', () => {
  const values=[30,60,120].map(fps=>{
    const s=createMusicalMotion(),src=source('vocals');updateMusicalMotion(s,[src.voice],0,true);src.control.rms=.12;
    for(let i=1;i<=fps/2;i++)updateMusicalMotion(s,[src.voice],i/fps,true);
    return s.levels.vocals;
 });
 values.forEach(v=>assert.ok(Math.abs(v-values[0])<1e-10));
 const src=source('other');src.control.rms=.1;
 const low=createMusicalMotion();updateMusicalMotion(low,[src.voice],0,true);src.control.high=true;
 const high=createMusicalMotion();updateMusicalMotion(high,[src.voice],0,true);
 assert.equal(low.levels.other,high.levels.other);assert.ok(low.texture[0]>high.texture[0]);assert.ok(high.texture[2]>low.texture[2]);
});


test('quiet percussion can articulate without turning separation bleed into strong accents', () => {
  const measure = (rms: number) => {
    const s=createMusicalMotion(),src=source('drums');updateMusicalMotion(s,[src.voice],0,true);src.control.rms=rms;
    let peak=0;
    for(let i=1;i<=18;i++){updateMusicalMotion(s,[src.voice],i/60,true);peak=Math.max(peak,musicalPulse(s,'drums'));}
    return peak;
  };
  assert.equal(measure(.002),0);
  const quiet=measure(.015),loud=measure(.15);
  assert.ok(quiet>.02 && quiet<.15);assert.ok(loud>quiet*4);
});

test('syllables light the scene faster than they move it, independently of the other stems', () => {
  const singer = source('vocals'), other = source('other');
  const m = createMusicalMotion();
  other.control.rms = .25;
  const voices = [singer.voice, other.voice];
  updateMusicalMotion(m, voices, 0, true);
  assert.equal(m.vocalLight, 0);
  singer.control.rms = .18;
  updateMusicalMotion(m, voices, 1/30, true);
  const peak = m.vocalLight;
  assert.ok(peak > .65 && peak > 2 * m.levels.vocals);
  singer.control.rms = 0;
  updateMusicalMotion(m, voices, 1/30, false);
  assert.equal(m.vocalLight, peak);
  updateMusicalMotion(m, voices, 1/30 + .1, true);
  assert.ok(m.vocalLight < .12 * peak && m.levels.vocals > m.vocalLight);
  singer.control.rms = .18;
  updateMusicalMotion(m, voices, 2, true);
  assert.ok(m.vocalLight > peak);
  singer.voice.audible = false;
  updateMusicalMotion(m, voices, 2, false);
  assert.equal(m.vocalLight, 0);
  assert.ok(m.levels.other > 0);
});
