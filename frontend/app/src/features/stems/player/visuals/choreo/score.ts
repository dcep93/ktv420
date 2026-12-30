// A figure names a shot and the pose the lead will reach at its end.
// A cut moves the camera instantly. The dancers always continue from the previous pose.
export const moves = [
  'step', 'bounce', 'shuffle', 'running-man', 'skate', 'kick', 'heel-toe', 'cross-step',
  'knee-pop', 'lunge', 'squat', 'slide', 'twist', 'jump', 'spin', 'stomp', 'rock', 'freeze',
] as const;
export const arms = [
  'pump', 'swing', 'hit', 'wave', 'point', 'windmill', 'cross', 'robot', 'roll', 'clap',
  'reach', 'frame', 'pull', 'punch', 'snap', 'sweep', 'salute', 'lock',
] as const;
const formations = ['solo', 'duet', 'trio', 'line', 'chevron', 'arc', 'stagger', 'circle', 'split', 'cascade'] as const;
const sets = ['lake', 'grove', 'gallery', 'fan', 'storm', 'eclipse', 'bloom'] as const;
const lights = ['dawn', 'jade', 'indigo', 'ember', 'lacquer', 'ice', 'plum', 'gold'] as const;

export type Levels = Record<'vocals' | 'drums' | 'bass' | 'other', number>;
export type Vector = [number, number, number];
export type Figure = {
  name: string;
  start: number;
  duration: number;
  action: {
    move: typeof moves[number];
    arms: typeof arms[number];
    to: [number, number];
    cycles: number;
    mirror: boolean;
    yaw: number;
    size: number;
  };
  response: Levels;
  camera: Vector;
  cut: boolean;
  cast: typeof formations[number];
  set: typeof sets[number];
  light: typeof lights[number];
};
export type ChoreoScore = { duration: number; figures: Figure[] };

function object(value: unknown): Record<string, unknown> {
  if (!value || typeof value !== 'object' || Array.isArray(value)) throw Error('expected an object');
  return value as Record<string, unknown>;
}
function option<T extends string>(value: unknown, choices: readonly T[]): T {
  if (!choices.includes(value as T)) throw Error(`expected one of ${choices.join(', ')}`);
  return value as T;
}
function number(value: unknown, min: number, max: number): number {
  if (typeof value !== 'number' || !(value >= min && value <= max)) throw Error(`expected a number in [${min}, ${max}]`);
  return value;
}
function vector(value: unknown, limits: Vector): Vector {
  if (!Array.isArray(value) || value.length !== 3) throw Error('expected three coordinates');
  return limits.map((limit, i) => number(value[i], -limit, limit)) as Vector;
}

export function compileScore(data: unknown): ChoreoScore {
  const { figures } = object(data);
  if (!Array.isArray(figures) || !figures.length) throw Error('Choreo requires a nonempty figures array');
  let duration = 0;
  const timeline = figures.map((value, index): Figure => {
    try {
      const f = object(value);
      const a = object(f.action);
      if (typeof f.name !== 'string' || !f.name.trim()) throw Error('missing name');
      const response = f.response === undefined ? {} : object(f.response);
      if (!Array.isArray(a.to) || a.to.length !== 2) throw Error('expected [x, z] on the dance floor');
      if (a.mirror !== undefined && typeof a.mirror !== 'boolean') throw Error('expected a boolean mirror');
      const camera = vector(f.camera, [360, 85, 50]);
      if (camera[2] < 5) throw Error('camera distance must be at least 5');
      if (f.cut !== undefined && typeof f.cut !== 'boolean') throw Error('expected a boolean cut');
      const start = duration;
      const seconds = number(f.duration, .001, 3600);
      // Decimal cue boundaries should land on the new figure even after many additions.
      duration = Math.round((duration + seconds) * 1e6) / 1e6;
      return {
        name: f.name, start, duration: seconds,
        action: {
          move: option(a.move, moves), arms: option(a.arms, arms),
          to: [number(a.to[0], -6, 6), number(a.to[1], -4, 4)],
          cycles: number(a.cycles, .125, 8), mirror: a.mirror === true,
          yaw: number(a.yaw, -360, 360), size: number(a.size ?? 1, .25, 1.5),
        },
        response: {
          vocals: number(response.vocals ?? 1, 0, 3), drums: number(response.drums ?? 1, 0, 3),
          bass: number(response.bass ?? 1, 0, 3), other: number(response.other ?? 1, 0, 3),
        },
        camera, cut: f.cut === true, cast: option(f.cast, formations),
        set: option(f.set, sets), light: option(f.light, lights),
      };
    } catch (error) {
      throw Error(`Choreo figure ${index + 1}: ${error instanceof Error ? error.message : error}`);
    }
  });
  return { duration, figures: timeline };
}

export const mix = (a: number, b: number, u: number) => a + (b - a) * u;
export const clamp = (x: number) => Math.min(1, Math.max(0, x));
export const smooth = (x: number) => x * x * (3 - 2 * x);
export const radians = Math.PI / 180;
export const tau = Math.PI * 2;

export function cueAt(score: ChoreoScore, time: number) {
  const { figures } = score;
  time = Math.min(score.duration, Math.max(0, Number.isFinite(time) ? time : 0));
  let low = 0, high = figures.length;
  while (low + 1 < high) {
    const mid = (low + high) >>> 1;
    if (figures[mid].start <= time) low = mid;
    else high = mid;
  }
  const figure = figures[low], previous = figures[Math.max(0, low - 1)];
  const u = clamp((time - figure.start) / figure.duration);
  const camera = figure.camera.map((v, i) => mix(previous.camera[i], v, figure.cut ? 1 : smooth(u))) as Vector;
  return { figure, previous, camera, time, u };
}
export type Cue = ReturnType<typeof cueAt>;
