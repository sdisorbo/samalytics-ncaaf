// NCAAM (men's college basketball) data, built by scripts/build_ncaam.py from
// ESPN. Loaded directly from the committed JSON, like the football lib/data.ts.
import eloJson from "../../data/ncaam/elo.json";
import gamesJson from "../../data/ncaam/games.json";
import rankingsJson from "../../data/ncaam/rankings.json";

export type Rec = { w: number; l: number };
export type NcaamTeam = {
  abbr: string; name: string; logo: string | null; color: string;
  conf: string; conf_short: string; elo: number;
  record: Rec; conf_record: Rec; win_pct: number; ap_rank: number | null;
};
export type TrendPoint = { date: string; rating: number };
export type NcaamElo = { season: string; updated: string; teams: NcaamTeam[]; trend: Record<string, TrendPoint[]> };

export type NcaamGame = {
  date: string; completed: boolean; neutral: boolean;
  home: string; away: string; homeLogo: string | null; awayLogo: string | null;
  hs: number | null; as: number | null; homeWinP: number;
};
export type NcaamRank = {
  rank: number; abbr: string; name: string; logo: string | null;
  record: string | null; points: number | null; trend: string | null; previous: number | null;
};

export const ELO = eloJson as unknown as NcaamElo;
export const GAMES = (gamesJson as unknown as { season: string; games: NcaamGame[] }).games;
export const RANKINGS = rankingsJson as unknown as { season: string; poll: string; ranks: NcaamRank[] };
export const SEASON_LABEL = ELO.season;
export const UPDATED = ELO.updated;
