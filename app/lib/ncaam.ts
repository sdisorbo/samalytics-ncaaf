// NCAAM (men's college basketball) data, built by scripts/build_ncaam.py from
// ESPN. Loaded directly from the committed JSON, like the football lib/data.ts.
import eloJson from "../../data/ncaam/elo.json";
import gamesJson from "../../data/ncaam/games.json";
import gamelogsJson from "../../data/ncaam/gamelogs.json";
import statsJson from "../../data/ncaam/stats.json";
import shotsJson from "../../data/ncaam/shots.json";

export type Rec = { w: number; l: number };
export type Odds = { make?: number; r32?: number; s16?: number; e8?: number; f4?: number; champ?: number };
export type OddsKey = keyof Odds;
export type NcaamTeam = {
  abbr: string; name: string; logo: string | null; color: string;
  conf: string; conf_short: string; elo: number;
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
export type ShotZone = [number, number]; // [made, attempted]
export type ShotProfile = { zones: Record<string, ShotZone>; made: number; att: number };

export const ELO = eloJson as unknown as NcaamElo;
export const GAMES = (gamesJson as unknown as { season: string; games: NcaamGame[] }).games;
export const GAMELOGS = gamelogsJson as unknown as Record<string, GameLogRow[]>;
export const STATS = statsJson as unknown as Record<string, TeamStats>;
export const SHOTS = shotsJson as unknown as Record<string, ShotProfile>;
export const SEASON_LABEL = ELO.season;
export const UPDATED = ELO.updated;
export const TEAM_BY_ABBR: Record<string, NcaamTeam> = Object.fromEntries(ELO.teams.map((t) => [t.abbr, t]));

// global Elo rank (1 = best), stable regardless of table sort/filter
export const ELO_RANK: Record<string, number> = Object.fromEntries(
  ELO.teams.map((t, i) => [t.abbr, i + 1]),
);
