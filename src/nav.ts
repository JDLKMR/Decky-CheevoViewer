import { useEffect, useState } from "react";
import { Achievement, GameBrief, Leaderboard } from "./api";

export type Tab = "game" | "browse" | "profile";
export type Section = "achievements" | "leaderboards" | "comments" | "subsets";
export type Filter = "all" | "missable" | "progression" | "win_condition" | "uncategorized";
export type SortKey = "listed" | "missable_first" | "points_desc" | "points_asc" | "rarity" | "title" | "recent";
export type Detail = { type: "achievement"; ach: Achievement } | { type: "leaderboard"; lb: Leaderboard } | null;

export interface NavState {
  tab: Tab;
  /** A game picked from Recent Games, search, or Subsets. Null means the currently playing game. */
  override: GameBrief | null;
  viewGameId: number | null;
  section: Section;
  detail: Detail;
  filter: Filter;
  sort: SortKey;
  showUnlocked: boolean;
  /** True while "Unlocked" is on only because the Recently Unlocked sort turned it on. */
  autoUnlocked: boolean;
  searchConsole: number | null;
}

const DEFAULTS: NavState = {
  tab: "game",
  override: null,
  viewGameId: null,
  section: "achievements",
  detail: null,
  filter: "all",
  sort: "listed",
  showUnlocked: false,
  autoUnlocked: false,
  searchConsole: null,
};

// Navigation lives outside React so it survives the panel re-rendering or remounting.
let state: NavState = { ...DEFAULTS };
const listeners = new Set<() => void>();

function emit() {
  listeners.forEach((l) => l());
}

export function setNav(patch: Partial<NavState>) {
  state = { ...state, ...patch };
  emit();
}

export function resetNav() {
  state = { ...DEFAULTS };
  emit();
}

export function pickGame(g: GameBrief | null) {
  setNav({ override: g, viewGameId: g ? g.id : null, section: "achievements", detail: null });
}

/** Recently Unlocked needs unlocked achievements shown; leaving it undoes only what it turned on. */
export function pickSort(sort: SortKey) {
  if (sort === "recent") {
    setNav(state.showUnlocked ? { sort } : { sort, showUnlocked: true, autoUnlocked: true });
  } else {
    setNav(state.autoUnlocked ? { sort, showUnlocked: false, autoUnlocked: false } : { sort });
  }
}

export function canGoBack(s: NavState): boolean {
  return !!s.detail || (s.tab === "game" && !!s.override);
}

/** Steps back one level. Returns false when there's nothing to go back to. */
export function goBack(): boolean {
  if (state.detail) {
    setNav({ detail: null });
    return true;
  }
  if (state.tab === "game" && state.override) {
    pickGame(null);
    return true;
  }
  return false;
}

export function useNav(): NavState {
  const [, setTick] = useState(0);
  useEffect(() => {
    const l = () => setTick((t) => t + 1);
    listeners.add(l);
    return () => {
      listeners.delete(l);
    };
  }, []);
  return state;
}
