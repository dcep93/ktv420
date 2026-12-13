import test from 'node:test';
import assert from 'node:assert/strict';
import 'fake-indexeddb/auto';
import { analyzeMusic, sampleMusic } from '../stems/player/effects/songAnalysis';
import { cachedMusic, musicForBuffers } from '../stems/player/effects/musicClient';
import { processLocalTrack } from './processing';
import { encodeFloat32Wav } from './audio/wav';
import type { SeparationResult } from './inference/types';
import { capturedMusic, fallbackMusic, isSongMusic, keyAtTime } from '../stems/player/effects/music';

function fixture(rate: number, bpm: number, minor: boolean) {
  const drums = new Float32Array(rate * 10),
    notes = new Float32Array(drums.length);
  const triad = minor ? [57, 60, 64] : [62, 66, 69];
  for (let i = 0; i < drums.length; i++) {
    const t = i / rate;
    drums[i] = Math.exp(-90 * (t % (60 / bpm))) * Math.cos(t * 2 * Math.PI * 150);
    for (const note of triad) notes[i] += 0.15 * Math.sin(t * 2 * Math.PI * 440 * 2 ** ((note - 69) / 12));
  }
  return { drums, notes };
}

test('fast analysis finds tempo and key in separated signals and falls back for silence', () => {
  for (const [rate, bpm, minor] of [
    [44100, 94, true],
    [48000, 138, false],
    [44100, 120, false],
  ] as const) {
    const { drums, notes } = fixture(rate, bpm, minor);
    const music = analyzeMusic(sampleMusic(rate, [drums], [notes]));
    assert.ok(Math.abs(music.bpm - bpm) < 0.6, JSON.stringify(music));
    assert.equal(music.minor, minor);
    assert.equal(music.tonic, minor ? 9 : 2);
  }
  const silent = new Float32Array(44100);
  assert.deepEqual(analyzeMusic(sampleMusic(44100, [silent], [silent])), fallbackMusic);
});

test('old files and demos share in-flight work and reuse the persisted result', async () => {
  let reads = 0;
  const read = () => {
    reads++;
    const { drums, notes } = fixture(44100, 104, false);
    return sampleMusic(44100, [drums], [notes]);
  };
  const [a, b] = await Promise.all([cachedMusic('demo-test', read), cachedMusic('demo-test', read)]);
  assert.deepEqual(a, b);
  assert.ok(Math.abs(a.bpm - 104) < 0.6);
  assert.deepEqual(a, await cachedMusic('demo-test', read));
  assert.equal(reads, 1);
});

test('capture commits analysis alongside separation before encoder transfers the channels', async () => {
  const sampleRate = 44100,
    { drums, notes } = fixture(sampleRate, 120, true);
  const audio = { left: notes, right: notes, sampleRate };
  const result = {
    drums: { left: drums, right: drums, sampleRate },
    bass: audio,
    other: audio,
    vocals: audio,
    metadata: {},
  } as SeparationResult;
  const input = new Blob([encodeFloat32Wav(audio)]);
  let saved: Record<string, unknown> | undefined;
  await processLocalTrack(
    'test',
    { separateStereo: async () => result },
    () => false,
    () => {},
    {
      getInput: async () => input,
      setTrackStatus: async () => {},
      saveMp3: async (_id, _files, metadata) => {
        saved = metadata;
      },
    },
    async () => {
      structuredClone(result, { transfer: [drums.buffer, notes.buffer] });
      return {
        files: {} as import('./audio/mp3Types').Mp3Files,
        encoding: { sampleRate, frames: sampleRate * 10, gain: 1 },
      };
    }
  );
  assert.deepEqual(capturedMusic({ separation: saved }), { bpm: 120, tonic: 9, minor: true });
});

test('a replacement of exactly the same length cannot inherit the previous capture’s analysis', async () => {
  async function captured(bpm: number, minor: boolean) {
    const sampleRate = 44100;
    const { drums, notes } = fixture(sampleRate, bpm, minor);
    const tracks = [drums, notes].map((samples, index) => ({
      id: String(index),
      name: index ? 'other.mp3' : 'drums.mp3',
      isInput: false,
      path: '',
      url: '',
      blob: new Blob([samples.buffer]),
    }));
    const buffers = Object.fromEntries(
      [drums, notes].map((samples, index) => [
        String(index),
        {
          sampleRate,
          numberOfChannels: 1,
          getChannelData: () => samples,
        },
      ])
    );
    return musicForBuffers('same-id', tracks, buffers);
  }
  assert.deepEqual(await captured(120, true), { bpm: 120, tonic: 9, minor: true });
  const replacement = await captured(94, false);
  assert.ok(Math.abs(replacement.bpm - 94) < 0.6);
  assert.equal(replacement.tonic, 2);
  assert.equal(replacement.minor, false);
});


function progression(shifts: number[], seconds = 24) {
  const rate = 11025;
  const notes = new Float32Array(rate * seconds * shifts.length);
  const chords = [[48, 52, 55], [43, 47, 50], [45, 48, 52], [41, 45, 48]];
  for (let i = 0; i < notes.length; i++) {
    const t = i / rate;
    const shift = shifts[Math.floor(t / seconds)];
    for (const note of chords[Math.floor(t / 3) % chords.length]) {
      const frequency = 440 * 2 ** ((note + shift - 69) / 12);
      notes[i] += .08 * Math.sin(2 * Math.PI * frequency * t);
    }
  }
  return analyzeMusic(sampleMusic(rate, [new Float32Array(notes.length)], [notes]));
}

test('a sustained lift and return change the key at their source positions', () => {
  const music = progression([0, 2, 0]);
  assert.ok(isSongMusic(music));
  const changes = music.keyChanges!;
  assert.deepEqual(changes.map(k => [k.tonic, k.minor]), [[0, false], [2, false], [0, false]]);
  assert.ok(Math.abs(changes[1].time - 24) <= .75);
  assert.ok(Math.abs(changes[2].time - 48) <= .75);
  assert.equal(keyAtTime(changes, 55).tonic, 0);
  assert.equal(keyAtTime(changes, changes[1].time).tonic, 2);
  assert.equal(keyAtTime(changes, 8).tonic, 0);
});

test('a final half-step lift counts while a passing chord and normal progression do not', () => {
  const outro = progression([0, 0, 0, 0, 0, 1], 12);
  assert.deepEqual(outro.keyChanges?.map(k => k.tonic), [0, 1]);
  assert.ok(Math.abs(outro.keyChanges![1].time - 60) <= .75);
  assert.deepEqual(progression([0, 0, 0, 0, 1, 0, 0, 0, 0], 3).keyChanges, []);
  assert.deepEqual(progression([0, 0, 0, 0]).keyChanges, []);
});

test('recorded key changes have a valid first key, ordering and pitch classes', () => {
  const first = { time: 0, tonic: 4, minor: true };
  const valid = (keyChanges: unknown) => isSongMusic({ ...fallbackMusic, keyChanges });
  assert.ok(valid([first, { ...first, time: 30 }]));
  assert.ok(!valid([{ ...first, time: 10 }]));
  assert.ok(!valid([first, first]));
  assert.ok(!valid([first, { ...first, time: Infinity }]));
  assert.ok(!valid([{ ...first, tonic: 12 }]));
  assert.ok(!valid([null]));
});
