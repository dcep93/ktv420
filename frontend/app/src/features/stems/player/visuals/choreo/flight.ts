import { clamp, mix, smooth, type Flight } from './score';

const ease = (value: number) => smooth(clamp(value));
type Ribbon = { index: number; lift: number; level: number };

// Each syllable gives the light a new upward impulse. A parabola between
// successive resting heights makes it slow, crest and fall under gravity.
// Evaluating the arc directly keeps even the shortest pickup seekable.
function heightAt({ words, layers }: Flight, time: number) {
  const next = words.findIndex(word => word.time > time);
  const index = (next === -1 ? words.length : next) - 1;
  if (index < 0) return words[0].rest;
  const word = words[index];
  const landing = words[index + 1] ?? { time: layers[0].time, rest: 54 };
  const u = clamp((time - word.time) / (landing.time - word.time));
  return mix(word.rest, landing.rest, u) + 4 * word.lift * u * (1 - u);
}

export function flightAt(track: Flight | undefined, time: number, voice: number, enabled: boolean) {
  if (!track || !enabled || time < track.start || time >= track.end) return;
  const { start, words, pair, layers, end } = track;
  const ribbons: Ribbon[] = [];
  // The roof drains into the low left fixture, which is already aimed
  // across the water before the first syllable arrives.
  const amount = ease((time - start) / (words[0].time - start)) * ease((end - time) / .24);
  const level = .47 + .15 * voice;
  if (time < layers[0].time) {
    const lift = heightAt(track, time);
    ribbons.push({ index: 4, lift, level });
    if (time >= pair) {
      const envelope = ease((time - pair) / .12) * ease((layers[0].time - time) / .36);
      ribbons.push({ index: 2, lift, level: level * envelope });
    }
  } else {
    // Climb the boom one tier per repetition. Old beams catch a smaller,
    // delayed version of the next upswing, leaving three distinct paths.
    for (const [i, layer] of layers.entries()) {
      if (time < layer.time) break;
      let lift = 54;
      for (let j = i; j < layers.length; j++) {
        const { time: on, turn } = layers[j];
        const age = time - on - .075 * (j - i);
        const up = clamp(age / (turn - on));
        const down = clamp((age - (turn - on)) / .58);
        const rise = 1 - (1 - up) ** 2;
        const impulse = j === i ? 248 + 24 * i : 123;
        lift += impulse * (rise - .78 * smooth(down));
      }
      const enter = i ? ease((time - layer.time) / .14) : 1;
      ribbons.push({ index: 4 - 2 * i, lift, level: level * enter });
    }
  }
  return { ribbons, amount };
}
