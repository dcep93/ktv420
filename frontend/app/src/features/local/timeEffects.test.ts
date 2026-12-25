import { harmonyFrames } from '../stems/player/effects/harmonyTiming';
import { harmonyAmplitude } from '../../../tests/harmonySignal';
import { Harmonizer } from '../stems/player/effects/harmonizer';
import { OctaveLayer } from '../stems/player/effects/octave';
import test from 'node:test';
import assert from 'node:assert/strict';
import { ReverseGrains, SampleDelay } from '../stems/player/effects/timeEffects';
import { StereoEffects, type EffectControl } from '../stems/player/effects/dsp';
import { effectIds, getDefaultEffectValue, normalizedAmount, type AudioEffectType } from '../stems/player/effects/catalog';
import { validSnapshot } from './recording';
const control = (effect:AudioEffectType, amount:number):EffectControl => ({effect:effectIds.indexOf(effect),amount,bypass:0,bpm:120,beats:.5,tempo:1});
function amplitude(samples:Float32Array,frequency:number,rate:number,start=rate) {
  let real=0,imaginary=0;
  for(let i=start;i<samples.length;i++){const phase=2*Math.PI*frequency*i/rate;real+=samples[i]*Math.cos(phase);imaginary+=samples[i]*Math.sin(phase);}
  return 2*Math.hypot(real,imaginary)/(samples.length-start);
}
test('Octave shifts actual frequencies up and down, preserving stereo isolation and audible blend',()=>{
  for(const rate of [44100,48000])for(const [amount,ratio] of [[0,.5],[1,2]]){
    const dsp=new StereoEffects(rate),c=control('octave',amount),samples=new Float32Array(rate*2);
    for(let i=0;i<samples.length;i++){const x=.1*Math.sin(2*Math.PI*440*i/rate);dsp.tick(x,0,c,i/rate);samples[i]=dsp.left;assert.equal(dsp.right,0);}
    assert.ok(Math.abs(amplitude(samples,440,rate)-.015)<.003,'full effect retains 15% dry alongside 85% shifted');
    const shifted=amplitude(samples,440*ratio,rate);
    assert.ok(shifted>.025,`audible ${ratio}×: ${shifted}`);
    assert.ok(amplitude(samples,440*(ratio===2?.5:2),rate)<shifted*.2,'does not produce the opposite octave');
  }
});
test('Octave fades the original as the shifted blend increases in either direction',()=>{
  const rate=48000;
  for(const amount of [.25,.5,.75]){
    const dsp=new StereoEffects(rate),c=control('octave',amount),samples=new Float32Array(rate*2);
    for(let i=0;i<samples.length;i++){
      const input=.1*Math.sin(2*Math.PI*440*i/rate);
      dsp.tick(input,0,c,i/rate); samples[i]=dsp.left;
      if(amount===.5)assert.equal(dsp.left,input,'neutral is exactly the original');
    }
    const original=amplitude(samples,440,rate);
    assert.ok(Math.abs(original-(amount===.5?.1:.0575))<.003,`original gain at ${amount}: ${original}`);
  }
});
test('octave-up band limiting reduces high-frequency foldback',()=>{
  const rate=48000,layer=new OctaveLayer(rate,1),output=new Float32Array(rate*2);
  for(let i=0;i<output.length;i++){layer.tick(.2*Math.sin(2*Math.PI*18000*i/rate),0);output[i]=layer.left;}
  assert.ok(amplitude(output,12000,rate)<.004,'18 kHz must not become a loud aliased 12 kHz');
});
test('Reverse Echo plays past markers in reverse order with no pre-echo and aligned channels',()=>{
  const span=1000,lines=[new SampleDelay(4000),new SampleDelay(4000)],reverse=new ReverseGrains();
  const output:number[]=[];
  for(let i=0;i<2000;i++){
    reverse.tick(lines,span);
    const x=i===100?.4:i===300?.8:0;
    lines[0].write(x);lines[1].write(-x);
    if(Math.abs(reverse.left)>1e-7)output.push(i);
    assert.equal(reverse.right,-reverse.left || 0);
    if(i<500)assert.equal(reverse.left,0);
  }
  assert.ok(output.includes(699));assert.ok(output.includes(899));
  assert.ok(output.indexOf(699)<output.indexOf(899));
});
test('reverse phrase length follows tempo and BPM, with audible processed audio',()=>{
  for(const tempo of [.5,1,2]){
    const rate=16000,dsp=new StereoEffects(rate),c={...control('reverse-echo',1),tempo};
    const span=Math.round(rate*.25/tempo),impulse=Math.round(span*.1);let first=-1,peak=0;
    for(let i=0;i<span*3;i++){
      dsp.tick(i===impulse?.2:0,0,c,i/rate);
      if(i>impulse+1&&Math.abs(dsp.left)>1e-6){if(first<0)first=i;peak=Math.max(peak,Math.abs(dsp.left));}
    }
    assert.equal(first,span-1-impulse);
    assert.ok(peak>.08,`audible reverse repeat: ${peak}`);
  }
});
test('Shimmer adds an octave-up tail, preserves dry attack, and decays without runaway feedback',()=>{
  const rate=16000,dsp=new StereoEffects(rate),c=control('shimmer-reverb',1),samples=new Float32Array(rate*8);
  let early=0,late=0;
  for(let i=0;i<samples.length;i++){
    dsp.tick(i<rate*2?.15*Math.cos(2*Math.PI*440*i/rate):0,0,c,i/rate);
    samples[i]=dsp.left;assert.ok(Number.isFinite(dsp.left)&&Math.abs(dsp.left)<=1);
    if(i===0)assert.ok(dsp.left>=.119,'immediate dry attack');
    if(i>rate*2&&i<rate*3)early+=dsp.left*dsp.left+dsp.right*dsp.right;
    if(i>rate*7)late+=dsp.left*dsp.left+dsp.right*dsp.right;
  }
  assert.ok(amplitude(samples.subarray(0,rate*2),880,rate)>.004,'octave-up content is audible');
  assert.ok(early>.001,'tail continues after input');assert.ok(late<early*.001,'tail decays');
});
test('new effect automation is reproducible, smooth and accepted in replay snapshots',()=>{
  for(const effect of ['octave','reverse-echo','shimmer-reverb'] as const){
    const rate=16000,a=new StereoEffects(rate),b=new StereoEffects(rate),c=control(effect,getDefaultEffectValue(effect));
    let previous=0,maxStep=0;
    for(let i=0;i<rate*4;i++){
      if(i===rate/2)c.amount=effect==='octave'?0:1;
      if(i===rate)c.amount=1;
      if(i===rate*1.5){c.bpm=87;c.beats=1;c.tempo=.75;}
      if(i===rate*2)c.amount=getDefaultEffectValue(effect);
      const input=.1*Math.sin(2*Math.PI*200*i/rate);
      a.tick(input,-input,c,i/rate);b.tick(input,-input,c,i/rate);
      assert.equal(a.left,b.left);assert.equal(a.right,b.right);
      maxStep=Math.max(maxStep,Math.abs(a.left-previous));previous=a.left;
      if(i>rate*3)assert.equal(a.left,input,'returns to clean');
    }
    assert.ok(maxStep<.08,`${effect} control step: ${maxStep}`);
    assert.ok(validSnapshot({visualizer:'time-ribbon',spotlight:null,stems:[{name:'vocals.mp3',input:false,volume:1,mute:false,deafen:false,effect,value:.8,effectSettings:{bypass:false,bpm:87,beats:1}}]}));
  }
});

test('Octave remains audible across bass, vocal and instrumental notes and shifts chords',()=>{
  const rate=48000;
  for(const frequency of [55,73.416,110,146.83,220,329.63,440,880,1760,4000])for(const direction of [-1,1] as const){
    const layer=new OctaveLayer(rate,direction),samples=new Float32Array(rate*2);
    for(let i=0;i<samples.length;i++){layer.tick(.1*Math.sin(2*Math.PI*frequency*i/rate),0);samples[i]=layer.left;}
    const level=amplitude(samples,frequency*(direction===1?2:.5),rate);
    assert.ok(level>.018,`${frequency}Hz, direction ${direction}: ${level}`);
  }
  const layer=new OctaveLayer(rate,1),samples=new Float32Array(rate*3),notes=[220,329.63,440];
  for(let i=0;i<samples.length;i++){let input=0;for(const f of notes)input+=.04*Math.sin(2*Math.PI*f*i/rate);layer.tick(input,0);samples[i]=layer.left;}
  for(const f of notes)assert.ok(amplitude(samples,f*2,rate)>.009,`chord note ${f}`);
});

test('Shimmer keeps the direct attack and introduces a pitched reflection in the first 60 ms',()=>{
  for(const rate of [44100,48000,96000]){
    const dsp=new StereoEffects(rate),c=control('shimmer-reverb',1);
    const clip=new Float32Array(Math.round(rate*.06));
    for(let i=0;i<clip.length;i++){
      dsp.tick(.15*Math.cos(2*Math.PI*500*i/rate),0,c,i/rate);
      clip[i]=dsp.left;
    }
    assert.ok(clip[0]>.138);
    assert.ok(amplitude(clip,1000,rate,Math.round(rate*.03))>.002,`early octave at ${rate}`);
  }
});

test('fully wet moving effects keep their first attack within six milliseconds',()=>{
  const rate=48000;
  for(const effect of ['underwater','tape','rotary'] as const){
    const dsp=new StereoEffects(rate),c=control(effect,1);
    let peak=0;
    for(let i=0;i<rate*.006;i++){
      dsp.tick(i===0?.3:0,0,c,i/rate);
      peak=Math.max(peak,Math.abs(dsp.left));
    }
    assert.ok(peak>.001,effect);
  }
});

test('Rotary now takes almost half a second per revolution even at full speed',()=>{
  const rate=44100,dsp=new StereoEffects(rate),c=control('rotary',1);
  let turns=0, previous=0;
  for(let i=0;i<rate*5;i++){
    dsp.tick(.1,.1,c,i/rate);
    const balance=dsp.left-dsp.right;
    if(i>rate*.02 && balance>=0 && previous<0)turns++;
    previous=balance;
  }
  assert.equal(turns,11);
});

test('Harmonizer links the interval across a stereo melody without leaking channels', () => {
  const rate = 48000, layer = new Harmonizer(rate);
  const left = new Float32Array(rate), right = new Float32Array(rate);
  // A dominant A needs a minor third. The quieter C in the right channel
  // would independently select a major third, splitting the shared A.
  for (let i = 0; i < rate; i++) {
    const a = Math.sin(2 * Math.PI * 440 * i / rate);
    layer.tick(.12 * a, .04 * a + .055 * Math.sin(2 * Math.PI * 261.626 * i / rate), 1, 0, false);
    left[i] = layer.left;
    right[i] = layer.right;
  }
  for (const signal of [left, right]) {
    const correct = harmonyAmplitude(signal, 523.25, rate, rate / 2);
    assert.ok(correct > .01);
    assert.ok(harmonyAmplitude(signal, 554.37, rate, rate / 2) < correct * .1, 'no simultaneous C sharp');
  }
  assert.ok(amplitude(left, 311.13, rate, rate / 2) < .001);
  layer.reset();
  for (let i = 0; i < 4096; i++) {
    layer.tick(0, 0, 1);
    assert.equal(layer.left, 0);
    assert.equal(layer.right, 0);
  }
});

test('Harmonizer prefers the same in-key pitch class for passing tones in either direction', () => {
  const rate = 44100;
  for (const [note, amount, expected, clash] of [
    [63, 1, 67, 66], // E flat up to G, avoid F sharp in C major.
    [63, 0, 55, 54], // E flat down to G, avoid F sharp in C major.
  ]) {
    const hz = (n: number) => 440 * 2 ** ((n - 69) / 12);
    const dsp = new StereoEffects(rate), c = control('harmonizer', amount), audio = new Float32Array(rate);
    for (let i = 0; i < rate; i++) {
      const x = .1 * Math.sin(2 * Math.PI * hz(note) * i / rate);
      dsp.tick(x, -x, c, i / rate);
      audio[i] = dsp.left;
    }
    const harmony = harmonyAmplitude(audio, hz(expected), rate, Math.floor(rate / 2));
    assert.ok(harmony > .01, 'the harmony should remain audible');
    assert.ok(harmonyAmplitude(audio, hz(clash), rate, Math.floor(rate / 2)) < harmony * .1);
    assert.ok(amplitude(audio, hz(note), rate, Math.floor(rate / 2)) < .001, 'no original pitch on passing tones at full mix');
  }
});

test('Harmonizer keeps a vowel resonance near its source frequency in both registers', () => {
  const rate = 48000, source = new Float32Array(rate);
  // A3 with a broad resonance at its seventh harmonic (1540 Hz).
  for (let h = 1; h <= 16; h++) {
    const level = h === 1 ? 1 : .12 + .66 * Math.exp(-.5 * ((h - 7) / 1.25) ** 2);
    for (let i = 0; i < rate; i++) source[i] += .06 * level * Math.sin(2 * Math.PI * 220 * h * i / rate);
  }
  for (const direction of [-1, 1] as const) {
    const layer = new Harmonizer(rate), wet = new Float32Array(rate);
    const fundamental = 220 * 2 ** ((direction > 0 ? 3 : -9) / 12);
    for (let i = 0; i < rate; i++) {
      layer.tick(source[i], 0, direction, 0, false);
      wet[i] = layer.left;
    }
    const resonance = harmonyAmplitude(wet, Math.round(1540 / fundamental) * fundamental, rate, rate / 2);
    const shifted = harmonyAmplitude(wet, 7 * fundamental, rate, rate / 2);
    assert.ok(resonance > .01 && resonance > 1.1 * shifted, `${direction}: ${resonance} vs ${shifted}`);
  }
});

test('Harmonizer gives the slider full control of the mix in either direction', () => {
  const rate = 48000;
  for (const percent of [-100, -50, 0, 50, 100]) {
    const dsp = new StereoEffects(rate), audio = new Float32Array(rate * 2);
    const c = control('harmonizer', normalizedAmount('harmonizer', percent));
    for (let i = 0; i < audio.length; i++) {
      const x = .1 * Math.cos(2 * Math.PI * 440 * i / rate);
      dsp.tick(x, 0, c, i / rate);
      audio[i] = dsp.left;
      if (percent === 0) assert.equal(dsp.left, x);
      if (Math.abs(percent) === 100 && i === 0) assert.equal(dsp.left, 0, 'no dry attack');
      assert.equal(dsp.right, 0);
    }
    const dry = amplitude(audio, 440, rate);
    const wet = harmonyAmplitude(audio, 440 * 2 ** ((percent < 0 ? -9 : 3) / 12), rate);
    const expected = Math.abs(percent) === 50 ? .1 * Math.SQRT1_2 : .1;
    assert.ok(Math.abs(dry - (Math.abs(percent) === 100 ? 0 : expected)) < .001, `${percent}% dry: ${dry}`);
    assert.ok(Math.abs(wet - (percent === 0 ? 0 : expected)) < .002, `${percent}% wet: ${wet}`);
  }
});

test('Harmonizer does not fade the original back in on chords or hiss', () => {
  const rate = 48000;
  for (const amount of [0, 1]) {
    const c = control('harmonizer', amount), dsp = new StereoEffects(rate);
    let random = 123;
    for (const sound of ['chord', 'hiss', 'melody']) {
      let energy = 0, correlation = 0, output = 0;
      for (let i = 0; i < rate; i++) {
        random = (Math.imul(1664525, random) + 1013904223) >>> 0;
        const phase = 2 * Math.PI * i / rate;
        const x = sound === 'hiss' ? .1 * (random / 2 ** 31 - 1) :
          .08 * Math.sin(440 * phase) + (sound === 'chord' ? .08 * Math.sin(329.63 * phase) : 0);
        dsp.tick(x, x, c, i / rate);
        if (i < rate / 2) continue;
        energy += x * x;
        correlation += dsp.left * x;
        output += dsp.left ** 2;
      }
      assert.ok(Math.abs(10 * Math.log10(output / energy)) < 1.3, `${amount} ${sound}: ${output / energy}`);
      assert.ok(Math.abs(correlation / energy) < .03, `${amount} ${sound}: ${correlation / energy}`);
    }
  }
});

test('Harmonizer holds the sung note through a vowel change with a louder third harmonic', () => {
  // G3 in C major takes a major third. Mistaking its third harmonic (D)
  // for the melody would repeatedly switch the entire voice to a minor third.
  for (const rate of [44100, 48000, 96000]) {
    const layer = new Harmonizer(rate), audio = new Float32Array(2 * rate);
    for (let i = 0; i < audio.length; i++) {
      const phase = 2 * Math.PI * 196 * i / rate;
      const vowel = .5 - .5 * Math.cos(2 * Math.PI * 3 * i / rate);
      const x = .01 * Math.sin(phase) + .04 * Math.sin(2 * phase) +
        (.03 + .09 * vowel) * Math.sin(3 * phase) + .04 * Math.sin(4 * phase) + .035 * Math.sin(5 * phase);
      layer.tick(x, x, 1);
      audio[i] = layer.left;
    }
    const right = harmonyAmplitude(audio, 588 * 2 ** (4 / 12), rate);
    const wrong = harmonyAmplitude(audio, 588 * 2 ** (3 / 12), rate);
    assert.ok(right > .04 && wrong < right * .04, `${rate}: ${right} vs ${wrong}`);
  }
});

test('Harmonizer follows vibrato coherently across a vowel’s harmonics', () => {
  const rate = 48000;
  // Compare each shifted partial to the continuous vibrato trajectory,
  // allowing an arbitrary constant phase and a different formant gain.
  const phaseAt = (i: number) => 2 * Math.PI * 220 * i / rate + 1.1 * Math.sin(2 * Math.PI * 5 * i / rate);
  for (const direction of [-1, 1] as const) {
    const layer = new Harmonizer(rate);
    const ratio = 2 ** ((direction > 0 ? 3 : -9) / 12);
    const partials = [1, 2, 3, 4].map(h => ({ h, re: 0, im: 0 }));
    // Re-estimate phase every 40 ms to measure local harmonic coherence
    // throughout the bend without requiring phase lock to a reference clock.
    const window = rate * .04;
    let energy = 0, tracked = 0;
    for (let i = 0; i < 2 * rate; i++) {
      const phase = phaseAt(i);
      const x = .1 * Math.sin(phase) + .06 * Math.sin(2 * phase) + .05 * Math.sin(3 * phase) + .04 * Math.sin(4 * phase);
      layer.tick(x, 0, direction);
      if (i < rate) continue;
      const weight = 1 - Math.cos(2 * Math.PI * (i % window) / window);
      energy += weight * layer.left ** 2;
      for (const p of partials) {
        const target = phaseAt(i - layer.latency) * ratio * p.h;
        p.re += weight * layer.left * Math.cos(target);
        p.im += weight * layer.left * Math.sin(target);
        if ((i + 1) % window === 0) {
          tracked += 2 * (p.re ** 2 + p.im ** 2) / window;
          p.re = p.im = 0;
        }
      }
    }
    const coherent = tracked / energy;
    assert.ok(coherent > .95, `${direction}: ${coherent}`);
  }
});

test('Harmonizer lookahead matches the WASM delay and aligns both wet directions', () => {
  for (const rate of [22050,44100,48000,96000]) {
    const ahead = harmonyFrames(rate);
    assert.equal(ahead, new Harmonizer(rate).latency);
    for (const amount of [0,1]) {
      const dsp = new StereoEffects(rate), c = control('harmonizer', amount);
      const at = Math.round(rate * .25);
      let peak = 0, frame = -1;
      for (let i = 0; i < rate/2; i++) {
        const future = i === at - ahead ? .3 : 0;
        dsp.tick(0,0,c,i/rate,future,future,1,1);
        if (Math.abs(dsp.left) > peak) { peak = Math.abs(dsp.left); frame = i; }
      }
      assert.ok(peak > .01 && Math.abs(frame-at) <= 2, rate + ' Hz offset ' + (frame-at));
    }
  }
});

test('A cold harmony stays dry, then follows the latest mix without re-priming', () => {
  const rate = 48000, lead = harmonyFrames(rate);
  const dsp = new StereoEffects(rate), wet = new StereoEffects(rate);
  const off = control('wah', .5), c = control('harmonizer', .5);
  const full = control('harmonizer', 1);
  for (let i=0; i<rate; i++) {
    const dry = .1 * Math.cos(2*Math.PI*220*i/rate);
    const early = .1 * Math.cos(2*Math.PI*220*(i+lead)/rate);
    // Another stem has already enabled the early route. This stem still
    // needs a full window of its own before the dry voice can leave.
    if(i < 1000) {
      dsp.tick(dry,dry,off,i/rate);
      assert.equal(dsp.left,dry);
      continue;
    }
    if(i===1100)c.amount=1;
    if(i===2000)c.amount=.5;
    if(i===2600)c.amount=1;
    if(i===24000)c.amount=.75;
    if(i===36000)c.amount=1;
    dsp.tick(dry,dry,c,i/rate,early,early);
    wet.tick(0,0,full,i/rate,early,early);
    if(i<1000+lead)assert.equal(dsp.left,dry);
    if(i>=1000+lead+192 && (i<24000 || i>=36192))assert.ok(Math.abs(dsp.left-wet.left)<1e-6);
    if(i>=24192 && i<36000)assert.ok(Math.abs(dsp.left-(dry+wet.left)*Math.SQRT1_2)<1e-6);
  }
});
