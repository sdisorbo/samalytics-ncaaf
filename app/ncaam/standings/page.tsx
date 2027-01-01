import NcaamStandings from "../../components/ncaam/NcaamStandings";
import { SEASON_LABEL } from "../../lib/ncaam";

export const metadata = { title: "Standings | Samalytics NCAAM Engine" };

export default function Page() {
  return (
    <>
      <div className="mb-5">
        <h1 className="text-2xl font-black tracking-tight">Standings</h1>
        <p className="text-sm text-s-muted mt-1 max-w-2xl leading-relaxed">
          Records and Elo ratings for every Division-I men&apos;s basketball team, {SEASON_LABEL}. Teams open
          from a preseason rating carried over from the last three seasons, then move on margin-adjusted
          results with a home-court bump (non-D-I opponents count as a fixed 1300). Toggle between all teams
          and by conference, filter to a league, and sort by Elo, win percentage, or AP rank.
        </p>
      </div>
      <NcaamStandings />
    </>
  );
}
