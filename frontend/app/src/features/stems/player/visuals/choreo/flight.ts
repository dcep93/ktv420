import { clamp, mix, smooth, type Flight } from './score';

// Each gesture uses existing movers, so the origin follows the winches
// and the landing stays on the stage (or in the water) in every venue.
type Fan = { bank: number; aim: number; spread: number; gel: number; level: number; radius: number };
const ease = (value: number) => smooth(clamp(value));

export function flightAt(track: Flight | undefined, time: number, voice: number) {
  if (!track || !voice || time < track.start || time >= track.end) return;
  const { start, words, pair, layers, end } = track;
  const fans: Fan[] = [];
  const amount = ease((time - start) / (words[0].time - start)) * ease((end - time) / .085);
  if (time < layers[0].time) {
    // Small connective words change the direction of the stroke. Long
    // syllables give the fan time to open and linger before the next one.
    const next = words.findIndex(word => word.time > time);
    const i = (next < 0 ? words.length : next) - 1;
    const word = words[i] ?? { time: start, aim: 0, spread: .017 };
    const from = words[i - 1] ?? { aim: 0, spread: .017 };
    const until = words[i + 1]?.time ?? layers[0].time;
    const age = time - word.time;
    const u = ease(age / Math.min(.36, .74 * (until - word.time)));
    const aim = mix(from.aim, word.aim, u);
    const spread = mix(from.spread, word.spread, u);
    const level = .33 + .27 * voice + .18 * (1 - ease(age / .17));
    if (time < pair) {
      fans.push({ bank: 0, aim, spread, gel: 2, level, radius: 1 });
    } else {
      // Unfold the single stroke into two crossing fans, starting apart.
      const offset = word.time === pair ? word.aim : aim;
      for (const bank of [-1, 1]) {
        fans.push({ bank, aim: -.02 - bank * offset, spread, gel: bank < 0 ? 2 : 1, level, radius: 1 });
      }
    }
  } else {
    // Every repetition adds a new five-lamp bar. The earlier ones stay
    // open, tilting with the new voice instead of replaying their attack.
    const active = layers.filter(layer => time >= layer.time);
    const current = active[active.length - 1];
    active.forEach(({ time: on, turn }, index) => {
      const bank = 2 * (index - 1);
      const rise = ease((time - on) / (turn - on));
      const settle = ease((time - turn) / .42);
      const echo = time - current.time - .045 * (active.length - 1 - index);
      const lean = Math.sin(Math.PI * clamp(echo / .72));
      const aim = bank * .135 - .074 + .16 * rise - .101 * settle + .049 * lean;
      const spread = .018 + .06 * rise - .034 * settle + .021 * lean * settle;
      const level = (.5 + .5 * ease((time - on) / .2)) * (.44 + .23 * voice + .12 * (1 - settle));
      fans.push({ bank, aim, spread, gel: [2, 1, 0][index], level, radius: 2 });
    });
  }
  return { fans, amount };
}
