import { compileRig } from './rig';

// All distances in the score are relative to the illuminated width of the stage.
export const patterns = ['still', 'drift', 'solitary', 'duet', 'columns', 'fold', 'wings', 'split', 'weave', 'focus', 'sweep', 'crown', 'burst'] as const;
export const palettes = {
  polar: ['#2952ff', '#03c9ff', '#8dfffc'],
  lilac: ['#ffe6b4', '#a08bff', '#d9b3ff'],
  seaglass: ['#ffe6b4', '#a08bff', '#42ffce'],
  moon: ['#9378ff', '#88dbff', '#ffdfaa'],
  orchid: ['#5323ff', '#bc32ff', '#ff7aca'],
  ruby: ['#bb1049', '#ff3048', '#ff8555'],
  dusk: ['#7224d8', '#ec337f', '#ff907f'],
  jade: ['#035cff', '#00f09c', '#bcff68'],
  solar: ['#f04a1b', '#ff921d', '#ffda86'],
  prism: ['#3940ef', '#952fff', '#fb75cf'],
  dawn: ['#6937eb', '#ff9748', '#ffce88'],
  pearl: ['#8450ff', '#ffb758', '#fffdf4'],
} as const;
export type Levels = Record<'vocals' | 'drums' | 'bass' | 'other', number>;
export type Figure = {
  name: string;
  start: number;
  duration: number;
  pattern: typeof patterns[number];
  color: keyof typeof palettes;
  dissolve?: { from: keyof typeof palettes; start: number; duration: number };
  wipe: boolean;
  power: number;
  reach: number;
  rig: number;
  pan: number;
  pairAim?: number;
  hit: boolean;
  hold?: number;
  pulse?: number;
  doubleTime: boolean;
  shutters?: number[];
  footlights?: number[];
  overhead?: number[];
  bells?: { bank: number; beat: number };
  response: Levels;
};
export type ChoreoScore = {
  duration: number; figures: Figure[]; beat: number; downbeat: number;
  rig: ReturnType<typeof compileRig>; flight?: Flight; laserBridge?: number;
};

function object(value: unknown): Record<string, unknown> {
  if (!value || typeof value !== 'object' || Array.isArray(value)) throw Error('expected an object');
  return value as Record<string, unknown>;
}
function number(value: unknown, min: number, max: number): number {
  if (typeof value !== 'number' || !(value >= min && value <= max)) throw Error(`expected a number in [${min}, ${max}]`);
  return value;
}

// Word attacks live in source seconds, between the beats of the main score.
function compileFlight(value: unknown, duration: number) {
  const { pickup, gestures, pair, lifts, release, end } = object(value);
  if (!Array.isArray(gestures) || !gestures.length || !Array.isArray(lifts) || lifts.length !== 3) {
    throw Error('Expected flight gestures and three lifts');
  }
  let last = -1;
  function mark(t: unknown) {
    const time = number(t, 0, duration);
    if (time <= last) throw Error('Expected ascending flight marks');
    last = time;
    return time;
  }
  const start = mark(pickup);
  const words = gestures.map(row => {
    if (!Array.isArray(row) || row.length !== 3) throw Error('Expected time, resting height and lift');
    return { time: mark(row[0]), rest: number(row[1], 0, 300), lift: number(row[2], 1, 300) };
  });
  if (!words.some(word => word.time === pair)) throw Error('Expected a paired gesture');
  const layers = lifts.map(row => {
    if (!Array.isArray(row) || row.length !== 2) throw Error('Expected lift and turn');
    return { time: mark(row[0]), turn: mark(row[1]) };
  });
  return { start, words, pair: Number(pair), layers, release: mark(release), end: mark(end) };
}
export type Flight = ReturnType<typeof compileFlight>;

export function compileScore(data: unknown): ChoreoScore {
  const { figures, bpm, downbeat, moves, lines, relight, flight, laserBridge } = object(data);
  if (!Array.isArray(figures) || !figures.length) throw Error('Choreo requires a nonempty figures array');
  const beat = 60 / number(bpm, 1, 500);
  const pickup = number(downbeat, 0, Infinity);
  let duration = 0;
  const timeline = figures.map((value, index): Figure => {
    try {
      const f = object(value);
      if (typeof f.name !== 'string' || !f.name.trim()) throw Error('missing name');
      if (!patterns.includes(f.pattern as Figure['pattern'])) throw Error('unknown pattern');
      if (f.pairAim !== undefined && f.pattern !== 'drift') throw Error('pairAim requires drifting pairs');
      if (typeof f.color !== 'string' || !Object.hasOwn(palettes, f.color)) throw Error('unknown color');
      if (f.hit !== undefined && typeof f.hit !== 'boolean') throw Error('expected a boolean hit');
      if (f.wipe !== undefined && typeof f.wipe !== 'boolean') throw Error('expected a boolean wipe');
      if (f.doubleTime !== undefined && typeof f.doubleTime !== 'boolean') throw Error('expected a boolean doubleTime');
      const response = f.response === undefined ? {} : object(f.response);
      const start = duration;
      const seconds = number(f.duration, .001, 3600);
      const hold = f.holdBeats === undefined ? undefined : beat * number(f.holdBeats, 0, Infinity);
      if (hold !== undefined && (hold >= seconds || f.hit)) throw Error('a hold needs time to fade after it');
      duration = Math.round((duration + seconds) * 1e6) / 1e6;
      const firstBeat = Math.round((start - pickup) / beat);
      if (index === 0 && f.colorBeats !== undefined) throw Error('a color dissolve needs a previous cue');
      const dissolve = f.colorBeats === undefined ? undefined : {
        from: object(figures[index - 1]).color as Figure['color'], start,
        duration: beat * number(f.colorBeats, .01, Infinity),
      };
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
        name: f.name, start, duration: seconds, hold,
        wipe: f.wipe === true, dissolve,
        pulse: f.pulse === undefined ? undefined : number(f.pulse, 0, 1), doubleTime: f.doubleTime === true,
        shutters: accents(f.shutters), footlights: accents(f.footlights), overhead: accents(f.overhead),
        bells: f.bells ? { bank: (f.bells === 'left' ? -1 : 1) * (f.pattern === 'drift' ? 2 : 1), beat: firstBeat } : undefined,
        pattern: f.pattern as Figure['pattern'], color: f.color as Figure['color'],
        rig: number(f.rig ?? 1, 0, 1),
        reach: number(f.reach ?? 1, 0, 1),
        pairAim: f.pairAim === undefined ? undefined : number(f.pairAim, -.5, .5),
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
  // A long color change can span several dimmer cues of the same color.
  for (let i = 1; i < timeline.length; i++) {
    const prior = timeline[i - 1], current = timeline[i];
    if (prior.dissolve && current.color === prior.color && current.start < prior.dissolve.start + prior.dissolve.duration) {
      current.dissolve ??= prior.dissolve;
    }
  }
  return {
    duration, figures: timeline, beat, downbeat: number(pickup, 0, duration),
    rig: compileRig(moves, lines, relight),
    laserBridge: laserBridge === undefined ? undefined : number(laserBridge, 0, (duration - pickup) / beat),
    flight: flight === undefined ? undefined : compileFlight(flight, duration),
  };
}

export const mix = (a: number, b: number, u: number) => a + (b - a) * u;
export function mixColor(a: string, b: string, t: number) {
  return '#' + [1, 3, 5].map(i => Math.round(mix(parseInt(a.slice(i, i + 2), 16),
    parseInt(b.slice(i, i + 2), 16), t)).toString(16).padStart(2, '0')).join('');
}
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
  // A held cue lets the outgoing pulse finish, then uses all the remaining
  // time for the lights and aim to ease together into the new formation.
  const release = figure.hold === undefined ? undefined :
    smooth(clamp((time - figure.start - figure.hold) / (figure.duration - figure.hold)));
  const fade = figure.hit ? 1 : release ?? smooth(clamp(u / .72));
  // Move the already lit heads into the split during the last part of
  // the fold. Save the extra lamps and the full accent for the landing.
  const next = figures[low + 1];
  const lead = next?.pattern === 'split' && next.hit ? clamp(1 - (next.start - time) / (.44 * score.beat)) : 0;
  const split = lead ** 3 * (4 - 3 * lead);
  const cut = figure.hit && figure.pattern === 'split';
  const travel = cut ? 1 : release ?? smooth(clamp(u / (figure.hit ? .34 : .88)));
  const laserBeat = score.laserBridge === undefined ? undefined : beat - score.laserBridge;
  const gelFrom = figure.dissolve?.from ?? previous.color;
  const gelFade = figure.dissolve ? smooth(clamp((time - figure.dissolve.start) / figure.dissolve.duration)) : fade;
  return { figure, previous, beat, u, fade, gelFrom, gelFade, travel, split, time, flight: score.flight, laserBeat, rig: score.rig(beat, time) };
}
export type Cue = ReturnType<typeof cueAt>;
