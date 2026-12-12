import type { SampleDelay } from './timeEffects';
const TAU = 2 * Math.PI;
const ratios = [0.36, 0.45, 0.64, 0.84, 1, 1.26, 1.66, 2.05, 2.6, 3.1];

/** Wide stereo sweeps. Normalize the feedback comb's expected power for
 * broadband input and limit feedback itself before the shared output ceiling. */
export class Modulation {
  private state = new Float64Array(2 * ratios.length);
  private poles = new Float64Array(2 * ratios.length);
  private loop = new Float64Array(2);
  private rate: number;
  private inputPower = 0;
  private outputPower = 0;
  private trim = 1;
  private bass = new Float64Array(2);
  private damping: number;
  private dry = 1;
  private wet = 0;
  private resonance = 0;
  constructor(rate: number) {
    this.rate = rate;
    this.damping = 1 - Math.exp((-TAU * 7800) / rate);
  }
  configure(v: number, time: number, phaser: boolean) {
    const depth = Math.sqrt(v);
    this.resonance = 0.74 * depth;
    // A delayed/all-pass signal at opposite phase cancels the source when
    // its gain relative to dry is 1 + feedback. Preserve that notch at 100%.
    const balance = depth * (1 + this.resonance);
    this.dry = 1 / Math.sqrt(1 + (balance * balance) / (1 - this.resonance ** 2));
    this.wet = this.dry * balance;
    if (!phaser) return;
    for (let c = 0; c < 2; c++) {
      const frequency = 540 * 2 ** (Math.sin(TAU * 0.22 * time + c * 0.85) * (1.5 + 1.7 * v));
      for (let i = 0; i < ratios.length; i++) {
        const k = Math.tan(Math.PI * Math.min(0.43, (frequency * ratios[i]) / this.rate));
        this.poles[c * ratios.length + i] = (k - 1) / (k + 1);
      }
    }
  }
  phaser(c: number, x: number) {
    let wet = x + this.resonance * Math.tanh(this.loop[c]);
    for (let i = 0; i < ratios.length; i++) {
      const index = c * ratios.length + i,
        a = this.poles[index];
      const y = a * wet + this.state[index];
      this.state[index] = wet - a * y;
      wet = y;
    }
    this.loop[c] = wet;
    return x * this.dry + wet * this.wet;
  }
  flanger(c: number, x: number, v: number, time: number, line: SampleDelay) {
    // Logarithmic travel from near-coincident taps to a deep metallic comb.
    const lag = 0.0011 * 2 ** ((1.6 + 2 * v) * Math.sin(TAU * 0.19 * time + c * 0.62));
    const wet = line.read(lag * this.rate);
    this.loop[c] += this.damping * (wet - this.loop[c]);
    this.bass[c] += ((TAU * 145) / this.rate) * (this.loop[c] - this.bass[c]);
    line.write(x + this.resonance * Math.tanh(this.loop[c] - 0.75 * this.bass[c]));
    return x * this.dry + wet * this.wet;
  }
  chorus(c: number, x: number, v: number, time: number, line: SampleDelay) {
    const depth = 0.0007 + 0.0055 * v;
    const a = line.read((0.016 + depth * Math.sin(TAU * 0.37 * time + c * 1.8)) * this.rate);
    const b = line.read((0.026 + depth * 0.66 * Math.sin(TAU * 0.57 * time - c * 1.4 + 2)) * this.rate);
    line.write(x);
    const angle = 1.05 * v;
    return x * Math.cos(angle) + (a + b) * Math.SQRT1_2 * Math.sin(angle);
  }
  // The moving notches can dwell on a strong partial. Use a slow, bounded
  // linked trim so the sweep stays pronounced without losing average level.
  compensation(l: number, r: number, left: number, right: number) {
    const smooth = 1 / (0.48 * this.rate);
    this.inputPower += smooth * (l * l + r * r - this.inputPower);
    this.outputPower += smooth * (left * left + right * right - this.outputPower);
    const ratio = Math.sqrt((this.inputPower + 1e-8) / (this.outputPower + 1e-8));
    this.trim += smooth * 4 * (Math.max(0.55, Math.min(1.55, ratio)) - this.trim);
    return this.trim;
  }
  reset() {
    this.state.fill(0);
    this.loop.fill(0);
    this.bass.fill(0);
    this.inputPower = this.outputPower = 0;
    this.trim = 1;
  }
}
