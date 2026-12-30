import { keyAtTime, musicalParameters, transposedTonic, type SongMusic, type KeyChange } from './effects/music';
import processorUrl from './effects/processor.ts?worker&url';
import { isHarmonizer, defaultEffectSettings, effectIds, type AudioEffectType, type EffectSettings } from './effects/catalog';
import { disposeWorkletNode } from './workletLifetime';
export * from './effects/catalog';
export type EffectNodes = {
  node: AudioWorkletNode;
  prepareLead?: () => Promise<void>;
  leadReady?: boolean;
  harmony?: KeyChange[];
  harmonySelected?: boolean;
  needsHarmony?: boolean;
  lookahead?: number;
  pitch?: number;
  clock?: { position: number; rate: number; when: number };
};
const modules=new WeakMap<BaseAudioContext,Promise<void>>();
export function prepareAudioEffects(context:BaseAudioContext){
  let ready=modules.get(context);
  if(!ready){ready=context.audioWorklet.addModule(processorUrl);modules.set(context,ready);void ready.catch(()=>modules.delete(context));}
  return ready;
}
export function createEffectNodes(context:BaseAudioContext, buffered=false):EffectNodes {
  return {node:new AudioWorkletNode(context,'ktv420-effects',{numberOfInputs:buffered?2:1,numberOfOutputs:1,outputChannelCount:[2],channelCount:2,channelCountMode:'explicit'})};
}
export function disposeAudioEffects(nodes:EffectNodes){disposeWorkletNode(nodes.node,()=>nodes.node.port.postMessage('dispose'));}
function parameter(nodes:EffectNodes,name:string,value:number,time:number){
  const p=nodes.node.parameters.get(name)!;
  // Reapplying a mixer snapshot must not restart a tail or its smoothing.
  if(time>nodes.node.context.currentTime || p.value!==value)p.setValueAtTime(value,time);
}
/** Freeze reads held samples after the fader. Mirror its automation so a
 * sustained voice responds to mute and volume just like the live input. */
export function setStemGain(gain:GainNode,nodes:EffectNodes,value:number,now:number,initial=false) {
  const sourceGain=nodes.node.parameters.get('sourceGain')!;
  for (const param of [gain.gain,sourceGain]) {
    if(initial)param.setValueAtTime(value,now);
    else param.setTargetAtTime(value,now,.01);
  }
}
export { transposedTonic } from './effects/music';
export function applyAudioEffect({context,nodes,effect,value,settings=defaultEffectSettings,tempo=1,music,pitch=0,when=context.currentTime}:{when?:number;context:BaseAudioContext;nodes:EffectNodes;effect:AudioEffectType;value:number;settings?:EffectSettings;tempo?:number;music?:SongMusic;pitch?:number}){
  const now=when;
  nodes.harmonySelected=isHarmonizer(effect) && !settings.bypass;
  nodes.needsHarmony=nodes.harmonySelected && value!==.5;
  parameter(nodes,'effect',Math.max(0,effectIds.indexOf(effect)),now);
  parameter(nodes,'amount',value,now);parameter(nodes,'bypass',settings.bypass?1:0,now);
  parameter(nodes,'tempo',tempo,now);
  const musical = musicalParameters(effect, music, pitch, settings);
  parameter(nodes, 'bpm', musical.bpm, now);
  parameter(nodes, 'beats', musical.beats, now);
  const harmony = isHarmonizer(effect) ? music?.keyChanges : undefined;
  if (harmony?.length) {
    if (nodes.harmony === harmony && nodes.pitch === pitch) return;
    nodes.harmony = harmony;
    nodes.pitch = pitch;
    const clock = nodes.clock ?? { position: 0, rate: 0, when: now };
    const start = Math.max(context.currentTime + (nodes.lookahead ?? 0), now, clock.when);
    scheduleHarmony(nodes, clock.position + (start - clock.when) * clock.rate, clock.rate, start);
  } else {
    if (nodes.harmony) {
      nodes.node.parameters.get('tonic')!.cancelScheduledValues(now);
      nodes.node.parameters.get('minor')!.cancelScheduledValues(now);
      nodes.harmony = undefined;
    }
    const keyTime = isHarmonizer(effect) ? Math.max(context.currentTime, now - (nodes.lookahead ?? 0)) : now;
    parameter(nodes, 'tonic', musical.tonic, keyTime);
    parameter(nodes, 'minor', musical.minor, keyTime);
  }
}

// Use the audio clock for both live and offline playback. Reschedule only
// when the source position, speed, pitch or song changes.
export function scheduleHarmony(nodes: EffectNodes, position: number, rate: number, when: number) {
  const changes = nodes.harmony;
  if (!changes?.length) return;
  when = Math.max(0, when - (nodes.lookahead ?? 0));
  const tonic = nodes.node.parameters.get('tonic')!, minor = nodes.node.parameters.get('minor')!;
  tonic.cancelScheduledValues(when);
  minor.cancelScheduledValues(when);
  const set = (key: KeyChange, time: number) => {
    tonic.setValueAtTime(transposedTonic(key, nodes.pitch ?? 0), time);
    minor.setValueAtTime(Number(key.minor), time);
  };
  set(keyAtTime(changes, position), when);
  if (rate > 0) for (const key of changes) {
    if (key.time > position) set(key, when + (key.time - position) / rate);
  }
}
// The pitch map uses the source clock at the early input. It can be ahead
// of fader automation, including when a separate harmony reader is active.
export function syncLeadClock(nodes: EffectNodes, position: number, rate: number, when: number, pitch = 0) {
  for (const [name,value] of [['leadRate',rate],['leadOffset',position-when*rate],['leadPitch',2**(pitch/12)]] as const) {
    const param = nodes.node.parameters.get(name)!;
    param.cancelScheduledValues(when);
    param.setValueAtTime(value,when);
  }
}

/** Same song position produces the same modulation phase during live/replay/export. */
export function syncAudioEffects(nodes:EffectNodes,position:number,rate:number,when:number,pitch=nodes.pitch,sourceWhen=when){
  syncLeadClock(nodes,position,rate,sourceWhen,pitch);
  nodes.clock = { position, rate, when };
  nodes.pitch = pitch;
  scheduleHarmony(nodes, position, rate, when);
  nodes.node.parameters.get('clockRate')!.cancelScheduledValues(when);
  nodes.node.parameters.get('clockOffset')!.cancelScheduledValues(when);
  nodes.node.parameters.get('clockRate')!.setValueAtTime(rate,when);
  nodes.node.parameters.get('clockOffset')!.setValueAtTime(position-when*rate,when);
}
