"use client";
import { useMemo, useState } from "react";
import { ELO, GAMES, UPDATED, type NcaamGame } from "../../lib/ncaam";

type Meta = { name: string; logo: string | null; color: string };
const TEAM: Record<string, Meta> = Object.fromEntries(
  ELO.teams.map((t) => [t.abbr, { name: t.name, logo: t.logo, color: t.color }]),
);
const meta = (abbr: string): Meta => TEAM[abbr] ?? { name: abbr, logo: null, color: "#7A7A7A" };

const ET = "America/New_York";
const tip = (iso: string) => new Date(iso).toLocaleTimeString("en-US", { hour: "numeric", minute: "2-digit", timeZone: ET });
// ESPN timestamps are UTC; a late-ET night game rolls into the next UTC day, so
// bucket every game by its Eastern calendar date (YYYY-MM-DD) for a true slate.
const etDay = (iso: string) => new Date(iso).toLocaleDateString("en-CA", { timeZone: ET });
const dayHeading = (d: string) => new Date(`${d}T12:00:00Z`).toLocaleDateString("en-US", { weekday: "long", month: "short", day: "numeric", timeZone: "UTC" });
const dayLabel = (d: string) => new Date(`${d}T12:00:00Z`).toLocaleDateString("en-US", { weekday: "short", month: "short", day: "numeric", timeZone: "UTC" });

function TeamRow({ abbr, logo, pct, score, isHome, played, isTop }:
  { abbr: string; logo: string | null; pct: number; score: number | null; isHome: boolean; played: boolean; isTop: boolean }) {
  const m = meta(abbr);
  return (
    <div className="flex items-center gap-2.5 py-1.5">
      {logo || m.logo
        ? <img src={logo || m.logo || ""} alt={abbr} width={34} height={34} className="object-contain shrink-0" style={{ width: 34, height: 34 }} loading="lazy" />
        : <span className="shrink-0 inline-block" style={{ width: 34, height: 34 }} />}
      <div className="min-w-0 flex-1">
        <div className="font-semibold text-sm truncate">
          <span className="hidden sm:inline">{m.name}</span>
          <span className="sm:hidden">{abbr}</span>
          {isHome && <span className="ml-1.5 text-2xs text-s-muted font-normal">(home)</span>}
        </div>
      </div>
      <div className="text-right shrink-0 w-16">
        {played ? (
          <span className="text-xl font-black tabular-nums" style={{ color: isTop ? "var(--heat-green)" : "var(--color-muted)" }}>{score}</span>
        ) : (
          <span className="text-lg font-black tabular-nums" style={{ color: isTop ? "var(--heat-green)" : "var(--color-text)" }}>{pct}%</span>
        )}
      </div>
    </div>
  );
}

function GameCard({ g }: { g: NcaamGame }) {
  const played = g.completed && g.hs != null && g.as != null;
  const homeTop = played ? (g.hs as number) >= (g.as as number) : g.homeWinP >= 0.5;
  const homePct = Math.round(g.homeWinP * 100);
  const awayPct = 100 - homePct;
  return (
    <div className="stat-card !p-3">
      <div className="flex items-center justify-between text-2xs text-s-muted mb-1">
        <span>{played ? "Final" : tip(g.date)}{g.neutral ? " · neutral site" : ""}</span>
        <span>{played ? "" : "Win probability"}</span>
      </div>
      <TeamRow abbr={g.away} logo={g.awayLogo} pct={awayPct} score={g.as} isHome={false} played={played} isTop={!homeTop} />
      {!played && (() => {
        const favColor = meta(homeTop ? g.home : g.away).color;
        return (
          <div className="h-1 rounded-full overflow-hidden my-0.5 flex" style={{ background: "var(--color-border)" }}>
            <div style={{ width: `${awayPct}%`, background: homeTop ? "var(--color-border)" : favColor }} />
            <div style={{ width: `${homePct}%`, background: homeTop ? favColor : "var(--color-border)" }} />
          </div>
        );
      })()}
      <TeamRow abbr={g.home} logo={g.homeLogo} pct={homePct} score={g.hs} isHome={true} played={played} isTop={homeTop} />
    </div>
  );
}

export default function NcaamGames() {
  const [q, setQ] = useState("");
  const query = q.trim().toLowerCase();
  const searching = query.length > 0;

  // every Eastern day that has games, sorted; default to the latest with a result
  const dates = useMemo(() => [...new Set(GAMES.map((g) => etDay(g.date)))].sort(), []);
  const defaultIdx = useMemo(() => {
    for (let i = dates.length - 1; i >= 0; i--) {
      if (GAMES.some((g) => g.completed && etDay(g.date) === dates[i])) return i;
    }
    return Math.max(0, dates.length - 1);
  }, [dates]);
  const [idx, setIdx] = useState(defaultIdx);
  const day = dates[idx];
  const step = (d: number) => { const ni = idx + d; if (ni >= 0 && ni < dates.length) setIdx(ni); };

  const hit = (g: NcaamGame) => {
    if (!query) return true;
    const h = meta(g.home), a = meta(g.away);
    return `${h.name} ${g.home} ${a.name} ${g.away}`.toLowerCase().includes(query);
  };
  const byClose = (a: NcaamGame, b: NcaamGame) => Math.abs(a.homeWinP - 0.5) - Math.abs(b.homeWinP - 0.5);

  const groups = useMemo(() => {
    if (searching) {
      const rows = GAMES.filter(hit).sort((a, b) => a.date.localeCompare(b.date) || byClose(a, b));
      const map = new Map<string, NcaamGame[]>();
      for (const g of rows) { const d = etDay(g.date); if (!map.has(d)) map.set(d, []); map.get(d)!.push(g); }
      return [...map.entries()].map(([d, games]) => ({ key: d, heading: `${dayHeading(d)} · ${games.length} game${games.length === 1 ? "" : "s"}`, games }));
    }
    const games = GAMES.filter((g) => etDay(g.date) === day).sort(byClose);
    return games.length ? [{ key: day, heading: `${dayHeading(day)} · ${games.length} game${games.length === 1 ? "" : "s"}`, games }] : [];
  }, [day, query, searching]);

  const total = groups.reduce((n, g) => n + g.games.length, 0);

  return (
    <>
      <div className="flex flex-wrap items-center gap-2 mb-4">
        <div className="segment items-center" style={{ opacity: searching ? 0.4 : 1 }}>
          <button onClick={() => step(-1)} disabled={searching || idx <= 0} style={{ opacity: idx <= 0 ? 0.35 : 1 }}>‹ Prev</button>
          <span className="px-3 font-bold text-sm tabular-nums whitespace-nowrap">{searching ? "All dates" : dayLabel(day)}</span>
          <button onClick={() => step(1)} disabled={searching || idx >= dates.length - 1} style={{ opacity: idx >= dates.length - 1 ? 0.35 : 1 }}>Next ›</button>
        </div>
        <input className="ctl w-40" placeholder="Search team…" value={q} onChange={(e) => setQ(e.target.value)} />
        {searching && <button className="pill on" onClick={() => setQ("")}>Clear</button>}
        <span className="text-2xs text-s-muted ml-auto hidden sm:block">
          {searching ? `${total} game${total === 1 ? "" : "s"} match` : "Step through the slate day by day."}
        </span>
      </div>

      {groups.map(({ key, heading, games }) => (
        <div key={key} className="mb-5">
          <div className="section-heading">{heading}</div>
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {games.map((g, i) => <GameCard key={`${g.away}-${g.home}-${i}`} g={g} />)}
          </div>
        </div>
      ))}
      {groups.length === 0 && <p className="text-s-muted text-sm">{searching ? "No games match that team." : "No games on this date."}</p>}

      <p className="text-2xs text-s-muted mt-2">
        Recent results and the week ahead, through {UPDATED}. Win probability from each team&apos;s Elo
        (home court +100 Elo unless a neutral site).
      </p>
    </>
  );
}
