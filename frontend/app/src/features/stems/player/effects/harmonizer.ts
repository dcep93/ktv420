import { PitchEstimator } from '../visuals/pitchAnalysis';
import { VoiceShift } from './voiceShift';

const major = [0, 2, 4, 5, 7, 9, 11], minor = [0, 2, 3, 5, 7, 8, 10];

// A passing note can be outside the scale. Check where the added voice
// actually lands, keeping the current third if both choices fit.
function upperThird(note: number, scale: number[], previous: number) {
  const degree = scale.indexOf(note);
  if (degree < 0) {
    const first = previous || 3;
    return scale.includes((note + first) % 12) ? first : 7 - first;
  }
  const next = degree + 2;
  return scale[next % 7] + (next >= 7 ? 12 : 0) - note;
}

// Track the repetition rate of the sung waveform. A changing vowel can
// make a high overtone much louder than the note the singer is holding.
export class Harmonizer {
  private pitch = new PitchEstimator();
  private shift: VoiceShift;
  private rate: number;
  private historyL: Float32Array;
  private historyR: Float32Array;
  private frame: Float32Array;
  private cursor = 0;
  private hop: number;
  private countdown: number;
  private baseHz = 0;
  private lastNote = 0;
  private interval = 0;
  private pending = 0;
  private confirmations = 0;
  private semitones = 0;
  private glide: number;
  private dryPower = 0;
  private wetPower = 0;
  private gain = 1;
  private smooth: number;
  readonly latency: number;
  left = 0;
  right = 0;

  constructor(rate: number) {
    this.rate = rate;
    this.shift = new VoiceShift(rate);
    this.latency = this.shift.latency;
    this.historyL = new Float32Array(this.latency);
    this.historyR = new Float32Array(this.latency);
    this.frame = new Float32Array(Math.round(rate * .04));
    this.hop = this.countdown = Math.round(rate * .008);
    this.glide = 1 - Math.exp(-1 / (.009 * rate));
    this.smooth = 1 / (.16 * rate);
  }

  private detect(tonic: number, isMinor: boolean) {
    const size = this.frame.length;
    const start = this.cursor + this.latency - size;
    let l = 0, r = 0;
    for (let i = 0; i < size; i++) {
      const j = (start + i) % this.latency;
      l += this.historyL[j] ** 2;
      r += this.historyR[j] ** 2;
    }
    // Share one decision for both channels, including out-of-phase vocals.
    const source = l >= r ? this.historyL : this.historyR;
    for (let i = 0; i < size; i++) this.frame[i] = source[(start + i) % this.latency];
    const hz = this.pitch.estimate(this.frame, this.rate, true);
    if (!hz || hz < 65 || hz > 1100) {
      this.confirmations = 0;
      return;
    }
    const pitch = 69 + 12 * Math.log2(hz / 440);
    if (Math.abs(pitch - this.lastNote) > .65) this.lastNote = Math.round(pitch);
    const note = (this.lastNote - tonic + 120) % 12;
    const third = upperThird(note, isMinor ? minor : major, this.interval);
    // Let the singer's slides and vibrato pass through. Change the interval
    // only after three consistent readings, then glide into the new third.
    this.confirmations = this.pending === third ? this.confirmations + 1 : 1;
    this.pending = third;
    if (!this.interval || this.confirmations >= 3) this.interval = third;
    this.baseHz = this.baseHz ? this.baseHz + .25 * (hz - this.baseHz) : hz;
  }

  tick(l: number, r: number, direction: number, tonic = 0, isMinor = false) {
    const i = this.cursor;
    const power = this.historyL[i] ** 2 + this.historyR[i] ** 2;
    this.historyL[i] = l;
    this.historyR[i] = r;
    this.cursor = (i + 1) % this.latency;
    if (--this.countdown === 0) {
      this.countdown = this.hop;
      this.detect(tonic, isMinor);
    }
    const target = (this.interval || 4) - (direction < 0 ? 12 : 0);
    if (!this.semitones || Math.sign(target) !== Math.sign(this.semitones)) this.semitones = target;
    this.semitones += this.glide * (target - this.semitones);
    this.shift.tick(l, r, this.semitones, this.baseHz);
    this.left = this.shift.left;
    this.right = this.shift.right;
    // Match the wet voice to the same instant in the source. A single slow,
    // bounded correction preserves both the stereo image and natural accents.
    this.dryPower += (power - this.dryPower) * this.smooth;
    this.wetPower += (this.left ** 2 + this.right ** 2 - this.wetPower) * this.smooth;
    const match = Math.sqrt((this.dryPower + 1e-9) / (this.wetPower + 1e-9));
    this.gain += (Math.min(1.55, Math.max(.7, match)) - this.gain) * this.smooth * 3;
    this.left *= this.gain;
    this.right *= this.gain;
  }

  reset() {
    this.historyL.fill(0);
    this.historyR.fill(0);
    this.shift.reset();
    this.countdown = this.hop;
    this.cursor = this.baseHz = this.lastNote = this.semitones = 0;
    this.interval = this.pending = this.confirmations = 0;
    this.dryPower = this.wetPower = this.left = this.right = 0;
    this.gain = 1;
  }
}
