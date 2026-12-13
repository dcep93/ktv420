// 'complete' can be true before a browser is able to draw the first frame.
// Resolve failed requests too, so a missing texture can't stall the player.
export function sceneImage(url: URL) {
  let image: HTMLImageElement | undefined;
  let started = false;
  let settled = false;
  function prepare() {
    if (typeof Image === 'undefined') return true;
    if (!started) {
      started = true;
      const source = new Image();
      source.fetchPriority = 'low';
      source.src = url.href;
      void source.decode().then(
        () => {
          image = source;
          settled = true;
        },
        () => {
          settled = true;
        },
      );
    }
    return settled;
  }
  return {
    prepare,
    read() {
      prepare();
      return image;
    },
  };
}

export const reefImage = sceneImage(new URL('../../../../assets/aruba-reef.webp', import.meta.url));
export const proscenium = sceneImage(new URL('../../../../assets/fox-proscenium.webp', import.meta.url));
export const bearPrint = sceneImage(new URL('../../../../assets/marching-bear.png', import.meta.url));

const artwork = new Map([
  ['scuba', reefImage],
  ['rock-show', proscenium],
  ['disco-ball', bearPrint],
]);

export function preloadSceneImages() {
  for (const image of artwork.values()) image.prepare();
}

export function sceneImageReady(scene: string) {
  return artwork.get(scene)?.prepare() ?? true;
}
