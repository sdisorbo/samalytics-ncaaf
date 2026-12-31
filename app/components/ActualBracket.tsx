"use client";
import { PLAYOFFS, type PlayoffSlot } from "../lib/playoffs";

const ROUND_TITLE: Record<string, string> = { R1: "First Round", QF: "Quarterfinals", SF: "Semifinals", F: "National Championship" };
const ROUND_ORDER = ["R1", "QF", "SF", "F"];

function Slot({ s, state }: { s: PlayoffSlot; state: "win" | "loss" | "upcoming" }) {
  const dim = state === "loss";
  return (
    <div className="brk-slot" data-win={state === "win"} style={dim ? { opacity: 0.55 } : undefined}>
      <span className="brk-seed">{s.seed ?? ""}</span>
      {s.logo ? <img src={s.logo} alt={s.abbr} className="brk-logo"
        style={dim ? { filter: "grayscale(55%)" } : undefined} loading="lazy" /> : null}
      <span className="brk-abbr">{s.abbr}</span>
      {s.winP != null && <span className="brk-pct" title="Model's projected win chance">{Math.round(s.winP * 100)}%</span>}
      {s.score != null && <span className="brk-score" style={state === "win" ? { color: "var(--color-accent)" } : undefined}>{s.score}</span>}
    </div>
  );
}

export default function ActualBracket({ season }: { season: string }) {
  const data = PLAYOFFS[season];
  if (!data) return null;
  const columns = ROUND_ORDER.filter((r) => data.rounds[r]?.length);

  return (
    <>
      <div className="caps mb-2" style={{ fontSize: "0.6rem" }}>% = model&apos;s projected win chance per matchup · scores are the actual result</div>
      <div className="brk-scroll">
      <div className="brk-row">
        {columns.map((r) => (
          <div key={r} className="brk-col">
            <div className="brk-col-title">{ROUND_TITLE[r]}</div>
            {data.rounds[r].map((g, i) => {
              const live = g.winner != null;
              return (
                <div key={i} className="brk-game">
                  <Slot s={g.top} state={!live ? "upcoming" : g.winner === "top" ? "win" : "loss"} />
                  <Slot s={g.bottom} state={!live ? "upcoming" : g.winner === "bottom" ? "win" : "loss"} />
                </div>
              );
            })}
          </div>
        ))}
        <div className="brk-col" style={{ justifyContent: "center", minWidth: 150 }}>
          <div className="brk-col-title">Champion</div>
          <div className="brk-champ">
            <img src="/cfp_logo.png" alt="College Football Playoff" width={40} height={40} className="object-contain mx-auto mb-1.5" />
            {data.champion?.logo ? (
              <img src={data.champion.logo} alt={data.champion.abbr} width={44} height={44} className="object-contain mx-auto mb-1" />
            ) : null}
            <div className="font-black text-sm leading-tight">{data.champion?.team ?? "TBD"}</div>
            <div className="text-2xs text-s-muted mt-1">{data.champion ? "National Champion" : "To be decided"}</div>
          </div>
        </div>
      </div>
      </div>
    </>
  );
}
