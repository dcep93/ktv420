import { Harmonizer } from './harmonizer';
import { FilterLevel } from './filterLevel';
import { StereoRoom } from './ambience';
import { Modulation } from './modulation';
import { OctaveLayer } from './octave';
import { SampleDelay as Delay, ReverseGrains, Freeze, Stutter } from './timeEffects';
import { isHarmonizer, effectIds, getDefaultEffectValue, type AudioEffectType } from './catalog';
const TAU=Math.PI*2;
const vowelBands=[[800,1150,2900],[400,1700,2600],[300,2200,3000],[500,800,2800],[350,650,2700]];
const vowelQ=[5,7,9];
const clamp=(x:number,a:number,b:number)=>Math.max(a,Math.min(b,x));
// Smooth unit ceiling for active processed peaks; exact dry/bypass never pass through it.
const ceiling=(x:number,dry:number)=>{
  const a=Math.abs(x),knee=Math.max(.85,Math.min(1,Math.abs(dry))),room=1-knee;
  if(a<=knee)return x;
  return Math.sign(x)*(room<1e-9?1:knee+room*Math.tanh((a-knee)/room));
};
const flush=(x:number)=>Math.abs(x)<1e-20?0:x;

/** Transposed direct-form II, with coefficients updated at control rate. */
class Filter {
  b0=1;b1=0;b2=0;a1=0;a2=0;z1=0;z2=0;
  set(type:'lowpass'|'highpass'|'bandpass'|'lowshelf'|'highshelf',frequency:number,q:number,rate:number,gain=0){
    const w=TAU*clamp(frequency,10,rate*.45)/rate,c=Math.cos(w),s=Math.sin(w),alpha=s/(2*q);
    let a0=1+alpha,a1=-2*c,a2=1-alpha,b0=1,b1=0,b2=0;
    if(type==='lowpass'){b0=(1-c)/2;b1=1-c;b2=b0;}
    else if(type==='highpass'){b0=(1+c)/2;b1=-1-c;b2=b0;}
    else if(type==='bandpass'){b0=alpha;b1=0;b2=-alpha;}
    else {
      const a=10**(gain/40),b=2*Math.sqrt(a)*s/Math.SQRT2;
      if(type==='lowshelf'){
        b0=a*((a+1)-(a-1)*c+b);b1=2*a*((a-1)-(a+1)*c);b2=a*((a+1)-(a-1)*c-b);
        a0=(a+1)+(a-1)*c+b;a1=-2*((a-1)+(a+1)*c);a2=(a+1)+(a-1)*c-b;
      }else{
        b0=a*((a+1)+(a-1)*c+b);b1=-2*a*((a-1)+(a+1)*c);b2=a*((a+1)+(a-1)*c-b);
        a0=(a+1)-(a-1)*c+b;a1=2*((a-1)-(a+1)*c);a2=(a+1)-(a-1)*c-b;
      }
    }
    this.b0=b0/a0;this.b1=b1/a0;this.b2=b2/a0;this.a1=a1/a0;this.a2=a2/a0;
  }
  tick(x:number){const y=this.b0*x+this.z1;this.z1=flush(this.b1*x-this.a1*y+this.z2);this.z2=flush(this.b2*x-this.a2*y);return y;}
  setWah(position:number,rate:number){
    // Single DC zero + resonant pole pair, as in the documented Faust/Smith
    // CryBaby model. GCB95-range sweep; this is not a transistor circuit clone.
    const w=TAU*400*5**position/rate,q=8*.25**position;
    const radius=1-w/(2*q),c=Math.cos(w),s=Math.sin(w);
    this.a1=-2*radius*c;this.a2=radius*radius;
    // Normalize at the pole angle to keep guitar-pedal voltage gain from
    // overwhelming already-mastered stems. The shared ceiling handles peaks.
    const real=1+this.a1*c+this.a2*Math.cos(2*w);
    const imaginary=-this.a1*s-this.a2*Math.sin(2*w);
    const gain=3*Math.hypot(real,imaginary)/Math.hypot(1-c,s);
    this.b0=gain;this.b1=-gain;this.b2=0;
  }
  reset(){this.z1=this.z2=0;}
}
export type EffectControl = { effect:number; amount:number; bypass:number; bpm:number; beats:number; tempo:number; tonic?:number; minor?:number; paused?:boolean; sourceGain?:number; leadTime?: number; pitchRatio?:number };
/** Bounded, allocation-free sample loop shared by the worklet and signal tests. */
export class StereoEffects {
  readonly rate:number;
  private filters=Array.from({length:6},()=>new Filter());
  private delay:Delay[];
  private room:StereoRoom;
  private filterLevel:FilterLevel;
  private harmony:Harmonizer;
  private lead?:Harmonizer;
  private harmonyMix = NaN;
  private harmonyWarmup = 0;
  private harmonyDirection = 0;
  private harmonyStep: number;
  private shimmer:OctaveLayer;
  private octaveUp:OctaveLayer;
  private octaveDown:OctaveLayer;
  private reverse=new ReverseGrains();
  private octaveDirection=1;
  private motion:Modulation;
  private freeze:Freeze;
  private stutter=new Stutter();
  private held=new Float64Array(2);
  private crushPhase=1;
  private rotaryPhase=0;
  private ringPhase=0;
  private ringStep=0;
  private lastTonic=-1;
  private repeatLow=new Float64Array(2);
  private previousInput=new Float64Array(2);
  private saturator=Array.from({length:2},()=>new Filter());
  private envelope=0;
  private effect:AudioEffectType='wah';
  private requested:AudioEffectType='wah';
  private initialized=false;
  private amount=.5;
  private gate=1;
  private bypass=0;
  private n=0;
  private coefficientAmount=NaN;
  private echoDelay=0;
  private echoFrom=0;
  private echoTarget=0;
  private echoFade=1;
  private smoothing:number;
  private attack:number;
  private release:number;
  private repeatCoefficient:number;
  private repeatBass=new Float64Array(2);
  private bassCoefficient:number;
  left=0;right=0;
  constructor(rate:number){
    this.harmony=new Harmonizer(rate);
    this.harmonyStep=1/(rate*.004);
    this.filterLevel=new FilterLevel(rate);this.shimmer=new OctaveLayer(rate,1,.02);
    this.motion=new Modulation(rate);this.freeze=new Freeze(rate);
    this.octaveUp=new OctaveLayer(rate,1);this.octaveDown=new OctaveLayer(rate,-1);
    this.rate=rate;this.smoothing=1-Math.exp(-1/(.015*rate));this.attack=1-Math.exp(-1/(.008*rate));this.release=1-Math.exp(-1/(.12*rate));
    this.repeatCoefficient=1-Math.exp(-TAU*3200/rate);this.bassCoefficient=1-Math.exp(-TAU*110/rate);
    this.delay=[new Delay(Math.ceil(rate*12.1)),new Delay(Math.ceil(rate*12.1))];
    this.room=new StereoRoom(rate);
    this.saturator.forEach(filter=>filter.set('lowpass',Math.min(16000,rate*.4),.707,rate*4));
  }
  private reset(){
    this.filterLevel.select(this.effect);
    this.filters.forEach(f=>f.reset());this.delay.forEach(d=>d.reset());this.room.reset();
    this.repeatBass.fill(0);this.motion.reset();this.repeatLow.fill(0);this.previousInput.fill(0);this.saturator.forEach(f=>f.reset());this.envelope=0;this.coefficientAmount=NaN;
    this.echoTarget=this.echoDelay=this.echoFrom=0;this.echoFade=1;
    this.freeze.reset();this.stutter.reset();this.held.fill(0);
    this.crushPhase=1;this.ringPhase=this.rotaryPhase=0;
    this.resetHarmony();this.shimmer.reset();this.octaveUp.reset();this.octaveDown.reset();this.reverse.reset();
  }
  private configure(v:number,time:number){
    const kind=this.effect,amount=Math.abs(v-.5)*2;
    if(Math.abs(v-this.coefficientAmount)<.0001 && kind!=='envelope-filter' && kind!=='phaser' && kind!=='flange' && kind!=='underwater')return;
    this.coefficientAmount=v;
    for(let c=0;c<2;c++){
      const f=this.filters[c*3],g=this.filters[c*3+1];
      switch(kind){
        case 'wah':f.setWah(v,this.rate);break;
        case 'band-emphasis':f.set('bandpass',220*(3400/220)**v,2+amount*3,this.rate);break;
        case 'envelope-filter':f.set('bandpass',250+4300*Math.sqrt(clamp(this.envelope*3,0,1))*v,1.4+v*2.6,this.rate);break;
        case 'underwater':{
          const cutoff=16000*(450/16000)**v*2**(.13*v*Math.sin(TAU*.19*time));
          f.set('lowpass',cutoff,.707+.45*v,this.rate);
          g.set('lowpass',cutoff*1.5,.707,this.rate);break;
        }
        case 'tape':f.set('lowpass',17000*.22**v,.707,this.rate);break;
        case 'distortion':f.set('highpass',65,.707,this.rate);g.set('lowpass',5400-2200*v,.707,this.rate);break;
        case 'telephone':f.set('highpass',350,.707,this.rate);g.set('lowpass',3000,.707,this.rate);break;
        case 'dj-filter':f.set(v<.5?'lowpass':'highpass',v<.5?20000*(120/20000)**amount:25*(6000/25)**amount,.707,this.rate);break;
        case 'warm':case 'lofi':case 'submerge':f.set('lowpass',18000*(180/18000)**(kind==='lofi'?amount:v),.707,this.rate);break;
        case 'tone':case 'tilt-eq':f.set('lowshelf',350,.707,this.rate,-(v*2-1)*6);g.set('highshelf',2200,.707,this.rate,(v*2-1)*6);break;
        case 'bass-boost':f.set('lowshelf',180,.707,this.rate,(v*2-1)*9);break;
        case 'bright':f.set('highshelf',3500,.707,this.rate,(v*2-1)*9);break;
        case 'formant-filter':{
          const p=clamp((v-.2)*5,0,4),a=Math.floor(p),b=Math.min(4,a+1),t=p-a;
          for(let band=0;band<3;band++)this.filters[c*3+band].set('bandpass',vowelBands[a][band]*(1-t)+vowelBands[b][band]*t,vowelQ[band],this.rate);
          break;
        }
      }
    }
    if(kind==='phaser'||kind==='flange')this.motion.configure(v,time,kind==='phaser');
    if(kind==='reverb'||kind==='shimmer-reverb')this.room.configure(v,kind==='shimmer-reverb');
  }
  // Saturate and band-limit only recirculating audio. The first echo keeps
  // the original timing and attack even with substantial feedback.
  private repeat(c:number,x:number) {
    this.repeatLow[c]+=this.repeatCoefficient*(x-this.repeatLow[c]);
    this.repeatBass[c]+=this.bassCoefficient*(this.repeatLow[c]-this.repeatBass[c]);
    return Math.tanh(this.repeatLow[c]-.82*this.repeatBass[c]);
  }
  setMelody(map: Float32Array) {
    this.lead = new Harmonizer(this.rate, map);
    if (this.effect === 'lead-harmonizer') this.harmonyWarmup = this.lead.latency;
  }
  resetHarmony(){
    this.lead?.reset();
    this.harmony.reset();
    this.harmonyMix=NaN;
    this.harmonyWarmup=0;
    this.harmonyDirection=0;
  }
  tick(l:number,r:number,control:EffectControl,time:number,earlyL=l,earlyR=r,harmonyGain=1,harmonyReady=1){
    l=Number.isFinite(l)?l:0;r=Number.isFinite(r)?r:0;
    this.requested=effectIds[Math.round(control.effect)]??'wah';
    const target=clamp(Number.isFinite(control.amount)?control.amount:.5,0,1);
    if(!this.initialized){this.initialized=true;this.effect=this.requested;this.filterLevel.select(this.effect);this.amount=target;this.bypass=control.bypass?1:0;}
    // Fade through the dry signal before replacing any delay/filter state.
    if(this.requested!==this.effect){
      const fromNeutral = this.effect==='wah' && Math.abs(this.amount-.5)<1e-7 && isHarmonizer(this.requested);
      this.gate=fromNeutral?0:Math.max(0,this.gate-1/(this.rate*.02));
      if(this.gate===0){
        this.effect=this.requested;this.reset();this.amount=target;
        if(isHarmonizer(this.effect))this.harmonyWarmup=this.harmony.latency;
      }
    }
    else this.gate=Math.min(1,this.gate+1/(this.rate*.02));
    // Don't apply the new harmony slider to the outgoing filter.
    if(this.requested===this.effect || !isHarmonizer(this.requested))
      this.amount+=(target-this.amount)*this.smoothing;
    this.bypass+=((control.bypass?1:0)-this.bypass)*this.smoothing;
    const level=Math.max(Math.abs(l),Math.abs(r));this.envelope+=(level-this.envelope)*(level>this.envelope?this.attack:this.release);
    if((this.n++&(this.effect==='underwater'?3:15))===0 || !Number.isFinite(this.coefficientAmount))this.configure(this.amount,time);
    const v=this.amount,kind=this.effect,bipolar=getDefaultEffectValue(kind)===.5;
    let strength=bipolar?Math.abs(v-.5)*2:v;
    let outL=l,outR=r;
    if(isHarmonizer(kind)){
      const layer=kind==='lead-harmonizer' ? this.lead : this.harmony;
      // Keep the dry path playing while the worker builds the first pitch map.
      if (!layer) { this.left=l; this.right=r; return; }
      // Let the old voice play at unity while this stem fills its own
      // window, even when another stem already has lookahead running.
      const value=this.requested===kind?target:v;
      const direction=value===.5 ? this.harmonyDirection || 1 : value<.5 ? -1 : 1;
      if(this.harmonyDirection && direction!==this.harmonyDirection)this.harmonyWarmup=layer.latency;
      this.harmonyDirection=direction;
      layer.tick(earlyL,earlyR,direction,control.tonic,!!control.minor,control.leadTime ?? time,control.tempo,control.pitchRatio);
      const ready=harmonyReady && !this.harmonyWarmup;
      if(this.harmonyWarmup)this.harmonyWarmup--;
      // A pre-rolled start has no preceding dry signal to fade. For a live
      // change, slew the equal-power angle over at most 4 ms to avoid clicks.
      const desired=ready?Math.abs(value-.5)*2:0;
      if(!Number.isFinite(this.harmonyMix)){
        if(ready || l || r)this.harmonyMix=desired;
      }else{
        this.harmonyMix+=clamp(desired-this.harmonyMix,-this.harmonyStep,this.harmonyStep);
      }
      strength=harmonyReady && Number.isFinite(this.harmonyMix) ? this.harmonyMix : 0;
      const dry=Math.sin((1-strength)*Math.PI/2),wet=Math.sin(strength*Math.PI/2)*harmonyGain;
      outL=l*dry+layer.left*wet;outR=r*dry+layer.right*wet;
    }else if(kind==='octave'){
      const direction=v<.5?-1:1,layer=direction<0?this.octaveDown:this.octaveUp;
      if(direction!==this.octaveDirection){layer.reset();this.octaveDirection=direction;}
      layer.tick(l,r);
      const dry=1-strength*.85;
      const wet=Math.sqrt(1-dry*dry)*layer.compensate(direction>0?1.55:1);
      outL=l*dry+layer.left*wet;outR=r*dry+layer.right*wet;
    }else if(kind==='freeze'){
      this.freeze.tick(this.delay,l,r,v,target>0&&!control.paused&&!control.bypass,control.sourceGain??1);
      outL=this.freeze.left;outR=this.freeze.right;
    }else if(kind==='stutter'){
      if(control.paused){
        this.stutter.reset();
        outL=outR=0;
      }else{
        this.stutter.tick(this.delay,l,r,v,time*control.bpm/60,this.rate*60/control.bpm/control.tempo,this.rate);
        outL=this.stutter.left;outR=this.stutter.right;
      }
    }else if(kind==='ring-mod'){
      const tonic=control.tonic??0;
      if(tonic!==this.lastTonic){
        this.ringStep=TAU*130.8128*2**(tonic/12)/this.rate;
        this.lastTonic=tonic;
      }
      this.ringPhase=(this.ringPhase+this.ringStep)%TAU;
      const modulation=Math.cos(v*Math.PI/2)+Math.SQRT2*Math.sin(this.ringPhase)*Math.sin(v*Math.PI/2);
      outL=l*modulation;outR=r*modulation;
    }else if(kind==='bitcrusher'){
      if(this.crushPhase>=1){
        this.crushPhase-=1;
        // Quantize relative to the linked envelope so even a quiet stem can
        // use the lowest resolution without vanishing below one step.
        const step=Math.max(this.envelope,level,1e-7)/2**(13-11*v);
        this.held[0]=Math.round(l/step)*step;
        this.held[1]=Math.round(r/step)*step;
      }
      this.crushPhase+=Math.min(1,44000*.046**v/this.rate);
      outL=l*(1-v)+this.held[0]*v;outR=r*(1-v)+this.held[1]*v;
    }else if(kind==='reverse-echo'){
      const span=clamp(60/clamp(control.bpm,40,240)*control.beats/clamp(control.tempo,.5,2),.02,6)*this.rate;
      this.reverse.tick(this.delay,span);
      const feedback=.15+.3*v;
      this.delay[0].write(l+this.repeat(0,this.reverse.left)*feedback);
      this.delay[1].write(r+this.repeat(1,this.reverse.right)*feedback);
      outL=l*(1-.15*v)+this.reverse.left*.85*v;outR=r*(1-.15*v)+this.reverse.right*.85*v;
    }else if(kind==='reverb'||kind==='shimmer-reverb'){
      const room=this.room;
      room.tick(l,r,this.delay,time);
      if(kind==='shimmer-reverb'){
        // Feed the first reflections and the diffuse room into one shorter
        // octave window. Nothing transposed goes back into the feedback loop.
        this.shimmer.tick(room.earlyL*.55+room.left*.2,room.earlyR*.55+room.right*.2);
        const lift=1.1+.14*v;
        outL=l*(1-.06*v)+(.52*room.earlyL+room.left*.067+this.shimmer.left*lift)*v;
        outR=r*(1-.06*v)+(.52*room.earlyR+room.right*.067+this.shimmer.right*lift)*v;
      }else{
        outL=l*(1-.12*v)+(room.earlyL+room.left*.25)*v;
        outR=r*(1-.12*v)+(room.earlyR+room.right*.25)*v;
      }
    }else for(let c=0;c<2;c++){
      const x=c?r:l,f=this.filters[c*3],g=this.filters[c*3+1];let y=x;
      switch(kind){
        case 'wah':y=f.tick(x);break;
        case 'band-emphasis':y=x*(1-.85*strength)+f.tick(x)*.85*strength;break;
        case 'underwater':{
          const filtered=g.tick(f.tick(x)),line=this.delay[c];
          // Shared phase preserves mono placement. Feed-forward motion adds no
          // feedback tail; playback time makes replay/export deterministic.
          const lag=(.0043+.0035*v*Math.sin(TAU*.29*time))*this.rate;
          const delayed=line.read(lag);line.write(filtered);
          // Fully wet avoids comb cancellation of bass against its delayed copy.
          const wet=delayed;
          const fade=Math.min(1,v/.15),engage=fade*fade*(3-2*fade);
          y=x*(1-engage)+wet*engage;break;
        }
        case 'telephone':y=x*(1-v)+g.tick(f.tick(x))*v;break;
        case 'dj-filter':case 'warm':case 'lofi':case 'submerge':y=x*(1-Math.min(1,strength*8))+f.tick(x)*Math.min(1,strength*8);break;
        case 'tone':case 'tilt-eq':y=g.tick(f.tick(x))*10**(-strength*2/20);break;
        case 'bass-boost':case 'bright':y=f.tick(x)*10**(-Math.max(0,v*2-1)*3/20);break;
        case 'envelope-filter':{const engage=Math.sqrt(v);y=x*(1-engage*.55)+f.tick(x)*engage*2.1;break;}
        case 'formant-filter':{const wet=f.tick(x)*.85+g.tick(x)*.55+this.filters[c*3+2].tick(x)*.35,mix=Math.min(1,v/.15);y=x*(1-.85*mix)+wet*mix*3;break;}
        case 'delay-pedal':{
          const targetDelay=clamp(60/clamp(control.bpm,40,240)*control.beats/clamp(control.tempo,.5,2),.02,6)*this.rate;
          if(c===0 && Math.abs(targetDelay-this.echoTarget)>.01){this.echoFrom=this.echoDelay || targetDelay;this.echoTarget=targetDelay;this.echoFade=0;}
          const d=this.delay[c],wet=d.read(this.echoFrom)*(1-this.echoFade)+d.read(this.echoTarget)*this.echoFade;
          const feedback=.15+.46*v;
          // A quieter off-beat answer sits behind the centered first echo.
          // Use independent taps so a hard-panned stem stays on its own side.
          const offset=c?1.75:1.5;
          const answer=d.read(this.echoFrom*offset)*(1-this.echoFade)+d.read(this.echoTarget*offset)*this.echoFade;
          d.write(x+this.repeat(c,wet)*feedback);
          y=x*(1-.2*v)+wet*.75*v+answer*.19*v*v;
          if(c===1){this.echoFade=Math.min(1,this.echoFade+1/(this.rate*.04));this.echoDelay=this.echoFrom*(1-this.echoFade)+this.echoTarget*this.echoFade;}
          break;
        }
        case 'chorus':y=this.motion.chorus(c,x,v,time,this.delay[c]);break;
        case 'flange':y=this.motion.flanger(c,x,v,time,this.delay[c]);break;
        case 'phaser':y=this.motion.phaser(c,x);break;
        case 'tape':{
          const wow=.0018*Math.sin(TAU*.61*time)+.00014*Math.sin(TAU*6.8*time);
          const wet=this.delay[c].read((.0024+v*wow)*this.rate);
          this.delay[c].write(f.tick(Math.tanh(x*(1+2*v))/(1+1.6*v)));
          const mix=Math.min(1,4*v);
          y=x*(1-mix)+wet*mix;break;
        }
        case 'rotary':{
          if(c===0)this.rotaryPhase=(this.rotaryPhase+TAU*(.2+2*v*v)/this.rate)%TAU;
          const phase=this.rotaryPhase+c*Math.PI;
          const wet=this.delay[c].read((.0012+.00072*Math.sin(phase))*this.rate);
          this.delay[c].write(x);
          const mix=Math.min(1,2*v);
          y=x*(1-mix)+wet*mix*(1+.76*v*Math.cos(phase))/Math.sqrt(1+.29*v*v);
          break;
        }
        case 'distortion':{
          const input=f.tick(x),scale=Math.max(.00001,this.envelope);
          const drive=(1+9*v*v)/scale;
          let wet=0;
          for(let step=1;step<=4;step++){
            const sample=this.previousInput[c]+(input-this.previousInput[c])*step/4;
            wet=this.saturator[c].tick(clamp(sample*drive,-1,1));
          }
          this.previousInput[c]=input;
          y=x*(1-v)+g.tick(wet)*scale*(1.05-.45*v)*v;break;
        }
        case 'saturation':{
          const drive=1+v*7,normal=Math.tanh(drive*.25)/.25;
          // Four substeps with a reconstruction filter reduce waveshaping aliases.
          let wet=0;
          for(let step=1;step<=4;step++)wet=this.saturator[c].tick(Math.tanh((this.previousInput[c]+(x-this.previousInput[c])*step/4)*drive)/normal);
          this.previousInput[c]=x;y=x*(1-v)+wet*v;break;
        }
      }
      if(c===0)outL=y;else outR=y;
    }
    if(kind==='phaser'||kind==='flange'||kind==='chorus'||kind==='distortion'||kind==='saturation'){
      const gain=1+(this.motion.compensation(l,r,outL,outR)-1)*Math.min(1,strength*6);
      outL*=gain;outR*=gain;
    }
    // Meter the fully engaged pedal even at center. Otherwise the gain
    // learned off-band would also amplify the dry signal on the way back.
    const trim=this.filterLevel.tick(l,r,outL,outR,v);
    if(kind==='wah'){
      const blend=Math.min(1,strength/.12),engage=blend*blend*(3-2*blend);
      // The two paths are only partly correlated. Recover the ~2 dB dip
      // halfway through the short transition without changing either end.
      const crossfade=1/Math.sqrt(1-1.5*engage*(1-engage));
      outL=(l+(outL*trim-l)*engage)*crossfade;outR=(r+(outR*trim-r)*engage)*crossfade;
    }else{
      const gain=1+(trim-1)*Math.min(1,strength*8);
      outL*=gain;outR*=gain;
    }
    const mix=this.gate*(1-this.bypass);
    // At neutral use the exact dry samples (filters still keep their state warm).
    if(strength<1e-7 || mix<1e-7){this.left=l;this.right=r;return;}
    this.left=l+(ceiling(outL,l)-l)*mix;this.right=r+(ceiling(outR,r)-r)*mix;
    if(!Number.isFinite(this.left)||!Number.isFinite(this.right)){this.reset();this.left=l;this.right=r;}
  }
}
