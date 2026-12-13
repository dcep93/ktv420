import type { AudioEffectType } from './catalog';

// Maximum makeup gain. Leave intentional cuts audible, especially at the
// extremes of a DJ sweep. A resonant pedal can reject much more of a stem.
const limits: Partial<Record<AudioEffectType, number>> = {
  wah: 6.3,
  'envelope-filter': 2.1,
  'formant-filter': 2.8,
  telephone: 2.6,
  tone: 1.85,
  'dj-filter': 1.42,
  underwater: 1.35,
  'band-emphasis': 3.5,
  'tilt-eq': 1.85,
  'bass-boost': 1.5,
  bright: 1.5,
  warm: 1.42,
  lofi: 1.42,
  submerge: 1.42,
};

// These filters are only in the meter. Reduce the weight of sub-bass and
// give presence a little more weight, without coloring the output signal.
class Meter {
  private bass = 0;
  private body = 0;
  power(x: number, hp: number, lp: number) {
    this.bass += hp * (x - this.bass);
    const mid = x - this.bass;
    this.body += lp * (mid - this.body);
    const weighted = mid + 0.55 * (mid - this.body);
    return weighted * weighted;
  }
  reset() {
    this.bass = this.body = 0;
  }
}

// Compare the same input and output over a fraction of a second. A shared
// stereo gain follows changes of timbre, leaving attacks and faders intact.
export class FilterLevel {
  private meters = [new Meter(), new Meter(), new Meter(), new Meter()];
  private hp: number;
  private lp: number;
  private average: number;
  private release = 0;
  private attack = 0;
  private input = 0;
  private output = 0;
  private gain = 1;
  private target = 1;
  private frame = 0;
  private lastPosition = 0;
  private limit = 0;
  private minimum = 0.52;
  private rate: number;
  constructor(rate: number) {
    this.rate = rate;
    this.hp = 1 - Math.exp((-2 * Math.PI * 48) / rate);
    this.lp = 1 - Math.exp((-2 * Math.PI * 1700) / rate);
    this.average = 1 / (0.31 * rate);
  }
  select(kind: AudioEffectType) {
    this.limit = limits[kind] ?? 0;
    // Wah needs the natural rise as its resonance sweeps over a note.
    // Only lift cuts. Let that boost build slowly, then shed it quickly
    // when the pedal moves back into a strong harmonic.
    const wah = kind === 'wah';
    this.minimum = wah ? 1 : 0.52;
    this.attack = 1 / ((wah ? 0.005 : 0.028) * this.rate);
    this.release = 1 / ((wah ? 0.48 : 0.105) * this.rate);
    this.meters.forEach((m) => m.reset());
    this.lastPosition = this.frame = this.input = this.output = 0;
    this.gain = this.target = 1;
  }
  tick(l: number, r: number, wetL: number, wetR: number, position: number) {
    if (!this.limit) return 1;
    const m = this.meters,
      hp = this.hp,
      lp = this.lp;
    // Forget older measurements faster during a sweep, so the boost from a
    // deep cut cannot persist after the user opens the filter again.
    const follow = Math.min(0.02, this.average + 5 * Math.abs(position - this.lastPosition));
    this.lastPosition = position;
    this.input += follow * (m[0].power(l, hp, lp) + m[1].power(r, hp, lp) - this.input);
    this.output += follow * (m[2].power(wetL, hp, lp) + m[3].power(wetR, hp, lp) - this.output);
    if ((this.frame++ & 63) === 0) {
      const ratio = Math.sqrt((this.input + 1e-7) / (this.output + 1e-7));
      this.target = Math.max(this.minimum, Math.min(this.limit, ratio));
    }
    this.gain += (this.target - this.gain) * (this.target < this.gain ? this.attack : this.release);
    return this.gain;
  }
}
