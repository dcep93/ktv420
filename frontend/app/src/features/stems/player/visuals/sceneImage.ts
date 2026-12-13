// Each scene requests its artwork on first use. Continue animating while it decodes.
export function sceneImage(url: URL) {
  let image: HTMLImageElement | undefined;
  return () => {
    if (typeof Image === 'undefined') return;
    if (!image) {
      image = new Image();
      image.decoding = 'async';
      image.src = url.href;
    }
    return image.complete && image.naturalWidth ? image : undefined;
  };
}
