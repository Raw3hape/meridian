import { Button } from "@/components/ui/button";
import { COPY } from "@/game/copy";
import {
  AIRCRAFT,
  AIRPORTS,
  AIRPORT_BY_ID,
  CLASS_LABEL,
  aircraft,
  airport,
} from "@/game/sim/catalog";
import {
  canUseTypeOnRoute,
  isUnlocked,
  nearbyAirports,
  starterDestinations,
  routeOpenCost,
  ticketPrice,
} from "@/game/sim/economy";
import { airportDistanceKm } from "@/game/sim/world";
import { useGame } from "@/game/store";
import { formatMoney, formatMoneyFull } from "@/lib/utils";
import { X } from "lucide-react";

export function Panels() {
  const panel = useGame((s) => s.panel);
  const selectedIata = useGame((s) => s.selectedIata);
  return (
    <>
      {panel === "fleet" && <FleetPanel />}
      {panel === "routes" && <RoutesPanel />}
      {panel === "hangar" && <HangarPanel />}
      {panel === "hubs" && <HubsPanel />}
      {selectedIata && panel === "none" && <AirportCard iata={selectedIata} />}
      <EventsStack />
      <TutorialHint />
    </>
  );
}

function Shell({ title, children }: { title: string; children: React.ReactNode }) {
  const setPanel = useGame((s) => s.setPanel);
  return (
    <aside className="absolute bottom-20 left-3 right-3 z-30 max-h-[52dvh] overflow-hidden rounded-xl border border-border bg-surface/95 shadow-lg backdrop-blur-sm sm:bottom-24 sm:left-auto sm:right-4 sm:w-[380px]">
      <header className="flex items-center justify-between border-b border-border px-4 py-3">
        <h2 className="font-display text-xl">{title}</h2>
        <button type="button" className="grid h-11 w-11 place-items-center" onClick={() => setPanel("none")}>
          <X className="size-4" />
        </button>
      </header>
      <div className="max-h-[42dvh] overflow-y-auto p-3">{children}</div>
    </aside>
  );
}

function NearbyRoutes() {
  const state = useGame((s) => s.state);
  const open = useGame((s) => s.openRoute);
  if (!state.hubs.length || state.routes.length >= 16) return null;
  const typeId = state.planes[0]?.typeId ?? "kite72";
  const range = aircraft(typeId).rangeKm * 0.98;
  const seen = new Set(state.routes.map((r) => [r.from, r.to].sort().join("-")));
  const items: { from: string; to: string }[] = [];
  for (const hub of state.hubs) {
    for (const to of starterDestinations(hub, range, 6)) {
      const key = [hub, to].sort().join("-");
      if (seen.has(key)) continue;
      seen.add(key);
      items.push({ from: hub, to });
      if (items.length >= 6) break;
    }
    if (items.length >= 6) break;
  }
  if (!items.length) {
    const fallback = nearbyAirports(state.hubs[0]!, range).filter((id) => {
      const key = [state.hubs[0]!, id].sort().join("-");
      return !seen.has(key);
    });
    for (const to of fallback.slice(0, 5)) items.push({ from: state.hubs[0]!, to });
  }
  if (!items.length) return null;
  return (
    <div className="mt-3 grid gap-2">
      <p className="px-1 text-xs uppercase tracking-wider text-muted">{COPY.nearby}</p>
      {items.map(({ from, to }) => {
        const a = airport(to);
        const cost = routeOpenCost(from, to);
        const d = Math.round(airportDistanceKm(from, to));
        return (
          <button
            key={`${from}-${to}`}
            type="button"
            disabled={state.cash < cost}
            onClick={() => open(from, to)}
            className="flex h-12 items-center justify-between rounded-lg border border-border bg-bg/40 px-3 text-left text-sm disabled:opacity-40"
          >
            <span>
              <span className="font-mono text-xs text-accent">{from}→{to}</span>{" "}
              {a.city}
              <span className="text-muted"> · {d} км</span>
            </span>
            <span className="font-mono text-xs text-accent">{formatMoney(cost)}</span>
          </button>
        );
      })}
    </div>
  );
}

function FleetPanel() {
  const state = useGame((s) => s.state);
  const assign = useGame((s) => s.assignPlane);
  const selectPlane = useGame((s) => s.selectPlane);
  const selected = useGame((s) => s.selectedPlaneId);

  if (!state.planes.length) {
    return (
      <Shell title={COPY.fleet}>
        <p className="p-3 text-sm text-muted">{COPY.emptyFleet}</p>
      </Shell>
    );
  }

  return (
    <Shell title={COPY.fleet}>
      <ul className="grid gap-2">
        {state.planes.map((p) => {
          const t = aircraft(p.typeId);
          const route = state.routes.find((r) => r.id === p.assignedRouteId);
          const flight = state.flights.find((f) => f.id === p.flightId);
          const status =
            p.status === "flight"
              ? `${COPY.flight} ${flight?.from}→${flight?.to}`
              : p.status === "turnaround"
                ? `${COPY.turnaround} · ${p.parkedAt}`
                : p.status === "maintenance"
                  ? COPY.maintenance
                  : `${COPY.idle} · ${p.parkedAt}`;
          return (
            <li
              key={p.id}
              className={`rounded-lg border p-3 ${selected === p.id ? "border-accent bg-surface-2" : "border-border bg-bg/40"}`}
            >
              <button type="button" className="w-full text-left" onClick={() => selectPlane(p.id)}>
                <div className="flex items-baseline justify-between">
                  <span className="font-mono text-sm">{p.name}</span>
                  <span className="text-xs text-muted">{t.name}</span>
                </div>
                <div className="mt-1 text-xs text-muted">
                  {status} · {COPY.condition} {Math.round(p.condition)}% · {formatMoney(p.earned)}
                </div>
              </button>
              {state.routes.length > 0 && (
                <select
                  className="mt-2 h-11 w-full rounded-md border border-border bg-surface px-2 text-sm"
                  value={p.assignedRouteId ?? ""}
                  onChange={(e) => assign(p.id, e.target.value || null)}
                >
                  <option value="">{COPY.unassign}</option>
                  {state.routes.map((r) => {
                    const ok = canUseTypeOnRoute(p.typeId, r.from, r.to);
                    const label = `${r.from} — ${r.to} · ${Math.round(airportDistanceKm(r.from, r.to))} км`;
                    return (
                      <option key={r.id} value={r.id} disabled={!ok}>
                        {ok ? label : `${label} (${COPY.outOfRange})`}
                      </option>
                    );
                  })}
                </select>
              )}
              {route && <div className="mt-1 text-[11px] text-accent">{route.from} ↔ {route.to}</div>}
            </li>
          );
        })}
      </ul>
      <NearbyRoutes />
    </Shell>
  );
}

function RoutesPanel() {
  const state = useGame((s) => s.state);
  const assign = useGame((s) => s.assignPlane);
  if (!state.routes.length) {
    return (
      <Shell title={COPY.routes}>
        <p className="p-3 text-sm text-muted">{COPY.emptyRoutes}</p>
        <NearbyRoutes />
      </Shell>
    );
  }
  return (
    <Shell title={COPY.routes}>
      <ul className="grid gap-2">
        {state.routes.map((r) => {
          const d = Math.round(airportDistanceKm(r.from, r.to));
          const fare = Math.round(ticketPrice(r.from, r.to, state.reputation));
          const planes = state.planes.filter((p) => p.assignedRouteId === r.id);
          return (
            <li key={r.id} className="rounded-lg border border-border bg-bg/40 p-3">
              <div className="font-display text-lg">
                {airport(r.from).city} — {airport(r.to).city}
              </div>
              <div className="text-xs text-muted">
                {r.from}↔{r.to} · {d} км · билет {formatMoneyFull(fare)} · бортов {planes.length}
              </div>
              {state.planes.some((p) => !p.assignedRouteId && p.status !== "maintenance") && (
                <select
                  className="mt-2 h-11 w-full rounded-md border border-border bg-surface px-2 text-sm"
                  defaultValue=""
                  onChange={(e) => {
                    if (e.target.value) assign(e.target.value, r.id);
                    e.currentTarget.value = "";
                  }}
                >
                  <option value="">{COPY.assign}</option>
                  {state.planes
                    .filter((p) => !p.assignedRouteId && canUseTypeOnRoute(p.typeId, r.from, r.to))
                    .map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.name}
                      </option>
                    ))}
                </select>
              )}
            </li>
          );
        })}
      </ul>
      <NearbyRoutes />
    </Shell>
  );
}

function HangarPanel() {
  const state = useGame((s) => s.state);
  const buy = useGame((s) => s.buyPlane);
  return (
    <Shell title={COPY.hangar}>
      <ul className="grid gap-2">
        {AIRCRAFT.map((t) => {
          const unlocked = isUnlocked(state, t.id);
          const afford = state.cash >= t.price;
          return (
            <li key={t.id} className="rounded-lg border border-border bg-bg/40 p-3">
              <div className="flex items-start justify-between gap-2">
                <div>
                  <div className="font-display text-lg">{t.name}</div>
                  <div className="text-xs text-muted">{CLASS_LABEL[t.cls]}</div>
                </div>
                <div className="font-mono text-sm text-accent">{formatMoney(t.price)}</div>
              </div>
              <div className="mt-2 grid grid-cols-3 gap-2 text-[11px] text-muted">
                <span>{t.pax} {COPY.seats}</span>
                <span>{t.rangeKm.toLocaleString("ru-RU")} км</span>
                <span>{t.cruiseKmh} км/ч</span>
              </div>
              {!unlocked ? (
                <p className="mt-2 text-xs text-warn">
                  {COPY.locked}: {COPY.needPax} {t.unlockPax.toLocaleString("ru-RU")}
                </p>
              ) : (
                <Button
                  size="sm"
                  className="mt-3 w-full"
                  disabled={!afford}
                  onClick={() => buy(t.id)}
                >
                  {afford ? COPY.buy : COPY.cannotAfford}
                </Button>
              )}
            </li>
          );
        })}
      </ul>
    </Shell>
  );
}

function HubsPanel() {
  const state = useGame((s) => s.state);
  const buy = useGame((s) => s.buyHub);
  const connected = new Set<string>();
  for (const r of state.routes) {
    connected.add(r.from);
    connected.add(r.to);
  }
  return (
    <Shell title={COPY.hubs}>
      <ul className="grid gap-2">
        {AIRPORTS.filter((a) => connected.has(a.id) || state.hubs.includes(a.id)).map((a) => {
          const owned = state.hubs.includes(a.id);
          return (
            <li key={a.id} className="flex items-center justify-between rounded-lg border border-border bg-bg/40 p-3">
              <div>
                <div className="font-mono text-xs text-accent">{a.id}</div>
                <div>{a.city}</div>
              </div>
              {owned ? (
                <span className="text-xs text-profit">хаб</span>
              ) : (
                <Button
                  size="sm"
                  disabled={state.cash < a.hubCost}
                  onClick={() => buy(a.id)}
                >
                  {formatMoney(a.hubCost)}
                </Button>
              )}
            </li>
          );
        })}
      </ul>
    </Shell>
  );
}

function AirportCard({ iata }: { iata: string }) {
  const state = useGame((s) => s.state);
  const selectAirport = useGame((s) => s.selectAirport);
  const openRoute = useGame((s) => s.openRoute);
  const buyHub = useGame((s) => s.buyHub);
  const a = AIRPORT_BY_ID[iata];
  if (!a) return null;
  const isHub = state.hubs.includes(iata);
  const nearestHub = state.hubs
    .filter((h) => h !== iata)
    .sort((a, b) => airportDistanceKm(a, iata) - airportDistanceKm(b, iata))[0] ?? state.hub;
  const dFromHome = iata === nearestHub ? 0 : Math.round(airportDistanceKm(nearestHub, iata));
  const connected = state.routes.some((r) => r.from === iata || r.to === iata);
  const inRange = state.planes.some((p) =>
    state.hubs.some((h) => h !== iata && canUseTypeOnRoute(p.typeId, h, iata)),
  ) || state.planes.length === 0;
  const openButtons = state.hubs
    .filter((h) => h !== iata)
    .map((h) => {
      const c = routeOpenCost(h, iata);
      const exists = state.routes.some(
        (r) =>
          (r.from === h && r.to === iata) || (r.from === iata && r.to === h),
      );
      if (exists) return null;
      return { h, c };
    })
    .filter((x): x is { h: string; c: number } => x !== null);

  return (
    <aside className="absolute bottom-20 left-3 right-3 z-30 rounded-xl border border-border bg-surface/95 p-4 shadow-lg backdrop-blur-sm sm:bottom-24 sm:left-4 sm:right-auto sm:w-[340px]">
      <header className="mb-3 flex items-start justify-between">
        <div>
          <div className="font-mono text-xs text-accent">{a.id}</div>
          <h2 className="font-display text-2xl leading-tight">{a.city}</h2>
          <p className="text-xs text-muted">{a.cityEn} · спрос {(a.demand * 100).toFixed(0)}%</p>
        </div>
        <button type="button" className="grid h-11 w-11 place-items-center" onClick={() => selectAirport(null)}>
          <X className="size-4" />
        </button>
      </header>
      {state.hubs.includes(iata) && openButtons.length === 0 ? (
        <p className="text-sm text-muted">Хаб. Выберите другой город, чтобы открыть рейс.</p>
      ) : (
        <div className="grid gap-2">
          <p className="text-sm text-muted">
            {dFromHome.toLocaleString("ru-RU")} км от {airport(nearestHub).city}
            {!inRange && state.planes[0] ? ` · ${COPY.outOfRange} (${aircraft(state.planes[0].typeId).name})` : ""}
          </p>
          {openButtons.length === 0 ? (
            <p className="text-sm text-profit">{COPY.alreadyRoute}</p>
          ) : (
            openButtons.map(({ h, c }) => {
              const flyable =
                state.planes.length === 0 ||
                state.planes.some((p) => canUseTypeOnRoute(p.typeId, h, iata));
              return (
                <Button
                  key={h}
                  disabled={state.cash < c || !flyable}
                  onClick={() => openRoute(h, iata)}
                >
                  {flyable
                    ? `${COPY.openRoute} ${h}→${iata} · ${formatMoney(c)}`
                    : `${COPY.outOfRange} ${h}→${iata}`}
                </Button>
              );
            })
          )}
          {connected && !isHub && (
            <Button variant="outline" disabled={state.cash < a.hubCost} onClick={() => buyHub(iata)}>
              {COPY.buyHub} · {formatMoney(a.hubCost)}
            </Button>
          )}
        </div>
      )}
    </aside>
  );
}

function EventsStack() {
  const events = useGame((s) => s.state.events);
  const dismiss = useGame((s) => s.dismissEvent);
  const latest = events.slice(-2);
  if (!latest.length) return null;
  return (
    <div className="pointer-events-none absolute right-3 top-[4.5rem] z-30 flex w-[min(100%-1.5rem,300px)] flex-col gap-2 sm:top-24">
      {latest.map((e) => (
        <button
          key={e.id}
          type="button"
          onClick={() => dismiss(e.id)}
          className="pointer-events-auto rounded-lg border border-border bg-surface/95 p-3 text-left backdrop-blur-sm"
        >
          <div className="text-xs uppercase tracking-wider text-accent">{COPY.kinds[e.kind]}</div>
          <div className="font-display text-lg leading-tight">{e.title}</div>
          <p className="mt-1 text-xs text-muted">{e.body}</p>
        </button>
      ))}
    </div>
  );
}

function TutorialHint() {
  const state = useGame((s) => s.state);
  if (state.flights.length > 0 || (state.routes.length > 0 && state.planes.some((p) => p.assignedRouteId))) {
    return null;
  }
  const step = !state.planes.length ? COPY.tutorial1 : !state.routes.length ? COPY.tutorial2 : COPY.tutorial3;
  return (
    <div className="pointer-events-none absolute left-1/2 top-24 z-20 w-[min(92%,420px)] -translate-x-1/2 rounded-lg border border-border bg-surface/95 px-4 py-3 text-center text-sm text-fg backdrop-blur-sm">
      {step}
    </div>
  );
}
