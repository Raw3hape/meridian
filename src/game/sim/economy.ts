import { AIRCRAFT_BY_ID, AIRPORT_BY_ID, aircraft, airport } from "./catalog";
import type { GameState, OwnedPlane } from "./types";
import { airportDistanceKm } from "./world";

export function clamp(n: number, a: number, b: number) {
  return Math.max(a, Math.min(b, n));
}

export function routeOpenCost(from: string, to: string): number {
  const d = airportDistanceKm(from, to);
  return clamp(90_000 + 55 * d, 120_000, 2_800_000);
}

/**
 * Ticket yield. Contract draft 0.11 $/km makes regional hops lose money
 * (fees dominate). 1.55 is tuned so a Kite 72 on a short hop recoups a
 * second airframe in ~3–5 real minutes at 1×.
 */
export function ticketPrice(from: string, to: string, reputation: number): number {
  const A = airport(from);
  const B = airport(to);
  const d = airportDistanceKm(from, to);
  const demand = (A.demand + B.demand) / 2;
  const p = 1.55 * d * demand * (0.88 + reputation / 220);
  return clamp(p, 89, 2600);
}

export function dailyFrequencyPenalty(state: GameState, from: string, to: string): number {
  const pair = state.routes.filter(
    (r) =>
      (r.from === from && r.to === to) || (r.from === to && r.to === from),
  );
  const planesOn = state.planes.filter((p) =>
    pair.some((r) => r.id === p.assignedRouteId),
  ).length;
  return Math.max(0, planesOn - 1) * 0.04;
}

export function loadFactor(state: GameState, from: string, to: string): number {
  const A = airport(from);
  const B = airport(to);
  const demand =
    (A.demand + B.demand) / 2 +
    (state.demandBoost[A.region] ?? 0) +
    (state.demandBoost[B.region] ?? 0);
  const freq = dailyFrequencyPenalty(state, from, to);
  return clamp(0.58 + demand * 0.18 + (state.reputation - 50) * 0.004 - freq, 0.42, 0.96);
}

export function flightEconomics(
  state: GameState,
  plane: OwnedPlane,
  from: string,
  to: string,
) {
  const type = aircraft(plane.typeId);
  const d = airportDistanceKm(from, to);
  const hours = d / type.cruiseKmh;
  const lf = loadFactor(state, from, to);
  const pax = Math.max(8, Math.round(type.pax * lf));
  const fare = ticketPrice(from, to, state.reputation);
  const revenue = Math.round(pax * fare);
  const fuelCost = Math.round(type.fuelPerKm * d * state.fuelPrice);
  const fees = Math.round(1800 + d * 0.9);
  const maint = Math.round(type.maintPerHour * hours);
  return { d, hours, lf, pax, fare, revenue, fuelCost, fees, maint };
}

export function canUseTypeOnRoute(typeId: string, from: string, to: string): boolean {
  const type = AIRCRAFT_BY_ID[typeId];
  if (!type) return false;
  return airportDistanceKm(from, to) <= type.rangeKm * 0.98;
}

export function isUnlocked(state: GameState, typeId: string): boolean {
  const t = AIRCRAFT_BY_ID[typeId];
  if (!t) return false;
  return state.lifetimePax >= t.unlockPax;
}

export function nearbyAirports(hub: string, maxKm: number): string[] {
  return Object.keys(AIRPORT_BY_ID)
    .filter((id) => id !== hub && airportDistanceKm(hub, id) <= maxKm)
    .sort((a, b) => airportDistanceKm(hub, a) - airportDistanceKm(hub, b));
}

/** Prefer medium hops for the first-route list (skip 100km hops if a better one exists). */
export function starterDestinations(hub: string, maxKm: number, limit = 5): string[] {
  const all = nearbyAirports(hub, maxKm);
  if (all.length <= limit) {
    return [...all].sort(
      (a, b) => Math.abs(airportDistanceKm(hub, a) - 750) - Math.abs(airportDistanceKm(hub, b) - 750),
    );
  }
  return [...all]
    .sort(
      (a, b) => Math.abs(airportDistanceKm(hub, a) - 750) - Math.abs(airportDistanceKm(hub, b) - 750),
    )
    .slice(0, limit);
}
