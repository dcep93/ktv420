import test from 'node:test';
import assert from 'node:assert/strict';
import { SongClock, validPitch, validTempo } from '../stems/player/tempo';
import { parseRecording, type PerformanceRecording } from './recording';
test('presentation clock queries integrate past rates through rapid tempo changes', () => {
 let now=0;const clock=new SongClock(()=>now);
 clock.start(10,1,.02);
 assert.equal(clock.positionAt(-.006),10);
 now=1;clock.changeRate(1.5);
 now=1.003;clock.changeRate(.5);
 assert.ok(Math.abs(clock.positionAt(.999)-10.979)<1e-12);
 assert.ok(Math.abs(clock.positionAt(1.002)-10.983)<1e-12);
 now=1.01;assert.ok(Math.abs(clock.positionAt(now-.006)-10.985)<1e-12);
 assert.ok(Math.abs(clock.position-10.988)<1e-12);
});
test('presentation history resets on seeks, clamps scheduled starts, and records pauses', () => {
 let now=0;const clock=new SongClock(()=>now);
 clock.start(10,1,.02);now=.01;clock.changeRate(1.5);
 assert.equal(clock.positionAt(.015),10);
 assert.ok(Math.abs(clock.positionAt(.03)-10.015)<1e-12);
 now=1;clock.pause();
 assert.ok(clock.positionAt(.999)<clock.position);
 assert.equal(clock.positionAt(10),clock.position);
 now=2;clock.start(3,.5,2.02);
 assert.equal(clock.positionAt(1.999),3);
 assert.equal(clock.positionAt(2.019),3);
 assert.ok(Math.abs(clock.positionAt(2.03)-3.005)<1e-12);
});
test('song time integrates tempo changes, scheduled starts, seeks and pauses without changing elapsed performance time',()=>{
 let now=0;const clock=new SongClock(()=>now);
 clock.start(10,1,.02);assert.equal(clock.position,10);
 now=2.02;assert.equal(clock.position,12);clock.changeRate(1.5);
 now=4.02;assert.equal(clock.position,15);clock.pause();now=10;assert.equal(clock.position,15);
 clock.start(3,.5);now=12;assert.equal(clock.position,4);
});
test('v3 records independent tempo and pitch; v2 retains neutral defaults',()=>{
 const id='1111111111111111111111';
 const snapshot={tempo:1.5,pitch:-7,visualizer:'time-ribbon',spotlight:null,stems:[{name:'vocals.mp3',input:false,volume:1,mute:false,deafen:false,effect:'wah',value:.5}]};
 const value:PerformanceRecording={version:3,name:'mix',createdAt:'2026-10-14',spotifyPath:`album/${id}`,tracks:[{id,title:'Song',duration:10}],events:[{at:0,type:'track',trackId:id,position:0,snapshot},{at:2,type:'mix',trackId:id,position:3,snapshot:{...snapshot,tempo:.5,pitch:12}},{at:4,type:'stop',trackId:id,position:4}]};
 assert.equal(parseRecording(value).events[1].snapshot?.pitch,12);
 assert.throws(()=>parseRecording({...value,version:2}),/version 3/);
 for (const invalid of [NaN,Infinity,0,1.51]) assert.equal(validTempo(invalid),false);
 for (const invalid of [NaN,Infinity,-13,12.1]) assert.equal(validPitch(invalid),false);
 snapshot.tempo=2;assert.throws(()=>parseRecording(value));snapshot.tempo=1;
 snapshot.pitch=0;value.events.splice(1,1);value.version=2;assert.equal(parseRecording(value).version,2);
 delete (snapshot as {tempo?:number}).tempo;delete (snapshot as {pitch?:number}).pitch;
 assert.equal(parseRecording(value).version,2);
 value.version=3;assert.throws(()=>parseRecording(value),/missing tempo/);
});

test('the playhead uses the speaker clock once, with a latency fallback for stale timestamps', async()=>{
  const {outputContextTime}=await import('../stems/player/tempo');
  const ctx={currentTime:5,baseLatency:.01,outputLatency:.12,getOutputTimestamp:()=>({contextTime:4.8,performanceTime:980})};
  assert.ok(Math.abs(outputContextTime(ctx,1000)-4.82)<1e-8);
  assert.ok(Math.abs(outputContextTime(ctx,3000)-4.87)<1e-8);
  ctx.getOutputTimestamp=()=>({contextTime:0,performanceTime:0});
  assert.ok(Math.abs(outputContextTime(ctx,30)-4.87)<1e-8);
});
