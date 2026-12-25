import { TempoEngine } from './src/features/stems/player/tempoEngine';
import { harmonyFrames } from './src/features/stems/player/effects/harmonyTiming';
import { harmonyAmplitude } from './tests/harmonySignal';
// Dev-only exercise of production worklets and replay render; no audible output/storage.
import { applyAudioEffect, setStemGain, syncAudioEffects, createEffectNodes, prepareAudioEffects, disposeAudioEffects, type AudioEffectType } from './src/features/stems/player/audioEffects';
import { createVisualBranch } from './src/features/stems/player/visuals/analysis';
import { connectStemEffects } from './src/features/stems/player/stemGraph';
import { renderSection } from './src/features/local/export/render';
import { compileExport } from './src/features/local/export/timeline';
import { encodeFloat32Wav } from './src/features/local/audio/wav';
import type { PerformanceRecording } from './src/features/local/recording';
if (!import.meta.env.DEV) throw new Error('Development fixture only');
const result=document.querySelector('#result')!;
const rate=48000;
function amplitude(data:Float32Array,frequency:number,start=rate){let re=0,im=0;for(let i=start;i<data.length;i++){const phase=2*Math.PI*frequency*i/rate;re+=data[i]*Math.cos(phase);im+=data[i]*Math.sin(phase);}return 2*Math.hypot(re,im)/(data.length-start);}
async function render(effect:AudioEffectType,amount:number,count=1,seconds=3,baseFrequency=440){
  const context=new OfflineAudioContext(count*2,Math.round(seconds*rate),rate);
  await prepareAudioEffects(context);
  const merger=context.createChannelMerger(count*2);merger.connect(context.destination);
  const nodes=[];
  for(let index=0;index<count;index++){
    const buffer=context.createBuffer(2,context.length,rate);
    for(let channel=0;channel<2;channel++){const data=buffer.getChannelData(channel),frequency=baseFrequency*(channel?.75:1);for(let i=0;i<data.length;i++)data[i]=.1*Math.sin(2*Math.PI*frequency*i/rate);}
    const source=context.createBufferSource();source.buffer=buffer;
    const effects=createEffectNodes(context),split=context.createChannelSplitter(2);
    source.connect(effects.node);effects.node.connect(split);split.connect(merger,0,index*2);split.connect(merger,1,index*2+1);
    applyAudioEffect({context,nodes:effects,effect,value:amount});source.start();nodes.push(effects);
  }
  const start=performance.now(),audio=await context.startRendering(),ms=performance.now()-start;
  nodes.forEach(disposeAudioEffects);
  return {audio,ms,fraction:ms/1000/seconds};
}
// One side captures the source, the other the 100% wet output. Test the
// actual browser transport including activation, a seek and a fader cut.
async function checkAlignment(hz: number, amount: number, hot: boolean) {
  const context = new OfflineAudioContext(2, hz * 2, hz);
  await prepareAudioEffects(context);
  const buffer = context.createBuffer(1, hz * 3, hz);
  for (let i = 0; i < 15; i++) buffer.getChannelData(0)[Math.round(hz * (.1 + .2 * i))] = .3;
  const source = context.createGain(), fader = context.createGain(), effects = createEffectNodes(context, true);
  const merger = context.createChannelMerger(2);
  source.connect(fader);
  source.connect(merger, 0, 1);
  connectStemEffects(fader, effects, merger);
  merger.connect(context.destination);
  const engine = await TempoEngine.create(context, [buffer], [source], message => { throw Error(message); });
  engine.bindEffects([effects]);
  const mix = (value: number) => applyAudioEffect({context, nodes: effects, effect: 'harmonizer', value});
  mix(hot ? .5 : amount);
  await engine.start(0);
  const lead = harmonyFrames(hz) / hz;
  const activate = context.suspend(.4), seek = context.suspend(1);
  const render = context.startRendering();
  await activate;
  const start = context.currentTime;
  const before = engine.position;
  if (hot) { mix(amount); await engine.refreshHarmony(); }
  const after = engine.position;
  await context.resume();
  await seek;
  const paused = engine.pause();
  const seekTime = context.currentTime;
  await engine.start(.4);
  setStemGain(fader, effects, 0, 1.5, true);
  await context.resume();
  const audio = await render;
  engine.dispose(); disposeAudioEffects(effects);
  const dry = audio.getChannelData(1), wet = audio.getChannelData(0);
  const offset = .02 + (hot ? 0 : lead);
  if (Math.abs(before - (start - offset)) > 1/hz || Math.abs(after-before) > 1/hz ||
      Math.abs(paused - (seekTime - offset)) > 1/hz) throw Error('Harmony transport clock jumped');
  for (const time of [.1, .3, .5, .7, .9]) {
    const at = Math.round(hz * (time + offset));
    if (dry[at] < .25) throw Error('Source timing error at ' + time);
  }
  for (const time of [.7 + offset, .9 + offset, seekTime + .02 + lead + .1, seekTime + .02 + lead + .3]) {
    const at = Math.round(hz * time);
    let peak = at;
    for (let i = at - Math.round(.08*hz); i < at + .08*hz; i++) if (Math.abs(wet[i]) > Math.abs(wet[peak])) peak = i;
    if (dry[at] < .25 || Math.abs(wet[peak]) < .01 || Math.abs(peak-at) > 2)
      throw Error('Harmony alignment at ' + time + ': ' + (peak-at) + ' frames, level ' + wet[peak]);
  }
  return wet.subarray(Math.round(hz * 1.51)).every(x => Math.abs(x) < 1e-7);
}
// Compare every sample of the original and the mixer during a live
// switch. A transport restart would silence both, so also check the level.
async function checkHarmonySwitch(tempo: number, pitch: number) {
  const context = new OfflineAudioContext(2, 2 * rate, rate);
  await prepareAudioEffects(context);
  const buffer = context.createBuffer(1, 3 * rate, rate);
  const samples = buffer.getChannelData(0);
  for (let i = 0; i < samples.length; i++) samples[i] = .1 * Math.sin(2 * Math.PI * 220 * i / rate);
  const stem = context.createGain(), effects = createEffectNodes(context, true);
  const merger = context.createChannelMerger(2);
  stem.connect(merger, 0, 1);
  connectStemEffects(stem, effects, merger);
  merger.connect(context.destination);
  const engine = await TempoEngine.create(context, [buffer], [stem], message => { throw Error(message); });
  engine.bindEffects([effects]);
  engine.set(tempo, pitch);
  applyAudioEffect({context,nodes:effects,effect:'wah',value:.5,tempo,pitch});
  await engine.start(0);
  const actions = [[.25,.5],[.5,1],[1,.75],[1.5,.5]].map(([at,value]) => ({wait:context.suspend(at),value}));
  const render = context.startRendering();
  for (const {wait,value} of actions) {
    await wait;
    applyAudioEffect({context,nodes:effects,effect:'harmonizer',value,tempo,pitch});
    await engine.refreshHarmony();
    await context.resume();
  }
  const audio = await render;
  engine.dispose(); disposeAudioEffects(effects);
  const mixed = audio.getChannelData(0), original = audio.getChannelData(1);
  let firstChange = Infinity;
  for (let i = 0; i < mixed.length; i++) {
    if (Math.abs(mixed[i]-original[i]) > 1e-6) { firstChange=i/rate; break; }
  }
  if (firstChange < .557 || firstChange > (tempo===1 && pitch===0 ? .57 : .64))
    throw Error('Unexpected harmony handoff at '+firstChange);
  for (let i = rate*.2; i < rate*.95; i+=480) {
    for (const channel of [mixed,original]) {
      const power = channel.subarray(i,i+480).reduce((sum,x)=>sum+x*x,0)/480;
      if (power < .001) throw Error('Harmony switch dropped the pulse at '+i/rate);
    }
  }
  const hz = 220*2**(pitch/12);
  const lead = (at: number) => amplitude(mixed.subarray(Math.floor(rate*at), Math.floor(rate*(at+.25))), hz, 0);
  return lead(.7)<.005 && Math.abs(lead(1.01)/lead(1.6)-Math.SQRT1_2)<.04 && lead(1.6)>.08;
}
async function checkVisualSource() {
  // Capture the speaker feed on the left and the visual feed on the right.
  const context = new OfflineAudioContext(2, rate * 3, rate);
  await prepareAudioEffects(context);
  const fader = context.createGain(), effects = createEffectNodes(context);
  const visuals = createVisualBranch(fader, .006);
  const merger = context.createChannelMerger(2);
  connectStemEffects(fader, effects, merger);
  visuals.analyser.connect(merger, 0, 1);
  merger.connect(context.destination);
  const tone = context.createOscillator(), level = context.createGain();
  level.gain.value = .1;
  tone.connect(level).connect(visuals.input);
  applyAudioEffect({ context, nodes: effects, effect: 'harmonizer', value: 1 });
  fader.gain.setValueAtTime(0, 1);
  fader.gain.setValueAtTime(2, 2);
  tone.start();
  const audio = await context.startRendering();
  visuals.dispose();
  disposeAudioEffects(effects);
  return [1, 0, 2].every((gain, i) => {
    const segment = (channel: number) => audio.getChannelData(channel).subarray(i * rate, (i + 1) * rate);
    const visual = segment(1), audible = segment(0);
    return Math.abs(amplitude(visual, 440, rate / 2) - .1) < .001 &&
      Math.abs(harmonyAmplitude(audible, 440 * 2 ** .25, rate, rate / 2) - .1 * gain) < .002 &&
      amplitude(audible, 440, rate / 2) < .002;
  });
}
async function checkModulation() {
  const context = new OfflineAudioContext(2, rate * 6, rate);
  await prepareAudioEffects(context);
  const nodes = createEffectNodes(context);
  const tone = context.createOscillator(), gain = context.createGain();
  gain.gain.value = .1;
  tone.connect(gain).connect(nodes.node).connect(context.destination);
  // Transpose B-flat and C up two semitones. A4 should harmonize to C5,
  // then C#5 at source second 13, then back to C5 after seeking.
  const music = { bpm: 100, tonic: 10, minor: false, keyChanges: [
    { time: 0, tonic: 10, minor: false }, { time: 13, tonic: 0, minor: false },
  ] };
  applyAudioEffect({ context, nodes, music, pitch: 2, tempo: 1.5, effect: 'harmonizer', value: 1 });
  syncAudioEffects(nodes, 10, 1.5, 0);
  syncAudioEffects(nodes, 10, 1.5, 4);
  tone.start();
  const output = (await context.startRendering()).getChannelData(0);
  disposeAudioEffects(nodes);
  return [3, 4, 3].every((third, i) => {
    const segment = output.subarray(i * rate * 2, (i + 1) * rate * 2);
    const voice = (semitones: number) => harmonyAmplitude(segment, 440 * 2 ** (semitones / 12), rate, rate);
    return voice(third) > .09 && voice(third) > 4 * voice(7 - third) && voice(0) < .001;
  });
}
document.querySelector('#run')!.addEventListener('click',async()=>{
  const checks:string[]=[],benchmarks:unknown[]=[];
  const show=(value:unknown)=>result.textContent=JSON.stringify(value,null,2);
  const assert=(value:boolean,label:string)=>{if(!value)throw Error(label);checks.push(label);show({running:true,checks,benchmarks});};
  try{
    for (const [tempo,pitch] of [[1,0],[1.25,2],[.8,-2]]) {
      assert(await checkHarmonySwitch(tempo,pitch), 'Uninterrupted wah → harmony → equal mix at '+tempo+'×, pitch '+pitch);
    }
    for (const hz of [44100,48000]) for (const amount of [0,1]) {
      assert(await checkAlignment(hz,amount,amount===1), hz + ' Hz harmony aligned through start, seek and mute at ' + (amount ? '+' : '-') + '100%');
    }
    assert(await checkVisualSource(), 'Visuals retain source pitch and level through harmony, zero volume and boost');
    assert(await checkModulation(), 'Harmonizer follows source keys across tempo, pitch shift and backward seek');
    for(const [amount,ratio] of [[0,.5],[1,2]]){
      const {audio}=await render('octave',amount);
      assert(amplitude(audio.getChannelData(0),440*ratio)>.025,`Worklet octave ${ratio}× is audible and in tune`);
      assert(amplitude(audio.getChannelData(1),330*ratio)>.025,`Stereo octave ${ratio}× retains right-channel pitch`);
    }
    const shimmer=await render('shimmer-reverb',1);
    assert(amplitude(shimmer.audio.getChannelData(0),880)>.004,'Shimmer worklet selects the new effect ID and produces an octave-up tail');
    const submerged=await render('underwater',1,1,2,4000);
    const samples=submerged.audio.getChannelData(0);
    let highEnergy=0;for(let i=rate;i<samples.length;i++)highEnergy+=samples[i]**2;
    assert(Math.sqrt(highEnergy/(samples.length-rate))<.001,'Underwater worklet removes bright highs at full depth');
    const id='1111111111111111111111';
    for(const effect of ['harmonizer','octave','reverse-echo','shimmer-reverb','underwater','wah','rotary','tone','dj-filter'] as const){
      const input=Float32Array.from({length:rate*4},(_,i)=>.1*Math.sin(2*Math.PI*440*i/rate));
      const snapshot={tempo:1,pitch:0,visualizer:'time-ribbon',spotlight:null,stems:[{name:'vocals.mp3',input:false,volume:1,mute:false,deafen:false,effect,value:.8,effectSettings:{bypass:false,bpm:120,beats:.5}}]};
      const recording:PerformanceRecording={version:3,name:'Effects check',createdAt:'2026-10-26',spotifyPath:`album/${id}`,tracks:[{id,title:'Synthetic',duration:4}],events:[
        {at:0,type:'track',trackId:id,position:0,snapshot},{at:0,type:'play',trackId:id,position:0},
        {at:1,type:'mix',trackId:id,position:1,snapshot:{...snapshot,stems:[{...snapshot.stems[0],value:1}]}},
        {at:3,type:'stop',trackId:id,position:3}]};
      const audio=await renderSection(compileExport(recording).sections[0],{offset:0,duration:4,record:{md5:`spotify-${id}`,files:[{name:'vocals.mp3',path:`spotify-${id}/output/vocals.mp3`,blob:new Blob([encodeFloat32Wav({left:input,right:input,sampleRate:rate})])}]}},new AbortController().signal,()=>{});
      let energy=0;for(const x of audio.getChannelData(0)){if(!Number.isFinite(x))throw Error('Nonfinite replay output');energy+=x*x;}
      assert(audio.duration===3&&energy>1,`${effect}: replay/export renders the correct duration with effect automation`);
    }
    for(const effect of ['reverb','harmonizer','octave','reverse-echo','shimmer-reverb','underwater','wah','rotary'] as const){
      const runs=[];
      for(let repeat=0;repeat<3;repeat++){const run=await render(effect,1,5,8);runs.push(run.fraction);}
      runs.sort((a,b)=>a-b);benchmarks.push({effect,stereoStems:5,audioSeconds:8,medianRenderMs:Math.round(runs[1]*8000),renderTimeFraction:runs[1],runs});
      assert(runs[1]<.35,`${effect}: five-stem processing retains rendering headroom`);
    }
    show({passed:true,checks,benchmarks});
  }catch(error){show({passed:false,error:String(error),checks,benchmarks});}
});
