import type { EffectNodes } from './audioEffects';
import { harmonyFrames } from './effects/harmonyTiming';

// Split the same transport output before the fader. Only the harmonizer
// reads ahead. Visuals, faders and all other effects see presentation time.
export function createHarmonyRouting(context: BaseAudioContext, destinations: AudioNode[], effects: EffectNodes[]) {
  const seconds = harmonyFrames(context.sampleRate) / context.sampleRate;
  const paths = destinations.map((destination, i) => {
    const input = context.createGain(), delay = context.createDelay(.2), dry = context.createGain();
    delay.delayTime.value = seconds;
    dry.gain.value = 0;
    input.connect(delay).connect(dry).connect(destination);
    input.connect(effects[i].node, 0, 1);
    const wet = effects[i].node.parameters.get('harmonyGate')!;
    return { input, delay, dry, wet };
  });
  return {
    seconds,
    inputs: paths.map(path => path.input),
    gate(value: number, when: number) {
      for (const { dry, wet } of paths) {
        for (const param of [dry.gain, wet]) {
          param.cancelScheduledValues(when);
          param.setValueAtTime(value, when);
        }
      }
    },
    dispose() {
      for (const { input, delay, dry } of paths) {
        input.disconnect(); delay.disconnect(); dry.disconnect();
      }
    },
  };
}
