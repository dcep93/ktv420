import { shiftChunk as quantum, shiftBlock } from './harmonyTiming';
import { stretchExports, stretchModule } from './stretch.generated';

// The four imports of the pinned Emscripten build are random_get, resize_heap,
// memcpy and abort. Only DSP phase seeding uses random_get. Keep the seed
// reproducible across live playback, replay and offline export.
function createEngine() {
  let seed = 123;
  const { exports } = new WebAssembly.Instance(stretchModule, {
    a: {
      a(pointer: number, length: number) {
        const bytes = new Uint8Array(memory.buffer, pointer, length);
        for (let i = 0; i < length; i++) {
          seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
          bytes[i] = seed >>> 24;
        }
        return 0;
      },
      b(size: number) {
        memory.grow(Math.ceil((size - memory.buffer.byteLength) / 65536));
        return 1;
      },
      c(dest: number, src: number, length: number) {
        new Uint8Array(memory.buffer).copyWithin(dest, src, src + length);
      },
      d() { throw Error('Signalsmith Stretch aborted'); },
    },
  });
  const memory = exports.e as WebAssembly.Memory;
  (exports.f as () => void)(); // static constructors
  (exports.y as () => void)(); // main
  return { memory, ...stretchExports(exports) };
}

/** Signalsmith in stereo live-input mode, with one fixed staging buffer. */
export class VoiceShift {
  private engine = createEngine();
  private inputL: Float32Array;
  private inputR: Float32Array;
  private outputL: Float32Array;
  private outputR: Float32Array;
  private index = 0;
  private rate: number;
  private transposeLimit: number;
  readonly latency: number;
  left = 0;
  right = 0;

  constructor(rate: number, block = shiftBlock(rate)) {
    this.rate = rate;
    // The shorter lead window needs the same relative high-band rolloff at
    // low sample rates as at 44.1 kHz to keep transients centered.
    this.transposeLimit = 8000 / (block < shiftBlock(rate) ? Math.max(44100, rate) : rate);
    const engine = this.engine;
    // Shorter than the buffered player's 120 ms preset. Eight overlapping
    // windows keep the live voice close to the dry attack during bends.
    engine.configure(2, block, Math.round(block / 8), 0);
    engine.reset();
    this.latency = engine.inputLatency() + engine.outputLatency() + quantum;
    const pointer = engine.setBuffers(2, quantum);
    const channel = (i: number) => new Float32Array(engine.memory.buffer, pointer + i * quantum * 4, quantum);
    this.inputL = channel(0);
    this.inputR = channel(1);
    this.outputL = channel(2);
    this.outputR = channel(3);
  }

  tick(l: number, r: number, semitones: number, baseHz: number) {
    const i = this.index;
    this.left = this.outputL[i];
    this.right = this.outputR[i];
    this.inputL[i] = l;
    this.inputR[i] = r;
    if (++this.index < quantum) return;
    this.index = 0;
    const engine = this.engine;
    engine.setTransposeSemitones(semitones, this.transposeLimit);
    engine.setFormantSemitones(0, 1);
    // Keep the envelope broader than a low fundamental. Otherwise the
    // correction can erase individual partials on low notes or stacked voices.
    engine.setFormantBase(Math.max(180, baseHz) / this.rate);
    engine.process(quantum, quantum);
  }

  reset() {
    this.engine.reset();
    this.outputL.fill(0);
    this.outputR.fill(0);
    this.left = this.right = this.index = 0;
  }
}
