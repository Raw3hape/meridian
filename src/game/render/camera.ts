export const WORLD_W = 2048;
export const WORLD_H = 1024;

export type Camera = {
  x: number;
  y: number;
  zoom: number;
};

export function defaultCamera(): Camera {
  return { x: WORLD_W * 0.52, y: WORLD_H * 0.38, zoom: 1.35 };
}

export function clampCam(c: Camera, vw: number, vh: number): Camera {
  const zoom = Math.max(0.85, Math.min(5.5, c.zoom));
  const halfW = vw / (2 * zoom);
  const halfH = vh / (2 * zoom);
  const x = Math.max(halfW, Math.min(WORLD_W - halfW, c.x));
  const y = Math.max(halfH, Math.min(WORLD_H - halfH, c.y));
  return { x, y, zoom };
}

export function worldToScreen(
  wx: number,
  wy: number,
  cam: Camera,
  vw: number,
  vh: number,
) {
  return {
    x: (wx - cam.x) * cam.zoom + vw / 2,
    y: (wy - cam.y) * cam.zoom + vh / 2,
  };
}

export function screenToWorld(
  sx: number,
  sy: number,
  cam: Camera,
  vw: number,
  vh: number,
) {
  return {
    x: cam.x + (sx - vw / 2) / cam.zoom,
    y: cam.y + (sy - vh / 2) / cam.zoom,
  };
}

export function springTo(
  cur: Camera,
  target: Camera,
  dt: number,
  k = 7,
): Camera {
  const a = 1 - Math.exp(-k * dt);
  return {
    x: cur.x + (target.x - cur.x) * a,
    y: cur.y + (target.y - cur.y) * a,
    zoom: cur.zoom + (target.zoom - cur.zoom) * a,
  };
}
