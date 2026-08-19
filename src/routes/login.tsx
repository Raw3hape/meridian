import { useState } from "react";
import { createFileRoute, Link } from "@tanstack/react-router";
import { ArrowLeft, Plane } from "lucide-react";
import { GROK_PROVIDERS, authEnabled, signIn } from "@/lib/auth/client";
import { COPY } from "@/game/copy";

export const Route = createFileRoute("/login")({
  component: Login,
  head: () => ({
    meta: [{ title: `Вход — ${COPY.app}` }],
  }),
});

function Login() {
  const [busyId, setBusyId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  async function handleSignIn(providerId: string) {
    if (busyId) return;
    setError(null);
    setBusyId(providerId);
    try {
      await signIn(providerId, { callbackURL: "/" });
    } catch (err) {
      setError(toErrorCopy(err));
      setBusyId(null);
    }
  }

  return (
    <main className="font-sans relative isolate flex min-h-dvh flex-col items-center justify-center overflow-hidden bg-bg px-4 py-8 text-fg">
      <img
        src="/game/title.jpg?v=3"
        alt=""
        className="pointer-events-none absolute inset-0 h-full w-full object-cover opacity-50"
      />
      <div className="absolute inset-0 bg-gradient-to-t from-bg via-bg/80 to-bg/50" />
      <section className="relative z-10 w-full max-w-sm rounded-xl border border-border bg-surface/95 p-6 backdrop-blur-sm">
        <div className="flex flex-col items-center text-center">
          <span className="grid size-11 place-items-center rounded-md bg-surface-2 text-accent">
            <Plane className="size-5" strokeWidth={1.75} aria-hidden="true" />
          </span>

          <h1 className="font-display mt-5 text-5xl font-semibold leading-none tracking-widest text-fg">
            {COPY.appEn}
          </h1>
          <p className="font-sans mt-2 text-base tracking-wide text-muted">{COPY.app}</p>
          <p className="font-sans mt-3 text-sm leading-relaxed text-muted">{COPY.tagline}</p>
        </div>

        <div className="my-6 h-px bg-border" role="presentation" />

        <p className="font-display text-sm font-medium uppercase tracking-widest text-accent">
          {COPY.signIn}
        </p>
        <p className="font-sans mt-1 text-sm leading-relaxed text-muted">
          Сохраните прогресс и продолжайте с любого устройства. Вход не обязателен.
        </p>

        {authEnabled ? (
          <div className="mt-5 flex flex-col gap-3">
            {GROK_PROVIDERS.map((provider) => {
              const pending = busyId === provider.providerId;
              return (
                <button
                  key={provider.providerId}
                  type="button"
                  disabled={busyId !== null}
                  onClick={() => void handleSignIn(provider.providerId)}
                  aria-busy={pending}
                  className="font-sans flex min-h-11 w-full items-center justify-center gap-3 rounded-md border border-border bg-surface-2 px-4 text-sm font-medium text-fg transition-colors duration-150 hover:border-accent hover:bg-surface focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent disabled:cursor-wait disabled:opacity-60"
                >
                  <ProviderGlyph providerId={provider.providerId} />
                  <span>
                    {pending ? "Входим…" : `Продолжить с ${provider.label}`}
                  </span>
                </button>
              );
            })}
          </div>
        ) : (
          <p className="font-sans mt-5 text-sm leading-relaxed text-muted">
            Вход отключён. Можно играть как гость.
          </p>
        )}

        {error ? (
          <p className="font-sans mt-4 text-sm leading-relaxed text-fg" role="alert">
            {error}
          </p>
        ) : null}

        <Link
          to="/"
          className="font-sans mt-6 flex min-h-11 w-full items-center justify-center gap-2 rounded-md px-4 text-sm text-muted transition-colors duration-150 hover:bg-surface-2 hover:text-fg focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
        >
          <ArrowLeft className="size-4" strokeWidth={1.75} aria-hidden="true" />
          Играть как гость
        </Link>
      </section>
    </main>
  );
}

function ProviderGlyph({ providerId }: { providerId: string }) {
  if (providerId.includes("google")) {
    return (
      <svg viewBox="0 0 24 24" className="size-5 shrink-0" aria-hidden="true">
        <path
          fill="currentColor"
          d="M12.48 10.92v3.28h7.84c-.24 1.84-.853 3.187-1.787 4.133-1.147 1.147-2.933 2.4-6.053 2.4-4.827 0-8.6-3.893-8.6-8.72s3.773-8.72 8.6-8.72c2.6 0 4.507 1.027 5.907 2.347l2.307-2.307C18.747 1.44 16.133 0 12.48 0 5.867 0 .307 5.387.307 12s5.56 12 12.173 12c3.573 0 6.267-1.173 8.373-3.36 2.16-2.16 2.84-5.213 2.84-7.667 0-.76-.053-1.467-.173-2.053H12.48z"
        />
      </svg>
    );
  }

  return (
    <svg viewBox="0 0 24 24" className="size-5 shrink-0" aria-hidden="true">
      <path
        fill="currentColor"
        d="M18.244 2.25h3.308l-7.227 8.26 8.502 11.24H16.17l-4.714-6.231-5.401 6.231H2.74l7.73-8.835L1.254 2.25H8.08l4.253 5.622L18.244 2.25zm-1.161 17.52h1.833L7.084 4.126H5.117z"
      />
    </svg>
  );
}

function toErrorCopy(err: unknown): string {
  const message = err instanceof Error ? err.message.toLowerCase() : "";
  if (message.includes("pop-up") || message.includes("popup")) {
    return "Разрешите всплывающие окна, чтобы войти.";
  }
  if (message.includes("cancel")) {
    return "Вход отменён.";
  }
  return "Не удалось войти. Попробуйте ещё раз.";
}
