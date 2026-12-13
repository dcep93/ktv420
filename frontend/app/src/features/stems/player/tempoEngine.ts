import SignalsmithStretch, { type StretchNode } from 'signalsmith-stretch';
import processorUrl from 'signalsmith-stretch?url';
import { SongClock, validPitch, validTempo } from './tempo';
import { copyStemChannels, type YieldToPlayer } from './prepareStem';
import { PlaybackEnd } from './playbackEnd';
import { disposeWorkletNode } from './workletLifetime';
// Use the immutable hosted module, never generated JS or a third-party runtime URL.
SignalsmithStretch.moduleUrl = processorUrl;
export class TempoEngine {
  private clock: SongClock;
  private tempo = 1;
  private pitch = 0;
  private disposed = false;
  private failed = false;
  private running = false;
  private sources: AudioBufferSourceNode[] = [];
  private buffers: AudioBuffer[] = [];
  private destinations: AudioNode[] = [];
  private splitter: ChannelSplitterNode | null = null;
  private connected = false;
  private gates: GainNode[] = [];
  private routes: AudioNode[] = [];
  private context: BaseAudioContext;
  private node: StretchNode;
  private duration: number;
  private completion: PlaybackEnd;
  private outputDelaySeconds: number;
  private scheduledStart = 0;
  private constructor(context: BaseAudioContext, node: StretchNode, duration: number, ended: () => void, outputDelaySeconds: number) {
    this.context=context; this.node=node; this.duration=duration;
    this.clock = new SongClock(() => context.currentTime);
    this.completion = new PlaybackEnd(context, ended);
    this.outputDelaySeconds = outputDelaySeconds;
  }
  static async create(context: BaseAudioContext, buffers: AudioBuffer[], destinations: AudioNode[], fail: (message: string) => void, ended = () => {}, outputDelaySeconds = 0, yieldToPlayer?: YieldToPlayer) {
    if (!buffers.length || buffers.length !== destinations.length) throw new Error('Incomplete stem buffers.');
    const length = buffers[0].length;
    if (buffers.some(b => b.sampleRate !== context.sampleRate || b.length !== length)) throw new Error('Stem lengths or sample rates do not match.');
    const node = await SignalsmithStretch(context, { numberOfInputs: 1, numberOfOutputs: 1, outputChannelCount: [buffers.length * 2], channelInterpretation: 'discrete' });
    let engine: TempoEngine | undefined;
    try {
      const next = new TempoEngine(context, node, buffers[0].duration, ended, outputDelaySeconds);
      engine = next;
      node.onprocessorerror = () => { next.failed = true; next.pause(); fail('Audio processing stopped. Reload the player to retry.'); };
      // One multichannel processor shares its time map across every stereo stem.
      const splitter = context.createChannelSplitter(buffers.length * 2);
      next.splitter = splitter; next.buffers=buffers; next.destinations=destinations; next.routes.push(splitter);
      destinations.forEach((destination, index) => {
        const merger = context.createChannelMerger(2);
        next.routes.push(merger);
        const gate = context.createGain();
        next.gates.push(gate); next.routes.push(gate);
        splitter.connect(merger, index * 2, 0); splitter.connect(merger, index * 2 + 1, 1);
        gate.gain.value = 0; merger.connect(gate); gate.connect(destination);
      });
      // Channel copies may fail under memory pressure, so they must be covered
      // by the same cleanup as the worklet upload and graph construction.
      const channels = await copyStemChannels(buffers, yieldToPlayer);
      await node.addBuffers(channels, channels.map(channel => channel.buffer));
      return next;
    } catch (error) {
      if (engine) engine.dispose();
      else disposeWorkletNode(node, () => {});
      throw error;
    }
  }
  get position() { return Math.min(this.duration, this.clock.position); }
  positionAt(contextTime: number) { return Math.min(this.duration, this.clock.positionAt(contextTime)); }
  private get neutral() { return this.tempo === 1 && this.pitch === 0; }
  private stopNative() { this.sources.forEach(source => { source.stop(); source.disconnect(); }); this.sources=[]; }
  private startNative(position: number, when: number) {
    this.sources = this.buffers.map((buffer,i) => { const source=this.context.createBufferSource(); source.buffer=buffer; source.connect(this.destinations[i]); source.start(when,position); return source; });
  }
  private connectProcessor() { if (!this.connected && this.splitter) { this.node.connect(this.splitter); this.connected=true; } }
  private gate(value: number, when: number) { this.gates.forEach(gate => { gate.gain.cancelScheduledValues(this.context.currentTime); gate.gain.setValueAtTime(value,when); }); }
  async start(position: number) {
    if (this.disposed || this.failed) throw new Error('Audio processor is unavailable. Reload the player.');
    this.stopNative();
    const when = this.context.currentTime + .02;
    this.scheduledStart = when;
    this.clock.start(position, this.tempo, when); this.running=true;
    this.completion.schedule(this.clock.endTime(this.duration) + this.outputDelaySeconds);
    if (this.neutral) { this.node.disconnect(); this.connected=false; this.startNative(position,when); return; }
    this.connectProcessor(); this.gate(0,this.context.currentTime);this.gate(1,when);
    await this.node.schedule({ output: when, input: position, rate: this.tempo, semitones: this.pitch, active: true });
  }
  set(tempo: number, pitch: number) {
    if (!validTempo(tempo) || !validPitch(pitch)) throw new Error('Invalid tempo or pitch.');
    if (tempo === this.tempo && pitch === this.pitch) return;
    const wasNeutral=this.neutral, position=this.clock.position;
    this.clock.changeRate(tempo); this.tempo=tempo; this.pitch=pitch;
    if (!this.running) return;
    // A control change during the 20 ms lead-in must retain the scheduled start.
    const when = Math.max(this.context.currentTime, this.scheduledStart);
    this.completion.schedule(this.clock.endTime(this.duration) + this.outputDelaySeconds);
    if (this.neutral) {
      const update = this.node.schedule({ active:false }); this.gate(0,this.context.currentTime);
      this.node.disconnect();this.connected=false;this.startNative(position,when);
      return update;
    } else {
      if (wasNeutral) this.stopNative();
      this.connectProcessor();this.gate(1,when);
      return this.node.schedule({ output:when,input:position,rate:tempo,semitones:pitch,active:true });
    }
  }
  pause() {
    this.completion.cancel();
    const position=this.clock.pause();this.running=false;this.stopNative();
    if (!this.disposed) { void this.node.schedule({ active:false,output:this.context.currentTime });this.gate(0,this.context.currentTime);this.node.disconnect();this.connected=false; }
    return Math.min(this.duration,position);
  }

  dispose() {
    if (this.disposed) return;
    this.disposed = true;
    this.node.onprocessorerror = null;
    this.buffers = []; this.destinations = [];
    const routes = this.routes;
    this.routes = []; this.gates = []; this.splitter = null; this.connected = false;
    try { this.pause(); this.completion.dispose(); }
    finally {
      try { routes.forEach(node => node.disconnect()); }
      finally { disposeWorkletNode(this.node, () => { void this.node.dropBuffers().catch(() => {}); }); }
    }
  }
}
