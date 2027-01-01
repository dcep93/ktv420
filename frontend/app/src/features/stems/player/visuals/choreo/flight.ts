import { clamp, mix, smooth, type Flight } from './score';

const ease = (value: number) => smooth(clamp(value));
type Ribbon = { bank: number; lift: number; level: number };

// Only the words marked in the score give the lamp an impulse. A parabola between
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
  // Slide the row left with the verse's left-hand lamp still lit. Let it
  // drift home through the three lifts, independent of the word impulses.
  const travel = ease((time - start) / (words[0].time - start));
  const carriage = -.23 * travel * ease((end - time) / (end - layers[0].time));
  // Close the flying lamps before the middle one points down for the drums.
  const amount = travel * ease((end - time) / .15);
  const level = (.295 + .055 * voice) * ease((end - time - .15) / .19);
  if (time < layers[0].time) {
    const lift = heightAt(track, time);
    ribbons.push({ bank: -1, lift, level });
    if (time >= pair) {
      const envelope = ease((time - pair) / .12) * ease((layers[0].time - time) / .36);
      ribbons.push({ bank: 0, lift, level: level * envelope });
    }
  } else {
    // Add a bar per repetition. Old beams catch a smaller,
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
      ribbons.push({ bank: -1 + i, lift, level: level * enter });
    }
  }
  return { ribbons, amount, carriage, travel };
}
