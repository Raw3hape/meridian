export type AircraftClass = "regional" | "narrow" | "wide" | "flagship";

export type Region = "EU" | "NA" | "SA" | "ME" | "AS" | "AF" | "OC";

export type Airport = {
  id: string;
  city: string;
  cityEn: string;
  lat: number;
  lon: number;
  demand: number;
  region: Region;
  hubCost: number;
};

export type AircraftType = {
  id: string;
  name: string;
  cls: AircraftClass;
  pax: number;
  rangeKm: number;
  cruiseKmh: number;
  price: number;
  fuelPerKm: number;
  maintPerHour: number;
  unlockPax: number;
};

export type PlaneStatus = "idle" | "flight" | "turnaround" | "maintenance";

export type OwnedPlane = {
  id: string;
  typeId: string;
  name: string;
  condition: number;
  assignedRouteId: string | null;
  status: PlaneStatus;
  flightId: string | null;
  hours: number;
  earned: number;
  maintDueHours: number;
  turnaroundUntil: number;
  /** IATA the plane is sitting at (last landing / purchase hub). */
  parkedAt: string;
};

export type Route = {
  id: string;
  from: string;
  to: string;
  openedAt: number;
};

export type Flight = {
  id: string;
  planeId: string;
  routeId: string;
  from: string;
  to: string;
  departMin: number;
  arriveMin: number;
  scheduledArriveMin: number;
  pax: number;
  revenue: number;
  fuelCost: number;
  fees: number;
  maintCost: number;
  progress: number;
};

export type GameEventKind =
  | "weather"
  | "demand"
  | "fuel"
  | "milestone"
  | "maintenance"
  | "news";

export type GameEvent = {
  id: string;
  atMin: number;
  kind: GameEventKind;
  title: string;
  body: string;
  ttlMin: number;
};

export type GameSpeed = 0 | 1 | 3 | 8;

export type GameState = {
  version: 1;
  airlineName: string;
  icao: string;
  hub: string;
  cash: number;
  reputation: number;
  fuelPrice: number;
  gameMinutes: number;
  speed: GameSpeed;
  lifetimePax: number;
  lifetimeRev: number;
  planes: OwnedPlane[];
  routes: Route[];
  flights: Flight[];
  hubs: string[];
  events: GameEvent[];
  seenTutorial: boolean;
  nextPlaneSerial: number;
  demandBoost: Partial<Record<Region, number>>;
  demandUntil: number;
  weatherDelayUntil: number;
  nextEventAt: number;
  bankrupt: boolean;
};

export type SimAction =
  | { type: "newGame"; name: string; icao: string; hub: string }
  | { type: "buyPlane"; typeId: string }
  | { type: "openRoute"; from: string; to: string }
  | { type: "assignPlane"; planeId: string; routeId: string | null }
  | { type: "buyHub"; iata: string }
  | { type: "setSpeed"; speed: GameSpeed }
  | { type: "dismissEvent"; id: string }
  | { type: "tick"; dtSec: number };

export type LandingFx = {
  id: string;
  iata: string;
  amount: number;
  pax: number;
  at: number;
};

export type TickResult = {
  state: GameState;
  landings: LandingFx[];
  takeoffs: string[];
  newEvents: GameEvent[];
};
