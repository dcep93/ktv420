import { clamp, mix, smooth, type Flight } from './score';

const ease = (value: number) => smooth(clamp(value));
type Ribbon = { bank: number; lift: number; level: number };

// The two suspended bars coast on separate arcs. Let the roll lead the
// swing and lose the sway by the first stacked lift. Muting the singer
// changes the light, never the position of a winch.
export function driftAt(track: Flight | undefined, time: number) {
  if (!track || time < track.start || time >= track.layers[0].time) return;
  const age = time - track.start;
  const weight = ease(age / 1.32) * ease((track.layers[0].time - time) / 1.75);
  function swing(left: boolean) {
    const phase = left ? 1.56 * age + .28 : 1.29 * age + 2.27;
    const wind = .009 * Math.sin(.82 * age + .75);
    return {
      x: weight * (wind + (left ? -.018 : .003) + .021 * Math.sin(phase)),
      y: weight * (left ? 14 : 19) * Math.cos(phase),
      roll: weight * .064 * Math.sin(phase + .82),
    };
  }
  return { left: swing(true), right: swing(false) };
}

// A soft attack on the word, then a longer exhale. Leave the lamps lit
// between syllables and meet the normal level at both ends of the phrase.
function wordDimmer({ words, layers }: Flight, time: number) {
  const next = words.findIndex(word => word.time > time);
  const index = (next === -1 ? words.length : next) - 1;
  if (index < 0) return 1;
  const word = words[index];
  const duration = (words[index + 1]?.time ?? layers[0].time) - word.time;
  const age = time - word.time;
  const attack = Math.min(.095, duration * .28);
  const low = .68, peak = mix(1, 1.42, word.accent);
  if (age < attack) return mix(index === 0 ? 1 : low, peak, ease(age / attack));
  return mix(peak, next < 0 ? 1 : low, ease((age - attack) / (duration - attack)));
}

// Even a muted lamp follows the score. The mixer only scales its dimmer.
export function flightAt(track: Flight | undefined, time: number) {
  if (!track || time < track.start || time >= track.end) return;
  const { start, words, pair, layers, release, end } = track;
  const ribbons: Ribbon[] = [];
  // Let the crossing finish before the lens turns. The second lamp stays
  // visible a little longer, then yields while the first is still turning.
  const approach = (time - start) / (words[0].time - start);
  const travel = ease((approach - .22) / .78);
  // Hold all three through the lyric pickup. The center lens turns back
  // down in the dark before the drum shutters take over.
  const exit = (time - release) / (end - release);
  const amount = ease((approach - .48) / .46) * (1 - ease(exit));
  const level = 1 - ease(exit / .72);
  if (time < layers[0].time) {
    // Aim once across the whole phrase. The two tips meet and part in
    // one continuous pass, independent of the dimmer accents.
    const firstLift = layers[0].time;
    const touch = mix(pair, firstLift, .30);
    const approachTip = ease((time - words[0].time) / (touch - words[0].time));
    const separate = ease((time - touch) / (firstLift - touch));
    const lift = mix(mix(32, 220, approachTip), 96, separate);
    const brightness = level * wordDimmer(track, time);
    ribbons.push({ bank: -1, lift, level: brightness });
    if (time >= pair) {
      const follow = ease((time - pair) / (touch - pair));
      const second = mix(mix(228, 53, follow), 248, separate);
      const envelope = ease((time - pair) / .16) * ease((firstLift - time) / .43);
      ribbons.push({ bank: 1, lift: second, level: brightness * envelope });
    }
  } else {
    // Add a bar per repetition. Old beams catch a smaller,
    // delayed version of the next upswing, leaving three distinct paths.
    for (const [i, layer] of layers.entries()) {
      if (time < layer.time) break;
      let lift = 96;
      for (let j = i; j < layers.length; j++) {
        const { time: on, turn } = layers[j];
        const age = time - on - .075 * (j - i);
        const up = clamp(age / (turn - on));
        const down = clamp((age - (turn - on)) / .72);
        const rise = smooth(up);
        const impulse = j === i ? 248 + 24 * i : 123;
        lift += impulse * (rise - .78 * smooth(down));
      }
      const enter = i ? ease((time - layer.time) / .21) : 1;
      ribbons.push({ bank: -1 + i, lift, level: level * enter });
    }
  }
  const unfold = ease((time - (words[2] ?? words[0]).time) / .43);
  return { ribbons, amount, travel, unfold, relight: ease((exit - .72) / .28) };
}
