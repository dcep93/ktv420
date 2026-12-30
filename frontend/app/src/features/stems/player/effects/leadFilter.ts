export const melodyStep = .01;
export const leadFrames = (rate: number) => Math.round(rate * .017);

// Average samples an integer number of melody cycles apart. The fundamental
// and its overtones add in phase, other notes tend to cancel. Symmetric taps
// keep the attack centered at a fixed delay even as the note bends.
export class LeadFilter {
  private l: Float32Array;
  private r: Float32Array;
  private cursor = 0;
  private rate: number;
  private map: Float32Array;
  private gain = 0;
  private step: number;
  readonly delay: number;
  left = 0;
  right = 0;
  hz = 0;
  constructor(rate: number, map: Float32Array) {
    this.rate = rate;
    this.map = map;
    this.delay = leadFrames(rate);
    this.step = 1 / (.005 * rate);
    this.l = new Float32Array(this.delay * 2 + 1);
    this.r = new Float32Array(this.l.length);
  }

  reset() {
    this.l.fill(0); this.r.fill(0);
    this.cursor = this.gain = this.hz = this.left = this.right = 0;
  }

  tick(left: number, right: number, time: number, pitchRatio: number) {
    const size = this.l.length;
    this.l[this.cursor] = left; this.r[this.cursor] = right;
    const center = (this.cursor + size - this.delay) % size;
    this.cursor = (this.cursor + 1) % size;
    const index = time / melodyStep, i = Math.floor(index);
    const a = this.map[i] || 0, b = this.map[i+1] || 0;
    // Interpolate vibrato but don't sweep through unrelated notes on jumps.
    const estimate = (Math.abs(a-b) < .08*a ? a + (b-a)*(index-i) : index-i < .5 ? a : b) * pitchRatio;
    const hz = estimate > 0 && estimate <= 2400 ? estimate : 0;
    if (hz) this.hz = hz;
    this.gain = Math.max(0, Math.min(1, this.gain + (hz ? this.step : -this.step)));
    if (!this.gain || !this.hz) { this.left = this.right = this.hz = 0; return; }
    const period = this.rate / this.hz;
    let l = this.l[center], r = this.r[center], weight = 1;
    for (let d = period; d < this.delay; d += period) {
      const j = Math.floor(d), frac = d - j;
      const x = d / this.delay, w = (1 - x*x) ** 2;
      const lo = (center + size - j) % size, hi = (center + j) % size;
      const prev = lo === 0 ? size-1 : lo-1, next = hi+1 === size ? 0 : hi+1;
      l += w*((1-frac)*(this.l[lo]+this.l[hi]) + frac*(this.l[prev]+this.l[next]));
      r += w*((1-frac)*(this.r[lo]+this.r[hi]) + frac*(this.r[prev]+this.r[next]));
      weight += 2*w;
    }
    this.left = l * this.gain / weight;
    this.right = r * this.gain / weight;
  }
}
