import { test } from 'node:test';
import assert from 'node:assert/strict';
import { GTA6_CYCLE, GTA6_SPEED, gta6Distance, gta6View, gta6Point, gta6Sections, gta6Tunnel, gta6RoadX, gta6RoadSlope, GTA6_INTERVALS } from '../stems/player/visuals/gta6Route';
import { coupeProjection, roadHeading } from '../stems/player/visuals/gta6Car';
import { drawGta6, resetGta6 } from '../stems/player/visuals/gta6';
import type { StemVoice } from '../stems/player/visuals/stemScene';
import { drawCombinedVisualizer } from '../stems/player/visuals/combinedVisualizers';
import { destination, destinations, signDepth } from '../stems/player/visuals/cinema/destinations';
import { motor } from '../stems/player/visuals/cinema/motor';
import { citySpeed, partyRide } from '../stems/player/visuals/cinema/drive';
import { createMusicalMotion } from '../stems/player/visuals/musicalMotion';
import { visualizerOptions } from '../stems/player/visualizerOptions';

test('GTA 6 Zoom immediately follows GTA 6 and Signal Loom is retired from the picker',()=>{
  const index=visualizerOptions.findIndex(option=>option.value==='gta-6');
  assert.ok(index>=0);
  assert.equal(visualizerOptions[index+1].value,'gta-party');
  assert.equal(visualizerOptions[index+1].label,'GTA 6 Zoom');
  assert.ok(!visualizerOptions.some(option=>option.value==='signal-loom'));
});

test('GTA 6 Zoom restores loud layers without changing GTA 6 or retaining state across switches',()=>{
  for(const t of [1,12.5,23]) {
    const r=recordingCanvas(), voices=[voice('original',true)];
    drawCombinedVisualizer('gta-6',r.canvas,voices,t,true);const quiet=r.take();
    drawCombinedVisualizer('gta-party',r.canvas,voices,t,true);const party=r.take();
    assert.notDeepEqual(party,quiet);
    const colors=party.filter(o=>o[0]==='fillStyle').map(o=>String(o[1]));
    for(const rgb of ['10,215,255','255,104,199','171,100,255']) {
      assert.ok(colors.some(color=>color.startsWith(`rgba(${rgb},`)),'party restores each large musical layer');
    }
    assert.ok(party.length<30000);
    assert.equal(party.filter(o=>o[0]==='save').length,party.filter(o=>o[0]==='restore').length);
    drawCombinedVisualizer('gta-6',r.canvas,voices,t,true);assert.deepEqual(r.take(),quiet);
    voices[0].audible=false;
    drawCombinedVisualizer('gta-party',r.canvas,voices,t,false);const muted=r.take();
    resetGta6(r.canvas);drawCombinedVisualizer('gta-party',r.canvas,[],t,false);assert.deepEqual(r.take(),muted);
  }
});

test('chase projection keeps the car on the road center across bends and aspect ratios', () => {
  for (const [w,h] of [[1100,210],[1100,340],[1200,900],[320,640]]) for (const t of [0,3,19,38,77,142,90000]) {
    const v=gta6View(w,h),d=gta6Distance(t),p=gta6Point(v,d,v.carZ,0);
    assert.equal(p.x,w/2); assert.ok(Math.abs(p.y-h*.8)<1e-9);
    let half=Infinity;
    for(const z of [v.near,v.carZ,20,80,240,v.far].sort((a,b)=>a-b)) {
      const left=gta6Point(v,d,z,-1),right=gta6Point(v,d,z,1);
      assert.ok(Object.values(left).every(Number.isFinite));
      assert.ok(right.x-left.x>0 && (right.x-left.x)/2<=half+1e-9);
      half=(right.x-left.x)/2;
    }
  }
});

test('route is bounded, periodic and smooth, with exact tunnel/open boundaries', () => {
  assert.equal(gta6Distance(NaN),gta6Distance(0)); assert.equal(gta6Distance(-1),gta6Distance(0));
  for(const t of [0,10,1e6,Number.MAX_VALUE]) assert.ok(gta6Distance(t)>=0&&gta6Distance(t)<GTA6_CYCLE);
  for(const x of [0,1,300,GTA6_CYCLE-.01]) {
    assert.ok(Math.abs(gta6RoadX(x)-gta6RoadX(x+GTA6_CYCLE))<1e-9);
    assert.ok(Math.abs(gta6RoadSlope(x)-(gta6RoadX(x+.001)-gta6RoadX(x-.001))/.002)<1e-7);
  }
  assert.ok(gta6Tunnel(gta6Distance(0)));
  assert.ok(GTA6_INTERVALS.some(s=>!s.tunnel)); assert.ok(new Set(GTA6_INTERVALS.map(s=>s.end-s.start)).size>3);
  for(let i=0;i<GTA6_INTERVALS.length;i++) {
    const s=GTA6_INTERVALS[i]; assert.equal(gta6Tunnel((s.start+s.end)/2),s.tunnel);
    if(i) assert.equal(s.start,GTA6_INTERVALS[i-1].end);
    const d=(s.end-200+GTA6_CYCLE)%GTA6_CYCLE,v=gta6View(1100,340), sections=gta6Sections(v,d);
    assert.ok(sections.some(z=>Math.abs(z-200)<1e-8)); assert.ok(sections.length<200);
  }
  const v=gta6View(1100,340),a=gta6Point(v,GTA6_CYCLE-.00001,80,.5),b=gta6Point(v,.00001,80,.5);
  assert.ok(Math.abs(a.x-b.x)<.001);
  assert.ok(Math.abs(gta6Distance(12+GTA6_CYCLE/GTA6_SPEED)-gta6Distance(12))<1e-8);
});

function recordingCanvas(w=1100,h=340) {
  let ops:unknown[][]=[];
  const c=new Proxy({}, {
    set(_t,k,value){ops.push([String(k),typeof value==='object'?'gradient':value]);return true;},
    get(_t,k){return (...args:unknown[])=>{
      args.forEach(a=>{if(typeof a==='number') assert.ok(Number.isFinite(a),`${String(k)} has finite coordinates`);});
      ops.push([String(k),...args]);
      if(String(k).includes('Gradient'))return {addColorStop(...values:unknown[]){ops.push(['stop',...values]);}};
    };},
  }) as CanvasRenderingContext2D;
  return {canvas:{width:w,height:h,getContext:()=>c} as unknown as HTMLCanvasElement,
    take(){const result=ops;ops=[];return result;}};
}
function voice(name:string,input=false):StemVoice {
  return {name,input,audible:true,analyser:{fftSize:32,frequencyBinCount:16,context:{sampleRate:48000},
    getFloatTimeDomainData(a:Float32Array){a.fill(.19);},getByteFrequencyData(a:Uint8Array){a.fill(140);}} as AnalyserNode};
}

test('canvas work is finite, bounded, balanced, deterministic after seeks and safe without a context',()=>{
  drawGta6({getContext:()=>null} as unknown as HTMLCanvasElement,[],0,true);
  for(const [w,h] of [[1100,210],[1100,340],[320,640]]) {
    const r=recordingCanvas(w,h);
    for(const t of [0,16,45,110,1e9,NaN]) {
      drawGta6(r.canvas,[],t,true);const first=r.take();
      assert.ok(first.length<30000,`${first.length} operations`);
      assert.equal(first.filter(o=>o[0]==='save').length,first.filter(o=>o[0]==='restore').length);
      drawGta6(r.canvas,[],t,false);assert.deepEqual(r.take(),first);
      drawGta6(r.canvas,[],38,true);r.take();resetGta6(r.canvas);
      drawGta6(r.canvas,[],t,false);assert.deepEqual(r.take(),first);
    }
  }
});

test('each solo stem and original changes lighting; mute immediately restores the silent scene',()=>{
  const r=recordingCanvas();drawGta6(r.canvas,[],20,true);const silent=r.take();
  for(const role of ['drums','bass','vocals','other','original']) {
    resetGta6(r.canvas);const v=voice(role,role==='original');
    drawGta6(r.canvas,[v],20,true);assert.notDeepEqual(r.take(),silent,role);
    v.audible=false;drawGta6(r.canvas,[v],20,true);assert.deepEqual(r.take(),silent,`${role} mute clears reactive light`);
  }
});

test('reactive lighting stays on scene objects without a whole-screen flash in either variant',()=>{
  for(const party of [false,true])for(const role of ['drums','bass','vocals','other','original']) {
    const r=recordingCanvas(),v=voice(role,role==='original');
    drawGta6(r.canvas,[v],1,true,party);
    const ops=r.take();
    assert.ok(!ops.some(o=>o[0]==='globalCompositeOperation'&&o[1]==='screen'));
    v.audible=false;drawGta6(r.canvas,[v],1,false,party);
    assert.ok(!r.take().some(o=>o[0]==='globalCompositeOperation'&&o[1]==='screen'));
  }
});

test('an approaching curved tunnel is visible only through its projected entrance',()=>{
  // Inspect the same position, 88 units before the second tunnel, at any drive speed.
  const tunnelStart=GTA6_INTERVALS[2].start,time=(tunnelStart-88-gta6Distance(0))/GTA6_SPEED;
  const r=recordingCanvas(1422,690),v=gta6View(1422,690),d=gta6Distance(time),entry=tunnelStart-d;
  drawGta6(r.canvas,[],time,true);const ops=r.take();
  assert.ok(ops.some(o=>o[0]==='clip'),'approaching tunnel needs entrance occlusion');
  const expected=[[-1.12,0],[-1.12,10],[1.12,10],[1.12,0]].map(([s,y])=>{
    const p=gta6Point(v,d,entry,s,y);return [p.x,p.y];
  });
  let clipped=false,style='',path:unknown[][]=[],walls=0,facades=0,unclippedRoad=0;
  const stack:boolean[]=[];
  for(const [op,...args] of ops) {
    if(op==='save')stack.push(clipped);
    if(op==='restore')clipped=stack.pop()!;
    if(op==='beginPath')path=[];
    if(op==='moveTo'||op==='lineTo')path.push(args);
    if(op==='clip'){assert.deepEqual(path,expected,'clip follows the actual portal opening');clipped=true;}
    if(op==='fillStyle')style=String(args[0]);
    if(op==='fill'&&['#252b40','#22283c','#151b2d','#1a2033'].includes(style)) {
      assert.ok(clipped,'every distant tunnel wall/ceiling is occluded by the entrance');walls++;
    }
    if(op==='fill'&&['#283047','#202a40','#343249'].includes(style)) {
      assert.equal(clipped,false,'entrance facade remains solid outside the opening');facades++;
    }
    if(op==='fill'&&style==='#131726'&&!clipped)unclippedRoad++;
  }
  assert.ok(walls>0&&facades===3&&unclippedRoad>0);
  drawGta6(r.canvas,[],0,true);assert.ok(!r.take().some(o=>o[0]==='clip'),'inside a tunnel, walls surround the camera without an entrance clip');
});

test('environment lighting stays bounded at compact and tall sizes, including full mix',()=>{
  for(const [w,h] of [[1100,210],[1100,340],[320,640]])for(const t of [1,12.5,23,45]) {
    const r=recordingCanvas(w,h);
    for(const role of ['bass','vocals','other','original']) {
      resetGta6(r.canvas); drawGta6(r.canvas,[voice(role,role==='original')],t,true);
      const ops=r.take();
      assert.ok(ops.length<30000,`${role} at ${t}s ${w}x${h}: ${ops.length} operations`);
      assert.equal(ops.filter(o=>o[0]==='save').length,ops.filter(o=>o[0]==='restore').length);

    }
  }
});

test('reactive concrete lighting inherits entrance clipping',()=>{
  const t=(GTA6_INTERVALS[2].start-88-gta6Distance(0))/GTA6_SPEED;
  const r=recordingCanvas(1422,690);
  drawGta6(r.canvas,[voice('original',true)],t,true);
  let clipped=false,style='',insideTunnel=false,reactiveWalls=0;
  const stack:boolean[]=[];
  for(const [op,...args] of r.take()) {
    if(op==='save')stack.push(clipped);
    if(op==='restore'){clipped=stack.pop()!;insideTunnel=false;}
    if(op==='clip'){clipped=true;insideTunnel=true;}
    if(op==='fillStyle')style=String(args[0]);
    if(op==='fill'&&insideTunnel&&['rgba(162,143,192,','rgba(124,190,218,'].some(color=>style.startsWith(color))) {
      assert.ok(clipped);reactiveWalls++;
    }
  }
  assert.ok(reactiveWalls>0);
});

test('simultaneous stem onsets remain within the drawing budget throughout the route',()=>{
  let peak=0, location='';
  for(const [w,h] of [[1100,210],[1100,340],[320,640]])for(let t=0;t<75;t+=2.5) {
    const r=recordingCanvas(w,h);
    drawGta6(r.canvas,[],t,true);r.take();
    drawGta6(r.canvas,['drums','bass','vocals','other'].map(role=>voice(role)),t+.05,true);
    const ops=r.take();
    if(ops.length>peak){peak=ops.length;location=`${t}s ${w}x${h}`;}
  }
  assert.ok(peak<30000,`${location}: ${peak} operations`);
});

test('explicit reset clears hit history even for a small paused forward seek',()=>{
  const r=recordingCanvas(),fresh=recordingCanvas(),voices=[voice('original',true)];
  drawGta6(r.canvas,[],1,true);r.take();
  drawGta6(r.canvas,voices,1.1,true);r.take();
  resetGta6(r.canvas);
  drawGta6(r.canvas,voices,1.3,false);
  drawGta6(fresh.canvas,voices,1.3,false);
  assert.deepEqual(r.take(),fresh.take());
});

test('GTA 6 Zoom vocal ribbons never fold back on tight turns or stop inside a wide screen', async () => {
  const { traceRibbon } = await import('../stems/player/visuals/cinema/motor');
  const { createMusicalMotion } = await import('../stems/player/visuals/musicalMotion');
  const m = createMusicalMotion();
  m.levels.vocals = 1;
  const envelope = Float32Array.from({ length: 49 }, (_, i) => i % 2);
  for (const [w,h] of [[1600,900], [1600,340]]) {
    for (const side of [-1,1]) for (const bend of [-.48,0,.48]) {
      const r = recordingCanvas(w,h);
      traceRibbon({ c: r.canvas.getContext('2d')!, w, h, m, kick: 0, t: 42 }, side, bend*h, envelope);
      const path = r.take();
      const curves = path.filter(op => op[0] === 'quadraticCurveTo');
      assert.ok(curves.length > 1);
      for (const [, controlX, , endX] of curves) assert.ok(side * (Number(endX) - Number(controlX)) > 0);
      const edge = Number(path.at(-1)![1]);
      assert.ok(side < 0 ? edge < 0 : edge > w);
    }
  }
});


test('GTA 6 Zoom speeds up between turns without reversing or crossing tunnel rings', async () => {
  const { partyRide, partyBend } = await import('../stems/player/visuals/cinema/drive');
  let fastest = 0, slowest = Infinity;
  for (let i = 0; i < 3000; i++) {
    const t = i / 10;
    const ride = partyRide(t, 16 / 9);
    const speed = (partyRide(t + 1 / 60, 16 / 9).travel - ride.travel) * 60;
    fastest = Math.max(fastest, speed);
    slowest = Math.min(slowest, speed);
    assert.ok(Math.abs(ride.bank) < 0.115);
    assert.ok(Math.abs(partyRide(t, 5).bank) <= Math.abs(ride.bank));
    assert.ok(Math.abs(partyBend(partyRide(t, 0.5), 180)) < 0.25);
    assert.equal(Math.abs(partyBend(ride, 5)), 0);
    // Every farther ring must fit entirely inside the one in front.
    for (let z = 5; z < 245; z += 2) {
      const shift = Math.abs(partyBend(ride, z) - partyBend(ride, z + 2));
      assert.ok(shift < 7.3 / z - 7.3 / (z + 2));
    }
  }
  assert.ok(slowest > 60 && slowest < 70);
  assert.ok(fastest > 100 && fastest < 105);
});

test('steering pivots at the rear axle and foreshortens the far side without shearing the cabin', () => {
  const straight = coupeProjection(0, 275);
  assert.equal(Math.hypot(...straight(0, 0, 0)), 0);
  assert.ok(straight(95, 0, 251)[0] < straight(95, 0, 0)[0]);
  for (const direction of [-1, 1]) {
    const yaw = roadHeading(z => direction * .2 * (z - 5), 5, 6.5);
    const project = coupeProjection(yaw, 275);
    assert.deepEqual(project(0, 0, 0), straight(0, 0, 0));
    assert.ok(direction * project(0, 0, 251)[0] > 0);
    assert.ok(direction * project(0, 0, -54)[0] < 0);
    assert.ok(project(direction * 95, 0, 0)[1] > project(-direction * 95, 0, 0)[1]);
    // The roof and floor of one pillar remain vertically aligned before camera roll.
    assert.equal(project(64, 110, 115)[0], project(64, 0, 115)[0]);
  }
});

test('Zoom follows the lane continuously through both directions of steering', async () => {
  const { partyRide, partyBend, partyHeight } = await import('../stems/player/visuals/cinema/drive');
  const axle = partyHeight / (.828 - .44);
  let previous = 0, left = 0, right = 0;
  for (let i = 0; i < 1800; i++) {
    const ride = partyRide(i / 60, 16 / 9);
    const yaw = roadHeading(z => partyBend(ride, z) * z, axle, 6.5);
    if (i) assert.ok(Math.abs(yaw - previous) < .012);
    assert.ok(Math.abs(yaw) < .26);
    left = Math.min(left, yaw);
    right = Math.max(right, yaw);
    previous = yaw;
  }
  assert.ok(left < -.16 && right > .16);
});

test('roadside bulbs fade toward the horizon even at the peak of a drum hit', () => {
  for (const mode of ['highway','gta-6','gta-party']) {
    const w = 1280, h = 720, t = .36;
    const r = recordingCanvas(w,h);
    const m = createMusicalMotion();
    m.levels.drums = 1;
    motor({c:r.canvas.getContext('2d')!, w,h,t,m,kick:1}, mode === 'highway',
      mode === 'gta-party' ? partyRide(t,w/h) : undefined);
    const prefix = 'rgba(255,242,188,';
    const bulbs = r.take().flatMap(([key,value]) =>
      key === 'fillStyle' && typeof value === 'string' && value.startsWith(prefix)
        ? [Number(value.slice(prefix.length,-1))] : []);
    assert.ok(bulbs.length > 8);
    assert.ok(bulbs[0] < .05 && bulbs.at(-1)! > .95, mode);
    assert.ok(bulbs.every((alpha,i) => i === 0 || alpha >= bulbs[i-1]), mode);
  }
});

test('GTA gantries slow through reading distance without reversing or changing the pass point', () => {
  for (const zoom of [false, true]) {
    const near = zoom ? 30 : 16, far = zoom ? 80 : 35;
    let previous = 0, readable = 0;
    for (let i = 1; i <= 3200; i++) {
      const z = i / 10, projected = signDepth(z, zoom);
      assert.ok(projected > previous && projected - previous < .25);
      if (projected >= near && projected <= far) readable += .1;
      previous = projected;
    }
    const ratio = readable / (far - near);
    if (zoom) assert.ok(ratio > 1.2 && ratio < 1.35);
    else assert.ok(ratio > 1.4);
    assert.equal(signDepth(2, zoom), 2);
    assert.equal(signDepth(320, zoom), 320);
  }
});

test('Zoom signs keep growing faster as the car approaches at constant speed', () => {
  let size = 1 / signDepth(306, true), growth = 0;
  for (let z = 305; z >= 2; z--) {
    const depth = signDepth(z, true);
    if (z <= 24) assert.equal(depth, z);
    const next = 1 / depth;
    assert.ok(next - size > growth, `sign slows at distance ${z}`);
    growth = next - size;
    size = next;
  }
});

test('both GTA drives keep the same pair of destinations throughout the approach', () => {
  const w = 1280, h = 720;
  for (const zoom of [false, true]) {
    const r = recordingCanvas(w, h);
    const texts = () => r.take().filter(([op, text]) => op === 'fillText' && text !== 'KTV420').map(op => op[1]);
    for (const z of [200, 120, 65, 32, 18]) {
      const travel = 162 + 420 * 4 - z;
      const t = travel / citySpeed;
      motor({c:r.canvas.getContext('2d')!, w,h,t,m:createMusicalMotion(),kick:0}, false,
        zoom ? {...partyRide(t,w/h), travel} : undefined);
      assert.deepEqual(texts(), [destination(3,-1), destination(3,1)]);
    }
    drawGta6(r.canvas, [], 10, true, zoom);
    const labels = texts();
    assert.ok(labels.length >= 2);
    assert.ok(labels.every(label => destinations.some(place => place === label)));
  }
});
