import {
  AIRCRAFT,
  START_CASH,
  START_REP,
  TURNAROUND_MIN,
  aircraft,
  airport,
} from "./catalog";
import {
  canUseTypeOnRoute,
  clamp,
  flightEconomics,
  isUnlocked,
  routeOpenCost,
} from "./economy";
import { emptyState } from "./persist";
import type {
  Flight,
  GameEvent,
  GameState,
  LandingFx,
  OwnedPlane,
  TickResult,
} from "./types";

let seq = 1;
function nid(p: string) {
  seq += 1;
  return `${p}-${seq.toString(36)}-${Math.floor(Math.random() * 1e4).toString(36)}`;
}

function eventIn(hoursMin: number, hoursMax: number, fromMin: number): number {
  return fromMin + (hoursMin + Math.random() * (hoursMax - hoursMin)) * 60;
}

export function newGame(name: string, icao: string, hub: string): GameState {
  const icaoClean = icao.replace(/[^A-Za-z]/g, "").slice(0, 3).toUpperCase() || "MRD";
  const nm = name.trim().slice(0, 28) || "Меридиан";
  airport(hub);
  const startMin = 8 * 60;
  return {
    ...emptyState(),
    airlineName: nm,
    icao: icaoClean,
    hub,
    hubs: [hub],
    cash: START_CASH,
    reputation: START_REP,
    gameMinutes: startMin,
    nextEventAt: eventIn(4, 9, startMin),
    events: [
      {
        id: nid("ev"),
        atMin: startMin,
        kind: "news",
        title: "Добро пожаловать",
        body: `${nm} базируется в ${airport(hub).city}. Купите борт и откройте первый рейс.`,
        ttlMin: 180,
      },
    ],
  };
}

function autoAssignIdle(state: GameState, planeId: string): GameState {
  const plane = state.planes.find((p) => p.id === planeId);
  if (!plane || plane.assignedRouteId) return state;
  const free =
    state.routes.find(
      (r) =>
        canUseTypeOnRoute(plane.typeId, r.from, r.to) &&
        !state.planes.some((p) => p.assignedRouteId === r.id),
    ) ??
    state.routes.find((r) => canUseTypeOnRoute(plane.typeId, r.from, r.to));
  if (!free) return state;
  return assignPlane(state, planeId, free.id);
}

function autoAssignRoute(state: GameState, routeId: string): GameState {
  const route = state.routes.find((r) => r.id === routeId);
  if (!route) return state;
  if (state.planes.some((p) => p.assignedRouteId === routeId)) return state;
  const idle = state.planes.find(
    (p) =>
      !p.assignedRouteId &&
      p.status !== "maintenance" &&
      p.status !== "flight" &&
      canUseTypeOnRoute(p.typeId, route.from, route.to),
  );
  if (!idle) return state;
  return assignPlane(state, idle.id, routeId);
}

export function buyPlane(state: GameState, typeId: string): GameState {
  if (state.bankrupt) return state;
  const type = AIRCRAFT.find((t) => t.id === typeId);
  if (!type) return state;
  if (!isUnlocked(state, typeId)) return state;
  if (state.cash < type.price) return state;
  const serial = String(state.nextPlaneSerial).padStart(3, "0");
  const plane: OwnedPlane = {
    id: nid("pl"),
    typeId,
    name: `${state.icao}-${serial}`,
    condition: 100,
    assignedRouteId: null,
    status: "idle",
    flightId: null,
    hours: 0,
    earned: 0,
    maintDueHours: 0,
    turnaroundUntil: 0,
    parkedAt: state.hub,
  };
  const next: GameState = {
    ...state,
    cash: state.cash - type.price,
    nextPlaneSerial: state.nextPlaneSerial + 1,
    planes: [...state.planes, plane],
    seenTutorial: true,
  };
  return autoAssignIdle(next, plane.id);
}

export function openRoute(state: GameState, from: string, to: string): GameState {
  if (state.bankrupt) return state;
  if (from === to) return state;
  if (!state.hubs.includes(from)) return state;
  airport(from);
  airport(to);
  const exists = state.routes.some(
    (r) =>
      (r.from === from && r.to === to) || (r.from === to && r.to === from),
  );
  if (exists) return state;
  const cost = routeOpenCost(from, to);
  if (state.cash < cost) return state;
  const route = { id: nid("rt"), from, to, openedAt: state.gameMinutes };
  const next: GameState = {
    ...state,
    cash: state.cash - cost,
    routes: [...state.routes, route],
    seenTutorial: true,
  };
  return autoAssignRoute(next, route.id);
}

export function buyHub(state: GameState, iata: string): GameState {
  if (state.bankrupt) return state;
  if (state.hubs.includes(iata)) return state;
  const a = airport(iata);
  const connected = state.routes.some((r) => r.from === iata || r.to === iata);
  if (!connected) return state;
  if (state.cash < a.hubCost) return state;
  return {
    ...state,
    cash: state.cash - a.hubCost,
    hubs: [...state.hubs, iata],
    events: [
      ...state.events,
      {
        id: nid("ev"),
        atMin: state.gameMinutes,
        kind: "milestone",
        title: `Хаб ${a.city}`,
        body: `${a.city} стал вторым домом ${state.airlineName}. Теперь можно открывать рейсы отсюда.`,
        ttlMin: 240,
      },
    ],
  };
}

export function assignPlane(
  state: GameState,
  planeId: string,
  routeId: string | null,
): GameState {
  if (state.bankrupt) return state;
  const plane = state.planes.find((p) => p.id === planeId);
  if (!plane) return state;
  if (plane.status === "maintenance") return state;

  if (!routeId) {
    if (plane.status === "flight") return state;
    return {
      ...state,
      planes: state.planes.map((p) =>
        p.id === planeId
          ? { ...p, assignedRouteId: null, status: p.status === "turnaround" ? p.status : "idle", flightId: p.status === "turnaround" ? p.flightId : null }
          : p,
      ),
    };
  }

  const route = state.routes.find((r) => r.id === routeId);
  if (!route) return state;
  if (!canUseTypeOnRoute(plane.typeId, route.from, route.to)) return state;

  return {
    ...state,
    planes: state.planes.map((p) =>
      p.id === planeId
        ? {
            ...p,
            assignedRouteId: routeId,
            status:
              p.status === "flight" || p.status === "turnaround" ? p.status : "idle",
          }
        : p,
    ),
    seenTutorial: true,
  };
}

export function dismissEvent(state: GameState, id: string): GameState {
  return { ...state, events: state.events.filter((e) => e.id !== id) };
}

function routeEnds(route: { from: string; to: string }, iata: string): boolean {
  return route.from === iata || route.to === iata;
}

function launchFlight(state: GameState, plane: OwnedPlane): { state: GameState; takeoff: boolean } {
  if (!plane.assignedRouteId) return { state, takeoff: false };
  const route = state.routes.find((r) => r.id === plane.assignedRouteId);
  if (!route) return { state, takeoff: false };
  if (plane.status === "flight" || plane.status === "maintenance") return { state, takeoff: false };
  if (plane.status === "turnaround" && state.gameMinutes < plane.turnaroundUntil) {
    return { state, takeoff: false };
  }

  let from = plane.parkedAt;
  let to: string;
  if (from === route.from) to = route.to;
  else if (from === route.to) to = route.from;
  else if (routeEnds(route, from)) {
    to = from === route.from ? route.to : route.from;
  } else {
    from = route.from;
    to = route.to;
  }

  if (!canUseTypeOnRoute(plane.typeId, from, to)) return { state, takeoff: false };

  const eco = flightEconomics(state, plane, from, to);
  const delayed = state.gameMinutes < state.weatherDelayUntil;
  const delay = delayed ? 12 + Math.random() * 28 : 0;
  const scheduledMin = Math.max(22, eco.hours * 60);
  const flight: Flight = {
    id: nid("fl"),
    planeId: plane.id,
    routeId: route.id,
    from,
    to,
    departMin: state.gameMinutes,
    scheduledArriveMin: state.gameMinutes + scheduledMin,
    arriveMin: state.gameMinutes + scheduledMin + delay,
    pax: eco.pax,
    revenue: eco.revenue,
    fuelCost: eco.fuelCost,
    fees: eco.fees,
    maintCost: eco.maint,
    progress: 0,
  };

  return {
    takeoff: true,
    state: {
      ...state,
      flights: [...state.flights.filter((f) => f.planeId !== plane.id), flight],
      planes: state.planes.map((p) =>
        p.id === plane.id
          ? { ...p, status: "flight", flightId: flight.id, parkedAt: from }
          : p,
      ),
    },
  };
}

function landFlight(
  state: GameState,
  flight: Flight,
): { state: GameState; landing: LandingFx | null } {
  const plane = state.planes.find((p) => p.id === flight.planeId);
  if (!plane) {
    return {
      state: { ...state, flights: state.flights.filter((f) => f.id !== flight.id) },
      landing: null,
    };
  }
  const type = aircraft(plane.typeId);
  const hours = Math.max(0.2, (flight.arriveMin - flight.departMin) / 60);
  const profit = flight.revenue - flight.fuelCost - flight.fees - flight.maintCost;
  const cond = clamp(plane.condition - 0.8 * hours, 4, 100);
  const onTime = flight.arriveMin <= flight.scheduledArriveMin + 8;
  const load = type.pax > 0 ? flight.pax / type.pax : 0;
  let repDelta = onTime ? 0.15 : -0.4;
  if (load >= 0.82) repDelta += 0.05;
  const turn = TURNAROUND_MIN[type.cls];

  let nextStatus: OwnedPlane["status"] = "turnaround";
  let maintDue = plane.maintDueHours + hours;
  let cashDelta = profit;
  let extraEvents: GameEvent[] = [];

  if (cond < 28 || maintDue > 180) {
    nextStatus = "maintenance";
    const cost = Math.round(12_000 + plane.hours * 40);
    cashDelta -= cost;
    extraEvents = [
      {
        id: nid("ev"),
        atMin: state.gameMinutes,
        kind: "maintenance",
        title: `${plane.name} на ТО`,
        body: `Плановое обслуживание. −${cost.toLocaleString("ru-RU")} $ · простой ~8 ч.`,
        ttlMin: 200,
      },
    ];
    maintDue = 0;
  }

  const landing: LandingFx = {
    id: nid("fx"),
    iata: flight.to,
    amount: profit,
    pax: flight.pax,
    at: typeof performance !== "undefined" && performance.now ? performance.now() : state.gameMinutes,
  };

  const planes = state.planes.map((p) =>
    p.id === plane.id
      ? {
          ...p,
          status: nextStatus,
          flightId: null,
          hours: p.hours + hours,
          earned: p.earned + profit,
          condition: nextStatus === "maintenance" ? 100 : cond,
          maintDueHours: nextStatus === "maintenance" ? 0 : maintDue,
          parkedAt: flight.to,
          turnaroundUntil:
            nextStatus === "maintenance"
              ? state.gameMinutes + 8 * 60
              : state.gameMinutes + turn,
        }
      : p,
  );

  return {
    landing,
    state: {
      ...state,
      cash: state.cash + cashDelta,
      lifetimePax: state.lifetimePax + flight.pax,
      lifetimeRev: state.lifetimeRev + flight.revenue,
      reputation: clamp(state.reputation + repDelta, 35, 99),
      flights: state.flights.filter((f) => f.id !== flight.id),
      planes,
      events: [...state.events, ...extraEvents],
    },
  };
}

function maybeEvent(state: GameState): { state: GameState; event: GameEvent | null } {
  if (state.gameMinutes < state.nextEventAt) return { state, event: null };
  const roll = Math.random();
  const nextAt = eventIn(4, 9, state.gameMinutes);
  let ev: GameEvent;
  if (roll < 0.28) {
    ev = {
      id: nid("ev"),
      atMin: state.gameMinutes,
      kind: "weather",
      title: "Гроза над хабом",
      body: "Задержки вылета на ближайшие часы. Рейсы идут, но садятся позже.",
      ttlMin: 220,
    };
    return {
      event: ev,
      state: {
        ...state,
        weatherDelayUntil: state.gameMinutes + 6 * 60,
        nextEventAt: nextAt,
        events: [...state.events, ev],
      },
    };
  }
  if (roll < 0.5) {
    const spike = Math.random() < 0.5 ? 1.22 : 0.84;
    ev = {
      id: nid("ev"),
      atMin: state.gameMinutes,
      kind: "fuel",
      title: spike > 1 ? "Топливо дорожает" : "Топливо дешевеет",
      body:
        spike > 1
          ? "Нефтяной скачок. Себестоимость рейсов выросла."
          : "Контракт с поставщиком. Горючее дешевле обычного.",
      ttlMin: 280,
    };
    return {
      event: ev,
      state: {
        ...state,
        fuelPrice: clamp(state.fuelPrice * spike, 0.7, 1.6),
        nextEventAt: nextAt,
        events: [...state.events, ev],
      },
    };
  }
  const regions = ["EU", "NA", "AS", "ME"] as const;
  const region = regions[Math.floor(Math.random() * regions.length)]!;
  const names = { EU: "Европа", NA: "Атлантика", AS: "Азия", ME: "Ближний Восток" };
  ev = {
    id: nid("ev"),
    atMin: state.gameMinutes,
    kind: "demand",
    title: `Спрос: ${names[region]}`,
    body: "Сезон отпусков. Загрузка на направлениях региона выше.",
    ttlMin: 400,
  };
  return {
    event: ev,
    state: {
      ...state,
      demandBoost: { ...state.demandBoost, [region]: 0.16 },
      demandUntil: state.gameMinutes + 400,
      nextEventAt: nextAt,
      events: [...state.events, ev],
    },
  };
}

function milestones(prev: GameState, next: GameState): GameEvent[] {
  const marks = [1000, 8000, 25000, 40000, 120000, 500000];
  const out: GameEvent[] = [];
  for (const m of marks) {
    if (prev.lifetimePax < m && next.lifetimePax >= m) {
      out.push({
        id: nid("ev"),
        atMin: next.gameMinutes,
        kind: "milestone",
        title: `${m.toLocaleString("ru-RU")} пассажиров`,
        body:
          m === 8000
            ? "Разблокирован Meridian 220 — узкофюзеляжный лайнер."
            : m === 40000
              ? "Разблокирован Horizon 330 — дальнемагистральный."
              : m === 120000
                ? "Разблокирован флагман Polaris 350."
                : "Сеть растёт. Откройте новый хаб, чтобы летать дальше.",
        ttlMin: 360,
      });
    }
  }
  return out;
}

export function tick(state: GameState, dtSec: number): TickResult {
  if (state.bankrupt || state.speed === 0) {
    return { state, landings: [], takeoffs: [], newEvents: [] };
  }
  const dt = Math.min(dtSec, 0.1);
  const landings: LandingFx[] = [];
  const takeoffs: string[] = [];
  const newEvents: GameEvent[] = [];
  const stepMin = dt * 12 * state.speed;

  let s: GameState = {
    ...state,
    gameMinutes: state.gameMinutes + stepMin,
  };

  s = {
    ...s,
    flights: s.flights.map((f) => {
      const dur = Math.max(1, f.arriveMin - f.departMin);
      return { ...f, progress: clamp((s.gameMinutes - f.departMin) / dur, 0, 1) };
    }),
  };

  const arrived = s.flights.filter((f) => s.gameMinutes >= f.arriveMin);
  for (const f of arrived) {
    const r = landFlight(s, f);
    s = r.state;
    if (r.landing) landings.push(r.landing);
  }

  s = {
    ...s,
    planes: s.planes.map((p) => {
      if (
        (p.status === "turnaround" || p.status === "maintenance") &&
        s.gameMinutes >= p.turnaroundUntil
      ) {
        return { ...p, status: "idle" as const };
      }
      return p;
    }),
  };

  for (const p of s.planes) {
    if (p.assignedRouteId && p.status === "idle") {
      const r = launchFlight(s, p);
      s = r.state;
      if (r.takeoff) takeoffs.push(p.id);
    }
  }

  const idleBurn =
    s.planes.filter((p) => p.status === "idle" && !p.assignedRouteId).length * 18 * stepMin;
  s = { ...s, cash: s.cash - idleBurn };

  if (s.cash < -400_000 && !s.bankrupt) {
    const ev: GameEvent = {
      id: nid("ev"),
      atMin: s.gameMinutes,
      kind: "news",
      title: "Банкротство",
      body: "Касса пуста. Компанию закрыли кредиторы. Можно начать заново.",
      ttlMin: 9999,
    };
    newEvents.push(ev);
    s = {
      ...s,
      bankrupt: true,
      speed: 0,
      events: [...s.events, ev],
    };
  } else if (s.cash < 0) {
    s = { ...s, reputation: clamp(s.reputation - 0.01 * dt * s.speed, 35, 99) };
  }

  if (s.weatherDelayUntil > 0 && s.gameMinutes > s.weatherDelayUntil) {
    s = { ...s, weatherDelayUntil: 0 };
  }
  if (s.demandUntil > 0 && s.gameMinutes > s.demandUntil) {
    s = { ...s, demandBoost: {}, demandUntil: 0 };
  }

  const evRes = maybeEvent(s);
  s = evRes.state;
  if (evRes.event) newEvents.push(evRes.event);

  const ms = milestones(state, s);
  if (ms.length) {
    s = { ...s, events: [...s.events, ...ms] };
    newEvents.push(...ms);
  }
  s = {
    ...s,
    events: s.events.filter((e) => s.gameMinutes - e.atMin < e.ttlMin).slice(-8),
  };

  return { state: s, landings, takeoffs, newEvents };
}

export function clockLabel(gameMinutes: number): string {
  const total = Math.floor(gameMinutes);
  const day = Math.floor(total / (24 * 60)) + 1;
  const hh = Math.floor((total % (24 * 60)) / 60);
  const mm = total % 60;
  return `День ${day} · ${String(hh).padStart(2, "0")}:${String(mm).padStart(2, "0")}`;
}

/** Deterministic-enough loop for smoke tests. */
export function simulateUntil(
  state: GameState,
  pred: (s: GameState, r: TickResult) => boolean,
  maxTicks = 20_000,
  dt = 1 / 30,
): { state: GameState; ticks: number; last: TickResult | null } {
  let s = state;
  let last: TickResult | null = null;
  for (let i = 0; i < maxTicks; i++) {
    const r = tick(s, dt);
    s = r.state;
    last = r;
    if (pred(s, r)) return { state: s, ticks: i + 1, last };
  }
  return { state: s, ticks: maxTicks, last };
}
