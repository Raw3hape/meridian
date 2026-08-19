import { create } from "zustand";
import { TICK_HZ } from "./sim/catalog";
import { loadLocal, saveLocal, clearLocal, emptyState, hasLocalSave, normalizeSave } from "./sim/persist";
import {
  assignPlane,
  buyHub,
  buyPlane,
  dismissEvent,
  newGame as makeNewGame,
  openRoute,
  tick,
} from "./sim/simulation";
import type { GameSpeed, GameState, LandingFx } from "./sim/types";
import { sfxChime, sfxClick, sfxWhoosh } from "./audio";

export type Screen = "title" | "new" | "play";
export type Panel = "none" | "fleet" | "routes" | "hangar" | "hubs";

type Store = {
  screen: Screen;
  panel: Panel;
  selectedIata: string | null;
  selectedPlaneId: string | null;
  state: GameState;
  landings: LandingFx[];
  muted: boolean;
  shake: boolean;
  hydrated: boolean;
  focusFlightId: string | null;
  hydrate: () => void;
  applyCloud: (payload: unknown) => void;
  setScreen: (s: Screen) => void;
  setPanel: (p: Panel) => void;
  selectAirport: (iata: string | null) => void;
  selectPlane: (id: string | null) => void;
  startNew: (name: string, icao: string, hub: string) => void;
  continueGame: () => void;
  buyPlane: (typeId: string) => boolean;
  openRoute: (from: string, to: string) => boolean;
  assignPlane: (planeId: string, routeId: string | null) => boolean;
  buyHub: (iata: string) => boolean;
  setSpeed: (s: GameSpeed) => void;
  dismissEvent: (id: string) => void;
  step: (dtSec: number) => void;
  reset: () => void;
  toggleMute: () => void;
  pruneLandings: () => void;
  persistNow: () => void;
  hasSave: () => boolean;
};

let saveAcc = 0;
let tickAcc = 0;
const STEP = 1 / TICK_HZ;

export const useGame = create<Store>((set, get) => ({
  screen: "title",
  panel: "none",
  selectedIata: null,
  selectedPlaneId: null,
  state: emptyState(),
  landings: [],
  muted: false,
  shake: true,
  hydrated: false,
  focusFlightId: null,

  hydrate: () => {
    if (get().hydrated) return;
    const saved = loadLocal();
    set({
      hydrated: true,
      state: saved ?? emptyState(),
      screen: "title",
    });
  },

  applyCloud: (payload) => {
    const next = normalizeSave(payload);
    if (!next) return;
    const local = get().state;
    if (!local.airlineName || (next.lifetimePax ?? 0) >= (local.lifetimePax ?? 0)) {
      saveLocal(next);
      set({ state: next });
    }
  },

  setScreen: (screen) => set({ screen }),
  setPanel: (panel) => set({ panel }),
  selectAirport: (iata) =>
    set({
      selectedIata: iata,
      selectedPlaneId: null,
      panel: iata ? "none" : get().panel,
    }),
  selectPlane: (id) => set({ selectedPlaneId: id, selectedIata: null }),

  startNew: (name, icao, hub) => {
    const state = makeNewGame(name, icao, hub);
    saveLocal(state);
    tickAcc = 0;
    set({
      state,
      screen: "play",
      panel: "hangar",
      selectedIata: null,
      selectedPlaneId: null,
      landings: [],
      focusFlightId: null,
    });
  },

  continueGame: () => {
    const saved = loadLocal();
    if (saved) {
      tickAcc = 0;
      set({ state: saved, screen: "play", panel: "none" });
    }
  },

  buyPlane: (typeId) => {
    const prev = get().state;
    const state = buyPlane(prev, typeId);
    if (state === prev) return false;
    saveLocal(state);
    sfxClick();
    const newest = state.planes.at(-1);
    set({
      state,
      panel: "fleet",
      selectedPlaneId: newest?.id ?? null,
    });
    return true;
  },

  openRoute: (from, to) => {
    const prev = get().state;
    const state = openRoute(prev, from, to);
    if (state === prev) return false;
    saveLocal(state);
    sfxClick();
    const waiting = state.planes.some((p) => p.assignedRouteId && p.status !== "flight");
    set({
      state,
      panel: waiting || state.planes.length ? "fleet" : "routes",
      selectedIata: null,
    });
    return true;
  },

  assignPlane: (planeId, routeId) => {
    const prev = get().state;
    const state = assignPlane(prev, planeId, routeId);
    if (state === prev) return false;
    saveLocal(state);
    set({ state });
    return true;
  },

  buyHub: (iata) => {
    const prev = get().state;
    const state = buyHub(prev, iata);
    if (state === prev) return false;
    saveLocal(state);
    set({ state });
    return true;
  },

  setSpeed: (speed) => set({ state: { ...get().state, speed } }),

  dismissEvent: (id) => set({ state: dismissEvent(get().state, id) }),

  step: (dtSec) => {
    const { state, screen } = get();
    if (screen !== "play") return;
    tickAcc += Math.min(dtSec, 0.1);
    let s = state;
    const landings: LandingFx[] = [];
    const takeoffs: string[] = [];
    let steps = 0;
    while (tickAcc >= STEP && steps < 8) {
      tickAcc -= STEP;
      steps += 1;
      const result = tick(s, STEP);
      s = result.state;
      if (result.landings.length) landings.push(...result.landings);
      if (result.takeoffs.length) takeoffs.push(...result.takeoffs);
    }
    if (steps === 0) return;

    saveAcc += dtSec;
    if (saveAcc > 2.5) {
      saveAcc = 0;
      saveLocal(s);
    }
    if (landings.length) sfxChime();
    if (takeoffs.length) sfxWhoosh();
    const focusId = takeoffs.length
      ? (s.flights.find((f) => f.planeId === takeoffs[0])?.id ?? null)
      : get().focusFlightId;
    set((cur) => ({
      state: s,
      focusFlightId: focusId,
      landings: landings.length
        ? [...cur.landings.slice(-12), ...landings]
        : cur.landings,
    }));
  },

  reset: () => {
    clearLocal();
    tickAcc = 0;
    set({
      state: emptyState(),
      screen: "new",
      panel: "none",
      selectedIata: null,
      selectedPlaneId: null,
      landings: [],
      focusFlightId: null,
    });
  },

  toggleMute: () => set({ muted: !get().muted }),

  pruneLandings: () => {
    const now = performance.now();
    const list = get().landings;
    if (!list.length) return;
    const next = list.filter((l) => now - l.at < 2400);
    if (next.length !== list.length) set({ landings: next });
  },

  persistNow: () => {
    const s = get().state;
    if (s.airlineName) saveLocal(s);
  },

  hasSave: () => hasLocalSave(),
}));
