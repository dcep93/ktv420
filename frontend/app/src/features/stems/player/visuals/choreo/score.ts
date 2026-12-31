import { compileRig } from './rig';

// All distances in the score are relative to the illuminated width of the stage.
export const patterns = ['still', 'solitary', 'duet', 'columns', 'fold', 'wings', 'split', 'weave', 'focus', 'sweep', 'crown', 'burst'] as const;
export const palettes = {
  polar: ['#2952ff', '#03c9ff', '#8dfffc'],
  lilac: ['#ffe6b4', '#a08bff', '#d9b3ff'],
  orchid: ['#5323ff', '#bc32ff', '#ff7aca'],
  ruby: ['#e50931', '#ff3b19', '#ffac58'],
  dusk: ['#5018d9', '#ff246b', '#ffb443'],
  jade: ['#035cff', '#00f09c', '#bcff68'],
  solar: ['#ed254b', '#ff860c', '#ffebac'],
  prism: ['#115aff', '#ff2488', '#ffbc44'],
  dawn: ['#6738ff', '#ffa34c', '#fff7d5'],
} as const;
export type Levels = Record<'vocals' | 'drums' | 'bass' | 'other', number>;
export type Figure = {
  name: string;
  start: number;
  duration: number;
  pattern: typeof patterns[number];
  color: keyof typeof palettes;
  power: number;
  reach: number;
  rig: number;
  pan: number;
  hit: boolean;
  pulse?: number;
  shutters?: number[];
  footlights?: number[];
  bells?: { bank: number; beat: number };
  response: Levels;
};
export type ChoreoScore = { duration: number; figures: Figure[]; beat: number; downbeat: number; rig: ReturnType<typeof compileRig> };

function object(value: unknown): Record<string, unknown> {
  if (!value || typeof value !== 'object' || Array.isArray(value)) throw Error('expected an object');
  return value as Record<string, unknown>;
}
function number(value: unknown, min: number, max: number): number {
  if (typeof value !== 'number' || !(value >= min && value <= max)) throw Error(`expected a number in [${min}, ${max}]`);
  return value;
}

export function compileScore(data: unknown): ChoreoScore {
  const { figures, bpm, downbeat, moves, lines, relight } = object(data);
  if (!Array.isArray(figures) || !figures.length) throw Error('Choreo requires a nonempty figures array');
  const beat = 60 / number(bpm, 1, 500);
  const pickup = number(downbeat, 0, Infinity);
  let duration = 0;
  const timeline = figures.map((value, index): Figure => {
    try {
      const f = object(value);
      if (typeof f.name !== 'string' || !f.name.trim()) throw Error('missing name');
      if (!patterns.includes(f.pattern as Figure['pattern'])) throw Error('unknown pattern');
      if (typeof f.color !== 'string' || !Object.hasOwn(palettes, f.color)) throw Error('unknown color');
      if (f.hit !== undefined && typeof f.hit !== 'boolean') throw Error('expected a boolean hit');
      const response = f.response === undefined ? {} : object(f.response);
      const start = duration;
      const seconds = number(f.duration, .001, 3600);
      duration = Math.round((duration + seconds) * 1e6) / 1e6;
      const firstBeat = Math.round((start - pickup) / beat);
      if (f.bells !== undefined && f.bells !== 'left' && f.bells !== 'right') {
        throw Error('expected left or right bell bank');
      }
      // Counts start at one. Anchor them to the source grid, independent
      // of the millisecond rounding of each figure and the opening pickup.
      function accents(counts: unknown) {
        if (counts === undefined) return;
        if (!Array.isArray(counts)) throw Error('expected beat counts');
        return counts.map((count, i) => {
          const time = pickup + (firstBeat + number(count, 1, Infinity) - 1) * beat;
          if ((i && count <= counts[i - 1]) || time < start - .001 || time >= duration - .001) {
            throw Error('expected ascending beat counts within the cue');
          }
          return Math.max(start, time);
        });
      }
      return {
        name: f.name, start, duration: seconds,
        pulse: f.pulse === undefined ? undefined : number(f.pulse, 0, 1),
        shutters: accents(f.shutters), footlights: accents(f.footlights),
        bells: f.bells ? { bank: f.bells === 'left' ? -1 : 1, beat: firstBeat } : undefined,
        pattern: f.pattern as Figure['pattern'], color: f.color as Figure['color'],
        rig: number(f.rig ?? 1, 0, 1),
        reach: number(f.reach ?? 1, 0, 1),
        power: number(f.power, 0, 1), pan: number(f.pan ?? 0, -1, 1), hit: f.hit === true,
        response: {
          vocals: number(response.vocals ?? 1, 0, 3), drums: number(response.drums ?? 1, 0, 3),
          bass: number(response.bass ?? 1, 0, 3), other: number(response.other ?? 1, 0, 3),
        },
      };
    } catch (error) {
      throw Error(`Choreo figure ${index + 1}: ${error instanceof Error ? error.message : error}`);
    }
  });
  return {
    duration, figures: timeline, beat, downbeat: number(pickup, 0, duration),
    rig: compileRig(moves, lines, relight),
  };
}

export const mix = (a: number, b: number, u: number) => a + (b - a) * u;
export const clamp = (x: number) => Math.min(1, Math.max(0, x));
export const smooth = (x: number) => x * x * (3 - 2 * x);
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
  const beat = (time - score.downbeat) / score.beat;
  // A snap cue opens the shutters on the downbeat. The motors still have to travel.
  const fade = figure.hit ? 1 : smooth(clamp(u / .72));
  // A split accelerates into the next count. Each head eases to rest in
  // fixture(), ready for the simultaneous intensity cut on the landing.
  const travel = figure.pattern === 'split' ? u * u : smooth(clamp(u / (figure.hit ? .34 : .88)));
  return { figure, previous, beat, u, fade, travel, time, rig: score.rig(beat, time) };
}
export type Cue = ReturnType<typeof cueAt>;
