const TAU = Math.PI * 2;
const WINDOW_SIZE = 4096;
const window = Float32Array.from({ length: WINDOW_SIZE + 1 }, (_, i) => .5 - .5 * Math.cos(TAU * i / WINDOW_SIZE));
function hann(phase: number) {
  const p = phase * WINDOW_SIZE, i = Math.min(WINDOW_SIZE - 1, Math.floor(p)), f = p - i;
  return window[i] + (window[i + 1] - window[i]) * f;
}

export class SampleDelay {
  data: Float32Array;
  index = 0;
  constructor(length: number) { this.data = new Float32Array(length); }
  read(samples: number) {
    let p = this.index - Math.max(1, Math.min(this.data.length - 2, samples));
    if (p < 0) p += this.data.length;
    const i = Math.floor(p), f = p - i;
    return this.data[i] * (1 - f) + this.data[(i + 1) % this.data.length] * f;
  }
  write(x: number) { this.data[this.index] = Math.abs(x) < 1e-20 ? 0 : x; if (++this.index === this.data.length) this.index = 0; }
  reset() { this.data.fill(0); this.index = 0; }
}

/** Windowed past phrases, not prediction: each grain reads backwards at 1×. */
export class ReverseGrains {
  private ages = new Float64Array([-1, -1, -1, -1]);
  private lengths = new Float64Array(4);
  private untilNext = 0;
  left = 0; right = 0;
  tick(lines: SampleDelay[], span: number) {
    // At most four overlapping grains even through abrupt timing changes.
    // Each grain keeps its own span; never move an audible read head mid-phrase.
    if (this.untilNext <= 0) {
      const slot = this.ages.findIndex(age => age < 0);
      if (slot >= 0) { this.ages[slot] = 0; this.lengths[slot] = Math.max(16, Math.round(span)); }
      this.untilNext = Math.max(8, Math.round(span / 2));
    }
    let left = 0, right = 0, weights = 0;
    for (let i = 0; i < this.ages.length; i++) {
      const age = this.ages[i]; if (age < 0) continue;
      const w = hann(age / this.lengths[i]);
      left += lines[0].read(1 + age * 2) * w;
      right += lines[1].read(1 + age * 2) * w;
      weights += w;
      if (++this.ages[i] >= this.lengths[i]) this.ages[i] = -1;
    }
    this.untilNext--;
    const scale = 1 / Math.max(1, weights);
    this.left = left * scale; this.right = right * scale;
  }
  reset() { this.ages.fill(-1); this.lengths.fill(0); this.untilNext = 0; this.left = this.right = 0; }
}

/** A held pair of overlapping grains. Both channels share read-head positions.
 * A zero setting continually primes the next capture without copying a loop. */
export class Freeze {
  private filled=0;
  private length:number;
  private head=0;
  private mix=0;
  private fade:number;
  private silence=0;
  private fader=1;
  left=0; right=0;
  constructor(rate:number) {
    this.length=Math.round(rate*.085);
    this.fade=1/(rate*.02);
  }
  tick(lines:SampleDelay[],l:number,r:number,amount:number,hold:boolean,sourceGain:number) {
    const span=this.length;
    // The graph applies gain before effects. Store the grain at unity gain
    // and track the current fader even while the live source is silent.
    this.fader+=(sourceGain-this.fader)*this.fade*8;
    const active=hold && this.filled>=2*span;
    this.mix=Math.min(1,Math.max(0,this.mix+(active?this.fade:-this.fade)));
    if(!this.mix) {
      this.fader=sourceGain;
      const normalize=sourceGain>1e-5?1/sourceGain:0;
      lines[0].write(l*normalize);lines[1].write(r*normalize);
      if((Math.abs(l)+Math.abs(r))*normalize<1e-5)this.silence++;
      else this.silence=0;
      this.filled=this.silence>=span?0:Math.min(this.filled+1,2*span);
      this.head=0;
      this.left=l;this.right=r;
      return;
    }
    const w=hann(.5*this.head/span),gain=this.mix*amount;
    const wet=this.fader*Math.sin(gain*Math.PI/2),dry=Math.cos(gain*Math.PI/2);
    const a=2*span-this.head,b=span-this.head;
    this.left=l*dry+(lines[0].read(a)*w+lines[0].read(b)*(1-w))*wet;
    this.right=r*dry+(lines[1].read(a)*w+lines[1].read(b)*(1-w))*wet;
    if(++this.head===span)this.head=0;
  }
  reset(){this.filled=this.mix=this.head=this.silence=0;}
}

/** Repeat the first slice of each beat, using a short ramp at every seam. */
export class Stutter {
  private elapsed=0;
  private beat=-1;
  private span=0;
  private repeats=0;
  left=0;right=0;
  tick(lines:SampleDelay[],l:number,r:number,v:number,position:number,framesPerBeat:number,rate:number) {
    const beat=Math.floor(position);
    if(beat!==this.beat || this.span===0){
      this.beat=beat;this.elapsed=0;
      this.repeats=v<.4?2:v<.8?4:8;
      this.span=framesPerBeat/this.repeats;
    }
    const slice=Math.min(this.repeats-1,Math.floor(this.elapsed/this.span));
    const age=this.elapsed-slice*this.span;
    const edge=Math.min(1,Math.max(0,Math.min(age,this.span-age)/(.004*rate)));
    const blend=slice===0?0:edge*v*1.4;
    const dry=Math.cos(blend),wet=Math.sin(blend);
    this.left=l*dry+lines[0].read(slice*this.span)*wet;
    this.right=r*dry+lines[1].read(slice*this.span)*wet;
    lines[0].write(l);lines[1].write(r);this.elapsed++;
  }
  reset(){this.span=this.elapsed=0;this.beat=-1;}
}
