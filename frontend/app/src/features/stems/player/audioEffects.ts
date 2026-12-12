import { musicalParameters, type SongMusic } from './effects/music';
import processorUrl from './effects/processor.ts?worker&url';
import { defaultEffectSettings, effectIds, type AudioEffectType, type EffectSettings } from './effects/catalog';
import { disposeWorkletNode } from './workletLifetime';
export * from './effects/catalog';
export type EffectNodes = { node: AudioWorkletNode };
const modules=new WeakMap<BaseAudioContext,Promise<void>>();
export function prepareAudioEffects(context:BaseAudioContext){
  let ready=modules.get(context);
  if(!ready){ready=context.audioWorklet.addModule(processorUrl);modules.set(context,ready);void ready.catch(()=>modules.delete(context));}
  return ready;
}
export function createEffectNodes(context:BaseAudioContext):EffectNodes {
  return {node:new AudioWorkletNode(context,'ktv420-effects',{numberOfInputs:1,numberOfOutputs:1,outputChannelCount:[2],channelCount:2,channelCountMode:'explicit'})};
}
export function disposeAudioEffects(nodes:EffectNodes){disposeWorkletNode(nodes.node,()=>nodes.node.port.postMessage('dispose'));}
function parameter(nodes:EffectNodes,name:string,value:number,time:number){
  const p=nodes.node.parameters.get(name)!;
  // Reapplying a mixer snapshot must not restart a tail or its smoothing.
  if(p.value!==value)p.setValueAtTime(value,time);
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
export function applyAudioEffect({context,nodes,effect,value,settings=defaultEffectSettings,tempo=1,music,pitch=0}:{context:BaseAudioContext;nodes:EffectNodes;effect:AudioEffectType;value:number;settings?:EffectSettings;tempo?:number;music?:SongMusic;pitch?:number}){
  const now=context.currentTime;
  parameter(nodes,'effect',Math.max(0,effectIds.indexOf(effect)),now);
  parameter(nodes,'amount',value,now);parameter(nodes,'bypass',settings.bypass?1:0,now);
  parameter(nodes,'tempo',tempo,now);
  const musical=musicalParameters(effect,music,pitch,settings);
  for(const [key,value] of Object.entries(musical))parameter(nodes,key,value,now);
}
/** Same song position produces the same modulation phase during live/replay/export. */
export function syncAudioEffects(nodes:EffectNodes,position:number,rate:number,when:number){
  nodes.node.parameters.get('clockRate')!.cancelScheduledValues(when);
  nodes.node.parameters.get('clockOffset')!.cancelScheduledValues(when);
  nodes.node.parameters.get('clockRate')!.setValueAtTime(rate,when);
  nodes.node.parameters.get('clockOffset')!.setValueAtTime(position-when*rate,when);
}
