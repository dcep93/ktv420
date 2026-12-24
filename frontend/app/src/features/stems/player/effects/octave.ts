import { fft, ifft, getHannWindow } from '../../../local/inference/fft';
const TAU = Math.PI * 2;
const wrap = (phase:number) => phase - TAU * Math.round(phase / TAU);

const major=[0,2,4,5,7,9,11], minor=[0,2,3,5,7,8,10];

// A passing note can be outside the scale. Check where the added voice
// actually lands, keeping the current third if both choices fit.
function upperThird(note:number,scale:number[],previous:number) {
  const degree=scale.indexOf(note);
  if(degree<0){
    const first=previous||3;
    return scale.includes((note+first)%12)?first:7-first;
  }
  const next=degree+2;
  return scale[next%7]+(next>=7?12:0)-note;
}

/** Phase-vocoder layer. All buffers/twiddles are prepared off the sample loop. */
class OctaveChannel {
  readonly size:number;
  readonly hop:number;
  private mask:number;
  private window:Float32Array;
  private input:Float32Array;
  private output:Float32Array;
  private frame:Float32Array;
  private real:Float32Array;
  private imag:Float32Array;
  private restored:Float32Array;
  private restoredImag:Float32Array;
  private previous:Float64Array;
  private phases:Float64Array;
  private magnitudes:Float64Array;
  private frequencies:Float64Array;
  private initialPhase:Float64Array;
  private largest:Float64Array;
  private active:Uint8Array;
  private position=0;
  aligned=0;
  constructor(rate:number,windowSeconds:number) {
    this.size=2**Math.ceil(Math.log2(rate*windowSeconds));this.hop=this.size/4;this.mask=this.size-1;
    this.window=getHannWindow(this.size);
    this.input=new Float32Array(this.size);this.output=new Float32Array(this.size);this.frame=new Float32Array(this.size);
    this.real=new Float32Array(this.size);this.imag=new Float32Array(this.size);this.restored=new Float32Array(this.size);this.restoredImag=new Float32Array(this.size);
    const bins=this.size/2+1;
    this.previous=new Float64Array(bins);this.phases=new Float64Array(bins);this.magnitudes=new Float64Array(bins);this.frequencies=new Float64Array(bins);
    this.initialPhase=new Float64Array(bins);this.largest=new Float64Array(bins);this.active=new Uint8Array(bins);
    fft(this.real,this.imag,this.frame,this.size);ifft(this.restored,this.restoredImag,this.real,this.imag,this.size);
  }
  tick(x:number) {
    this.aligned=this.input[this.position];
    const y=this.output[this.position];this.output[this.position]=0;this.input[this.position]=x;
    this.position=(this.position+1)&this.mask;
    return y;
  }
  analyze() {
    const n=this.size;
    for(let i=0;i<n;i++)this.frame[i]=this.input[(this.position+i)&this.mask]*this.window[i];
    fft(this.real,this.imag,this.frame,n);
  }
  power(k:number) { return this.real[k]**2+this.imag[k]**2; }
  synthesize(ratio:number) {
    const n=this.size,half=n/2;
    this.magnitudes.fill(0);this.frequencies.fill(0);this.largest.fill(0);
    for(let k=0;k<=half;k++) {
      const magnitude=Math.hypot(this.real[k],this.imag[k]),phase=Math.atan2(this.imag[k],this.real[k]);
      const expected=TAU*k*this.hop/n;
      const omega=TAU*k/n+wrap(phase-this.previous[k]-expected)/this.hop;
      this.previous[k]=phase;
      const target=Math.round(k*ratio);
      if(target>half || omega*ratio>=Math.PI || omega<0)continue;
      this.magnitudes[target]+=magnitude;
      this.frequencies[target]+=magnitude*omega*ratio;
      if(magnitude>this.largest[target]){this.largest[target]=magnitude;this.initialPhase[target]=phase;}
    }
    this.real.fill(0);this.imag.fill(0);
    for(let k=0;k<=half;k++) {
      const magnitude=this.magnitudes[k];
      if(magnitude<1e-10){this.active[k]=0;continue;}
      this.phases[k]=this.active[k]?wrap(this.phases[k]+this.hop*this.frequencies[k]/magnitude):this.initialPhase[k];
      this.active[k]=1;
      const real=magnitude*Math.cos(this.phases[k]),imag=magnitude*Math.sin(this.phases[k]);
      this.real[k]=real;this.imag[k]=imag;
    }
    this.overlap();
  }
  beginHarmony() {
    // Borrow the inverse transform buffers until the shifted spectrum is ready.
    this.restored.set(this.real);this.restoredImag.set(this.imag);
    this.real.fill(0);this.imag.fill(0);
  }
  shiftPeak(start:number,end:number,offset:number,cos:number,sin:number) {
    const first=Math.max(start,-offset),last=Math.min(end,this.size/2+1-offset);
    for(let k=first;k<last;k++){
      const re=this.restored[k],im=this.restoredImag[k];
      this.real[k+offset]+=re*cos-im*sin;
      this.imag[k+offset]+=re*sin+im*cos;
    }
  }
  overlap() {
    const n=this.size;
    this.imag[0]=this.imag[n/2]=0;
    for(let k=1;k<n/2;k++){
      this.real[n-k]=this.real[k];this.imag[n-k]=-this.imag[k];
    }
    ifft(this.restored,this.restoredImag,this.real,this.imag,n);
    // Hann/Hann overlap at N/4 sums to 1.5. The dry source is never delayed.
    for(let i=0;i<n;i++)this.output[(this.position+i)&this.mask]+=this.restored[i]*this.window[i]*(2/3);
  }
  reset() {
    this.input.fill(0);this.output.fill(0);this.previous.fill(0);this.phases.fill(0);this.active.fill(0);
    this.position=0;
  }
}
export class OctaveLayer {
  private channels:OctaveChannel[];
  left=0;right=0;
  private original=0;
  private shifted=0;
  private gain=0;
  private smooth:number;
  private centers:Float64Array;
  private rotations:Float64Array;
  private shifts:Float64Array;
  private lastNote=0;
  private ratio:number;
  private countdown:number;
  private width:number;
  private peaks:Float64Array;
  private interval=0;
  private pending=0;
  constructor(rate:number,direction:1|-1,windowSeconds=.04) {
    this.smooth=1/(.16*rate);
    this.channels=[new OctaveChannel(rate,windowSeconds),new OctaveChannel(rate,windowSeconds)];
    this.ratio=direction===1?2:.5;
    this.countdown=this.channels[0].hop;
    this.width=rate/this.channels[0].size;
    this.peaks=new Float64Array(this.channels[0].size/2+1);
    this.centers=new Float64Array(this.peaks.length);
    this.rotations=new Float64Array(this.peaks.length);
    this.shifts=new Float64Array(this.peaks.length);
  }
  tick(left:number,right:number,harmony=0,tonic=0,minor=false){
    const l=this.channels[0],r=this.channels[1];
    this.left=l.tick(left);
    this.right=r.tick(right);
    if(--this.countdown===0){
      this.countdown=l.hop;
      l.analyze();r.analyze();
      if(harmony)this.harmonize(harmony,tonic,minor);
      else {l.synthesize(this.ratio);r.synthesize(this.ratio);}
    }
  }
  private harmonize(direction:number,tonic:number,isMinor:boolean) {
    // Link note selection and phase rotations. Summing powers preserves a
    // melody panned hard to one side or out of phase across the pair.
    const peaks=this.peaks, width=this.width;
    const last=Math.min(Math.floor((peaks.length-2)/3),Math.ceil(1100/width));
    peaks[0]=0;
    let total=0,peak=0;
    for(let k=1;k<peaks.length;k++){
      const power=this.channels[0].power(k)+this.channels[1].power(k);
      peaks[k]=Math.sqrt(power);
      total+=power;
      peak=Math.max(peak,peaks[k]);
    }
    const first=Math.max(2,Math.round(65/width));
    let best=1e-6,count=0,fundamental=0;
    for(let k=1;k<peaks.length-1;k++){
      const a=peaks[k-1],b=peaks[k],c=peaks[k+1];
      if(b<=a || b<c)continue;
      // Interpolate each Hann-windowed peak before smoothing the envelope.
      const center=k+2*(c-a)/(a+2*b+c);
      this.centers[count++]=center;
      if(k<first || k>last || b<peak*.12)continue;
      const score=peaks[k]+.8*Math.max(peaks[k*2-1],peaks[k*2],peaks[k*2+1])+
        .5*Math.max(peaks[k*3-1],peaks[k*3],peaks[k*3+1]);
      if(score>best){best=score;fundamental=center;}
    }
    let formantMix=0;
    if(fundamental){
      // Hold the last interval through consonants and competing pitches.
      let harmonicPower=0,seen=0;
      for(let h=1;h<=8;h++){
        const k=Math.round(fundamental*h);
        if(k+1>=peaks.length)break;
        for(let j=Math.max(seen+1,k-1);j<=k+1;j++)harmonicPower+=peaks[j]**2;
        seen=k+1;
      }
      // Ease vowel correction out as the spectrum becomes less tonal.
      formantMix=Math.min(1,Math.max(0,(harmonicPower/total-.28)/.5));
      if(formantMix>.2){
        // A small dead band keeps vibrato from toggling the chosen third.
        const pitch=69+12*Math.log2(fundamental*width/440);
        if(Math.abs(pitch-this.lastNote)>.65)this.lastNote=Math.round(pitch);
        const note=(this.lastNote-tonic+120)%12;
        const interval=upperThird(note,isMinor?minor:major,this.interval);
        if(!this.interval || this.pending===interval)this.interval=interval;
        this.pending=interval;
      }
      if(formantMix>0)this.smoothEnvelope(fundamental,peak);
    }
    if(formantMix<=.2)this.pending=0;
    const upper=2**((this.interval||4)/12);
    this.shiftHarmony(count,direction<0?upper/2:upper,formantMix);
  }
  private shiftHarmony(count:number,ratio:number,formantMix:number) {
    const l=this.channels[0],r=this.channels[1],bins=this.peaks.length;
    l.beginHarmony();r.beginHarmony();
    // Move each peak and its neighbors as a unit. Independent bin phases
    // smear attacks and can cancel one another as a singer changes pitch.
    let start=0;
    for(let i=0;i<count;i++){
      const center=this.centers[i],k=Math.round(center);
      const end=i+1<count?Math.ceil((center+this.centers[i+1])*.5):bins;
      const shift=center*(ratio-1),offset=Math.round(shift);
      // Integrate the fractional shift between frame centers. Remember it
      // across the whole region so a peak can move across bin boundaries.
      const phase=wrap(this.rotations[k]+(this.shifts[k]+shift)*Math.PI*l.hop/l.size);
      this.rotations.fill(phase,start,end);
      this.shifts.fill(shift,start,end);
      const target=k+offset;
      if(target>=0 && target<bins){
        // A whole-bin translation adds π per bin at the window midpoint.
        // Correct it and preserve the source vowel envelope at the new pitch.
        const correction=formantMix?Math.max(1/3,Math.min(3,this.peaks[target]/this.peaks[k])):1;
        const gain=1+formantMix*(correction-1);
        const scale=offset%2?-gain:gain;
        const cos=scale*Math.cos(phase),sin=scale*Math.sin(phase);
        l.shiftPeak(start,end,offset,cos,sin);
        r.shiftPeak(start,end,offset,cos,sin);
      }
      start=end;
    }
    l.overlap();r.overlap();
  }
  private smoothEnvelope(fundamentalBins:number,peak:number) {
    // Smooth across frequency, never across time. Reuse the linked spectrum
    // after pitch detection and bridge the gaps between vocal harmonics.
    const bins=this.peaks,alpha=1-Math.exp(-1/Math.max(90/this.width,fundamentalBins*.55));
    bins[0]=0;
    for(let k=1;k<bins.length;k++)bins[k]=bins[k-1]+alpha*(bins[k]-bins[k-1]);
    let level=bins[bins.length-1];
    for(let k=bins.length-1;k>=0;k--){
      level+=alpha*(bins[k]-level);
      bins[k]=level+peak*.002;
    }
    // Keep the fundamental at unity gain in both directions. A lone sine
    // has no vowel envelope and should retain its level when shifted.
    bins.fill(bins[Math.round(fundamentalBins)],0,Math.ceil(1.5*fundamentalBins));
  }
  /** Compare the wet layer against the same source window, one transform
   * behind the live input. Linked gain preserves the stereo image through rests. */
  compensate(nominal:number) {
    const l=this.channels[0].aligned,r=this.channels[1].aligned;
    this.original+=(l*l+r*r-this.original)*this.smooth;
    this.shifted+=(this.left*this.left+this.right*this.right-this.shifted)*this.smooth;
    if(!this.gain)this.gain=nominal;
    const match=Math.sqrt((this.original+1e-9)/(this.shifted+1e-9));
    const target=Math.min(nominal*1.55,Math.max(nominal*.7,match));
    this.gain+=(target-this.gain)*this.smooth*3;
    return this.gain;
  }
  reset(){
    this.channels.forEach(channel=>channel.reset());
    this.countdown=this.channels[0].hop;
    this.interval=this.pending=this.lastNote=0;
    this.shifts.fill(0);this.rotations.fill(0);
    this.gain=this.original=this.shifted=this.left=this.right=0;
  }
}
