import NcaamEloChart from "../../components/ncaam/NcaamEloChart";
import { SEASON_LABEL } from "../../lib/ncaam";

export const metadata = { title: "Elo Ratings | Samalytics NCAAM Engine" };

export default function Page() {
  return (
    <>
      <div className="mb-5">
        <h1 className="text-2xl font-black tracking-tight">Elo Ratings</h1>
        <p className="text-sm text-s-muted mt-1 max-w-2xl leading-relaxed">
          Every D-I team&apos;s Elo across the {SEASON_LABEL} season. All teams open at 1500; ratings move on
          margin-of-victory-adjusted results with a home-court bump. The shaded band is the min-max range of
          the top contenders; pick teams below to trace their path against it.
        </p>
      </div>
      <NcaamEloChart />
    </>
  );
}
