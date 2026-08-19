import type { Airport, AircraftType } from "./types";

export const START_CASH = 5_400_000;
export const START_REP = 62;
export const SAVE_VERSION = 1 as const;
export const MINUTES_PER_REAL_SEC = 12;
export const TICK_HZ = 30;

export const STARTER_HUBS = ["WAW", "AMS", "IST", "JFK", "DXB", "SIN"] as const;

export const AIRPORTS: Airport[] = [
  { id: "WAW", city: "Варшава", cityEn: "Warsaw", lat: 52.1657, lon: 20.9671, demand: 0.92, region: "EU", hubCost: 1_200_000 },
  { id: "LHR", city: "Лондон", cityEn: "London", lat: 51.47, lon: -0.4543, demand: 1.32, region: "EU", hubCost: 4_800_000 },
  { id: "CDG", city: "Париж", cityEn: "Paris", lat: 49.0097, lon: 2.5479, demand: 1.24, region: "EU", hubCost: 4_200_000 },
  { id: "FRA", city: "Франкфурт", cityEn: "Frankfurt", lat: 50.0379, lon: 8.5622, demand: 1.18, region: "EU", hubCost: 3_800_000 },
  { id: "AMS", city: "Амстердам", cityEn: "Amsterdam", lat: 52.3105, lon: 4.7683, demand: 1.12, region: "EU", hubCost: 3_400_000 },
  { id: "FCO", city: "Рим", cityEn: "Rome", lat: 41.8003, lon: 12.2389, demand: 1.02, region: "EU", hubCost: 2_600_000 },
  { id: "MAD", city: "Мадрид", cityEn: "Madrid", lat: 40.4983, lon: -3.5676, demand: 1.05, region: "EU", hubCost: 2_800_000 },
  { id: "ATH", city: "Афины", cityEn: "Athens", lat: 37.9364, lon: 23.9445, demand: 0.98, region: "EU", hubCost: 1_800_000 },
  { id: "IST", city: "Стамбул", cityEn: "Istanbul", lat: 41.2753, lon: 28.7519, demand: 1.22, region: "ME", hubCost: 3_200_000 },
  { id: "JFK", city: "Нью-Йорк", cityEn: "New York", lat: 40.6413, lon: -73.7781, demand: 1.38, region: "NA", hubCost: 5_600_000 },
  { id: "BOS", city: "Бостон", cityEn: "Boston", lat: 42.3656, lon: -71.0096, demand: 1.08, region: "NA", hubCost: 3_000_000 },
  { id: "ATL", city: "Атланта", cityEn: "Atlanta", lat: 33.6407, lon: -84.4277, demand: 1.14, region: "NA", hubCost: 3_400_000 },
  { id: "ORD", city: "Чикаго", cityEn: "Chicago", lat: 41.9742, lon: -87.9073, demand: 1.2, region: "NA", hubCost: 3_800_000 },
  { id: "LAX", city: "Лос-Анджелес", cityEn: "Los Angeles", lat: 33.9425, lon: -118.4081, demand: 1.28, region: "NA", hubCost: 5_200_000 },
  { id: "MIA", city: "Майами", cityEn: "Miami", lat: 25.7959, lon: -80.287, demand: 1.1, region: "NA", hubCost: 3_600_000 },
  { id: "YYZ", city: "Торонто", cityEn: "Toronto", lat: 43.6777, lon: -79.6248, demand: 1.08, region: "NA", hubCost: 3_200_000 },
  { id: "GRU", city: "Сан-Паулу", cityEn: "São Paulo", lat: -23.4356, lon: -46.4731, demand: 1.14, region: "SA", hubCost: 3_000_000 },
  { id: "DXB", city: "Дубай", cityEn: "Dubai", lat: 25.2532, lon: 55.3657, demand: 1.34, region: "ME", hubCost: 4_400_000 },
  { id: "AUH", city: "Абу-Даби", cityEn: "Abu Dhabi", lat: 24.433, lon: 54.6511, demand: 1.05, region: "ME", hubCost: 2_400_000 },
  { id: "RUH", city: "Эр-Рияд", cityEn: "Riyadh", lat: 24.9578, lon: 46.6989, demand: 1.1, region: "ME", hubCost: 2_600_000 },
  { id: "MCT", city: "Маскат", cityEn: "Muscat", lat: 23.5933, lon: 58.2844, demand: 0.88, region: "ME", hubCost: 1_400_000 },
  { id: "CAI", city: "Каир", cityEn: "Cairo", lat: 30.1219, lon: 31.4056, demand: 1.06, region: "AF", hubCost: 2_200_000 },
  { id: "DEL", city: "Дели", cityEn: "Delhi", lat: 28.5562, lon: 77.1, demand: 1.2, region: "AS", hubCost: 2_800_000 },
  { id: "SIN", city: "Сингапур", cityEn: "Singapore", lat: 1.3644, lon: 103.9915, demand: 1.26, region: "AS", hubCost: 4_000_000 },
  { id: "KUL", city: "Куала-Лумпур", cityEn: "Kuala Lumpur", lat: 2.7456, lon: 101.7099, demand: 1.12, region: "AS", hubCost: 2_400_000 },
  { id: "BKK", city: "Бангкок", cityEn: "Bangkok", lat: 13.69, lon: 100.7501, demand: 1.18, region: "AS", hubCost: 2_800_000 },
  { id: "CGK", city: "Джакарта", cityEn: "Jakarta", lat: -6.1256, lon: 106.6558, demand: 1.16, region: "AS", hubCost: 2_600_000 },
  { id: "SGN", city: "Хошимин", cityEn: "Ho Chi Minh City", lat: 10.8188, lon: 106.652, demand: 1.04, region: "AS", hubCost: 2_000_000 },
  { id: "HKG", city: "Гонконг", cityEn: "Hong Kong", lat: 22.308, lon: 113.9185, demand: 1.16, region: "AS", hubCost: 4_200_000 },
  { id: "NRT", city: "Токио", cityEn: "Tokyo", lat: 35.772, lon: 140.3929, demand: 1.3, region: "AS", hubCost: 5_000_000 },
  { id: "SYD", city: "Сидней", cityEn: "Sydney", lat: -33.9399, lon: 151.1753, demand: 1.08, region: "OC", hubCost: 3_600_000 },
  { id: "JNB", city: "Йоханнесбург", cityEn: "Johannesburg", lat: -26.1367, lon: 28.2411, demand: 0.96, region: "AF", hubCost: 2_200_000 },
];

export const AIRPORT_BY_ID: Record<string, Airport> = Object.fromEntries(
  AIRPORTS.map((a) => [a.id, a]),
);

export const AIRCRAFT: AircraftType[] = [
  {
    id: "kite72",
    name: "Kite 72",
    cls: "regional",
    pax: 72,
    rangeKm: 1450,
    cruiseKmh: 510,
    price: 3_250_000,
    fuelPerKm: 4.8,
    maintPerHour: 420,
    unlockPax: 0,
  },
  {
    id: "meridian220",
    name: "Meridian 220",
    cls: "narrow",
    pax: 186,
    rangeKm: 6700,
    cruiseKmh: 840,
    price: 18_500_000,
    fuelPerKm: 11.2,
    maintPerHour: 1600,
    unlockPax: 8_000,
  },
  {
    id: "horizon330",
    name: "Horizon 330",
    cls: "wide",
    pax: 292,
    rangeKm: 12500,
    cruiseKmh: 900,
    price: 52_000_000,
    fuelPerKm: 22,
    maintPerHour: 3800,
    unlockPax: 40_000,
  },
  {
    id: "polaris350",
    name: "Polaris 350",
    cls: "flagship",
    pax: 350,
    rangeKm: 15200,
    cruiseKmh: 910,
    price: 78_000_000,
    fuelPerKm: 26.5,
    maintPerHour: 5200,
    unlockPax: 120_000,
  },
];

export const AIRCRAFT_BY_ID: Record<string, AircraftType> = Object.fromEntries(
  AIRCRAFT.map((a) => [a.id, a]),
);

export const CLASS_LABEL: Record<AircraftType["cls"], string> = {
  regional: "Региональный",
  narrow: "Узкофюзеляжный",
  wide: "Широкофюзеляжный",
  flagship: "Флагман",
};

export const TURNAROUND_MIN: Record<AircraftType["cls"], number> = {
  regional: 35,
  narrow: 50,
  wide: 70,
  flagship: 70,
};

export function airport(id: string): Airport {
  const a = AIRPORT_BY_ID[id];
  if (!a) throw new Error(`Unknown airport ${id}`);
  return a;
}

export function aircraft(id: string): AircraftType {
  const a = AIRCRAFT_BY_ID[id];
  if (!a) throw new Error(`Unknown aircraft ${id}`);
  return a;
}
