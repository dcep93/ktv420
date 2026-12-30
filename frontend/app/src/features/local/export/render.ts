import { melodyForStem } from '../../stems/player/effects/leadClient';
import { harmonyFrames } from '../../stems/player/effects/harmonyTiming';
import { TempoEngine } from '../../stems/player/tempoEngine';
import { isHarmonizer, applyAudioEffect, setStemGain, createEffectNodes, prepareAudioEffects, type AudioEffectType } from '../../stems/player/audioEffects';
import { connectStemEffects, disposeStemEffects } from '../../stems/player/stemGraph';
import { getLogarithmicVolumeGain } from '../../stems/player/mixerGain';
import { createMasterAudio, masterLatencyFrames } from '../../stems/player/masterAudio';
import type { PlaybackRecord } from '../../stems/player/types';
import type { MixerSnapshot, PerformanceEvent } from '../recording';
import { EXPORT_RATE, eventQuanta, checkExportMemory, type ExportSection } from './timeline';

export type RenderSource = { record: PlaybackRecord; offset: number; duration: number };
export async function renderSection(section: ExportSection, source: RenderSource, signal: AbortSignal, progress: (frames:number)=>void) {
  signal.throwIfAborted();
  const snapshot = section.events[0].snapshot!;
  // Render one continuous lead-in for sections that use harmony. Transport
  // changes feed the early input, while faders and mix changes follow it.
  const ahead = section.events.some(event => event.snapshot?.stems.some(stem =>
    isHarmonizer(stem.effect) && !stem.effectSettings?.bypass && stem.value !== .5))
    ? harmonyFrames(EXPORT_RATE) : 0;
  const latencyFrames = masterLatencyFrames(EXPORT_RATE) + ahead;
  // Both the padded native render and the exact-length result coexist while trimming.
  checkExportMemory(source.duration,snapshot.stems.length,section.frames * 2 + latencyFrames);
  const context = new OfflineAudioContext(2,section.frames + latencyFrames,EXPORT_RATE);
  const files = snapshot.stems.map(stem => source.record.files.find(file => file.name===stem.name && file.path.includes('/input/')===stem.input));
  if (files.some(file=>!file)) throw new Error('This recording needs stems that are missing from this computer.');
  const buffers: AudioBuffer[] = [];
  for (const file of files) {
    signal.throwIfAborted();
    const buffer = await context.decodeAudioData(await file!.blob.arrayBuffer());
    signal.throwIfAborted();
    if (buffer.numberOfChannels>2 || Math.abs(buffer.duration-source.duration)>.1) throw new Error('Saved audio has a different duration. Capture this song again before exporting.');
    const gain = source.record.playbackGain ?? 1;
    if (!Number.isFinite(gain) || gain<=0) throw new Error('Invalid saved audio gain.');
    if(gain!==1) for(let c=0;c<buffer.numberOfChannels;c++) {
      const samples=buffer.getChannelData(c);for(let i=0;i<samples.length;i++) samples[i]/=gain;
    }
    buffers.push(buffer);
  }
  await prepareAudioEffects(context);
  signal.throwIfAborted();
  const master = createMasterAudio(context);
  const stems: { input: GainNode; effects: ReturnType<typeof createEffectNodes> }[] = [];
  let engine: TempoEngine | undefined, playing=false;
  const apply = (value: MixerSnapshot, initial=false) => {
    if(value.stems.length!==snapshot.stems.length) throw new Error('Recording stem layout changed unexpectedly.');
    const when = context.currentTime + (initial ? 0 : ahead / EXPORT_RATE);
    const solo=value.stems.some(stem=>stem.deafen);
    snapshot.stems.forEach((identity,i)=>{
      const valueStem=value.stems.find(stem=>stem.name===identity.name && stem.input===identity.input);
      if(!valueStem) throw new Error('Recording stem layout changed unexpectedly.');
      const gain=valueStem.mute || (solo && !valueStem.deafen) ? 0 : getLogarithmicVolumeGain(valueStem.volume);
      setStemGain(stems[i].input,stems[i].effects,gain,when,initial);
      applyAudioEffect({context,when,nodes:stems[i].effects,effect:valueStem.effect as AudioEffectType,value:valueStem.value,settings:valueStem.effectSettings,tempo:value.tempo ?? 1,music:value.music,pitch:value.pitch ?? 0});
    });
    return engine!.set(value.tempo ?? 1,value.pitch ?? 0);
  };
  const act = async (event: PerformanceEvent) => {
    signal.throwIfAborted();
    if (event.type==='mix') { await apply(event.snapshot!); return; }
    if (event.type==='track') { await apply(event.snapshot!,true); return; }
    if (event.type==='pause' || event.type==='stop') {engine!.pause();playing=false;return;}
    if (event.type==='play' || event.type==='seek') {
      engine!.pause();const position=Math.max(0,event.position-source.offset);
      if (position>buffers[0].duration+.1) throw new Error('Recorded position is outside the saved audio.');
      if(event.type==='play') playing=true;
      if(playing) await engine!.start(Math.min(position,buffers[0].duration));
    }
  };
  let rendering: Promise<AudioBuffer> | undefined;
  let rejectProcessor!: (error: Error) => void;
  const processorFailed = new Promise<never>((_, reject) => { rejectProcessor = reject; });
  // A worklet failure is asynchronous: reject the export rather than throwing
  // out of its event handler or leaving a pending processor command unresolved.
  void processorFailed.catch(() => {});
  const perform = (event: PerformanceEvent) => Promise.race([act(event), processorFailed]);
  try {
    master.output.connect(context.destination);
    for (let i=0;i<buffers.length;i++) {
      const input=context.createGain(),effects=createEffectNodes(context,!!ahead);
      stems.push({input,effects});
      connectStemEffects(input,effects,master.input);
      if (section.events.some(event => event.snapshot?.stems.some(stem =>
        stem.name === snapshot.stems[i].name && stem.effect === 'lead-harmonizer'))) {
        const map = await melodyForStem(source.record.md5, files[i]!.blob, buffers[i], signal);
        effects.node.port.postMessage(map, [map.buffer]);
      }
    }
    engine = await TempoEngine.create(context,buffers,stems.map(stem=>stem.input),message=>rejectProcessor(new Error(message)));
    engine.bindEffects(stems.map(stem=>stem.effects),!!ahead);
    stems.forEach(stem=>{stem.effects.node.onprocessorerror=()=>rejectProcessor(new Error('Audio effects stopped during export.'));});
    signal.throwIfAborted();
    const groups=eventQuanta(section);
    const initial=groups[0]?.[0]===0 ? groups.shift()![1] : [];
    for(const event of initial) await perform(event);
    // Queue every suspension before rendering; Chrome rejects suspending twice in one quantum.
    const pauses=groups.map(([frame,events])=>({frame,events,promise:context.suspend(frame/EXPORT_RATE)}));
    rendering=context.startRendering();
    // Observe rejection immediately, even while awaiting a scheduled suspension.
    const failed=rendering.then(()=>new Promise<never>(()=>{}));
    for(const pause of pauses) {
      await Promise.race([pause.promise,failed,processorFailed]); signal.throwIfAborted();
      for(const event of pause.events) await perform(event);
      progress(pause.frame); await context.resume();
    }
    const output=await Promise.race([rendering,processorFailed]);signal.throwIfAborted();
    const trimmed=context.createBuffer(output.numberOfChannels,section.frames,EXPORT_RATE);
    for(let channel=0;channel<output.numberOfChannels;channel++) {
      // A subarray is a view, avoiding an additional full-channel temporary copy.
      trimmed.copyToChannel(output.getChannelData(channel).subarray(latencyFrames,latencyFrames+section.frames),channel);
    }
    progress(section.frames);return trimmed;
  } finally {
    engine?.dispose();stems.forEach(stem=>disposeStemEffects(stem.input,stem.effects));
    master.dispose();
    if(context.state==='suspended' && rendering) {
      // Offline contexts cannot be closed. Resume any remaining scheduled suspensions
      // with a disconnected graph so a cancelled render can release its buffers.
      context.onstatechange=()=>{if(context.state==='suspended') void context.resume();};
      void context.resume();
    }
    if(rendering) void rendering.catch(()=>{});
  }
}
