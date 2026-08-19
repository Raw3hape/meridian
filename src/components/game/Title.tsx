import { Button } from "@/components/ui/button";
import { COPY } from "@/game/copy";
import { STARTER_HUBS, AIRPORT_BY_ID } from "@/game/sim/catalog";
import { hasLocalSave } from "@/game/sim/persist";
import { useGame } from "@/game/store";
import { SignedIn, SignedOut, UserButton } from "@/lib/auth/gates";
import { useCurrentUserState } from "@/lib/auth/use-current-user";
import { useEffect, useState } from "react";
import { ArrowLeft } from "lucide-react";

export function TitleFlow() {
  const screen = useGame((s) => s.screen);
  if (screen === "new") return <NewGame />;
  return <TitleHome />;
}

function TitleHome() {
  const setScreen = useGame((s) => s.setScreen);
  const continueGame = useGame((s) => s.continueGame);
  const { isPending } = useCurrentUserState();
  const [save, setSave] = useState(false);
  useEffect(() => setSave(hasLocalSave()), []);

  return (
    <div className="relative isolate flex min-h-dvh flex-col overflow-hidden bg-bg text-fg">
      <img
        src="/game/title.jpg?v=3"
        alt=""
        className="pointer-events-none absolute inset-0 h-full w-full object-cover opacity-80"
      />
      <div className="absolute inset-0 bg-gradient-to-t from-bg via-bg/55 to-bg/20" />
      <header className="relative z-10 flex items-center justify-end p-4">
        {isPending ? (
          <div className="h-8 w-24 animate-pulse rounded-md bg-surface-2" />
        ) : (
          <>
            <SignedIn>
              <UserButton />
            </SignedIn>
            <SignedOut>
              <a
                href="/login"
                className="inline-flex h-11 items-center rounded-md border border-border bg-surface/80 px-4 text-sm text-fg"
              >
                {COPY.signIn}
              </a>
            </SignedOut>
          </>
        )}
      </header>
      <main className="relative z-10 mt-auto flex w-full max-w-lg flex-col gap-6 p-6 pb-10 sm:p-10">
        <div>
          <p className="font-display text-sm tracking-[0.35em] text-accent uppercase">Airline manager</p>
          <h1 className="font-display text-6xl font-semibold tracking-tight text-fg sm:text-7xl">
            {COPY.appEn}
          </h1>
          <p className="mt-1 font-display text-2xl text-muted">{COPY.app}</p>
          <p className="mt-4 max-w-sm text-base leading-relaxed text-muted">{COPY.tagline}. Купите борт, откройте рейс, смотрите, как лайнеры чертят ночное небо.</p>
        </div>
        <div className="flex flex-col gap-2 sm:flex-row">
          {save && (
            <Button size="lg" onClick={continueGame} className="min-w-40">
              {COPY.continue}
            </Button>
          )}
          <Button
            size="lg"
            variant={save ? "outline" : "primary"}
            onClick={() => setScreen("new")}
            className="min-w-40"
          >
            {COPY.newGame}
          </Button>
        </div>
      </main>
    </div>
  );
}

function NewGame() {
  const startNew = useGame((s) => s.startNew);
  const setScreen = useGame((s) => s.setScreen);
  const [name, setName] = useState("Меридиан");
  const [icao, setIcao] = useState("MRD");
  const [hub, setHub] = useState("WAW");

  return (
    <div className="relative isolate flex min-h-dvh flex-col overflow-hidden bg-bg text-fg">
      <img
        src="/game/title.jpg?v=3"
        alt=""
        className="pointer-events-none absolute inset-0 h-full w-full object-cover opacity-35"
      />
      <div className="absolute inset-0 bg-gradient-to-t from-bg via-bg/85 to-bg/60" />
      <header className="relative z-10 flex items-center gap-3 p-4">
        <button
          type="button"
          className="grid h-11 w-11 place-items-center rounded-md border border-border bg-surface"
          onClick={() => setScreen("title")}
          aria-label="Назад"
        >
          <ArrowLeft className="size-5" />
        </button>
        <h1 className="font-display text-2xl">{COPY.newGame}</h1>
      </header>
      <form
        className="relative z-10 mx-auto flex w-full max-w-2xl flex-1 flex-col gap-6 p-4 pb-10"
        onSubmit={(e) => {
          e.preventDefault();
          startNew(name, icao, hub);
        }}
      >
        <label className="grid gap-2 text-sm text-muted">
          {COPY.airlineName}
          <input
            value={name}
            maxLength={28}
            onChange={(e) => setName(e.target.value)}
            className="h-12 rounded-md border border-border bg-surface px-3 text-base text-fg outline-none focus:border-accent"
          />
        </label>
        <label className="grid gap-2 text-sm text-muted">
          {COPY.icao}
          <input
            value={icao}
            maxLength={3}
            onChange={(e) => setIcao(e.target.value.toUpperCase())}
            className="h-12 w-32 rounded-md border border-border bg-surface px-3 font-mono text-base tracking-[0.3em] text-fg outline-none focus:border-accent"
          />
        </label>
        <fieldset>
          <legend className="mb-3 text-sm text-muted">{COPY.pickHub}</legend>
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
            {STARTER_HUBS.map((id) => {
              const a = AIRPORT_BY_ID[id];
              if (!a) return null;
              const on = hub === id;
              return (
                <button
                  key={id}
                  type="button"
                  onClick={() => setHub(id)}
                  className={`rounded-lg border p-3 text-left transition-colors ${
                    on ? "border-accent bg-surface-2" : "border-border bg-surface"
                  }`}
                >
                  <div className="font-mono text-xs text-accent">{id}</div>
                  <div className="font-display text-lg">{a.city}</div>
                  <div className="text-xs text-muted">{a.cityEn}</div>
                </button>
              );
            })}
          </div>
        </fieldset>
        <Button type="submit" size="lg" className="mt-auto">
          {COPY.play}
        </Button>
      </form>
    </div>
  );
}
