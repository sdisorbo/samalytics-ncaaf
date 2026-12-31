import type { Metadata } from "next";
import { notFound } from "next/navigation";
import NcaamTeamView, { type TeamPageData } from "../../../components/ncaam/NcaamTeamView";
import { ELO, ELO_RANK, UPDATED, TEAM_BY_ABBR,
  type GameLogRow, type TeamStats, type ShotProfile, type TeamProfile } from "../../../lib/ncaam";
// heavy, server-only JSON — imported here (not in the shared lib) so it never
// reaches a client bundle; each page ships only its own team's slice via props.
import gamelogsJson from "../../../../data/ncaam/gamelogs.json";
import statsJson from "../../../../data/ncaam/stats.json";
import shotsJson from "../../../../data/ncaam/shots.json";
import profilesJson from "../../../../data/ncaam/profiles.json";

const GAMELOGS = gamelogsJson as unknown as Record<string, GameLogRow[]>;
const STATS = statsJson as unknown as Record<string, TeamStats>;
const SHOTS = shotsJson as unknown as Record<string, ShotProfile>;
const PROFILES = profilesJson as unknown as Record<string, TeamProfile>;

export function generateStaticParams() {
  return ELO.teams.map((t) => ({ abbr: t.abbr }));
}
export const dynamicParams = false;

export function generateMetadata({ params }: { params: { abbr: string } }): Metadata {
  const t = TEAM_BY_ABBR[decodeURIComponent(params.abbr)];
  return { title: t ? `${t.name} | Samalytics NCAAM` : "Team | Samalytics NCAAM" };
}

export default function Page({ params }: { params: { abbr: string } }) {
  const abbr = decodeURIComponent(params.abbr);
  const team = TEAM_BY_ABBR[abbr];
  if (!team) notFound();

  const data: TeamPageData = {
    team,
    eloRank: ELO_RANK[abbr],
    trend: ELO.trend[abbr] ?? [],
    gamelog: GAMELOGS[abbr] ?? [],
    stats: STATS[abbr] ?? {},
    shots: SHOTS[abbr],
    profile: PROFILES[abbr],
    updated: UPDATED,
  };
  return (
    <>
      <div className="mb-4">
        <a href="/ncaam" className="text-2xs text-s-muted hover:underline">← Standings</a>
      </div>
      <NcaamTeamView data={data} />
    </>
  );
}
