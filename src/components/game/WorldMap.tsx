import { useEffect, useRef } from "react";
import { AIRPORTS, AIRPORT_BY_ID } from "@/game/sim/catalog";
import { LAND } from "@/game/render/land";
import {
  WORLD_H,
  WORLD_W,
  clampCam,
  defaultCamera,
  screenToWorld,
  springTo,
  worldToScreen,
  type Camera,
} from "@/game/render/camera";
import { loadImage, PLANE_SRC, preloadAll } from "@/game/render/sprites";
import { project, greatCircle, headingAt, projectedArc } from "@/game/sim/world";
import { useGame } from "@/game/store";
import type { Flight, GameState, OwnedPlane } from "@/game/sim/types";

type Trail = { x: number; y: number; life: number };

function lonLat(id: string) {
  const a = AIRPORT_BY_ID[id];
  return a ? project(a.lat, a.lon, WORLD_W, WORLD_H) : { x: 0, y: 0 };
}

function flightPos(f: Flight) {
  const A = AIRPORT_BY_ID[f.from];
  const B = AIRPORT_BY_ID[f.to];
  if (!A || !B) return { x: 0, y: 0, heading: 0 };
  const g = greatCircle(A.lat, A.lon, B.lat, B.lon, f.progress);
  const p = project(g.lat, g.lon, WORLD_W, WORLD_H);
  const heading = headingAt(A.lat, A.lon, B.lat, B.lon, f.progress);
  return { x: p.x, y: p.y, heading };
}

export function WorldMap() {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const cam = useRef<Camera>(defaultCamera());
  const target = useRef<Camera>(defaultCamera());
  const drag = useRef<{ x: number; y: number; cx: number; cy: number } | null>(null);
  const pinches = useRef<Map<number, { x: number; y: number }>>(new Map());
  const trails = useRef<Trail[]>([]);
  const last = useRef(performance.now());
  const seenFocus = useRef<string | null>(null);
  const userPan = useRef(false);

  const selectedIata = useGame((s) => s.selectedIata);
  const selectAirport = useGame((s) => s.selectAirport);
  const step = useGame((s) => s.step);
  const prune = useGame((s) => s.pruneLandings);

  useEffect(() => {
    preloadAll();
    const c = canvasRef.current;
    if (!c) return;
    const hub = useGame.getState().state.hub;
    if (hub && AIRPORT_BY_ID[hub]) {
      const p = lonLat(hub);
      cam.current = clampCam({ x: p.x, y: p.y, zoom: 1.85 }, c.clientWidth, c.clientHeight);
      target.current = { ...cam.current };
    }

    let raf = 0;
    const loop = (now: number) => {
      const dt = Math.min(0.05, (now - last.current) / 1000);
      last.current = now;
      step(dt);
      prune();

      const focusId = useGame.getState().focusFlightId;
      if (focusId && focusId !== seenFocus.current && !userPan.current) {
        const fl = useGame.getState().state.flights.find((f) => f.id === focusId);
        if (fl) {
          const pos = flightPos(fl);
          const dist = Math.hypot(pos.x - target.current.x, pos.y - target.current.y);
          if (dist > 90) {
            target.current = clampCam(
              { ...target.current, x: pos.x, y: pos.y, zoom: Math.max(target.current.zoom, 1.7) },
              c.clientWidth,
              c.clientHeight,
            );
          }
        }
        seenFocus.current = focusId;
      }

      draw(c, cam.current, dt, trails.current, now);
      cam.current = springTo(cam.current, target.current, dt, 8);
      raf = requestAnimationFrame(loop);
    };
    raf = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(raf);
  }, [step, prune]);

  useEffect(() => {
    const el = canvasRef.current;
    if (!el) return;
    const onWheel = (e: WheelEvent) => {
      e.preventDefault();
      userPan.current = true;
      const rect = el.getBoundingClientRect();
      const sx = e.clientX - rect.left;
      const sy = e.clientY - rect.top;
      const before = screenToWorld(sx, sy, target.current, el.clientWidth, el.clientHeight);
      const zoom = Math.max(0.85, Math.min(5.5, target.current.zoom * (e.deltaY > 0 ? 0.9 : 1.11)));
      target.current = { ...target.current, zoom };
      const after = screenToWorld(sx, sy, target.current, el.clientWidth, el.clientHeight);
      target.current.x += before.x - after.x;
      target.current.y += before.y - after.y;
      target.current = clampCam(target.current, el.clientWidth, el.clientHeight);
    };
    el.addEventListener("wheel", onWheel, { passive: false });
    return () => el.removeEventListener("wheel", onWheel);
  }, []);

  const onPointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const el = e.currentTarget;
    el.setPointerCapture(e.pointerId);
    pinches.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (pinches.current.size === 1) {
      drag.current = {
        x: e.clientX,
        y: e.clientY,
        cx: target.current.x,
        cy: target.current.y,
      };
    }
  };

  const onPointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const el = e.currentTarget;
    if (pinches.current.has(e.pointerId)) {
      pinches.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
    }
    const pts = [...pinches.current.values()];
    if (pts.length >= 2) {
      const a = pts[0]!;
      const b = pts[1]!;
      const dist = Math.hypot(a.x - b.x, a.y - b.y);
      const prev = (el as HTMLCanvasElement & { _pinch?: number })._pinch;
      (el as HTMLCanvasElement & { _pinch?: number })._pinch = dist;
      if (prev && prev > 0) {
        target.current.zoom = Math.max(0.85, Math.min(5.5, target.current.zoom * (dist / prev)));
        target.current = clampCam(target.current, el.clientWidth, el.clientHeight);
      }
      drag.current = null;
      return;
    }
    if (!drag.current) return;
    const dx = e.clientX - drag.current.x;
    const dy = e.clientY - drag.current.y;
    if (Math.hypot(dx, dy) > 6) userPan.current = true;
    target.current = clampCam(
      {
        ...target.current,
        x: drag.current.cx - dx / target.current.zoom,
        y: drag.current.cy - dy / target.current.zoom,
      },
      el.clientWidth,
      el.clientHeight,
    );
  };

  const onPointerUp = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const el = e.currentTarget;
    pinches.current.delete(e.pointerId);
    (el as HTMLCanvasElement & { _pinch?: number })._pinch = undefined;
    const d = drag.current;
    drag.current = null;
    if (!d) return;
    const moved = Math.hypot(e.clientX - d.x, e.clientY - d.y);
    if (moved > 8) return;
    const rect = el.getBoundingClientRect();
    const w = screenToWorld(e.clientX - rect.left, e.clientY - rect.top, cam.current, el.clientWidth, el.clientHeight);
    let best: { id: string; d: number } | null = null;
    for (const a of AIRPORTS) {
      const p = project(a.lat, a.lon, WORLD_W, WORLD_H);
      const dist = Math.hypot(p.x - w.x, p.y - w.y) * cam.current.zoom;
      if (dist < 22 && (!best || dist < best.d)) best = { id: a.id, d: dist };
    }
    selectAirport(best ? best.id : null);
  };

  return (
    <canvas
      ref={canvasRef}
      className="absolute inset-0 h-full w-full touch-none bg-bg"
      data-selected={selectedIata ?? ""}
      onPointerDown={onPointerDown}
      onPointerMove={onPointerMove}
      onPointerUp={onPointerUp}
      onPointerCancel={onPointerUp}
    />
  );
}

function draw(
  canvas: HTMLCanvasElement,
  cam: Camera,
  dt: number,
  trails: Trail[],
  now: number,
) {
  const dpr = Math.min(2, window.devicePixelRatio || 1);
  const vw = canvas.clientWidth;
  const vh = canvas.clientHeight;
  if (canvas.width !== Math.floor(vw * dpr) || canvas.height !== Math.floor(vh * dpr)) {
    canvas.width = Math.floor(vw * dpr);
    canvas.height = Math.floor(vh * dpr);
  }
  const ctx = canvas.getContext("2d");
  if (!ctx) return;
  const state = useGame.getState().state;
  const selected = useGame.getState().selectedIata;
  const landings = useGame.getState().landings;

  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  ctx.fillStyle = "#07090e";
  ctx.fillRect(0, 0, vw, vh);

  ctx.save();
  ctx.translate(vw / 2, vh / 2);
  ctx.scale(cam.zoom, cam.zoom);
  ctx.translate(-cam.x, -cam.y);

  ctx.fillStyle = "#081018";
  ctx.fillRect(-4, -4, WORLD_W + 8, WORLD_H + 8);

  const earth = loadImage("/game/earth.jpg?v=3");
  if (earth) {
    ctx.filter = "brightness(1.15) contrast(1.12) saturate(1.2)";
    ctx.drawImage(earth, 0, 0, WORLD_W, WORLD_H);
    ctx.filter = "none";
  }

  for (const poly of LAND) {
    const rings = poly as unknown as number[][][];
    for (const ring of rings) {
      if (!ring.length) continue;
      ctx.beginPath();
      for (let i = 0; i < ring.length; i++) {
        const pt = ring[i];
        if (!pt) continue;
        const p = project(pt[1]!, pt[0]!, WORLD_W, WORLD_H);
        if (i === 0) ctx.moveTo(p.x, p.y);
        else ctx.lineTo(p.x, p.y);
      }
      ctx.closePath();
      if (!earth) {
        ctx.fillStyle = "#1c2a38";
        ctx.fill();
      }
      ctx.strokeStyle = earth ? "rgba(120, 150, 170, 0.28)" : "#2c3b4c";
      ctx.lineWidth = 1 / cam.zoom;
      ctx.stroke();
    }
  }

  ctx.strokeStyle = "rgba(255, 255, 255, 0.08)";
  ctx.lineWidth = 0.55 / cam.zoom;
  for (let lon = -180; lon <= 180; lon += 30) {
    const a = project(-80, lon, WORLD_W, WORLD_H);
    const b = project(80, lon, WORLD_W, WORLD_H);
    ctx.beginPath();
    ctx.moveTo(a.x, a.y);
    ctx.lineTo(b.x, b.y);
    ctx.stroke();
  }
  for (let lat = -60; lat <= 60; lat += 30) {
    const a = project(lat, -180, WORLD_W, WORLD_H);
    const b = project(lat, 180, WORLD_W, WORLD_H);
    ctx.beginPath();
    ctx.moveTo(a.x, a.y);
    ctx.lineTo(b.x, b.y);
    ctx.stroke();
  }

  for (const r of state.routes) {
    drawRoute(ctx, r.from, r.to, cam.zoom, selected === r.from || selected === r.to);
  }

  if (trails.length > 220) trails.splice(0, trails.length - 220);
  for (const f of state.flights) {
    const pos = flightPos(f);
    trails.push({ x: pos.x, y: pos.y, life: 1 });
  }
  for (let i = trails.length - 1; i >= 0; i--) {
    const t = trails[i]!;
    t.life -= dt * 0.55;
    if (t.life <= 0) {
      trails.splice(i, 1);
      continue;
    }
    ctx.fillStyle = `rgba(180, 220, 230, ${t.life * 0.35})`;
    ctx.beginPath();
    ctx.arc(t.x, t.y, 1.6 / cam.zoom, 0, Math.PI * 2);
    ctx.fill();
  }

  for (const a of AIRPORTS) {
    drawAirport(ctx, a.id, state, selected, cam.zoom);
  }

  for (const p of state.planes) {
    if (p.status === "flight") continue;
    drawParked(ctx, p, cam.zoom);
  }

  for (const f of state.flights) {
    drawPlane(ctx, f, state, cam.zoom);
  }

  ctx.restore();

  const vg = ctx.createRadialGradient(vw / 2, vh / 2, Math.min(vw, vh) * 0.35, vw / 2, vh / 2, Math.max(vw, vh) * 0.72);
  vg.addColorStop(0, "rgba(7,9,14,0)");
  vg.addColorStop(1, "rgba(7,9,14,0.22)");
  ctx.fillStyle = vg;
  ctx.fillRect(0, 0, vw, vh);

  ctx.save();
  ctx.font = "600 11px 'IBM Plex Sans', sans-serif";
  for (const a of AIRPORTS) {
    if (cam.zoom < 1.3 && a.id !== selected && a.id !== state.hub && !state.hubs.includes(a.id)) continue;
    const p = lonLat(a.id);
    const s = worldToScreen(p.x, p.y, cam, vw, vh);
    const isHub = state.hubs.includes(a.id);
    ctx.fillStyle = isHub ? "#e7edf4" : "#8b97a8";
    ctx.textAlign = "center";
    ctx.fillText(a.city, s.x, s.y + 16);
    ctx.fillStyle = "#7eafc0";
    ctx.font = "500 9px 'IBM Plex Mono', monospace";
    ctx.fillText(a.id, s.x, s.y + 27);
    ctx.font = "600 11px 'IBM Plex Sans', sans-serif";
  }

  for (const fx of landings) {
    const a = AIRPORT_BY_ID[fx.iata];
    if (!a) continue;
    const p = lonLat(a.id);
    const s = worldToScreen(p.x, p.y, cam, vw, vh);
    const age = Math.min(1, (now - fx.at) / 2200);
    const y = s.y - 18 - age * 28;
    ctx.globalAlpha = 1 - age;
    ctx.fillStyle = fx.amount >= 0 ? "#6fbf9a" : "#d07272";
    ctx.font = "600 12px 'IBM Plex Sans', sans-serif";
    ctx.textAlign = "center";
    const sign = fx.amount >= 0 ? "+" : "−";
    ctx.fillText(`${sign}$${Math.abs(Math.round(fx.amount)).toLocaleString("ru-RU")}`, s.x, y);
    ctx.globalAlpha = 1;
  }
  ctx.restore();
}

function drawRoute(
  ctx: CanvasRenderingContext2D,
  from: string,
  to: string,
  zoom: number,
  hot: boolean,
) {
  const A = AIRPORT_BY_ID[from];
  const B = AIRPORT_BY_ID[to];
  if (!A || !B) return;
  const segs = projectedArc(A.lat, A.lon, B.lat, B.lon, WORLD_W, WORLD_H, 48);
  ctx.strokeStyle = hot ? "rgba(126,175,192,0.85)" : "rgba(126,175,192,0.45)";
  ctx.lineWidth = (hot ? 2.2 : 1.5) / zoom;
  ctx.lineJoin = "round";
  ctx.lineCap = "round";
  for (const seg of segs) {
    ctx.beginPath();
    for (let i = 0; i < seg.length; i++) {
      const p = seg[i]!;
      if (i === 0) ctx.moveTo(p.x, p.y);
      else ctx.lineTo(p.x, p.y);
    }
    ctx.stroke();
  }
}

function drawAirport(
  ctx: CanvasRenderingContext2D,
  id: string,
  state: GameState,
  selected: string | null,
  zoom: number,
) {
  const a = AIRPORT_BY_ID[id];
  if (!a) return;
  const p = lonLat(id);
  const isHub = state.hubs.includes(id);
  const hot = selected === id;
  const r = (isHub ? 6.5 : 4.2) / zoom;
  ctx.beginPath();
  ctx.arc(p.x, p.y, r * 2.6, 0, Math.PI * 2);
  ctx.fillStyle = hot ? "rgba(126,175,192,0.38)" : "rgba(126,175,192,0.14)";
  ctx.fill();
  ctx.beginPath();
  ctx.arc(p.x, p.y, r, 0, Math.PI * 2);
  ctx.fillStyle = isHub ? "#7eafc0" : "#c5d0da";
  ctx.fill();
  if (isHub) {
    ctx.beginPath();
    ctx.arc(p.x, p.y, r + 3 / zoom, 0, Math.PI * 2);
    ctx.strokeStyle = "rgba(126,175,192,0.7)";
    ctx.lineWidth = 1.2 / zoom;
    ctx.stroke();
  }
}

function planeSize(typeId: string): number {
  return { kite72: 42, meridian220: 52, horizon330: 62, polaris350: 74 }[typeId] ?? 46;
}

function drawParked(ctx: CanvasRenderingContext2D, plane: OwnedPlane, zoom: number) {
  const a = AIRPORT_BY_ID[plane.parkedAt];
  if (!a) return;
  const p = project(a.lat, a.lon, WORLD_W, WORLD_H);
  const src = PLANE_SRC[plane.typeId] ?? PLANE_SRC.kite72!;
  const img = loadImage(src);
  const size = (planeSize(plane.typeId) * 0.72) / zoom;
  const offset = 8 / zoom;
  ctx.save();
  ctx.globalAlpha = plane.status === "maintenance" ? 0.45 : 0.85;
  ctx.translate(p.x + offset, p.y - offset);
  ctx.rotate(Math.PI / 2);
  if (img) ctx.drawImage(img, -size / 2, -size / 2, size, size);
  else {
    ctx.fillStyle = "#e7edf4";
    ctx.fillRect(-size / 4, -size / 2, size / 2, size);
  }
  ctx.restore();
}

function drawPlane(ctx: CanvasRenderingContext2D, f: Flight, state: GameState, zoom: number) {
  const plane = state.planes.find((p) => p.id === f.planeId);
  const pos = flightPos(f);
  const src = PLANE_SRC[plane?.typeId ?? "kite72"] ?? PLANE_SRC.kite72!;
  const img = loadImage(src);
  const size = planeSize(plane?.typeId ?? "kite72") / zoom;
  ctx.save();
  ctx.translate(pos.x, pos.y);
  ctx.rotate(pos.heading + Math.PI / 2);
  if (img) {
    ctx.drawImage(img, -size / 2, -size / 2, size, size);
  } else {
    ctx.fillStyle = "#e7edf4";
    ctx.beginPath();
    ctx.moveTo(0, -size / 2);
    ctx.lineTo(size / 5, size / 2);
    ctx.lineTo(-size / 5, size / 2);
    ctx.closePath();
    ctx.fill();
  }
  ctx.restore();
}
