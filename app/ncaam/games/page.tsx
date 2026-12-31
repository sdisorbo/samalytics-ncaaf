import NcaamGames from "../../components/ncaam/NcaamGames";

export const metadata = { title: "Games | Samalytics NCAAM Engine" };

export default function Page() {
  return (
    <>
      <div className="mb-5">
        <h1 className="text-2xl font-black tracking-tight">Games</h1>
        <p className="text-sm text-s-muted mt-1 max-w-2xl leading-relaxed">
          Recent results and the week ahead, with an Elo win probability for every matchup. Step through the
          slate a day at a time with the arrows, or search for a team across every date.
        </p>
      </div>
      <NcaamGames />
    </>
  );
}
