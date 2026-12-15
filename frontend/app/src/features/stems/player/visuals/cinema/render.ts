import { kaleidoscope } from './kaleidoscope';
import { beginVisualizer } from '../canvas';
import type { StemVoice } from '../stemScene';
import { createMusicalMotion, musicalRoles, musicalPulse, updateMusicalMotion } from '../musicalMotion';
import { harbor, storm } from './skylines';
import { light } from './light';
import { coast, reef, antilla, wreckSize } from './water';
import { antillaImage } from '../sceneImage';
import { drive, partyRide } from './drive';
import { tank, waterLight } from './ocean';
import { shore } from './foreground';
import { motor } from './motor';

const sources = {
  kaleidoscope,
  'stem-weather': storm,
  'night-city': harbor,
  beach: coast,
  aquarium: reef,
  scuba: antilla,
  highway: 'const bool desert=true,party=false;' + drive,
  'gta-6': 'const bool desert=false,party=false;' + drive,
  'gta-party': 'const bool desert=false,party=true;' + drive,
};
export type Cinema = keyof typeof sources;
const responseRates: Partial<Record<Cinema, number>> = {
  'stem-weather': 2.1,
  'night-city': 3,
  'gta-6': 7,
};
export function isCinema(name: string): name is Cinema {
  return Object.hasOwn(sources, name);
}

function compile(gl: WebGL2RenderingContext, source: string) {
  const program = gl.createProgram()!;
  const shader = (stage: number, src: string) => {
    const obj = gl.createShader(stage)!;
    gl.shaderSource(obj, src);
    gl.compileShader(obj);
    gl.attachShader(program, obj);
    gl.deleteShader(obj);
  };
  shader(
    gl.VERTEX_SHADER,
    `#version 300 es
  void main(){vec2 v=vec2(gl_VertexID==1?3.:-1.,gl_VertexID==2?3.:-1.);gl_Position=vec4(v,0.,1.);}`,
  );
  shader(gl.FRAGMENT_SHADER, light + '\n' + source);
  gl.linkProgram(program);
  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
    const errors = gl.getAttachedShaders(program)?.map((obj) => gl.getShaderInfoLog(obj));
    gl.deleteProgram(program);
    throw Error('Scene shader: ' + errors);
  }
  const loc = (name: string) => gl.getUniformLocation(program, name);
  return {
    program,
    time: loc('t'),
    ride: loc('ride'),
    wreck: loc('wreck'),
    extent: loc('extent'),
    texture: null as WebGLTexture | null,
    res: loc('res'),
    music: loc('music'),
    vocalLight: loc('vocalLight'),
    hits: loc('hits'),
    bands: loc('bands'),
  };
}

function surface() {
  const surface = document.createElement('canvas');
  surface.className = 'scene-sky';
  surface.setAttribute('aria-hidden', 'true');
  const gl = surface.getContext('webgl2', { alpha: false, depth: false, stencil: false, antialias: false });
  if (!gl) return null;
  const programs = new Map<Cinema, ReturnType<typeof compile>>();
  const failed = new Set<Cinema>();
  surface.addEventListener('webglcontextlost', (event) => {
    event.preventDefault();
    surface.remove();
  });
  surface.addEventListener('webglcontextrestored', () => {
    programs.clear();
    failed.clear();
  });
  return { surface, gl, programs, failed };
}
// One GPU context for the active player, reused across track and scene changes.
let gpu: ReturnType<typeof surface> | undefined;
const states = new WeakMap<HTMLCanvasElement, ReturnType<typeof newState>>();
function newState(type: Cinema) {
  return {
    type,
    m: createMusicalMotion(),
    flow: { drums: 0, vocals: 0, other: 0, bass: 0 },
    strike: 0,
    scale: 1,
    last: 0,
    frames: 0,
    elapsed: 0,
  };
}
// Keep the adaptive resolution and motion history when the playlist swaps canvases.
export function moveCinema(from: HTMLCanvasElement, to: HTMLCanvasElement) {
  const state = states.get(from);
  if (!state) return;
  states.set(to, state);
  states.delete(from);
}
export function resetCinema(canvas: HTMLCanvasElement) {
  states.delete(canvas);
}
export function drawCinema(type: Cinema, canvas: HTMLCanvasElement, voices: StemVoice[], t: number, playing: boolean) {
  if (typeof document === 'undefined' || !canvas.ownerDocument) return false;
  if (gpu === undefined) gpu = surface();
  if (!gpu || gpu.gl.isContextLost() || gpu.failed.has(type)) return false;
  const { surface: world, gl, programs } = gpu;
  let program = programs.get(type);
  if (!program) {
    try {
      program = compile(gl, sources[type]);
      programs.set(type, program);
    } catch (error) {
      console.warn(error);
      gpu.failed.add(type);
      world.remove();
      return false;
    }
  }
  let state = states.get(canvas);
  if (state?.type !== type) {
    state = newState(type);
    states.set(canvas, state);
  }
  const { m, flow } = state;
  const dt = t - m.lastTime;
  updateMusicalMotion(m, voices, t, playing);
  // Delay changes to shapes and light pools without delaying individual drum attacks.
  const underwater = type === 'aquarium' || type === 'scuba';
  const ease = (a: number, b: number, rate: number) =>
    !b || dt < 0 || dt > 0.5 ? b : a + (b - a) * (1 - Math.exp(-rate * dt));
  // Underwater lights use their own envelopes. The fish swim on scene time.
  if (!underwater) {
    for (const role of musicalRoles) {
      const rate = responseRates[type] ?? (role === 'bass' ? 8 : 17);
      flow[role] = ease(flow[role], m.levels[role], rate);
    }
  }
  const music = { ...m, levels: underwater ? waterLight(m) : flow };
  const pulse = musicalPulse(m, 'drums', 8);
  state.strike = type === 'gta-6' ? ease(state.strike, pulse, 8) : pulse;
  const layer = beginVisualizer(canvas);
  if (!layer) return false;
  const { context: c, width: w, height: h } = layer;
  try {
    // Keep the foreground sharp even if a busy GPU needs a lower shader resolution.
    const now = performance.now(),
      dt = now - state.last;
    state.last = now;
    if (playing && dt > 0 && dt < 160) {
      state.elapsed += dt;
      state.frames++;
      if (state.frames === 75) {
        const ms = state.elapsed / state.frames;
        if (ms > 24) state.scale = Math.max(0.55, state.scale - 0.15);
        else if (ms < 17.7) state.scale = Math.min(1, state.scale + 0.05);
        state.elapsed = state.frames = 0;
      }
    }
    const width = Math.max(1, Math.round(canvas.width * state.scale)),
      height = Math.max(1, Math.round(canvas.height * state.scale));
    if (world.width !== width) world.width = width;
    if (world.height !== height) world.height = height;
    const host = canvas.parentElement?.querySelector('.scene-world');
    if (host && world.parentElement !== host) host.replaceChildren(world);
    gl.viewport(0, 0, width, height);
    gl.useProgram(program.program);
    gl.uniform1f(program.time, type === 'kaleidoscope' ? t * 0.43 : t);
    gl.uniform2f(program.res, width, height);
    if (program.wreck) {
      const image = antillaImage.read();
      if (!image) {
        world.remove();
        return false;
      }
      // Upload once per context. The program cache is rebuilt after context loss.
      if (!program.texture) {
        program.texture = gl.createTexture();
        gl.bindTexture(gl.TEXTURE_2D, program.texture);
        gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, image);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
        gl.generateMipmap(gl.TEXTURE_2D);
      }
      gl.bindTexture(gl.TEXTURE_2D, program.texture);
      gl.uniform1i(program.wreck, 0);
      const size = wreckSize(w, h);
      gl.uniform2f(program.extent, w / size.width, h / size.height);
    }
    const ride = type === 'gta-party' ? partyRide(t, w / h) : undefined;
    if (ride) gl.uniform4f(program.ride, ride.travel, ride.turn, ride.ahead, ride.bank);
    const { drums, bass, vocals, other } = music.levels;
    gl.uniform4f(program.music, drums, bass, vocals, other);
    gl.uniform1f(program.vocalLight, m.vocalLight);
    gl.uniform3f(program.hits, state.strike, pulse, Math.max(-1, m.gestures.drums.lastHit));
    gl.uniform3fv(program.bands, m.texture);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
    if (host) c.clearRect(0, 0, w, h);
    else c.drawImage(world, 0, 0, w, h);
    const frame = { c, w, h, t, m: music, kick: state.strike };
    if (type === 'beach') shore(frame);
    else if (underwater) tank(frame, type === 'scuba');
    else if (ride) motor(frame, false, ride);
    else if (type === 'highway' || type === 'gta-6') motor(frame, type === 'highway');
    return true;
  } finally {
    c.restore();
  }
}
