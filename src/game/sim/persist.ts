import { START_CASH, START_REP } from "./catalog";
import type { Flight, GameState, OwnedPlane } from "./types";

const KEY = "meridian.save.v1";

export function emptyState(): GameState {
  return {
    version: 1,
    airlineName: "",
    icao: "",
    hub: "",
    cash: START_CASH,
    reputation: START_REP,
    fuelPrice: 1,
    gameMinutes: 8 * 60,
    speed: 1,
    lifetimePax: 0,
    lifetimeRev: 0,
    planes: [],
    routes: [],
    flights: [],
    hubs: [],
    events: [],
    seenTutorial: false,
    nextPlaneSerial: 1,
    demandBoost: {},
    demandUntil: 0,
    weatherDelayUntil: 0,
    nextEventAt: 8 * 60 + 5 * 60,
    bankrupt: false,
  };
}

function asRecord(v: unknown): Record<string, unknown> | null {
  return v && typeof v === "object" ? (v as Record<string, unknown>) : null;
}

function num(v: unknown, fallback: number): number {
  return typeof v === "number" && Number.isFinite(v) ? v : fallback;
}

function str(v: unknown, fallback = ""): string {
  return typeof v === "string" ? v : fallback;
}

export function normalizeSave(raw: unknown): GameState | null {
  const data = asRecord(raw);
  if (!data) return null;
  if (data.version !== 1) return null;
  const airlineName = str(data.airlineName).trim();
  if (!airlineName) return null;
  const hub = str(data.hub);
  const base = emptyState();
  const planesIn = Array.isArray(data.planes) ? data.planes : [];
  const flightsIn = Array.isArray(data.flights) ? data.flights : [];
  const routes = Array.isArray(data.routes) ? (data.routes as GameState["routes"]) : [];
  const events = Array.isArray(data.events) ? (data.events as GameState["events"]) : [];
  const hubs = Array.isArray(data.hubs) ? (data.hubs as string[]) : hub ? [hub] : [];
  const speedRaw = num(data.speed, 1);
  const speed = (speedRaw === 0 || speedRaw === 1 || speedRaw === 3 || speedRaw === 8 ? speedRaw : 1) as GameState["speed"];

  const planes: OwnedPlane[] = planesIn.map((item, i) => {
    const p = asRecord(item) ?? {};
    const status = str(p.status, "idle");
    return {
      id: str(p.id, `pl-m${i}`),
      typeId: str(p.typeId, "kite72"),
      name: str(p.name, `RA-${String(i + 1).padStart(3, "0")}`),
      condition: num(p.condition, 100),
      assignedRouteId: typeof p.assignedRouteId === "string" ? p.assignedRouteId : null,
      status:
        status === "flight" || status === "turnaround" || status === "maintenance" ? status : "idle",
      flightId: typeof p.flightId === "string" ? p.flightId : null,
      hours: num(p.hours, 0),
      earned: num(p.earned, 0),
      maintDueHours: num(p.maintDueHours, 0),
      turnaroundUntil: num(p.turnaroundUntil, 0),
      parkedAt: str(p.parkedAt, hub),
    };
  });

  const flights: Flight[] = flightsIn.map((item, i) => {
    const f = asRecord(item) ?? {};
    const departMin = num(f.departMin, 0);
    const arriveMin = num(f.arriveMin, departMin + 30);
    return {
      id: str(f.id, `fl-m${i}`),
      planeId: str(f.planeId),
      routeId: str(f.routeId),
      from: str(f.from),
      to: str(f.to),
      departMin,
      arriveMin,
      scheduledArriveMin: num(f.scheduledArriveMin, arriveMin),
      pax: num(f.pax, 0),
      revenue: num(f.revenue, 0),
      fuelCost: num(f.fuelCost, 0),
      fees: num(f.fees, 0),
      maintCost: num(f.maintCost, 0),
      progress: num(f.progress, 0),
    };
  });

  const gameMinutes = num(data.gameMinutes, base.gameMinutes);
  return {
    ...base,
    airlineName,
    icao: str(data.icao, "MRD").slice(0, 3).toUpperCase(),
    hub,
    cash: num(data.cash, START_CASH),
    reputation: num(data.reputation, START_REP),
    fuelPrice: num(data.fuelPrice, 1),
    gameMinutes,
    speed,
    lifetimePax: num(data.lifetimePax, 0),
    lifetimeRev: num(data.lifetimeRev, 0),
    planes,
    routes,
    flights,
    hubs,
    events,
    seenTutorial: Boolean(data.seenTutorial),
    nextPlaneSerial: num(data.nextPlaneSerial, planes.length + 1),
    demandBoost: asRecord(data.demandBoost) ? (data.demandBoost as GameState["demandBoost"]) : {},
    demandUntil: num(data.demandUntil, 0),
    weatherDelayUntil: num(data.weatherDelayUntil, 0),
    nextEventAt: num(data.nextEventAt, gameMinutes + 5 * 60),
    bankrupt: Boolean(data.bankrupt),
  };
}

export function loadLocal(): GameState | null {
  try {
    const raw = localStorage.getItem(KEY);
    if (!raw) return null;
    return normalizeSave(JSON.parse(raw));
  } catch {
    return null;
  }
}

export function saveLocal(state: GameState) {
  try {
    const speed = state.speed === 0 ? 1 : state.speed;
    localStorage.setItem(KEY, JSON.stringify({ ...state, speed }));
  } catch {
    /* quota / private mode */
  }
}

export function clearLocal() {
  try {
    localStorage.removeItem(KEY);
  } catch {
    /* ignore */
  }
}

export function hasLocalSave(): boolean {
  try {
    return Boolean(localStorage.getItem(KEY));
  } catch {
    return false;
  }
}
