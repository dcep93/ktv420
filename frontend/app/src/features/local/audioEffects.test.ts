import test from 'node:test';
import assert from 'node:assert/strict';
import { StereoEffects, type EffectControl } from '../stems/player/effects/dsp';
import { audioEffectOptions, effectIds, getDefaultEffectValue, type AudioEffectType, validEffectSettings } from '../stems/player/effects/catalog';
import { validSnapshot } from './recording';
const rate=16000;
function control(effect:AudioEffectType,amount:number):EffectControl{return {effect:effectIds.indexOf(effect),amount,bypass:0,bpm:120,beats:.5,tempo:1};}
function render(effect:AudioEffectType,amount:number,seconds=1,frequency=1000,amplitude=.2){
 const dsp=new StereoEffects(rate),c=control(effect,amount),left=new Float32Array(rate*seconds),right=new Float32Array(left.length);
 for(let i=0;i<left.length;i++){const input=amplitude*Math.sin(2*Math.PI*frequency*i/rate);dsp.tick(input,input,c,i/rate);left[i]=dsp.left;right[i]=dsp.right;}
 return {left,right};
}
const rms=(data:Float32Array,start=0)=>Math.sqrt(data.subarray(start).reduce((sum,x)=>sum+x*x,0)/(data.length-start));
test('every visible effect is exactly transparent at neutral and bypass',()=>{
 for(const option of audioEffectOptions){
  const dsp=new StereoEffects(rate),c=control(option.value,getDefaultEffectValue(option.value));
  for(let i=0;i<300;i++){const l=Math.sin(i)*.2,r=Math.cos(i)*.1;dsp.tick(l,r,c,i/rate);assert.equal(dsp.left,l);assert.equal(dsp.right,r);}
  const bypass=new StereoEffects(rate);c.amount=.9;c.bypass=1;
  for(let i=0;i<300;i++){const l=Math.sin(i)*.2; bypass.tick(l,-l,c,i/rate);assert.equal(bypass.left,l);assert.equal(bypass.right,-l);}
 }
});
// Feed two equal tones on opposite channels. The stereo gain is shared, so
// their relative level measures the filter shape independently of makeup gain.
function compareTones(effect:AudioEffectType,amount:number,first:number,second:number,amplitude=.05,sampleRate=rate){
 const dsp=new StereoEffects(sampleRate),c=control(effect,amount);
 let left=0,right=0;
 for(let i=0;i<sampleRate;i++){
  const t=i*2*Math.PI/sampleRate;
  dsp.tick(amplitude*Math.sin(t*first),amplitude*Math.sin(t*second),c,i/sampleRate);
  if(i>=sampleRate/2){left+=dsp.left**2;right+=dsp.right**2;}
 }
 return Math.sqrt(left/right);
}
test('Wah keeps a focused pedal resonance under shared stereo makeup gain',()=>{
 for(const amount of [0,.1,.25,.75,.9,1]){
  const frequency=400*5**amount;
  const contrast=compareTones('wah',amount,frequency,frequency/4);
  assert.ok(contrast>5,`Wah ${amount}: resonance to off-band ratio ${contrast}`);
 }
});
test('all effect IDs remain finite with controlled test-tone gain',()=>{
 for(const effect of effectIds)for(const amount of [.25,.75,1]){
  const {left,right}=render(effect,amount,.25);
  for(let i=0;i<left.length;i++){assert.ok(Number.isFinite(left[i])&&Number.isFinite(right[i]),effect);assert.ok(Math.abs(left[i])<.65,effect);}
 }
});
test('chorus creates stereo difference; envelope filter follows input dynamics',()=>{
 const {left,right}=render('chorus',1);
 assert.ok(rms(left.map((x,i)=>x-right[i]),rate/2)>.01);
 const quiet=compareTones('envelope-filter',1,3000,1000,.01);
 const loud=compareTones('envelope-filter',1,3000,1000,.2);
 assert.ok(loud>quiet*1.5,`${loud} > ${quiet}`);
});
test('echo interval is independent of amount and tracks supplied BPM and tempo',()=>{
 for(const [amount,tempo,bpm] of [[.3,1,120],[.9,1,120],[.9,1.5,120],[.9,1,90]]){
  const dsp=new StereoEffects(rate),c={...control('delay-pedal',amount),tempo,bpm};let first=-1;
  for(let i=0;i<rate;i++){dsp.tick(i===0?.2:0,0,c,i/rate);if(i>10&&Math.abs(dsp.left)>1e-6&&first<0)first=i;}
  assert.ok(Math.abs(first-rate*60/bpm*.5/tempo)<=1,`${first}`);
 }
});
test('reverb retains a finite tail while amount changes; snapshots never clear its history',()=>{
 const dsp=new StereoEffects(rate),c=control('reverb',.8);let tail=0,after=0;
 for(let i=0;i<rate*2;i++){if(i===rate)c.amount=.7;dsp.tick(i===0?.2:0,0,c,i/rate);if(i>rate*.5&&i<rate)tail+=dsp.left**2;if(i>rate&&i<rate*1.1)after+=dsp.left**2;assert.ok(Number.isFinite(dsp.left));}
 assert.ok(tail>1e-9);assert.ok(after>1e-10);
});
test('effect automation is deterministic and switching/bypass stays continuous',()=>{
 const a=new StereoEffects(rate),b=new StereoEffects(rate),c=control('chorus',.8);let previous=0,maxStep=0;
 for(let i=0;i<rate*2;i++){
  if(i===5000)c.effect=effectIds.indexOf('reverb');if(i===10000)c.bypass=1;if(i===15000)c.bypass=0;if(i===20000)c.amount=.3;
  const input=.1*Math.sin(2*Math.PI*200*i/rate);a.tick(input,input,c,i/rate);b.tick(input,input,c,i/rate);
  assert.equal(a.left,b.left);assert.equal(a.right,b.right);maxStep=Math.max(maxStep,Math.abs(a.left-previous));previous=a.left;
 }
 assert.ok(maxStep<.025,`${maxStep}`);
});
test('recordings accept legacy snapshots and validate optional effect settings',()=>{
 const value={visualizer:'time-ribbon',spotlight:null,stems:[{name:'vocals.mp3',input:false,volume:1,mute:false,deafen:false,effect:'lofi',value:.2}]};
 assert.equal(validSnapshot(value),true);
 const next={...value,stems:[{...value.stems[0],effectSettings:{bypass:true,bpm:128,beats:.5}}]};
 assert.equal(validSnapshot(next),true);next.stems[0].effectSettings.bpm=0;assert.equal(validSnapshot(next),false);
 assert.equal(validEffectSettings({bypass:false,bpm:120,beats:3}),false);
});

test('maximum Echo feedback remains bounded on a coherent full-level tone',()=>{
 const {left}=render('delay-pedal',1,3,100,.8);
 let peak=0;for(const x of left)peak=Math.max(peak,Math.abs(x));
 assert.ok(peak<=1 && peak>.81,`${peak}`);
});


test('Echo keeps the dry attack and makes the first repeat audible at medium and full settings',()=>{
 for(const amount of [.5,1]){
  const dsp=new StereoEffects(rate),c=control('delay-pedal',amount),delay=rate/4;
  let dry=0,repeat=0;
  for(let i=0;i<=delay;i++){dsp.tick(i===0?.2:0,0,c,i/rate);if(i===0)dry=dsp.left;if(i===delay)repeat=dsp.left;}
  assert.ok(dry>=.159,`source attack ${dry}`);
  assert.ok(repeat/dry>=(amount===1?.9:.4),`first-repeat ratio ${repeat/dry}`);
 }
});

test('production sample rates preserve character, stereo isolation, and active peak headroom',()=>{
 for(const sampleRate of [44100,48000]) for(const effect of effectIds){
  const dsp=new StereoEffects(sampleRate),c=control(effect,1);
  for(let i=0;i<sampleRate/2;i++){
   const x=.95*Math.sin(2*Math.PI*733*i/sampleRate);dsp.tick(x,0,c,i/sampleRate);
   assert.ok(Number.isFinite(dsp.left)&&Math.abs(dsp.left)<=1.000001,`${effect} at ${sampleRate}`);
   // Reverb deliberately diffuses between stereo channels; other effects cannot leak across them.
   if(effect!=='reverb'&&effect!=='shimmer-reverb')assert.equal(dsp.right,0,`${effect} stereo isolation`);
  }
 }
});

test('Wah stays continuous through clean center even for near-full-scale audio',()=>{
 const dsp=new StereoEffects(48000),c=control('wah',.5);let previous=.98,maxStep=0;
 for(let i=0;i<4800;i++){
  c.amount=.5+.01*Math.sin(i/4800*Math.PI*2);dsp.tick(.98,.98,c,i/48000);
  maxStep=Math.max(maxStep,Math.abs(dsp.left-previous));previous=dsp.left;
 }
 assert.ok(maxStep<.001,`near-center step ${maxStep}`);
});

test('Wah keeps its heel/toe contour and gain at production sample rates',()=>{
 for(const sampleRate of [44100,48000,96000]){
  for(const [amount,frequency] of [[0,400],[1,2000]]){
   const contrast=(other:number)=>compareTones('wah',amount,frequency,other,.05,sampleRate);
   assert.ok(contrast(frequency/4)>6,'bass outside the selected band is filtered');
   assert.ok(contrast(frequency*4)>4.6,'highs outside the selected band are filtered');
   const shoulder=1/contrast(frequency*1.25);
   assert.ok(amount===0?shoulder<.35:shoulder>.65,'heel is focused; toe opens into a broader bright vowel');
  }
 }
});

test('filter trims keep a mixed spectrum audible without changing stereo balance or fader gain',()=>{
 for(const [effect,amount] of [['wah',0],['wah',.25],['wah',.47],['wah',.53],['wah',.75],['wah',1],['telephone',1],['formant-filter',.6],['tone',1],['tone',0],['envelope-filter',1]] as const){
  const dsp=new StereoEffects(rate),c=control(effect,amount);
  let original=0,processed=0;
  for(let i=0;i<2*rate;i++){
   const t=i*2*Math.PI/rate;
   const x=.07*Math.sin(t*82)+.035*Math.sin(t*230)+.018*Math.sin(t*510)+.011*Math.sin(t*980)+.008*Math.sin(t*2200);
   dsp.tick(x,-x*.5,c,i/rate);
   assert.ok(Math.abs(dsp.left*.5+dsp.right)<1e-6);
   if(i>=rate){original+=x*x;processed+=dsp.left**2;}
  }
  const db=10*Math.log10(processed/original);
  assert.ok(Math.abs(db)<3,`${effect} at ${amount}: ${db} dB`);
 }
});

test('Wah lets a held note swell as the pedal sweeps past it', () => {
  // A static two-tone contrast test cannot detect gain riding on a sweep.
  const sampleRate = 48000;
  for (const [frequency, start] of [[648, 0], [1400, 0.6]]) {
    const dsp = new StereoEffects(sampleRate), c = control('wah', start);
    const peakPosition = Math.log(frequency / 400) / Math.log(5);
    let dry = 0, wet = 0;
    for (let i = 0; i < 3 * sampleRate; i++) {
      const t = i / sampleRate;
      c.amount = start + 0.2 * (1 - Math.cos(2 * Math.PI * t));
      const x = 0.04 * Math.sin(2 * Math.PI * frequency * t);
      dsp.tick(x, x, c, t);
      if (t > 1 && Math.abs(c.amount - peakPosition) < 0.02) {
        dry += x * x;
        wet += dsp.left ** 2;
      }
    }
    const gain = Math.sqrt(wet / dry);
    assert.ok(gain > 2.5 && gain < 3.2, frequency + ' Hz sweep gain ' + gain);
  }
});

test('Wah discards low-position makeup gain before a jump to the bright end', () => {
  const sampleRate = 48000, dsp = new StereoEffects(sampleRate), c = control('wah', 0);
  let peak = 0;
  for (let i = 0; i < 3 * sampleRate; i++) {
    const t = i / sampleRate;
    if (t >= 2) c.amount = 1;
    const x = 0.015 * Math.sin(2 * Math.PI * 2000 * t);
    dsp.tick(x, x, c, t);
    if (t >= 2) peak = Math.max(peak, Math.abs(dsp.left));
  }
  assert.ok(peak < 0.015 * 3.5, 'excess boost on pedal jump ' + peak);
});

test('Wah replayed sweeps are deterministic, bounded, and settle back to clean',()=>{
 const sampleRate=48000,a=new StereoEffects(sampleRate),b=new StereoEffects(sampleRate),c=control('wah',.5);
 for(let i=0;i<sampleRate*3;i++){
  c.amount=i<sampleRate*2?.5+.5*Math.sin(i/sampleRate*Math.PI*2):.5;
  c.bypass=i>sampleRate*.7&&i<sampleRate*.8?1:0;
  const input=.85*Math.sin(i/sampleRate*Math.PI*2*440)+.1*Math.sin(i/sampleRate*Math.PI*2*1760);
  a.tick(input,-input,c,i/sampleRate);b.tick(input,-input,c,i/sampleRate);
  assert.equal(a.left,b.left);assert.equal(a.right,-a.left);
  assert.ok(Number.isFinite(a.left)&&Math.abs(a.left)<=1);
  if(i>sampleRate*2.9)assert.equal(a.left,input);
 }
});

test('Vowels emphasize their vowel bands instead of reducing every band to a whisper',()=>{
 for(const [value,frequency] of [[.2,800],[.4,400],[.6,300],[.8,500],[1,350]]){
  const contrast=compareTones('formant-filter',value,frequency,frequency/4);
  assert.ok(contrast>5,`vowel ${value}: contrast ${contrast}`);
 }
});

test('Underwater follows Telephone without changing legacy effect IDs',()=>{
 const telephone=audioEffectOptions.findIndex(option=>option.value==='telephone');
 assert.deepEqual(audioEffectOptions.slice(telephone,telephone+3).map(option=>option.value),['telephone','underwater','saturation']);
 assert.equal(effectIds.indexOf('submerge'),6);
 assert.equal(effectIds.indexOf('shimmer-reverb'),21);
 assert.equal(effectIds.indexOf('underwater'),22);
 assert.ok(validSnapshot({visualizer:'time-ribbon',spotlight:null,stems:[{name:'vocals.mp3',input:false,volume:1,mute:false,deafen:false,effect:'underwater',value:.8}]}));
});

test('Underwater progressively darkens highs while preserving deep bass',()=>{
 const gain=(amount:number,frequency:number)=>rms(render('underwater',amount,2,frequency).left,rate)/(.2/Math.SQRT2);
 const light=gain(.25,4000),medium=gain(.5,4000),deep=gain(1,4000);
 assert.ok(light>medium*2,`light ${light}, medium ${medium}`);
 assert.ok(medium>deep*10,`medium ${medium}, deep ${deep}`);
 assert.ok(deep<.005,`deep high-frequency gain ${deep}`);
 assert.ok(gain(1,50)>.65,'deep bass remains present');
});

test('Underwater moves slowly, stays centered, and has no lasting feedback tail',()=>{
 const {left,right}=render('underwater',1,4,200);
 assert.deepEqual(left,right,'mono stays centered throughout modulation');
 let difference=0;
 for(let i=rate;i<rate*2;i++)difference+=(left[i]-left[i+rate])**2;
 assert.ok(Math.sqrt(difference/rate)>.015,'steady tone has audible evolving motion');
 const dsp=new StereoEffects(rate),c=control('underwater',1);let tail=0;
 for(let i=0;i<rate;i++){
  dsp.tick(i<rate/4?.2*Math.sin(2*Math.PI*200*i/rate):0,0,c,i/rate);
  assert.equal(dsp.right,0);
  if(i>rate/2)tail=Math.max(tail,Math.abs(dsp.left));
 }
 assert.ok(tail<1e-8,`feed-forward tail settles: ${tail}`);
});

test('Underwater depth automation is smooth, deterministic, and returns to exact clean',()=>{
 for(const sampleRate of [44100,48000]){
  const a=new StereoEffects(sampleRate),b=new StereoEffects(sampleRate),c=control('underwater',0);
  let previous=0,maxStep=0;
  for(let i=0;i<sampleRate*3;i++){
   c.amount=i<sampleRate/2?0:i<sampleRate?1:i<sampleRate*1.5?.4:0;
   const input=.2*Math.sin(2*Math.PI*120*i/sampleRate);
   a.tick(input,input,c,i/sampleRate);b.tick(input,input,c,i/sampleRate);
   assert.equal(a.left,b.left);assert.equal(a.left,a.right);
   assert.ok(Number.isFinite(a.left)&&Math.abs(a.left)<=1);
   maxStep=Math.max(maxStep,Math.abs(a.left-previous));previous=a.left;
   if(i>sampleRate*2.5)assert.equal(a.left,input);
  }
  assert.ok(maxStep<.02,`largest sample step at ${sampleRate}: ${maxStep}`);
 }
});
