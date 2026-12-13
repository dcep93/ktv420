import { fft, ifft, getHannWindow } from '../../../local/inference/fft';
const TAU = Math.PI * 2;
const wrap = (phase:number) => phase - TAU * Math.round(phase / TAU);

const major=[0,2,4,5,7,9,11], minor=[0,2,3,5,7,8,10];

/** Pick the diatonic third nearest the sung pitch. Shift every partial by
 * the same interval, keeping vibrato and the overtone series together. */
function third(midi:number,tonic:number,isMinor:boolean,direction:number) {
  const scale=isMinor?minor:major, relative=(midi-tonic+120)%12;
  let index=0, distance=12;
  for(let i=0;i<7;i++){
    const d=Math.abs(relative-scale[i]);
    if(d<distance){distance=d;index=i;}
  }
  const next=index+2*direction;
  return scale[(next+7)%7]+12*Math.floor(next/7)-scale[index];
}

/** Phase-vocoder layer. All buffers/twiddles are prepared off the sample loop. */
class OctaveChannel {
  private size:number;
  private hop:number;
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
  private countdown:number;
  private ratio:number;
  private rate:number;
  aligned=0;
  private interval=0;
  private pending=0;
  constructor(rate:number,ratio:number,windowSeconds:number) {
    this.ratio=ratio;this.rate=rate;
    this.size=2**Math.ceil(Math.log2(rate*windowSeconds));this.hop=this.size/4;this.mask=this.size-1;this.countdown=this.hop;
    this.window=getHannWindow(this.size);
    this.input=new Float32Array(this.size);this.output=new Float32Array(this.size);this.frame=new Float32Array(this.size);
    this.real=new Float32Array(this.size);this.imag=new Float32Array(this.size);this.restored=new Float32Array(this.size);this.restoredImag=new Float32Array(this.size);
    const bins=this.size/2+1;
    this.previous=new Float64Array(bins);this.phases=new Float64Array(bins);this.magnitudes=new Float64Array(bins);this.frequencies=new Float64Array(bins);
    this.initialPhase=new Float64Array(bins);this.largest=new Float64Array(bins);this.active=new Uint8Array(bins);
    fft(this.real,this.imag,this.frame,this.size);ifft(this.restored,this.restoredImag,this.real,this.imag,this.size);
  }
  tick(x:number, harmony:number, tonic:number, minor:boolean) {
    this.aligned=this.input[this.position];
    const y=this.output[this.position];this.output[this.position]=0;this.input[this.position]=x;
    this.position=(this.position+1)&this.mask;
    if(--this.countdown===0){this.process(harmony,tonic,minor);this.countdown=this.hop;}
    return y;
  }
  private harmonyRatio(direction:number,tonic:number,minor:boolean) {
    // Emphasize a fundamental reinforced by its second and third harmonics.
    const peaks=this.magnitudes, width=this.rate/this.size;
    const last=Math.min(Math.floor((peaks.length-2)/3),Math.ceil(1100/width));
    for(let k=1;k<=last*3+1;k++)peaks[k]=Math.hypot(this.real[k],this.imag[k]);
    let best=1e-6, bin=0;
    for(let k=Math.max(2,Math.round(65/width));k<=last;k++){
      if(peaks[k]<peaks[k-1] || peaks[k]<peaks[k+1]) continue;
      const score=peaks[k]+.8*Math.max(peaks[k*2-1],peaks[k*2],peaks[k*2+1])+
        .5*Math.max(peaks[k*3-1],peaks[k*3],peaks[k*3+1]);
      if(score>best){bin=k;best=score;}
    }
    if(bin && peaks[bin]>1e-6){
      const a=peaks[bin-1],b=peaks[bin],c=peaks[bin+1];
      const hz=width*(bin+.5*(a-c)/Math.min(-1e-9,a-2*b+c));
      const interval=third(Math.round(69+12*Math.log2(hz/440)),tonic,minor,direction);
      // Require two frames of agreement before changing an established voice.
      if(!this.interval || this.pending===interval)this.interval=interval;
      this.pending=interval;
    }
    return 2**((this.interval||4*direction)/12);
  }
  private process(harmony:number,tonic:number,minor:boolean) {
    const n=this.size,half=n/2;
    for(let i=0;i<n;i++)this.frame[i]=this.input[(this.position+i)&this.mask]*this.window[i];
    fft(this.real,this.imag,this.frame,n);
    const ratio=harmony?this.harmonyRatio(harmony,tonic,minor):this.ratio;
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
      this.real[k]=real;this.imag[k]=k===0||k===half?0:imag;
      if(k>0&&k<half){this.real[n-k]=real;this.imag[n-k]=-imag;}
    }
    ifft(this.restored,this.restoredImag,this.real,this.imag,n);
    // Hann/Hann overlap at N/4 sums to 1.5. The dry source is never delayed.
    for(let i=0;i<n;i++)this.output[(this.position+i)&this.mask]+=this.restored[i]*this.window[i]*(2/3);
  }
  reset() {
    this.input.fill(0);this.output.fill(0);this.previous.fill(0);this.phases.fill(0);this.active.fill(0);
    this.interval=this.pending=0;
    this.position=0;this.countdown=this.hop;
  }
}
export class OctaveLayer {
  private channels:OctaveChannel[];
  left=0;right=0;
  private original=0;
  private shifted=0;
  private gain=0;
  private smooth:number;
  constructor(rate:number,direction:1|-1,windowSeconds=.04) {
    this.smooth=1/(.16*rate);
    this.channels=[new OctaveChannel(rate,direction===1?2:.5,windowSeconds),new OctaveChannel(rate,direction===1?2:.5,windowSeconds)]; }
  tick(left:number,right:number,harmony=0,tonic=0,minor=false){
    this.left=this.channels[0].tick(left,harmony,tonic,minor);
    this.right=this.channels[1].tick(right,harmony,tonic,minor);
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
    this.gain=this.original=this.shifted=this.left=this.right=0;
  }
}
