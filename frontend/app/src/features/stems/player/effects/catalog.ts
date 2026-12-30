export const effectIds = ['wah','bass-boost','bright','warm','telephone','lofi','submerge','delay-pedal','chorus','reverb','envelope-filter','flange','phaser','tilt-eq','band-emphasis','saturation','formant-filter','dj-filter','tone','octave','reverse-echo','shimmer-reverb','underwater','bitcrusher','harmonizer','distortion','tape','rotary','freeze','ring-mod','stutter','lead-harmonizer'] as const;
export type AudioEffectType = typeof effectIds[number];
export const isHarmonizer = (effect: string) => effect === 'harmonizer' || effect === 'lead-harmonizer';
export type EffectSettings = { bypass: boolean; bpm: number; beats: number };
export const defaultEffectSettings: EffectSettings = {bypass:false,bpm:120,beats:.5};
const beatOptions = [.25,.5,1,2] as const;
export const isAudioEffect = (value: string): value is AudioEffectType => (effectIds as readonly string[]).includes(value);
export function validEffectSettings(value: unknown): value is EffectSettings {
  if (!value || typeof value!=='object') return false;
  const v=value as EffectSettings;
  return typeof v.bypass==='boolean' && Number.isFinite(v.bpm) && v.bpm>=40 && v.bpm<=240 && (beatOptions as readonly number[]).includes(v.beats);
}
export const effectGroups = ['Filters','Color','Pitch','Motion','Space','Slices'] as const;
export type AudioEffectOption = { value: AudioEffectType; label: string; description: string; group?: typeof effectGroups[number] };
export const audioEffectOptions: AudioEffectOption[] = [
  {group:'Filters',value:'wah',label:'Wah',description:'Sweep the pedal from a low growl to a bright vowel.'},
  {group:'Filters',value:'dj-filter',label:'DJ Filter',description:'Turn left to remove highs, right to remove lows.'},
  {group:'Filters',value:'envelope-filter',label:'Envelope Filter',description:'Open the filter with each attack.'},
  {group:'Filters',value:'formant-filter',label:'Vowels',description:'Move through A, E, I, O and U.'},
  {group:'Filters',value:'tone',label:'Tone',description:'Tilt the EQ toward bass on the left or treble on the right.'},
  {group:'Color',value:'telephone',label:'Telephone',description:'Blend in a narrow telephone sound.'},
  {group:'Color',value:'underwater',label:'Underwater',description:'Sink into muffled depths with a slow watery wobble.'},
  {group:'Color',value:'saturation',label:'Saturation',description:'Add soft harmonic drive.'},
  {group:'Color',value:'distortion',label:'Distortion',description:'Push the sound from gritty overdrive into fuzz.'},
  {group:'Color',value:'tape',label:'Tape',description:'Soften the highs and add pitch drift and flutter.'},
  {group:'Color',value:'bitcrusher',label:'Bitcrusher',description:'Reduce resolution and sample rate for a crunchy digital texture.'},
  {group:'Pitch',value:'octave',label:'Octave',description:'Blend an octave below on the left or above on the right.'},
  {group:'Pitch',value:'harmonizer',label:'Harmonizer',description:'Turn left for a sixth below or right for a third above. At ±50% both voices are equal. At ±100% you hear only the harmony.'},
  {group:'Pitch',value:'lead-harmonizer',label:'Lead Harmonizer',description:'Follow the dominant melody and reduce backing voices in the harmony. Turn left for a sixth below or right for a third above. At ±100% hear only the harmony.'},
  {group:'Pitch',value:'ring-mod',label:'Ring Mod',description:'Add metallic sidebands tuned to the song’s root note.'},
  {group:'Motion',value:'chorus',label:'Chorus',description:'Layer two drifting stereo doubles.'},
  {group:'Motion',value:'flange',label:'Flanger',description:'Sweep from a short metallic comb into a roaring jet.'},
  {group:'Motion',value:'phaser',label:'Phaser',description:'Move resonant notches through the stereo field.'},
  {group:'Motion',value:'rotary',label:'Rotary',description:'Spin a virtual speaker from a slow sway to a rolling pulse.'},
  {group:'Space',value:'delay-pedal',label:'Echo',description:'Add darkening repeats in time with the song.'},
  {group:'Space',value:'reverse-echo',label:'Reverse Echo',description:'Play overlapping backward phrases in time with the song.'},
  {group:'Space',value:'reverb',label:'Reverb',description:'Grow a stereo room into a long wash.'},
  {group:'Space',value:'shimmer-reverb',label:'Shimmer Reverb',description:'Float an octave above the reverb tail.'},
  {group:'Slices',value:'freeze',label:'Freeze',description:'Hold a moment of sound. Return to zero to catch another.'},
  {group:'Slices',value:'stutter',label:'Stutter',description:'Repeat a slice of each beat, tightening into shorter bursts.'},
];
const legacyLabels: Partial<Record<AudioEffectType,string>> = {'bass-boost':'Bass','bright':'Treble','warm':'Warm','lofi':'Lo-Fi','submerge':'Submerge','tilt-eq':'Tilt EQ','band-emphasis':'Band Emphasis'};
export function getEffectOption(value: AudioEffectType): AudioEffectOption {
  return audioEffectOptions.find(option=>option.value===value) ?? {value,label:legacyLabels[value] ?? value,description:'Saved effect from an earlier recording, using the improved processor.'};
}
const bipolar = new Set<AudioEffectType>(['wah','bass-boost','bright','lofi','tilt-eq','band-emphasis','dj-filter','tone','octave','harmonizer','lead-harmonizer']);
export const getDefaultEffectValue = (effect: AudioEffectType) => bipolar.has(effect) ? .5 : 0;
// Portable recordings keep their original normalized 0…1 coordinate.
export function effectPercent(effect: AudioEffectType, value: number) {
  return Math.round(bipolar.has(effect) ? value * 200 - 100 : value * 100);
}
export function normalizedAmount(effect: AudioEffectType, percent: number) {
  return bipolar.has(effect) ? (percent + 100) / 200 : percent / 100;
}
export function effectAmountLabel(effect: AudioEffectType, value: number) {
  const amount = effectPercent(effect, value);
  return `${bipolar.has(effect) && amount > 0 ? '+' : ''}${amount}%`;
}
