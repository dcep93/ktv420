import { linkedVolumes } from './linkedVolumes';

const TAIL_SLIDER = .05;
const TAIL_STORED = 1 + 40 * Math.log10(TAIL_SLIDER) / 64;
const clamp = (value: number) => Number.isNaN(value) ? 0 : Math.max(0, Math.min(2, value));

/**
 * Translate display travel (0..2, unity at 1) into the legacy stored coordinate.
 * Below unity, gain follows position squared. The bottom .05 uses a linear
 * stored-coordinate tail because the legacy gain curve has a -64 dB floor.
 * Audio, recordings, replay and export continue to consume legacy values.
 */
export function sliderToStoredVolume(position: number): number {
  const slider = clamp(position);
  if (slider >= 1 || slider === 0) return slider;
  if (slider <= TAIL_SLIDER) return slider * TAIL_STORED / TAIL_SLIDER;
  return 1 + 40 * Math.log10(slider) / 64;
}

/** Display a legacy stored volume without changing its playback gain. */
export function storedVolumeToSlider(volume: number): number {
  const stored = clamp(volume);
  if (stored >= 1 || stored === 0) return stored;
  if (stored <= TAIL_STORED) return stored * TAIL_SLIDER / TAIL_STORED;
  return 10 ** (64 * (stored - 1) / 40);
}

/**
 * Apply an input in display coordinates; linked movement, bounds and rounding
 * all belong to that scale. Convert only changed active positions back to the
 * legacy record so protected, unchanged and stale values stay exactly intact.
 */
export function changeStemVolume(
  volumes: Readonly<Record<string, number>>, locks: Readonly<Record<string, boolean>>,
  ids: readonly string[], editedId: string, targetPosition: number,
): Record<string, number> {
  if (!Number.isFinite(targetPosition) || !ids.includes(editedId)) return volumes;
  const positions = Object.fromEntries(ids.map(id => [id, storedVolumeToSlider(volumes[id] ?? 1)]));
  const nextPositions = linkedVolumes(positions, locks, ids, editedId, targetPosition);
  // Compare at linkedVolumes' 1e-12 precision to ignore conversion residue.
  // Its peer rounding must not rewrite stored values when no slider moved.
  const currentPosition = Math.round(positions[editedId] * 1e12) / 1e12;
  if (nextPositions[editedId] === currentPosition) {
    // Still apply the exact edited value, particularly silence and unity.
    const storedTarget = sliderToStoredVolume(nextPositions[editedId]);
    return storedTarget === (volumes[editedId] ?? 1)
      ? volumes
      : { ...volumes, [editedId]: storedTarget };
  }
  const result = { ...volumes };
  for (const id of ids) {
    if (nextPositions[id] !== positions[id]) result[id] = sliderToStoredVolume(nextPositions[id]);
  }
  return result;
}

// The hidden original mix must stay muted when selecting one output stem.
export function toggleStemFlag(
  flags: Readonly<Record<string, boolean>>, tracks: readonly { id: string; isInput: boolean }[],
  id: string, exclusive: boolean,
) {
  const next = { ...flags };
  if (exclusive) {
    for (const track of tracks) if (!track.isInput) next[track.id] = track.id === id;
  } else next[id] = !flags[id];
  return next;
}
