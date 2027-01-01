import { clamp, mix, smooth, type Flight } from './score';

const ease = (value: number) => smooth(clamp(value));
type Ribbon = { bank: number; lift: number; level: number };

// Crest a little before the midpoint, leaving more time to fall. Each
// impulse settles with zero velocity so the next word can lift the lens
// without an abrupt reversal. Sample in source time, including on seeks.
function heightAt({ words, layers }: Flight, time: number) {
  const next = words.findIndex(word => word.time > time);
  const index = (next === -1 ? words.length : next) - 1;
  if (index < 0) return words[0].rest;
  const word = words[index];
  const landing = words[index + 1] ?? { time: layers[0].time, rest: 54 };
  const u = clamp((time - word.time) / (landing.time - word.time));
  const arc = Math.sin(Math.PI * (u + .28 * u * (1 - u)));
  return mix(word.rest, landing.rest, smooth(u)) + word.lift * arc ** 2;
}

export function flightAt(track: Flight | undefined, time: number, voice: number, enabled: boolean) {
  if (!track || !enabled || time < track.start || time >= track.end) return;
  const { start, words, pair, layers, release, end } = track;
  const ribbons: Ribbon[] = [];
  // Slide the row left with the verse's left-hand lamp still lit. Let it
  // drift home through the three lifts, independent of the word impulses.
  const travel = ease((time - start) / (words[0].time - start));
  const carriage = -.23 * travel * ease((end - time) / (end - layers[0].time));
  // Hold all three through the lyric pickup. The center lens turns back
  // down in the dark before the drum shutters take over.
  const exit = (time - release) / (end - release);
  const amount = travel * (1 - ease(exit));
  const level = (.305 + .045 * voice) * (1 - ease(exit / .72));
  if (time < layers[0].time) {
    const lift = heightAt(track, time);
    ribbons.push({ bank: -1, lift, level });
    if (time >= pair) {
      const envelope = ease((time - pair) / .22) * ease((layers[0].time - time) / .36);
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
        const down = clamp((age - (turn - on)) / .72);
        const rise = smooth(up);
        const impulse = j === i ? 248 + 24 * i : 123;
        lift += impulse * (rise - .78 * smooth(down));
      }
      const enter = i ? ease((time - layer.time) / .21) : 1;
      ribbons.push({ bank: -1 + i, lift, level: level * enter });
    }
  }
  return { ribbons, amount, carriage, travel, relight: ease((exit - .72) / .28) };
}
