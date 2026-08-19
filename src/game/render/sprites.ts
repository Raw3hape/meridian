export const PLANE_SRC: Record<string, string> = {
  kite72: "/game/plane-kite.png?v=2",
  meridian220: "/game/plane-meridian.png?v=2",
  horizon330: "/game/plane-horizon.png?v=2",
  polaris350: "/game/plane-polaris.png?v=2",
};

const cache = new Map<string, HTMLImageElement>();

export function loadImage(src: string): HTMLImageElement | null {
  const hit = cache.get(src);
  if (hit) return hit.complete && hit.naturalWidth > 0 ? hit : null;
  if (typeof Image === "undefined") return null;
  const img = new Image();
  img.crossOrigin = "anonymous";
  img.src = src;
  cache.set(src, img);
  return img.complete && img.naturalWidth > 0 ? img : null;
}

export function preloadAll() {
  Object.values(PLANE_SRC).forEach(loadImage);
  loadImage("/game/earth.jpg?v=3");
  loadImage("/game/title.jpg?v=3");
}
