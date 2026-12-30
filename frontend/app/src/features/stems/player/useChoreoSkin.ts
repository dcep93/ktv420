import { useState } from 'react';
import { defaultSkin, skins, type SkinId } from './visuals/choreo/skins';

const key = 'ktv420.choreo-skin.v1';

// A skin belongs to the viewer, independently of the song and recorded mix.
export function readChoreoSkin(storage: () => Pick<Storage, 'getItem'> = () => window.localStorage): SkinId {
  try {
    const id = storage().getItem(key);
    return skins.find(skin => skin.id === id)?.id ?? defaultSkin;
  } catch {
    return defaultSkin;
  }
}

export function useChoreoSkin() {
  const [id, setId] = useState<SkinId>(() => readChoreoSkin());
  const current = skins.find(skin => skin.id === id)!;
  const choose = (next: SkinId) => {
    setId(next);
    try {
      window.localStorage.setItem(key, next);
    } catch {
      // The current player can still change skins with storage disabled.
    }
  };
  return { current, choose };
}

export type ChoreoSkinControl = ReturnType<typeof useChoreoSkin>;
