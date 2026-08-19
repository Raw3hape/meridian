import { COPY } from "@/game/copy";
import { clockLabel } from "@/game/sim/simulation";
import { useGame, type Panel } from "@/game/store";
import { formatMoney, formatPax } from "@/lib/utils";
import { SignedIn, SignedOut, UserButton } from "@/lib/auth/gates";
import { useCurrentUserState } from "@/lib/auth/use-current-user";
import {
  Gauge,
  Pause,
  Plane,
  Route as RouteIcon,
  Settings,
  Volume2,
  VolumeX,
  Warehouse,
  Landmark,
} from "lucide-react";
import type { GameSpeed } from "@/game/sim/types";

const SPEEDS: GameSpeed[] = [0, 1, 3, 8];

export function Hud() {
  const state = useGame((s) => s.state);
  const panel = useGame((s) => s.panel);
  const setPanel = useGame((s) => s.setPanel);
  const setSpeed = useGame((s) => s.setSpeed);
  const muted = useGame((s) => s.muted);
  const toggleMute = useGame((s) => s.toggleMute);
  const reset = useGame((s) => s.reset);
  const { isPending } = useCurrentUserState();

  const tabs: { id: Panel; label: string; icon: typeof Plane }[] = [
    { id: "fleet", label: COPY.fleet, icon: Plane },
    { id: "routes", label: COPY.routes, icon: RouteIcon },
    { id: "hangar", label: COPY.hangar, icon: Warehouse },
    { id: "hubs", label: COPY.hubs, icon: Landmark },
  ];

  return (
    <>
      <div className="pointer-events-none absolute inset-x-0 top-0 z-20 p-2 sm:p-4">
        <div className="pointer-events-auto mx-auto flex max-w-6xl items-start justify-between gap-2">
          <div className="flex min-w-0 flex-wrap items-center gap-1.5 sm:gap-2">
            <div className="rounded-lg border border-border bg-surface/90 px-2.5 py-1.5 backdrop-blur-sm sm:px-3 sm:py-2">
              <div className="truncate font-display text-base leading-none tracking-wide sm:text-lg">
                {state.airlineName}
              </div>
              <div className="font-mono text-[10px] tracking-[0.2em] text-muted">{state.icao}</div>
            </div>
            <Stat label={COPY.cash} value={formatMoney(state.cash)} good={state.cash > 0} />
            <div className="hidden sm:block">
              <Stat label={COPY.pax} value={formatPax(state.lifetimePax)} />
            </div>
            <div className="hidden md:block">
              <Stat label={COPY.rep} value={`${Math.round(state.reputation)}`} />
            </div>
            <div className="hidden rounded-lg border border-border bg-surface/90 px-2.5 py-1.5 font-mono text-[11px] text-muted backdrop-blur-sm sm:block sm:px-3 sm:py-2 sm:text-xs">
              {clockLabel(state.gameMinutes)}
            </div>
          </div>
          <div className="flex shrink-0 items-center gap-1">
            {SPEEDS.map((sp) => (
              <button
                key={sp}
                type="button"
                onClick={() => setSpeed(sp)}
                aria-label={sp === 0 ? COPY.pause : `${sp}×`}
                className={`grid h-11 min-w-9 place-items-center rounded-md border text-[11px] font-medium sm:min-w-11 sm:text-xs ${
                  state.speed === sp
                    ? "border-accent bg-accent text-accent-fg"
                    : "border-border bg-surface/90 text-muted"
                }`}
              >
                {sp === 0 ? <Pause className="size-4" /> : `${sp}×`}
              </button>
            ))}
            <button
              type="button"
              onClick={toggleMute}
              className="hidden h-11 w-11 place-items-center rounded-md border border-border bg-surface/90 sm:grid"
              aria-label={COPY.mute}
            >
              {muted ? <VolumeX className="size-4" /> : <Volume2 className="size-4" />}
            </button>
            {isPending ? (
              <div className="hidden h-11 w-11 animate-pulse rounded-md bg-surface-2 sm:block" />
            ) : (
              <>
                <SignedIn>
                  <div className="hidden sm:block">
                    <UserButton />
                  </div>
                </SignedIn>
                <SignedOut>
                  <a
                    href="/login"
                    className="hidden h-11 items-center rounded-md border border-border bg-surface/90 px-3 text-sm sm:inline-flex"
                  >
                    {COPY.signIn}
                  </a>
                </SignedOut>
              </>
            )}
            <details className="relative">
              <summary className="grid h-11 w-11 list-none place-items-center rounded-md border border-border bg-surface/90 marker:content-none">
                <Settings className="size-4" />
              </summary>
              <div className="absolute right-0 mt-2 w-48 rounded-lg border border-border bg-surface p-2 shadow-lg">
                <div className="px-3 py-2 text-xs text-muted sm:hidden">
                  {clockLabel(state.gameMinutes)} · {COPY.pax} {formatPax(state.lifetimePax)} · {COPY.rep}{" "}
                  {Math.round(state.reputation)}
                </div>
                <button
                  type="button"
                  className="flex h-11 w-full items-center rounded-md px-3 text-sm hover:bg-surface-2 sm:hidden"
                  onClick={toggleMute}
                >
                  {muted ? COPY.mute : "Звук вкл."}
                </button>
                <button
                  type="button"
                  className="flex h-11 w-full items-center rounded-md px-3 text-sm hover:bg-surface-2"
                  onClick={reset}
                >
                  {COPY.restart}
                </button>
              </div>
            </details>
          </div>
        </div>
      </div>

      <nav className="pointer-events-none absolute inset-x-0 bottom-0 z-20 p-3 sm:p-4">
        <div className="pointer-events-auto mx-auto flex max-w-lg justify-stretch gap-1 rounded-xl border border-border bg-surface/95 p-1 backdrop-blur-sm">
          {tabs.map((t) => {
            const Icon = t.icon;
            const on = panel === t.id;
            return (
              <button
                key={t.id}
                type="button"
                onClick={() => setPanel(on ? "none" : t.id)}
                className={`flex h-12 flex-1 flex-col items-center justify-center gap-0.5 rounded-lg text-[11px] ${
                  on ? "bg-surface-2 text-accent" : "text-muted"
                }`}
              >
                <Icon className="size-4" />
                {t.label}
              </button>
            );
          })}
        </div>
      </nav>

      {state.bankrupt && (
        <div className="absolute inset-0 z-40 grid place-items-center bg-bg/80 p-6">
          <div className="w-full max-w-sm rounded-xl border border-border bg-surface p-6 text-center">
            <Gauge className="mx-auto mb-3 size-8 text-loss" />
            <h2 className="font-display text-3xl">{COPY.bankrupt}</h2>
            <p className="mt-2 text-sm text-muted">Кредиторы закрыли компанию. Сеть можно собрать заново.</p>
            <button
              type="button"
              onClick={reset}
              className="mt-5 inline-flex h-12 w-full items-center justify-center rounded-md bg-accent text-accent-fg"
            >
              {COPY.restart}
            </button>
          </div>
        </div>
      )}
    </>
  );
}

function Stat({ label, value, good }: { label: string; value: string; good?: boolean }) {
  return (
    <div className="rounded-lg border border-border bg-surface/90 px-2.5 py-1.5 backdrop-blur-sm sm:px-3 sm:py-2">
      <div className="text-[10px] uppercase tracking-wider text-muted">{label}</div>
      <div className={`font-mono text-sm tabular-nums ${good === false ? "text-loss" : "text-fg"}`}>{value}</div>
    </div>
  );
}
