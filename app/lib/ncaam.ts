// NCAAM (men's college basketball) data, built by scripts/build_ncaam.py from
// ESPN. Loaded directly from the committed JSON, like the football lib/data.ts.
import eloJson from "../../data/ncaam/elo.json";
import gamesJson from "../../data/ncaam/games.json";

export type Rec = { w: number; l: number };
export type Odds = { make?: number; r32?: number; s16?: number; e8?: number; f4?: number; champ?: number };
export type OddsKey = keyof Odds;
export type NcaamTeam = {
  abbr: string; name: string; logo: string | null; color: string;
  conf: string; conf_short: string; elo: number; sos: number;
  record: Rec; conf_record: Rec; win_pct: number; ap_rank: number | null;
  odds: Odds;
};
export type TrendPoint = { date: string; rating: number };
export type NcaamElo = { season: string; updated: string; teams: NcaamTeam[]; trend: Record<string, TrendPoint[]> };

export type NcaamGame = {
  date: string; completed: boolean; neutral: boolean;
  home: string; away: string; homeLogo: string | null; awayLogo: string | null;
  hs: number | null; as: number | null; homeWinP: number;
};
export type GameLogRow = {
  date: string; opp: string; oppLogo: string | null; loc: "H" | "A" | "N";
  completed: boolean; pf: number | null; pa: number | null; won: boolean | null; winP: number;
};
export type TeamStats = {
  fgPct?: number; fg?: string; tpPct?: number; tpm?: number; tpa?: number; ftPct?: number; ft?: string;
  apg?: number; rpg?: number; orpg?: number; spg?: number; bpg?: number; topg?: number; poss?: number; ppp?: number;
};
// one half-court shot grid: cell key "x,y" (1-ft bins, basket ≈ 25,0) → [made, attempted]
export type ShotCell = [number, number];
export type ShotProfile = { grid: Record<string, ShotCell>; made: number; att: number };

// 538-style season profile: each metric + its percentile, plus opponent-tier splits
export type MetricUnit = "int" | "num1" | "pm1" | "pct";
export type PctMetric = { key: string; label: string; group: string; unit: MetricUnit; v: number; p: number };
export type TierSplit = {
  tier: string; label: string; lo: number; hi: number | null;
  g: number; w: number; l: number; margin: number; ppg: number; oppg: number;
};
export type TeamProfile = { sos: number; splits: TierSplit[]; pct: PctMetric[] };

export const ELO = eloJson as unknown as NcaamElo;
export const GAMES = (gamesJson as unknown as { season: string; games: NcaamGame[] }).games;
export const SEASON_LABEL = ELO.season;
export const UPDATED = ELO.updated;
export const TEAM_BY_ABBR: Record<string, NcaamTeam> = Object.fromEntries(ELO.teams.map((t) => [t.abbr, t]));

// global Elo rank (1 = best), stable regardless of table sort/filter
export const ELO_RANK: Record<string, number> = Object.fromEntries(
  ELO.teams.map((t, i) => [t.abbr, i + 1]),
);

// strength-of-schedule rank (1 = toughest schedule)
export const SOS_RANK: Record<string, number> = Object.fromEntries(
  [...ELO.teams].sort((a, b) => b.sos - a.sos).map((t, i) => [t.abbr, i + 1]),
);
