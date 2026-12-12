import { SampleDelay } from './timeEffects';

const TAU = 2 * Math.PI;
const spans = [0.0297, 0.0371, 0.0411, 0.0437, 0.0479, 0.0533, 0.0593, 0.0617];
const leftSigns = [1, 1, -1, -1, 1, -1, 1, -1],
  rightSigns = [1, -1, 1, -1, -1, 1, 1, -1];

class Diffuser {
  private line: SampleDelay;
  constructor(length: number) {
    this.line = new SampleDelay(length + 2);
  }
  tick(input: number) {
    const output = this.line.read(this.line.data.length - 2) - 0.65 * input;
    this.line.write(input + 0.65 * output);
    return output;
  }
  reset() {
    this.line.reset();
  }
}

/** Asymmetric early reflections precede the original eight-line diffuse room.
 * Slow independent drift softens static resonances. The Householder feedback
 * matrix is orthogonal and every line decays at the selected room's RT60. */
export class StereoRoom {
  private rate: number;
  private lines: SampleDelay[];
  private diffusion: Diffuser[];
  private damp = new Float64Array(8);
  private feedback = new Float64Array(8);
  private lag = new Float64Array(8);
  private slope = new Float64Array(8);
  private bass = new Float64Array(2);
  private lowpass: number;
  private highpass: number;
  private frames = 0;
  left = 0;
  right = 0;
  earlyL = 0;
  earlyR = 0;
  constructor(rate: number) {
    this.rate = rate;
    this.lines = spans.map((seconds) => new SampleDelay(Math.ceil((seconds + 0.001) * rate) + 2));
    this.diffusion = [0.0047, 0.0017, 0.0053, 0.0023].map(
      (seconds) => new Diffuser(Math.round(seconds * rate))
    );
    this.lowpass = 1 - Math.exp((-TAU * 5500) / rate);
    this.highpass = 1 - Math.exp((-TAU * 85) / rate);
  }
  configure(amount: number, shimmer: boolean) {
    const decay = shimmer ? 1.8 + amount * 5 : 0.8 + amount * 3.2;
    for (let i = 0; i < 8; i++) this.feedback[i] = 10 ** ((-3 * spans[i]) / decay);
  }
  tick(l: number, r: number, delay: SampleDelay[], time: number) {
    // Keep the original bass attack in front of the room. Only the send
    // loses sub-bass, reducing buildup under sustained notes.
    this.bass[0] += this.highpass * (l - this.bass[0]);
    this.bass[1] += this.highpass * (r - this.bass[1]);
    l -= 0.85 * this.bass[0];
    r -= 0.85 * this.bass[1];
    const a = delay[0],
      b = delay[1];
    this.earlyL =
      0.15 * a.read(0.0097 * this.rate) - 0.09 * b.read(0.0161 * this.rate) + 0.07 * a.read(0.0253 * this.rate);
    this.earlyR =
      0.15 * b.read(0.0123 * this.rate) - 0.09 * a.read(0.0187 * this.rate) + 0.07 * b.read(0.0221 * this.rate);
    a.write(l);
    b.write(r);
    const dl = this.diffusion[1].tick(this.diffusion[0].tick(l));
    const dr = this.diffusion[3].tick(this.diffusion[2].tick(r));
    if ((this.frames & 31) === 0) {
      for (let i = 0; i < 8; i++) {
        const target = (spans[i] + 0.00038 * Math.sin(TAU * (0.13 + 0.023 * i) * time + 2.4 * i)) * this.rate;
        if (!this.frames) this.lag[i] = target;
        this.slope[i] = (target - this.lag[i]) / 32;
      }
    }
    this.frames++;
    let sum = 0;
    for (let i = 0; i < 8; i++) {
      this.lag[i] += this.slope[i];
      this.damp[i] += this.lowpass * (this.lines[i].read(this.lag[i]) - this.damp[i]);
      sum += this.damp[i];
    }
    this.left = this.right = 0;
    for (let i = 0; i < 8; i++) {
      this.lines[i].write((i % 2 ? dr : dl) * 0.3 + (this.damp[i] - sum * 0.25) * this.feedback[i]);
      this.left += this.damp[i] * leftSigns[i];
      this.right += this.damp[i] * rightSigns[i];
    }
  }
  reset() {
    this.lines.forEach((line) => line.reset());
    this.diffusion.forEach((filter) => filter.reset());
    this.bass.fill(0);
    this.damp.fill(0);
    this.frames = 0;
  }
}
