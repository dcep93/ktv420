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

// The first three words have space to fall between impulses. Once the
// second wing joins, overlap the lifts so both can glide across syllables.
function heightAt({ words, layers, pair }: Flight, time: number) {
  const next = words.findIndex(word => word.time > time);
  const index = (next === -1 ? words.length : next) - 1;
  if (index < 0) return words[0].rest;
  const word = words[index];
  const landing = words[index + 1] ?? { time: layers[0].time, rest: 96 };
  const u = clamp((time - word.time) / (landing.time - word.time));
  let lift = mix(word.rest, landing.rest, smooth(u));
  for (let i = index; i >= 0; i--) {
    const { time: on, lift: impulse } = words[i];
    const gap = (words[i + 1]?.time ?? layers[0].time) - on;
    const duration = on < pair ? gap : Math.min(layers[0].time - on, Math.max(gap, .82));
    const age = (time - on) / duration;
    if (age >= 1) break;
    const arc = Math.sin(Math.PI * (age + .32 * age * (1 - age)));
    lift += impulse * arc ** 2;
  }
  return lift;
}

export function flightAt(track: Flight | undefined, time: number, voice: number, enabled: boolean) {
  if (!track || !enabled || time < track.start || time >= track.end) return;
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
  const level = (.32 + .023 * voice) * (1 - ease(exit / .72));
  if (time < layers[0].time) {
    const lift = heightAt(track, time);
    ribbons.push({ bank: -1, lift, level });
    if (time >= pair) {
      // The other verse lamp picks up the same air a fraction later.
      // Let the pair catch up, then separate on the last long vowel.
      const progress = (time - pair) / (layers[0].time - pair);
      const delay = .14 * (1 - ease((progress - .22) / .38));
      // Brush the far tips together once, then let the higher wing sail
      // clear. The fixtures stay on their separate suspension paths.
      const skim = Math.sin(Math.PI * clamp((progress - .055) / .51)) ** 2;
      const bank = 95 * ease((progress - .43) / .35) - 154 * skim;
      const envelope = ease((time - pair) / .32) * ease((layers[0].time - time) / .48);
      ribbons.push({ bank: 1, lift: heightAt(track, time - delay) + bank, level: level * envelope });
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
