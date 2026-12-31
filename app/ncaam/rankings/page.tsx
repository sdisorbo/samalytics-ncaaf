import NcaamRankings from "../../components/ncaam/NcaamRankings";

export const metadata = { title: "Rankings | Samalytics NCAAM Engine" };

export default function Page() {
  return (
    <>
      <div className="mb-5">
        <h1 className="text-2xl font-black tracking-tight">Rankings</h1>
        <p className="text-sm text-s-muted mt-1 max-w-2xl leading-relaxed">
          The latest human Top 25, shown next to this site&apos;s Elo rating and Elo rank for each team — so
          you can see where the voters and the model agree and where they don&apos;t.
        </p>
      </div>
      <NcaamRankings />
    </>
  );
}
