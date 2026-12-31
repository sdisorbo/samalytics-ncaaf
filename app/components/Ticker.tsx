"use client";
import { usePathname } from "next/navigation";
import { GAMES, team, defaultSeason, defaultWeek, fmtTime, type Game } from "../lib/games";
import { GAMES as BB_GAMES, type NcaamGame } from "../lib/ncaam";
import { sportFromPath } from "../lib/sport";

function FbItem({ g }: { g: Game }) {
  const a = team(g.away), h = team(g.home);
  const played = g.hs != null && g.as != null;
  const awayWin = played && (g.as as number) > (g.hs as number);
  return (
    <span className="ticker-item">
      {a.logo ? <img src={a.logo} alt="" loading="lazy" /> : null}
      <span style={awayWin ? { fontWeight: 800 } : undefined}>{a.abbr}</span>
      {played ? <span className="tabular-nums" style={awayWin ? { fontWeight: 800 } : undefined}>{g.as}</span> : <span className="tk-sep">@</span>}
      {h.logo ? <img src={h.logo} alt="" loading="lazy" /> : null}
      <span style={played && !awayWin ? { fontWeight: 800 } : undefined}>{h.abbr}</span>
      {played ? <span className="tabular-nums" style={played && !awayWin ? { fontWeight: 800 } : undefined}>{g.hs}</span> : null}
      <span className="tk-when">{played ? "Final" : `${g.day} ${fmtTime(g.time).replace(" ET", "")}`}</span>
    </span>
  );
}

function BbItem({ g }: { g: NcaamGame }) {
  const played = g.completed && g.hs != null && g.as != null;
  const awayWin = played && (g.as as number) > (g.hs as number);
  const when = played ? "Final" : new Date(g.date).toLocaleString("en-US", { weekday: "short", hour: "numeric", minute: "2-digit", timeZone: "America/New_York" });
  return (
    <span className="ticker-item">
      {g.awayLogo ? <img src={g.awayLogo} alt="" loading="lazy" /> : null}
      <span style={awayWin ? { fontWeight: 800 } : undefined}>{g.away}</span>
      {played ? <span className="tabular-nums" style={awayWin ? { fontWeight: 800 } : undefined}>{g.as}</span> : <span className="tk-sep">@</span>}
      {g.homeLogo ? <img src={g.homeLogo} alt="" loading="lazy" /> : null}
      <span style={played && !awayWin ? { fontWeight: 800 } : undefined}>{g.home}</span>
      {played ? <span className="tabular-nums" style={played && !awayWin ? { fontWeight: 800 } : undefined}>{g.hs}</span> : null}
      <span className="tk-when">{when}</span>
    </span>
  );
}

function marquee(items: React.ReactNode[], label: string) {
  if (!items.length) return null;
  const dur = Math.max(45, Math.round(items.length * 3.2));
  return (
    <div className="ticker-wrap" aria-label={label}>
      <div className="ticker-track" style={{ animationDuration: `${dur}s` }}>
        {items}
        {items.map((it, i) => <span key={`b${i}`}>{it}</span>)}
      </div>
    </div>
  );
}

export default function Ticker() {
  const sport = sportFromPath(usePathname());

  if (sport === "ncaam") {
    const etDay = (iso: string) => new Date(iso).toLocaleDateString("en-CA", { timeZone: "America/New_York" });
    const done = BB_GAMES.filter((g) => g.completed && g.hs != null);
    if (!done.length) return null;
    const lastDay = done.reduce((m, g) => { const d = etDay(g.date); return d > m ? d : m; }, "");
    const games = done.filter((g) => etDay(g.date) === lastDay)
      .sort((a, b) => Math.abs(a.homeWinP - 0.5) - Math.abs(b.homeWinP - 0.5)); // closest games lead
    return marquee(games.map((g, i) => <BbItem key={`${g.away}-${g.home}-${i}`} g={g} />), "Latest scoreboard");
  }

  const season = defaultSeason();
  const week = defaultWeek(season);
  const games = (GAMES[season] ?? []).filter((g) => g.wk === week).sort((a, b) => (b.ae + b.he) - (a.ae + a.he));
  return marquee(games.map((g, i) => <FbItem key={`${g.away}-${g.home}-${i}`} g={g} />), `Week ${week} scoreboard`);
}
