"use client";
import { ELO, RANKINGS } from "../../lib/ncaam";
import { eloTextColor } from "../../lib/teams";

const ELO_BY = new Map(ELO.teams.map((t) => [t.abbr, t]));

function Move({ r }: { r: { previous: number | null; rank: number } }) {
  if (!r.previous || r.previous === r.rank) return <span className="text-s-muted">—</span>;
  const up = r.previous > r.rank; // lower number = better
  const delta = Math.abs(r.previous - r.rank);
  return (
    <span className="tabular-nums font-semibold" style={{ color: up ? "var(--heat-green)" : "var(--color-muted)" }}>
      {up ? "▲" : "▼"}{delta}
    </span>
  );
}

export default function NcaamRankings() {
  const ranks = RANKINGS.ranks;
  return (
    <>
      <div className="flex flex-wrap items-center gap-2 mb-4">
        <span className="section-heading !mb-0">{RANKINGS.poll}</span>
        <span className="text-2xs text-s-muted ml-auto hidden sm:block">Elo shown alongside the human poll for comparison.</span>
      </div>
      <div className="stat-card !p-0">
        <div className="table-scroll">
          <table className="data-table">
            <thead>
              <tr>
                <th className="lft stk stk0">#</th>
                <th className="lft stk stk1">Team</th>
                <th>Record</th>
                <th>Move</th>
                <th>Elo</th>
                <th>Elo rk</th>
              </tr>
            </thead>
            <tbody>
              {ranks.map((r) => {
                const e = ELO_BY.get(r.abbr);
                const eloRank = e ? ELO.teams.indexOf(e) + 1 : null;
                return (
                  <tr key={r.rank}>
                    <td className="lft stk stk0 font-bold">{r.rank}</td>
                    <td className="lft stk stk1">
                      <span className="inline-flex items-center gap-2.5 font-semibold">
                        {r.logo ? <img src={r.logo} alt="" width={22} height={22} className="object-contain" loading="lazy" /> : <span style={{ width: 22 }} />}
                        <span className="hidden sm:inline">{e?.name ?? r.name}</span>
                        <span className="sm:hidden">{r.abbr}</span>
                      </span>
                    </td>
                    <td className="tabular">{r.record ?? "—"}</td>
                    <td><Move r={r} /></td>
                    <td className="font-bold" style={{ color: e ? eloTextColor(e.elo) : undefined }}>{e ? e.elo.toFixed(0) : "—"}</td>
                    <td className="text-s-muted tabular">{eloRank ? `#${eloRank}` : "—"}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>
      <p className="text-2xs text-s-muted mt-3 max-w-3xl leading-relaxed">
        The poll is the human vote; the Elo column is this site&apos;s rating from game results. A big gap between a
        team&apos;s poll rank and its Elo rank is where the voters and the model disagree.
      </p>
    </>
  );
}
