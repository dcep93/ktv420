// The winches run on their own timeline. A cue can cut every shutter
// instantly without changing a bar's height or angle. Poses are ordered
// stage left to right, with [height in stage units, rotation in degrees].
type Bar = readonly [number, number];
const poses = {
  rail: [[194,0],[194,0],[194,0],[194,0],[194,0],[194,0],[194,0]],
  bow: [[155,15],[182,12],[221,7],[244,0],[221,-7],[182,-12],[155,-15]],
  hollow: [[147,22],[225,25],[294,16],[325,0],[294,-16],[225,-25],[147,-22]],
  vault: [[341,-29],[240,-26],[164,-14],[143,0],[164,14],[240,26],[341,29]],
  rake: [[317,-23],[241,-20],[179,-12],[137,-7],[124,2],[148,10],[202,18]],
  sail: [[368,-28],[285,-19],[227,-13],[185,-7],[166,-2],[167,7],[202,16]],
  return: [[202,-16],[167,-7],[166,2],[185,7],[227,13],[285,19],[368,28]],
  dip: [[180,-9],[171,2],[202,12],[219,9],[233,3],[266,14],[337,23]],
  float: [[247,-19],[164,-18],[122,-5],[148,12],[213,18],[277,17],[303,14]],
  bank: [[286,-24],[209,-15],[188,4],[155,-9],[145,-2],[189,19],[281,26]],
  gate: [[283,46],[283,-46],[185,-16],[159,0],[185,16],[283,46],[283,-46]],
  pleat: [[206,37],[215,-36],[223,34],[290,0],[223,-34],[215,36],[206,-37]],
  low: [[320,0],[320,0],[320,0],[320,0],[320,0],[320,0],[320,0]],
  wedge: [[129,30],[219,30],[308,30],[370,0],[308,-30],[219,-30],[129,-30]],
  steps: [[184,-22],[278,-22],[372,-22],[275,0],[372,22],[278,22],[184,22]],
  crest: [[410,-38],[282,-32],[173,-22],[132,0],[173,22],[282,32],[410,38]],
  ceiling: [[113,0],[113,0],[113,0],[113,0],[113,0],[113,0],[113,0]],
} as const satisfies Record<string, readonly Bar[]>;

// One cut, followed by independent one-beat fades on the three center lamps.
function compileRelight(value: unknown) {
  if (value === undefined) return;
  const { blackout, left, center, right } = (value ?? {}) as Record<string, number>;
  const starts = [left, center, right];
  if (!Number.isFinite(blackout) || blackout < 0 || starts.some(t => !Number.isFinite(t) || t < blackout)) {
    throw Error('Invalid center bar relight beats');
  }
  return { blackout, starts, end: Math.max(...starts) + 1 };
}

export function compileRig(moves: unknown = [[0, 'rail']], lines: unknown = [], relight?: unknown) {
  const trio = compileRelight(relight);
  if (!Array.isArray(moves) || !moves.length) throw Error('Expected rig moves');
  const stops = moves.map((row, i) => {
    if (!Array.isArray(row) || row.length !== 2 || !Number.isFinite(row[0]) ||
        (i && moves[i - 1][0] >= row[0]) || typeof row[1] !== 'string' || !Object.hasOwn(poses, row[1])) {
      throw Error(`Invalid rig move ${i + 1}`);
    }
    return { beat: row[0] as number, bars: poses[row[1] as keyof typeof poses] };
  });
  if (!Array.isArray(lines) || lines.some((t, i) => !Number.isFinite(t) || t < 0 || (i && t <= lines[i - 1]))) {
    throw Error('Expected ascending vocal cue times');
  }
  const voiceMarks: number[] = lines;
  return (beat: number, time: number) => {
    const i = stops.findIndex(stop => stop.beat > beat);
    const a = stops[i < 0 ? stops.length - 1 : Math.max(0, i - 1)], b = stops[i] ?? a;
    const t = a === b ? 0 : (beat - a.beat) / (b.beat - a.beat);
    const travel = t * t * (3 - 2 * t);
    // Each vocal line hands the sweep to the opposite side. Its brightness
    // is always supplied by the live vocal stem, including between marks.
    const next = voiceMarks.findIndex(mark => mark > time);
    const line = (next < 0 ? voiceMarks.length : next) - 1;
    const start = voiceMarks[line] ?? 0;
    const duration = (voiceMarks[line + 1] ?? start + 3) - start;
    const progress = Math.min(1, (time - start) / duration);
    const sweep = voiceMarks.length ? Math.cos(Math.PI * progress) * (line % 2 ? 1 : -1) : 0;
    const arc = voiceMarks.length ? Math.sin(Math.PI * progress) : 1;
    const fades = trio && beat >= trio.blackout && beat < trio.end ? trio.starts : undefined;
    return { from: a.bars, to: b.bars, travel, sweep, arc, fades };
  };
}
