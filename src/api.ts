import { callable } from "@decky/api";

export type AchType = "progression" | "win_condition" | "missable";

export type Err = { ok: false; error: string; status?: number };
export type Result<T> = ({ ok: true } & T) | Err;

export interface Settings {
  username: string;
  hasKey: boolean;
}

export interface GameBrief {
  id: number;
  title: string;
  console: string;
  icon: string;
  achievements?: number;
  points?: number;
  lastPlayed?: string;
}

export interface Profile {
  user: string;
  pic: string;
  memberSince: string;
  motto: string;
  rank: number | string | null;
  totalRanked: number | string | null;
  points: number;
  softcorePoints: number;
  truePoints: number;
}

export interface Summary {
  profile: Profile;
  playing: boolean;
  game: GameBrief | null;
  lastGame: GameBrief | null;
  presence: string;
  presenceDate: string;
  recent: GameBrief[];
}

export interface Award {
  title: string;
  label: string;
  console: string;
  icon: string;
  date: string;
  gameId: number;
}

export interface Awards {
  counts: {
    total: number;
    mastery: number;
    completion: number;
    beatenHardcore: number;
    beatenSoftcore: number;
    event: number;
    site: number;
  };
  awards: Award[];
}

export interface Achievement {
  id: number;
  title: string;
  description: string;
  points: number;
  truePoints: number;
  badge: string;
  order: number;
  type: AchType | null;
  missable: boolean;
  unlocked: boolean;
  hardcore: boolean;
  dateEarned: string | null;
  numAwarded: number;
  rarity: number;
}

export interface GameData {
  id: number;
  title: string;
  console: string;
  icon: string;
  parentId: number | null;
  players: number;
  typed: boolean;
  totalCount: number;
  unlockedCount: number;
  pointsTotal: number;
  pointsEarned: number;
  achievements: Achievement[];
}

export interface Leaderboard {
  id: number;
  title: string;
  description: string;
  format: string;
  lowerIsBetter: boolean;
  topUser: string;
  topScore: string;
}

export interface LeaderboardEntry {
  rank: number;
  user: string;
  score: string;
  date: string;
}

export interface Comment {
  user: string;
  date: string;
  text: string;
}

export type CommentKind = "game" | "achievement";

export const getSettings = callable<[], Settings>("get_settings");
export const login = callable<[username: string, apiKey: string], Result<{ username: string }>>("login");
export const logout = callable<[], { ok: boolean }>("logout");
export const clearCache = callable<[], { ok: boolean }>("clear_cache");
export const getSummary = callable<[force: boolean], Result<Summary>>("get_summary");
export const getAwards = callable<[], Result<Awards>>("get_awards");
export const getGame = callable<[gameId: number], Result<GameData>>("get_game");
export const getLeaderboards = callable<[gameId: number], Result<{ leaderboards: Leaderboard[] }>>("get_leaderboards");
export const getLeaderboardEntries = callable<
  [leaderboardId: number, count: number, offset: number],
  Result<{ total: number; entries: LeaderboardEntry[] }>
>("get_leaderboard_entries");
export const getComments = callable<
  [kind: CommentKind, targetId: number, count: number, offset: number],
  Result<{ total: number; comments: Comment[] }>
>("get_comments");
export const getSubsets = callable<
  [gameId: number],
  Result<{ parent: GameBrief | null; subsets: GameBrief[] }>
>("get_subsets");

export interface GameSystem {
  id: number;
  name: string;
}

export const getConsoles = callable<[], Result<{ consoles: GameSystem[] }>>("get_consoles");
export const searchGames = callable<
  [consoleId: number, query: string, limit: number],
  Result<{ total: number; games: GameBrief[] }>
>("search_games");
