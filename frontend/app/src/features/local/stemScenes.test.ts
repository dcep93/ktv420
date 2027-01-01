import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createStemSceneState, stemRoles, updateStemScene, type StemVoice } from '../stems/player/visuals/stemScene';
import { drawStemScene, type NewStemScene } from '../stems/player/visuals/stemScenes';
import { combinedVisualizers, isCombinedVisualizer } from '../stems/player/visuals/combinedVisualizers';
import { supportsVisualizer, visualizerForSong, visualizerOptions } from '../stems/player/visualizerOptions';
import { drawChoreo, paintChoreo, resetChoreo } from '../stems/player/visuals/choreo/render';
import { registeredChoreo } from '../stems/player/visuals/choreo/registry';
import { floor, stage } from '../stems/player/visuals/choreo/stage';
import { drawRipples } from '../stems/player/visuals/choreo/water';
import { skins, venueArt, type SkinId } from '../stems/player/visuals/choreo/skins';
import { validSnapshot } from './recording';

function voice(name: string, amplitude = .2): StemVoice {
  return { name, input: name === 'original', audible: true, analyser: {
    fftSize: 128, frequencyBinCount: 64, context: { sampleRate: 44100 },
    getFloatTimeDomainData(buffer: Float32Array) { buffer.fill(amplitude); },
    getByteFrequencyData(buffer: Uint8Array) { buffer.fill(100); },
  } as unknown as AnalyserNode };
}

test('combined scenes use each audible stem independently and preserve source level', () => {
  for (const role of stemRoles) {
    const state = createStemSceneState();
    updateStemScene(state, [voice(role)], 1, true);
    assert.ok(state.levels[role] > 0);
    for (const other of stemRoles.filter(r => r !== role)) assert.equal(state.levels[other], 0);
    const quiet = createStemSceneState();
    updateStemScene(quiet, [voice(role, .1)], 1, true);
    assert.ok(Math.abs(quiet.levels[role] * 2 - state.levels[role]) < 1e-6, 'a quieter source should dim its layer');
  }
});

test('mute clears layers and drum history immediately; seeks reset smoothing and onset history', () => {
  const voices = stemRoles.map(role => voice(role)), state = createStemSceneState();
  updateStemScene(state, voices, 2, true);
  assert.equal(state.strikeTime, 2);
  voices.forEach(v => { v.audible = false; });
  updateStemScene(state, voices, 2.01, true);
  assert.ok(stemRoles.every(role => state.levels[role] === 0));
  assert.equal(state.strikeTime, -Infinity); assert.equal(state.pulse, 0); assert.equal(state.vocalWave, undefined);
  const loud = voice('bass'); updateStemScene(state, [loud], 2.02, true);
  const fresh = createStemSceneState();
  updateStemScene(state, [voice('vocals', .1)], 1, true);
  updateStemScene(fresh, [voice('vocals', .1)], 1, true);
  assert.deepEqual(state.levels, fresh.levels);
});

// Real renderers with a recording canvas context: catch nonfinite geometry,
// leaking save/restore, stale muted layers and accidentally unbounded drawing.
function surface(width: number, height: number) {
  let operations = 0, depth = 0, marks = 0;
  const context = new Proxy({}, {
    get(_target, key) {
      if (key === 'canvas') return { width, height };
      if (key === 'createLinearGradient' || key === 'createRadialGradient') return (...args: number[]) => {
        args.forEach(value => assert.ok(Number.isFinite(value))); operations++;
        return { addColorStop() { operations++; } };
      };
      return (...args: unknown[]) => {
        operations++;
        for (const arg of args) if (typeof arg === 'number') assert.ok(Number.isFinite(arg), `${String(key)} received ${arg}`);
        if (key === 'save') depth++;
        if (key === 'restore') { depth--; assert.ok(depth >= 0); }
        if (key === 'fill' || key === 'stroke' || key === 'fillRect') marks++;
      };
    },
    set() { return true; },
  });
  return { canvas: { width, height, getContext: () => context } as unknown as HTMLCanvasElement,
    reset() { operations = marks = 0; }, read: () => ({ operations, depth, marks }) };
}
const modes: NewStemScene[] = ['night-city', 'stem-garden', 'stem-orbit'];
for (const mode of modes) test(`${mode} stays bounded, supports every solo and clears muted contributions`, () => {
  for (const [width, height] of [[360, 210], [1600, 360], [2400, 1200]]) {
    const s = surface(width, height), voices = stemRoles.map(role => voice(role));
    for (let frame = 0; frame < 120; frame++) {
      s.reset(); drawStemScene(mode, s.canvas, voices, frame / 60, true);
      assert.equal(s.read().depth, 0); assert.ok(s.read().operations < 2400);
    }
    voices.forEach(v => { v.audible = false; });
    s.reset(); drawStemScene(mode, s.canvas, voices, 2, true);
    assert.equal(s.read().marks, 1, 'muted scene contains only its background');
    for (const v of voices) {
      v.audible = true; s.reset(); drawStemScene(mode, s.canvas, voices, 2.1, true);
      assert.ok(s.read().marks > 1, `${v.name} should have its own visible contribution`);
      v.audible = false;
    }
  }
});

test('the generic picker excludes song-specific and retired scenes while replays recognize them', () => {
  for (const [value, scene] of Object.entries(combinedVisualizers)) {
    const option = visualizerOptions.find(option => option.value === value);
    assert.ok(supportsVisualizer(value));
    if (value === 'choreo' || value === 'signal-loom' || value === 'hippie-mirage') assert.equal(option, undefined);
    else{assert.ok(option); assert.equal(option.label, scene.label); assert.ok(isCombinedVisualizer(option.value));}
    assert.ok(validSnapshot({ visualizer: value, tempo: 1, pitch: 0, spotlight: null,
      stems: [{ name: 'vocals.mp3', input: false, volume: 1, mute: false, deafen: false, effect: 'wah', value: 0 }] }));
  }
  assert.equal(isCombinedVisualizer('time-ribbon'), false);
});

test('Ink Tank replaces Karaoke in the picker and supplies the scene for legacy recordings', () => {
  assert.equal(visualizerOptions.some(option => option.value === 'karaoke'), false);
  assert.equal(isCombinedVisualizer('karaoke'), false);
  assert.equal(visualizerOptions.find(option => option.value === 'ink-tank')?.label, 'Ink Tank');
  assert.ok(isCombinedVisualizer('ink-tank'));
  assert.ok(supportsVisualizer('karaoke'));
  assert.ok(validSnapshot({ visualizer: 'karaoke', tempo: 1, pitch: 0, spotlight: null,
    stems: [{ name: 'vocals.mp3', input: false, volume: 1, mute: false, deafen: false, effect: 'wah', value: 0 }] }));
  assert.equal(visualizerForSong('karaoke'), 'ink-tank');
});

test('Highway perspective converges at the horizon and widens toward the listener', async () => {
  const {highwayPoint}=await import('../stems/player/visuals/highway');
  for(const time of [0,10,1000]) {
    let lastWidth=0,lastY=0;
    for(let i=0;i<=100;i++){
      const left=highwayPoint(i/100,-1,1200,600,time),right=highwayPoint(i/100,1,1200,600,time);
      assert.ok(right.x-left.x>=lastWidth);
      assert.ok(left.y>=lastY);
      assert.equal(left.y,right.y);
      lastWidth=right.x-left.x;lastY=left.y;
    }
  }
});

test('Highway is a bounded combined scene with independent stem contributions and safe seeks', async () => {
  const {drawHighway,resetHighway}=await import('../stems/player/visuals/highway');
  for(const [width,height] of [[360,210],[1600,360],[2400,1200]]) {
    const s=surface(width,height),voices=stemRoles.map(role=>voice(role));
    for(let i=0;i<120;i++){
      s.reset();drawHighway(s.canvas,voices,i/60,true);
      assert.equal(s.read().depth,0);assert.ok(s.read().operations<3000);
    }
    // Sustain Other long enough to exercise the daytime/cloud rendering branch.
    for(let frame=120;frame<60*70;frame++){
      s.reset();drawHighway(s.canvas,voices,frame/60,true);
      assert.equal(s.read().depth,0);assert.ok(s.read().operations<3000);
    }
    resetHighway(s.canvas);
    voices.forEach(v=>{v.audible=false;});
    s.reset();drawHighway(s.canvas,voices,2,true);const silent=s.read().marks;
    for(const role of ['drums','vocals','original']) {
      const v=voices.find(v=>v.name===role)!;v.audible=true;
      s.reset();drawHighway(s.canvas,voices,2.1,true);
      assert.ok(s.read().marks>silent,role);v.audible=false;
    }
    for(const time of [2.1,2.1,1,4000]){
      s.reset();drawHighway(s.canvas,voices,time,false);
      assert.equal(s.read().depth,0);assert.equal(s.read().marks,silent);
    }
    resetHighway(s.canvas);drawHighway(s.canvas,voices,0,true);
    assert.equal(s.read().depth,0);
  }
});

test('Highway palette evolves continuously across minute boundaries and wraparound',async()=>{
  const {highwayHue}=await import('../stems/player/visuals/highway');
  const distance=(a:number,b:number)=>Math.abs(((a-b+540)%360)-180);
  assert.ok(distance(highwayHue(0),highwayHue(60))>100);
  assert.equal(highwayHue(0),highwayHue(300));
  for(let i=0;i<360*60;i++)assert.ok(distance(highwayHue(i/60),highwayHue((i+1)/60))<.07);
  for(const time of [60,120,180,240,300])assert.ok(distance(highwayHue(time-.001),highwayHue(time+.001))<.0001);
  assert.ok(Number.isFinite(highwayHue(NaN)));
});

const plateCover = { width: 2, height: 2, grains: new Float32Array([
  .25, .25, 1, 0,  .75, .25, 1, 1,  .25, .75, 1, 2,  .75, .75, 1, 3,
]) };

test('Resonance Plate paints only the background before loading or after clearing a cover', async () => {
  const { drawArtScene } = await import('../stems/player/visuals/artScenes');
  const s = surface(640, 360), voices = stemRoles.map(role => voice(role));
  for (const artwork of [undefined, plateCover, undefined]) {
    s.reset();
    drawArtScene('resonance-plate', s.canvas, voices, 1, true, artwork);
    if (artwork) assert.ok(s.read().marks > 1);
    else assert.equal(s.read().marks, 1);
  }
});

const artModes = ['signal-loom', 'ink-tank', 'resonance-plate', 'glassworks', 'beach', 'aquarium', 'scuba', 'rock-show', 'disco-ball', 'hippie-mirage'] as const;
for (const mode of artModes) test(`${mode} is bounded at full height, supports solos and clears every muted layer`, async () => {
  const { drawArtScene, resetArtScene } = await import('../stems/player/visuals/artScenes');
  const artwork = mode === 'resonance-plate' ? plateCover : undefined;
  for (const [width, height] of [[360, 210], [1600, 360], [2400, 1200]]) {
    const s = surface(width, height), voices = stemRoles.map(role => voice(role));
    for (let frame = 0; frame < 120; frame++) {
      s.reset(); drawArtScene(mode, s.canvas, voices, frame / 60, true, artwork);
      assert.equal(s.read().depth, 0); assert.ok(s.read().operations < 6500, `${mode}: ${s.read().operations}`);
    }
    voices.forEach(v => { v.audible = false; });
    s.reset(); drawArtScene(mode, s.canvas, voices, 2, true, artwork);
    const silentMarks = s.read().marks;
    // Scenes with a persistent backdrop still draw it in silence.
    if (mode === 'aquarium' || mode === 'scuba') assert.ok(silentMarks > 100);
    else if (mode === 'rock-show' || mode === 'disco-ball' || mode === 'hippie-mirage') assert.ok(silentMarks > 1);
    else assert.equal(silentMarks, 1);
    for (const [index, v] of voices.entries()) {
      v.audible = true; s.reset(); drawArtScene(mode, s.canvas, voices, 2.1 + index / 60, true, artwork);
      if (mode === 'resonance-plate' && v.input) assert.equal(s.read().marks, 1, 'Original must not light Resonance Plate');
      else assert.ok(s.read().marks > silentMarks, `${mode} should draw ${v.name}`);
      v.audible = false;
    }
    for (const time of [2.1, 2.1, 1, 4000]) {
      s.reset(); drawArtScene(mode, s.canvas, voices, time, false, artwork);
      assert.equal(s.read().depth, 0); assert.equal(s.read().marks, silentMarks);
    }
    resetArtScene(s.canvas);
  }
});

test('art histories are bounded, stop when paused and reset on seek; mute removes old samples', async () => {
  const { createArtState, updateArtState, HISTORY } = await import('../stems/player/visuals/artSceneState');
  const state = createArtState(), voices = stemRoles.map(role => voice(role));
  for (let i = 0; i < 2000; i++) updateArtState(state, voices, i / 60, true);
  assert.equal(state.count, HISTORY); assert.equal(state.history.reduce((sum, b) => sum + b.length, 0), HISTORY * 5);
  const before = state.history.map(b => Array.from(b)), time = state.time;
  for (let i = 0; i < 10; i++) updateArtState(state, voices, time, false);
  assert.equal(state.time, time); assert.deepEqual(state.history.map(b => Array.from(b)), before);
  voices[2].audible = false; updateArtState(state, voices, time, false);
  assert.ok(state.history[2].every(v => v === 0)); assert.equal(state.audio.levels.vocals, 0);
  updateArtState(state, voices, 1, true);
  const fresh = createArtState(); updateArtState(fresh, voices, 1, true);
  assert.deepEqual(state, fresh);
});

test('Delay Pedal is retired from picker but old replay IDs work; Hollow Echoes stays', () => {
  assert.equal(visualizerOptions.some(v => v.value === 'delay-pedal'), false);
  assert.ok(visualizerOptions.some(v => v.value === 'hollow-echoes'));
  assert.ok(supportsVisualizer('delay-pedal')); assert.equal(supportsVisualizer('unknown'), false);
});

test('paused art keeps its geometry even after analyser output goes silent', async () => {
  const { createArtState, updateArtState } = await import('../stems/player/visuals/artSceneState');
  const state = createArtState(); updateArtState(state, [voice('vocals', .2)], 1, true);
  updateArtState(state, [voice('vocals', 0)], 1, false);
  const paused = structuredClone(state);
  for (let i = 0; i < 120; i++) updateArtState(state, [voice('vocals', 0)], 1, false);
  assert.deepEqual(state, paused); assert.ok(state.audio.levels.vocals > 0);
  const muted = voice('vocals', 0); muted.audible = false;
  updateArtState(state, [muted], 1, false); assert.equal(state.audio.levels.vocals, 0);
});

test('Orbit keeps its planet through silent passages even without bass', () => {
  const s = surface(900, 500);
  drawStemScene('stem-orbit', s.canvas, [voice('vocals', 0)], 10, true);
  assert.ok(s.read().marks > 1);
  assert.equal(s.read().depth, 0);
});

test('underwater scenes keep balanced, finite geometry on long swims and seeks', async () => {
  const { tank } = await import('../stems/player/visuals/cinema/ocean');
  const { createMusicalMotion } = await import('../stems/player/visuals/musicalMotion');
  const m = createMusicalMotion();
  for (const scuba of [false, true]) {
    for (const [w,h] of [[360,640], [1600,360], [2400,1200]]) {
      const s = surface(w,h);
      const c = s.canvas.getContext('2d')!;
      for (const t of [0, 59, 84, 257, 3000, 12]) {
        s.reset();
        tank({ c, w, h, t, m, kick: 0 }, scuba);
        assert.equal(s.read().depth, 0);
        assert.ok(s.read().operations < 12000);
        assert.ok(s.read().marks > 100);
      }
    }
  }
});

test('underwater lighting catches attacks and clears on mute', async () => {
  const { waterLight } = await import('../stems/player/visuals/cinema/ocean');
  const { createMusicalMotion, updateMusicalMotion } = await import('../stems/player/visuals/musicalMotion');
  for (const fps of [30, 60, 120]) {
    const m = createMusicalMotion();
    const voices = ['drums', 'bass', 'other'].map(role => voice(role));
    updateMusicalMotion(m, [], 0, true);
    updateMusicalMotion(m, voices, 1 / fps, true);
    updateMusicalMotion(m, voices, 2 / fps, true);
    const attack = waterLight(m);
    assert.ok(attack.bass > .4 && attack.other > .3);
    updateMusicalMotion(m, voices, m.time, false);
    assert.deepEqual(waterLight(m), attack);
    updateMusicalMotion(m, [], m.time, false);
    assert.deepEqual(waterLight(m), { drums: 0, bass: 0, vocals: 0, other: 0 });
  }
});

test('each underwater light changes the paint without moving a swimmer or fin', async () => {
  const { swimmers } = await import('../stems/player/visuals/cinema/ocean');
  const dark = { bass: 0, voice: 0, beat: 0, glint: 0 };
  function render(t: number, scuba: boolean, lights: typeof dark) {
    const geometry: unknown[][] = [], colors: unknown[] = [];
    const ctx = surface(960, 540).canvas.getContext('2d')!;
    const c = new Proxy(ctx, {
      get(target, key) {
        if (key === 'createLinearGradient' || key === 'createRadialGradient') {
          return () => ({ addColorStop(_at: number, color: string) { colors.push(color); } });
        }
        return (...args: unknown[]) => {
          if (['translate', 'rotate', 'scale', 'moveTo', 'lineTo', 'arc', 'ellipse',
            'quadraticCurveTo', 'bezierCurveTo'].includes(String(key))) geometry.push([key, ...args]);
          Reflect.get(target, key)(...args);
        };
      },
      set(_target, key, value) {
        if (key === 'globalAlpha' || ((key === 'fillStyle' || key === 'strokeStyle') && typeof value === 'string')) colors.push(value);
        return true;
      },
    });
    swimmers(c, 960, 540, t, scuba, lights);
    return { geometry, colors };
  }
  for (const scuba of [false, true]) {
    const still = render(17, scuba, dark);
    assert.ok(still.geometry.length > 100);
    assert.notDeepEqual(render(17.1, scuba, dark).geometry, still.geometry);
    for (const role of Object.keys(dark)) {
      const lit = render(17, scuba, { ...dark, [role]: 1 });
      assert.deepEqual(lit.geometry, still.geometry, role);
      assert.notDeepEqual(lit.colors, still.colors, role);
    }
  }
});

test('Rock Show flashes the entire amber bank with the live drum level, including rapid accents', async () => {
  const { drawRockShow } = await import('../stems/player/visuals/rockShow');
  const { createArtState } = await import('../stems/player/visuals/artSceneState');
  const { updateMusicalMotion } = await import('../stems/player/visuals/musicalMotion');
  const state = createArtState();
  const ctx = surface(1200, 675).canvas.getContext('2d')!;
  let alpha = 0;
  const beams: number[] = [];
  const c = new Proxy(ctx, {
    set(target, key, value) {
      if (key === 'globalAlpha') alpha = value;
      return Reflect.set(target, key, value);
    },
    get(target, key) {
      if (key === 'transform') return () => beams.push(alpha);
      return Reflect.get(target, key);
    },
  });
  function frame(time: number, amplitude?: number) {
    beams.length = 0;
    updateMusicalMotion(state.music, amplitude === undefined ? [] : [voice('drums', amplitude)], time, true);
    drawRockShow({ c, w: 1200, h: 675, state });
    assert.equal(beams.length, amplitude === undefined ? 0 : 18);
    assert.ok(beams.every(power => power === beams[0]), 'center and wings must flash together');
    return beams[0];
  }
  frame(0);
  const first = frame(.02, .2);
  const dip = frame(.06, 0);
  assert.ok(first > dip && frame(.09, .3) > first);
  frame(.10);
});

test('Night City fallback reveals more blocks without stretching the central roofs or windows', () => {
  function center(width: number) {
    const { canvas } = surface(width, 346);
    const ctx = canvas.getContext('2d')!;
    const points: number[][] = [];
    const recording = new Proxy(ctx, {
      get(target, key) {
        if (key === 'lineTo' || key === 'fillRect') return (x: number, y: number, ...size: number[]) => {
          if (Math.abs(x - width / 2) < 220) points.push([Math.round(x - width / 2), y, ...size]);
        };
        return Reflect.get(target, key);
      },
    });
    const view = { width, height: 346, getContext: () => recording } as unknown as HTMLCanvasElement;
    drawStemScene('night-city', view, [voice('bass'), voice('drums')], 2, true);
    return points;
  }
  const regular = center(616);
  assert.ok(regular.some(point => point.length === 2) && regular.some(point => point.length === 4));
  assert.deepEqual(center(1884), regular);
});

test('Scuba keeps the moray in the wreck opening when the viewport changes shape', async () => {
  const { swimmers } = await import('../stems/player/visuals/cinema/ocean');
  const { wreckSize } = await import('../stems/player/visuals/cinema/water');
  for (const [w,h] of [[390,844], [1920,1080], [1440,260]]) {
    const { width, height } = wreckSize(w,h);
    assert.ok(width <= w && height <= h);
    assert.ok(width / height > 1.45 && width / height < 2.05);
    const c = surface(w,h).canvas.getContext('2d')!;
    const positions: number[][] = [];
    const recorder = new Proxy(c, { get: (ctx,key) => key === "translate" ? (x:number,y:number) => positions.push([x,y]) : Reflect.get(ctx,key) });
    const hole = [width * 268 / 1672, h - height * (1 - 600 / 941)];
    for (const time of [0, 15, 131]) {
      positions.length = 0;
      swimmers(recorder,w,h,time,true,{bass:0,voice:0,beat:0,glint:0});
      assert.ok(positions.some(([x,y]) => Math.hypot(x-hole[0],y-hole[1]) < height * .01));
    }
  }
});

test('each venue has a distinct, repeatable backdrop independent of the performance', t => {
  const plates = skins.map(({ id }) => {
    const plate = { naturalWidth: 1774, naturalHeight: 887 } as HTMLImageElement;
    t.mock.method(venueArt(id), 'read', () => plate);
    return plate;
  });
  const s = surface(1600, 1000);
  const paths: number[] = [];
  const ctx = new Proxy(s.canvas.getContext('2d')!, {
    get(target, key) {
      if (key === 'drawImage') return (plate: HTMLImageElement, ...values: number[]) => {
        assert.ok(values.every(Number.isFinite));
        paths.push(plates.indexOf(plate), ...values);
      };
      return Reflect.get(target, key);
    },
  });
  const backdrop = (skin: SkinId) => {
    paths.length = 0;
    stage(ctx, 1600, skin);
    assert.equal(s.read().depth, 0);
    assert.equal(paths[0], skins.findIndex(item => item.id === skin));
    return paths.slice();
  };
  const shots = skins.map(({ id }) => backdrop(id));
  for (const [i, { id }] of skins.entries()) {
    for (const other of shots.slice(0, i)) assert.notDeepEqual(shots[i], other, id);
    assert.deepEqual(backdrop(id), shots[i], id);
  }
});

test('both shorelines stay above the floor lights in portrait, Watch and the wide mixer', t => {
  for (const skin of ['echo', 'nova'] as const) {
    for (const [iw, ih, horizon, widths] of [
      [941, 1672, skin === 'echo' ? 1370 : 1394, [462, 830]],
      [1774, 887, skin === 'echo' ? 731 : 743, [1300, 1778, 5000]],
    ] as const) {
      const plate = { naturalWidth: iw, naturalHeight: ih } as HTMLImageElement;
      t.mock.method(venueArt(skin, iw / ih), 'read', () => plate);
      for (const width of widths) {
        const s = surface(width, 1000);
        let coverage = 0;
        const ctx = new Proxy(s.canvas.getContext('2d')!, {
          get(target, key) {
            if (key === 'drawImage') return (_: HTMLImageElement, ...rect: number[]) => {
              const [, y, , height, x, top, span, size] = rect;
              if (y > horizon || y + height <= horizon) return;
              const shore = top + (horizon - y) * size / height;
              assert.ok(shore < floor - 15 && shore > floor - 40);
              assert.ok(Math.abs(x - coverage) < .001);
              coverage += span;
            };
            return Reflect.get(target, key);
          },
        });
        stage(ctx, width, skin);
        assert.ok(Math.abs(coverage - width) < .001);
      }
    }
  }
});

test('reflections stay below the stage, follow song time and move less on Nova', () => {
  const reflection = surface(800, 95).canvas;
  function frame(time: number, lagoon: boolean) {
    const s = surface(800, 450);
    const strips: number[][] = [];
    const ctx = new Proxy(s.canvas.getContext('2d')!, {
      get(target, key) {
        if (key === 'drawImage') return (image: HTMLCanvasElement, ...rect: number[]) => {
          assert.equal(image, reflection);
          strips.push(rect);
        };
        return Reflect.get(target, key);
      },
    });
    drawRipples(ctx, reflection, 1000 * 800 / 450, time, lagoon);
    assert.equal(s.read().depth, 0);
    assert.ok(strips.length > 1 && strips.length <= 100);
    let end = 0;
    for (const [, sourceY, , sourceH, , y, width, height] of strips) {
      assert.ok(sourceY >= 0 && sourceY + sourceH <= reflection.height);
      assert.ok(width > 0 && height > 0 && y >= end - 1e-6);
      end = y + height;
      assert.ok(floor + end <= 1000);
    }
    return strips;
  }
  const first = frame(149.31, true);
  assert.notDeepEqual(first, frame(149.81, true));
  assert.deepEqual(first, frame(149.31, true));
  const drift = (strips: number[][]) => strips.reduce((sum, r) => sum + Math.abs(r[4] + r[6] / 2), 0);
  assert.ok(drift(frame(149.31, false)) < drift(first));
});

test('all Choreo skins render every figure on portrait, mixer and Watch canvases without WebGL', () => {
  const { score } = registeredChoreo('demo-v1')!;
  for (const [width, height] of [[390, 844], [1280, 210], [1920, 1080]]) {
    const s = surface(width, height);
    for (const f of score.figures) for (const { id: skin } of skins) {
      s.reset();
      paintChoreo(s.canvas, score, f.start + f.duration / 2, { drums: 1, bass: .5, vocals: .8, other: .7 }, skin);
      const { depth, operations, marks } = s.read();
      assert.equal(depth, 0, f.name);
      // The static scenery is now a single image. Count the fixtures in
      // isolation so an empty performance cannot pass on scenery alone.
      assert.ok(operations < 42000 && marks > 100, `${f.name} (${skin}, ${width}px) drew ${marks} marks in ${operations} operations`);
    }
  }
});

test('paused Choreo can switch skins, mute and restore the same lighting cue without advancing', () => {
  const { score } = registeredChoreo('demo-v1')!;
  const ctx = surface(720, 405).canvas.getContext('2d')!;
  let coordinates: number[] = [];
  // Counted marks alone would miss a change in beam aim.
  const recorder = new Proxy(ctx, {
    get(target, key) {
      if (key === 'moveTo' || key === 'lineTo' || key === 'transform') return (x: number, y: number) => coordinates.push(x, y);
      return Reflect.get(target, key);
    },
  });
  const canvas = { width: 720, height: 405, getContext: () => recorder } as unknown as HTMLCanvasElement;
  const vocal = { ...voice('vocals.mp3', 0), stereoRms: .12 };
  const draw = (skin: SkinId, audible = true) => {
    coordinates = [];
    drawChoreo(canvas, score, [{ ...vocal, audible }], 70.8, false, skin);
    return coordinates;
  };
  const poses = skins.map(({ id }) => draw(id));
  for (const [index, { id }] of skins.entries()) {
    const before = poses[index];
    assert.ok(before.length > 0);
    // Venues can share a rig layout. Pausing and changing venue must not
    // advance that rig or leave the previous positioning in the cache.
    draw(skins[(index + 1) % skins.length].id);
    assert.deepEqual(draw(id), before, id);
    assert.notDeepEqual(draw(id, false), before, id);
    assert.deepEqual(draw(id), before, id);
    resetChoreo(canvas);
    assert.deepEqual(draw(id), before, id);
  }
});
