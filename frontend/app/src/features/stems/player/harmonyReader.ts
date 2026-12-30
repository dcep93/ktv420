import SignalsmithStretch, { type StretchNode } from 'signalsmith-stretch';
import { harmonyFrames } from './effects/harmonyTiming';
import { scheduleHarmony, syncLeadClock, type EffectNodes } from './audioEffects';
import { disposeWorkletNode } from './workletLifetime';

let nextId = 0;

/** An independent lookahead cursor for enabling harmony on a running
 * tempo/pitch processor. Never owns or transfers the song buffers. */
export class HarmonyReader {
  private effects: EffectNodes;
  private reader?: StretchNode;
  private disposed = false;
  private started = false;
  private outputLatency = 0;
  readonly seconds: number;

  constructor(effects: EffectNodes) {
    this.effects = effects;
    const rate = effects.node.context.sampleRate;
    this.seconds = harmonyFrames(rate) / rate;
  }

  async prepare(source: StretchNode, stem: number) {
    const readerId = ++nextId;
    const reader = await SignalsmithStretch(source.context, {
      numberOfInputs: 1, numberOfOutputs: 1, outputChannelCount: [2],
      processorOptions: { readerId },
    });
    this.reader = reader;
    if (this.disposed) { this.release(); return; }
    const latency = await source.shareStem(readerId, stem);
    if (this.disposed) return;
    if (latency === false) throw Error('Could not connect the harmony source.');
    this.outputLatency = latency;
    reader.connect(this.effects.node, 0, 1);
    this.effects.lookahead = this.seconds;
  }

  sync(when: number, input: number, rate: number, semitones: number) {
    if (!this.reader || !this.effects.lookahead) return;
    const scheduled = this.reader.schedule({ active: true, output: when, input, rate, semitones });
    if (!this.started) {
      this.started = true;
      // The reader itself starts with an empty synthesis window. Leave the
      // lead untouched until that window and the harmony shifter are full.
      this.effects.node.parameters.get('harmonyGate')!.setValueAtTime(1, when + this.outputLatency + this.seconds);
    }
    syncLeadClock(this.effects, input, rate, when, semitones);
    scheduleHarmony(this.effects, input, rate, when + this.seconds);
    return scheduled;
  }

  private release() {
    const reader = this.reader;
    if (reader) disposeWorkletNode(reader, () => { void reader.releaseReader(); });
    this.reader = undefined;
  }

  dispose() {
    this.disposed = true;
    this.release();
    const { node } = this.effects;
    const now = node.context.currentTime, gate = node.parameters.get('harmonyGate')!;
    gate.cancelScheduledValues(now);
    gate.setValueAtTime(0, now);
    node.port.postMessage('reset-harmony');
    this.effects.lookahead = 0;
  }
}
