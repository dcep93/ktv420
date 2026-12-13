import { beginVisualizer } from './canvas';
import { color, createStemSceneState, seed, updateStemScene, type StemSceneState, type StemVoice } from './stemScene';

export type NewStemScene = 'night-city' | 'stem-garden' | 'stem-orbit';
type Scene = { ctx: CanvasRenderingContext2D; w: number; h: number; time: number; state: StemSceneState };
const states = new WeakMap<HTMLCanvasElement, { kind: NewStemScene; state: StemSceneState }>();
const TAU = Math.PI * 2;
export function resetStemScene(canvas: HTMLCanvasElement) { states.delete(canvas); }

function halo(ctx: CanvasRenderingContext2D, x: number, y: number, radius: number, tint: string, alpha: number) {
  const gradient = ctx.createRadialGradient(x, y, 0, x, y, radius);
  gradient.addColorStop(0, `rgba(${tint},${alpha})`);
  gradient.addColorStop(1, `rgba(${tint},0)`);
  ctx.fillStyle = gradient; ctx.fillRect(x - radius, y - radius, radius * 2, radius * 2);
}

function nightCity({ ctx, w, h, time, state: { levels, pulse, vocalWave, vocalLight } }: Scene) {
  // Size the fallback skyline from height too. Add blocks at the edges
  // on wide screens without moving the buildings in the center.
  const span = Math.max(h * 16 / 9, 128);
  if (levels.other > .001) {
    // Two depths of slanting rain catch the light above the roofs.
    ctx.strokeStyle = color('other', levels.other * .29);
    ctx.beginPath();
    for (let i = 0; i < 125; i++) {
      const speed = .24 + seed(i+39)*.43;
      const y = ((seed(i)+time*speed)%1.06-.04)*h;
      const x = seed(i+61)*w - y*.09;
      ctx.moveTo(x,y);ctx.lineTo(x-speed*h*.005,y+speed*h*.052);
    }
    ctx.stroke();
    for (let layer = 0; layer < 4; layer++) {
      const y = h * (.22 + layer * .12);
      halo(ctx, w * (.2 + layer * .2) + Math.sin(time * .12 + layer) * w * .05, y, h * .65,
        '110,169,180', levels.other * .13);
      ctx.strokeStyle = color('other', levels.other * .16); ctx.lineWidth = 1;
      ctx.beginPath();
      for (let i = 0; i <= 48; i++) {
        const x = i / 48 * w, py = y + Math.sin(i * .13 + time * .14 + layer) * h * .035;
        if (!i) ctx.moveTo(x, py); else ctx.lineTo(x, py);
      }
      ctx.stroke();
    }
  }
  if (levels.bass > .001) {
    for (let layer = 0; layer < 3; layer++) {
      const step = span / (28 - layer * 5), edge = Math.ceil(w / (2 * step));
      ctx.fillStyle = color('bass', levels.bass * (.12 + layer * .13));
      ctx.strokeStyle = color('bass', levels.bass * (.25 + layer * .18)); ctx.lineWidth = 1;
      ctx.beginPath(); ctx.moveTo(0, h);
      for (let i = -edge; i < edge; i++) {
        const x = w / 2 + i * step;
        const roof = h * (1 - (.1 + seed(i + 14 + layer * 33) * .46) * (.65 + levels.bass * .35));
        ctx.lineTo(x, roof); ctx.lineTo(x + step * .8, roof);
        ctx.lineTo(x + step * .8, h * .96); ctx.lineTo(x + step, h * .96);
      }
      ctx.lineTo(w, h); ctx.closePath(); ctx.fill(); ctx.stroke();
    }
  }
  if (levels.drums > .001 || vocalLight > .001) {
    // Keep the rooms fixed. The bottom row of streetlights follows the drums.
    const street = Math.min(1, levels.drums + pulse);
    const step = span / 32, edge = Math.ceil(w / (2 * step));
    for (let column = -edge; column < edge; column++) for (let row = 0; row < 5; row++) {
      const glow = seed((column + 16) * 7 + row);
      const strength = row === 4 ? street : vocalLight;
      if (glow < .48) continue;
      ctx.fillStyle = color('drums', strength * glow * .9);
      ctx.fillRect(w / 2 + (column + .3) * step, h * (.56 + row * .075), Math.max(2, span / 180), Math.max(2, h * .014));
    }
  }
  if (levels.vocals > .001 && vocalWave) {
    ctx.beginPath();
    for (let i = 0; i <= 96; i++) {
      const p = i / 96, sample = vocalWave[Math.floor(p * (vocalWave.length - 1))];
      const y = h * (.32 + Math.sin(p * 5 + time * .2) * .06) + sample * h * .18;
      if (!i) ctx.moveTo(0, y); else ctx.lineTo(p * w, y);
    }
    ctx.strokeStyle = color('vocals', levels.vocals * .16); ctx.lineWidth = 9; ctx.stroke();
    ctx.strokeStyle = color('vocals', levels.vocals * 1.4); ctx.lineWidth = 1.7; ctx.stroke();
  }
}

function stemGarden({ ctx, w, h, time, state: { levels, pulse, vocalWave } }: Scene) {
  const ground = h * .76, center = w * .5;
  if (levels.bass > .001) {
    ctx.strokeStyle = color('bass', levels.bass * .7);
    for (let root = 0; root < 18; root++) {
      const spread = (root / 17 - .5) * w * .9;
      ctx.lineWidth = 1 + levels.bass * (1 + seed(root) * 2);
      ctx.beginPath(); ctx.moveTo(center, ground);
      ctx.bezierCurveTo(center + spread * .12, h * (.79 + levels.bass * .04),
        center + spread * .7, h * (.8 + seed(root + 3) * .1), center + spread, h * (.86 + seed(root + 1) * .12));
      ctx.stroke();
    }
    ctx.strokeStyle = color('bass', levels.bass * .3); ctx.lineWidth = 1;
    ctx.beginPath(); ctx.ellipse(center, ground, w * .31, h * .025 * (1 + levels.bass), 0, 0, TAU); ctx.stroke();
  }
  if (levels.other > .001) {
    for (let i = 0; i < 24; i++) {
      const p = i / 23, wind = Math.sin(time*.85-p*3) + .35*Math.sin(time*1.63+i);
      const angle = i * 2.4 + wind*.34;
      const x = center + Math.sin(i * 1.7) * w * (.06 + p * .3) + w*.049*wind*p;
      const y = ground - p * h * (.57+.024*Math.cos(i+time*.87));
      const length = Math.min(w * .07, h * .12) * (.4 + levels.other * .8) * (1 - p * .3);
      ctx.strokeStyle = color('other', levels.other * .08); ctx.lineWidth = .7;
      ctx.beginPath(); ctx.moveTo(center, ground);
      ctx.bezierCurveTo(center, ground - p * h * .2, x - wind*w*.046, y + h * .08, x, y); ctx.stroke();
      if (i % 3 === 1 && levels.vocals > .001) {
        halo(ctx, x, y, length, '255,100,187', levels.vocals*.57);
        ctx.fillStyle = color('vocals', levels.vocals*.91);
        ctx.beginPath();
        for (let petal=0; petal<6; petal++) {
          const a = petal*TAU/6+angle+time*.28;
          const r = length*(.18+.29*levels.vocals);
          ctx.moveTo(x,y);
          ctx.ellipse(x+r*Math.cos(a),y+r*Math.sin(a),r,r*.46,a,0,TAU);
        }
        ctx.fill();
      }
      ctx.save(); ctx.translate(x, y); ctx.rotate(angle);
      ctx.fillStyle = color('other', levels.other * (.26 + seed(i) * .43));
      ctx.strokeStyle = color('other', levels.other * .55); ctx.lineWidth = 1;
      ctx.beginPath(); ctx.moveTo(0, 0);
      ctx.bezierCurveTo(length * .2, -length * .55, length * .85, -length * .4, length, 0);
      ctx.bezierCurveTo(length * .5, length * .55, length * .15, length * .3, 0, 0);
      ctx.fill(); ctx.stroke(); ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(length * .8, 0); ctx.stroke(); ctx.restore();
    }
  }
  if (levels.vocals > .001 && vocalWave) {
    const voice=Math.sqrt(levels.vocals);
    const phase=time*3.25;
    // Successive petals turn through the golden angle around the singing vine.
    halo(ctx,center,h*.42,h*.55,'87,26,154',voice*.57);
    for(let i=0;i<99;i++){
      const a=i*2.39996+time*.23;
      const reach=Math.sqrt(i/99)*(.36+.04*Math.sin(i*.065-time*1.4));
      const x=center+w*.99*reach*Math.cos(a),y=h*(.43+reach*Math.sin(a));
      ctx.fillStyle='hsla('+ (i*3+time*13)+',89%,68%,'+voice*(.64-.0035*i)+')';
      ctx.beginPath();ctx.ellipse(x,y,h*.049,h*.012,a+reach*6+time*.29,0,TAU);ctx.fill();
    }
    for(let strand=5;strand>=0;strand--){
      ctx.beginPath();
      for(let i=0;i<=64;i++){
        const p=i/64,sample=vocalWave[Math.floor(p*(vocalWave.length-1))];
        const x=center+w*(Math.sin(p*11-phase+strand*.23)*(.08+.088*voice)*p+sample*.032);
        ctx.lineTo(x,ground-p*h*.67);
      }
      ctx.strokeStyle=strand ? 'hsla('+(318-strand*26)+',95%,69%,'+voice*.73+')' : color('vocals',voice*1.42);
      ctx.lineWidth=Math.max(1,h*(strand?.006:.011));ctx.stroke();
    }
  }
  if (levels.drums > .001) {
    const strength = Math.min(1, levels.drums + pulse);
    ctx.strokeStyle = color('drums', strength * .8); ctx.fillStyle = color('drums', strength * .65); ctx.lineWidth = 1;
    for (let i = 0; i < 36; i++) {
      const p = (seed(i) + time * (.08 + seed(i + 9) * .05)) % 1;
      const x = w * (.05 + seed(i + 37) * .9) + Math.sin(time * .75 + i + p*5) * w * .039;
      const y = ground - p * h * .7, radius = 1 + strength * 2 * (1 - p);
      ctx.beginPath(); ctx.arc(x, y, radius, 0, TAU); ctx.fill();
      ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x - 3, y + 6); ctx.stroke();
    }
  }
}

function stemOrbit({ ctx, w, h, time, state: { levels, pulse, strikeTime, vocalWave } }: Scene) {
  const cx = w * .5, cy = h * .52, unit = Math.min(h * .34, w * .2);
  if (levels.other > .001) {
    ctx.strokeStyle = color('other', levels.other * .25); ctx.lineWidth = .8;
    ctx.fillStyle = color('other', levels.other * .85);
    for (let group = 0; group < 8; group++) {
      let previousX = 0, previousY = 0;
      const bearing = group / 8 * TAU + time * .018;
      const clusterX = cx + Math.cos(bearing) * w * .33, clusterY = cy + Math.sin(bearing) * h * .34;
      for (let i = 0; i < 5; i++) {
        const n = group * 5 + i;
        const x = clusterX + (seed(n + 50) - .5) * w * .13;
        const y = clusterY + (seed(n + 100) - .5) * h * .18;
        if (i) { ctx.beginPath(); ctx.moveTo(previousX, previousY); ctx.lineTo(x, y); ctx.stroke(); }
        ctx.beginPath(); ctx.arc(x, y, .7 + levels.other * seed(n + 3) * 1.8, 0, TAU); ctx.fill();
        previousX = x; previousY = y;
      }
    }
  }
  if (levels.drums > .001) {
    const age = time - strikeTime;
    if (age >= 0 && age < 1.5) for (let ring = 0; ring < 3; ring++) {
      const progress = Math.min(1, age / 1.5 + ring * .15);
      ctx.strokeStyle = color('drums', (1 - progress) * Math.min(1, levels.drums + pulse) * .7);
      ctx.lineWidth = 1 + (1 - progress) * 1.5;
      ctx.beginPath(); ctx.ellipse(cx, cy, unit * (1 + progress * 3), unit * (.3 + progress), -.18, 0, TAU); ctx.stroke();
    }
    // Continuous percussion keeps a small broken orbit visible between onsets.
    ctx.strokeStyle = color('drums', levels.drums * .5); ctx.lineWidth = 1.5;
    for (let i = 0; i < 12; i++) {
      const a = i / 12 * TAU + time * .1;
      ctx.beginPath(); ctx.ellipse(cx, cy, unit * 1.7, unit * .55, -.18, a, a + .08 + levels.drums * .15); ctx.stroke();
    }
  }
  {
    const power = Math.sqrt(levels.bass);
    const radius = unit * .46;
    for (let j=0;j<3;j++) {
      const angle = time*(.36-.088*j)+j*2.16;
      const x = cx + Math.cos(angle)*unit*(1.25+j*.83);
      const y = cy + Math.sin(angle)*unit*(.32+j*.25) - .18*(x-cx);
      const r = radius*(.28-j*.06);
      halo(ctx,x,y,r*2.5,'201,151,95',power*.42);
      const moon = ctx.createRadialGradient(x-r*.42,y-r*.42,0,x,y,r);
      moon.addColorStop(0,color('original',power));
      moon.addColorStop(.79,color('bass',power*.63));
      moon.addColorStop(1,color('bass',power*.1));
      ctx.fillStyle=moon;ctx.beginPath();ctx.arc(x,y,r,0,TAU);ctx.fill();
    }
    const rings = (start:number) => {
      for(let n=0;n<9;n++){
        const major=radius*(1.32+n*.096);
        ctx.strokeStyle=color('bass',(.27+power)*(n===5?.05:.22+.33*seed(n+7)));
        ctx.lineWidth=Math.max(.55,radius*.056);
        ctx.beginPath();ctx.ellipse(cx,cy,major,major*.287,-.22+.085*Math.sin(.19*time),start,start+Math.PI);ctx.stroke();
      }
    };
    halo(ctx, cx, cy, radius * 3.5, '44,161,231', power * .44);
    rings(Math.PI);
    const gradient = ctx.createRadialGradient(-radius * .47, -radius * .45, 0, 0, 0, radius);
    gradient.addColorStop(0,'#ffe9c4');
    gradient.addColorStop(.36,'#b697b0');
    gradient.addColorStop(.82,'#403c79');
    gradient.addColorStop(1,'#16162f');
    ctx.save(); ctx.translate(cx,cy);ctx.rotate(-.22);
    ctx.beginPath();ctx.arc(0,0,radius,0,TAU);ctx.clip();
    ctx.fillStyle=gradient;ctx.fill();
    for(let i=-12;i<13;i++){
      const y=radius*i/13, bend=radius*(.21+.042*Math.sin(time*.55+i));
      ctx.strokeStyle=i%4 ? 'rgba(38,20,69,.26)' : color('bass',power*.8);
      ctx.lineWidth=radius*(.025+.06*seed(i));
      ctx.beginPath();ctx.moveTo(-radius,y);
      ctx.quadraticCurveTo(0,y+bend,radius,y);ctx.stroke();
    }
    ctx.restore();
    ctx.beginPath();ctx.arc(cx,cy,radius,0,TAU);
    ctx.strokeStyle=color('bass',.15+.85*power);ctx.lineWidth=radius*(.01+.04*power);ctx.stroke();
    rings(0);
  }
  if (levels.vocals > .001 && vocalWave) {
    const orbitX = Math.min(w * .35, unit * 3), orbitY = unit * .9;
    for (let tail = 0; tail < 42; tail++) {
      const p = tail / 41, angle = time * .45 - p * 1.4;
      const sample = vocalWave[Math.floor(p * (vocalWave.length - 1))];
      const x = cx + Math.cos(angle) * orbitX, y = cy + Math.sin(angle) * orbitY + sample * unit * .2 * p;
      if (!tail) halo(ctx,x,y,unit*.21,'255,100,187',levels.vocals);
      ctx.fillStyle = color('vocals', levels.vocals * (1 - p) * .85);
      ctx.beginPath(); ctx.arc(x, y, Math.max(.5, (1 - p) * (2 + levels.vocals * 3)), 0, TAU); ctx.fill();
    }
  }
}

const painters = { 'night-city': nightCity, 'stem-garden': stemGarden, 'stem-orbit': stemOrbit };
export function drawStemScene(kind: NewStemScene, canvas: HTMLCanvasElement, voices: readonly StemVoice[], time: number, playing: boolean) {
  const view = beginVisualizer(canvas); if (!view) return;
  const { context: ctx, width: w, height: h, background } = view;
  try {
    let entry = states.get(canvas);
    if (!entry || entry.kind !== kind) { entry = { kind, state: createStemSceneState() }; states.set(canvas, entry); }
    const state = updateStemScene(entry.state, voices, time, playing);
    ctx.fillStyle = background; ctx.fillRect(0, 0, w, h);
    if (state.levels.original > .001) halo(ctx, w * .5, h * .5, Math.max(w, h) * .55, '226,190,141', state.levels.original * .25);
    if (kind === 'stem-orbit' && !voices.some(voice => voice.audible)) return;
    painters[kind]({ ctx, w, h, time, state });
  } finally { ctx.restore(); }
}
