import { useEffect, useRef } from "react";
import { TitleFlow } from "./Title";
import { WorldMap } from "./WorldMap";
import { Hud } from "./Hud";
import { Panels } from "./Panels";
import { useGame } from "@/game/store";
import { loadCloudSave, saveCloudSave } from "@/lib/game-save";
import { useCurrentUserState } from "@/lib/auth/use-current-user";
import * as audio from "@/game/audio";

export function GameApp() {
  const screen = useGame((s) => s.screen);
  const hydrated = useGame((s) => s.hydrated);
  const hydrate = useGame((s) => s.hydrate);
  const persistNow = useGame((s) => s.persistNow);
  const applyCloud = useGame((s) => s.applyCloud);
  const muted = useGame((s) => s.muted);
  const { user, isPending } = useCurrentUserState();
  const cloudOnce = useRef(false);

  useEffect(() => {
    hydrate();
  }, [hydrate]);

  useEffect(() => {
    (window as unknown as { __MERIDIAN__: { get: typeof useGame.getState } }).__MERIDIAN__ = {
      get: useGame.getState,
    };
  }, []);

  useEffect(() => {
    const unlock = () => audio.unlockAudio();
    window.addEventListener("pointerdown", unlock, { once: true });
    window.addEventListener("keydown", unlock, { once: true });
    return () => {
      window.removeEventListener("pointerdown", unlock);
      window.removeEventListener("keydown", unlock);
    };
  }, []);

  useEffect(() => {
    audio.setMuted(muted);
  }, [muted]);

  useEffect(() => {
    if (screen === "play" && !muted) audio.startSoftPad();
    else audio.stopPad();
  }, [screen, muted]);

  useEffect(() => {
    const onHide = () => persistNow();
    document.addEventListener("visibilitychange", onHide);
    window.addEventListener("pagehide", onHide);
    return () => {
      document.removeEventListener("visibilitychange", onHide);
      window.removeEventListener("pagehide", onHide);
    };
  }, [persistNow]);

  useEffect(() => {
    if (isPending || !user || !hydrated || cloudOnce.current) return;
    cloudOnce.current = true;
    void loadCloudSave()
      .then((payload) => {
        if (!payload) return;
        applyCloud(payload);
      })
      .catch(() => undefined);
  }, [user, isPending, hydrated, applyCloud]);

  useEffect(() => {
    if (!user || screen !== "play") return;
    const id = window.setInterval(() => {
      const s = useGame.getState().state;
      if (!s.airlineName) return;
      persistNow();
      void saveCloudSave({ data: s }).catch(() => undefined);
    }, 20000);
    return () => window.clearInterval(id);
  }, [user, screen, persistNow]);

  if (!hydrated) {
    return <div className="grid min-h-dvh place-items-center bg-bg text-muted">Меридиан</div>;
  }

  if (screen !== "play") return <TitleFlow />;

  return (
    <div className="relative h-dvh w-full overflow-hidden bg-bg text-fg">
      <WorldMap />
      <Hud />
      <Panels />
    </div>
  );
}
