"use client";
import Link from "next/link";
import NcaamShotChart from "./NcaamShotChart";
import NcaamProfile from "./NcaamProfile";
import { eloTextColor, oddsHeat } from "../../lib/teams";
import { type NcaamTeam, type GameLogRow, type TeamStats, type ShotProfile, type TrendPoint, type TeamProfile } from "../../lib/ncaam";

export type TeamPageData = {
  team: NcaamTeam; eloRank: number; trend: TrendPoint[];
  gamelog: GameLogRow[]; stats: TeamStats; shots?: ShotProfile; profile?: TeamProfile; updated: string;
};

const ET = "America/New_York";
const fmtDate = (iso: string) => new Date(iso).toLocaleDateString("en-US", { month: "short", day: "numeric", timeZone: ET });
const pct = (x?: number) => (x == null ? "—" : `${x.toFixed(1)}%`);
const n1 = (x?: number) => (x == null ? "—" : x.toFixed(1));

function Tile({ label, value, sub }: { label: string; value: string; sub?: string }) {
  return (
    <div className="stat-card !p-3 text-center">
      <div className="text-2xs text-s-muted caps">{label}</div>
      <div className="text-xl font-black tabular-nums mt-0.5">{value}</div>
      {sub && <div className="text-2xs text-s-muted">{sub}</div>}
    </div>
  );
}

function OddsPill({ label, x }: { label: string; x?: number }) {
  const v = x ?? 0;
  const { bg, fg } = oddsHeat(v);
  const txt = v <= 0 ? "—" : v >= 0.9995 ? "100%" : v * 100 < 1 ? "<1%" : `${(v * 100).toFixed(0)}%`;
  return (
    <div className="flex flex-col items-center gap-1">
      <span className="text-2xs text-s-muted caps">{label}</span>
      <span className="inline-block rounded px-2 py-1 text-sm font-bold" style={{ background: bg, color: fg }}>{txt}</span>
    </div>
  );
}

function EloTrend({ trend, color }: { trend: TrendPoint[]; color: string }) {
  if (trend.length < 2) return <p className="text-s-muted text-sm py-6 text-center">Not enough games yet.</p>;
  const W = 560, Hh = 210, L = 44, Rp = 14, T = 16, B = 30;
  const pw = W - L - Rp, ph = Hh - T - B;
  const rs = trend.map((p) => p.rating);
  let lo = Math.min(...rs), hi = Math.max(...rs);
  const padR = Math.max(28, (hi - lo) * 0.18);
  lo -= padR; hi += padR;
  // pull the 1500 D-I-average line in only when it's near the team's band
  if (1500 < lo && 1500 > lo - (hi - lo) * 0.35) lo = 1500 - padR * 0.4;
  if (1500 > hi && 1500 < hi + (hi - lo) * 0.35) hi = 1500 + padR * 0.4;
  const span = hi - lo || 1;
  const X = (i: number) => L + (i / (trend.length - 1)) * pw;
  const Y = (r: number) => T + (1 - (r - lo) / span) * ph;

  // ~4 rating gridlines on round numbers
  const step = span > 500 ? 150 : span > 250 ? 100 : 50;
  const ticks: number[] = [];
  for (let t = Math.ceil(lo / step) * step; t <= hi; t += step) ticks.push(t);

  const linePts = trend.map((p, i) => `${X(i).toFixed(1)},${Y(p.rating).toFixed(1)}`);
  const area = `M ${X(0).toFixed(1)},${(T + ph).toFixed(1)} L ${linePts.join(" L ")} L ${X(trend.length - 1).toFixed(1)},${(T + ph).toFixed(1)} Z`;
  const last = trend[trend.length - 1];
  const fmt = (iso: string) => new Date(iso).toLocaleDateString("en-US", { month: "short", day: "numeric", timeZone: ET });
  const uid = color.replace(/[^a-z0-9]/gi, "");

  return (
    <svg viewBox={`0 0 ${W} ${Hh}`} className="w-full" style={{ maxHeight: 240 }} role="img" aria-label="Elo rating over the season">
      <defs>
        <linearGradient id={`eg${uid}`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor={color} stopOpacity="0.34" />
          <stop offset="100%" stopColor={color} stopOpacity="0" />
        </linearGradient>
      </defs>
      {ticks.map((t) => (
        <g key={t}>
          <line x1={L} y1={Y(t)} x2={W - Rp} y2={Y(t)} stroke="var(--color-border)" strokeWidth="1" opacity="0.5" />
          <text x={L - 8} y={Y(t) + 3.5} textAnchor="end" fontSize="10" fill="var(--color-muted)">{t}</text>
        </g>
      ))}
      {/* 1500 baseline */}
      {1500 > lo && 1500 < hi && (
        <g>
          <line x1={L} y1={Y(1500)} x2={W - Rp} y2={Y(1500)} stroke="var(--color-muted)" strokeWidth="1.2" strokeDasharray="4 4" opacity="0.8" />
          <text x={W - Rp} y={Y(1500) - 5} textAnchor="end" fontSize="9.5" fill="var(--color-muted)">1500 · D-I avg</text>
        </g>
      )}
      <path d={area} fill={`url(#eg${uid})`} />
      <polyline points={linePts.join(" ")} fill="none" stroke={color} strokeWidth="2.6" strokeLinejoin="round" strokeLinecap="round" />
      <circle cx={X(trend.length - 1)} cy={Y(last.rating)} r="4" fill="#fff" stroke={color} strokeWidth="2.5" />
      {/* date axis: first + last */}
      <text x={L} y={Hh - 9} textAnchor="start" fontSize="10" fill="var(--color-muted)">{fmt(trend[0].date)}</text>
      <text x={W - Rp} y={Hh - 9} textAnchor="end" fontSize="10" fill="var(--color-muted)">{fmt(last.date)}</text>
    </svg>
  );
}

export default function NcaamTeamView({ data }: { data: TeamPageData }) {
  const { team, eloRank, trend, gamelog, stats, shots, profile, updated } = data;
  const done = gamelog.filter((g) => g.completed && g.pf != null && g.pa != null);
  const ppg = done.length ? done.reduce((s, g) => s + (g.pf as number), 0) / done.length : undefined;
  const oppg = done.length ? done.reduce((s, g) => s + (g.pa as number), 0) / done.length : undefined;
  const margin = ppg != null && oppg != null ? ppg - oppg : undefined;
  const o = team.odds;

  return (
    <>
      {/* header */}
      <div className="stat-card mb-4">
        <div className="flex items-center gap-4 flex-wrap">
          {team.logo && <img src={team.logo} alt="" width={56} height={56} className="object-contain" />}
          <div className="min-w-0">
            <h1 className="text-2xl font-black tracking-tight leading-none">{team.name}</h1>
            <div className="text-sm text-s-muted mt-1">
              {team.conf_short} · {team.record.w}-{team.record.l}
              {team.conf_record.w + team.conf_record.l > 0 && <> ({team.conf_record.w}-{team.conf_record.l} conf)</>}
              {team.ap_rank && <> · AP #{team.ap_rank}</>}
            </div>
          </div>
          <div className="ml-auto flex items-center gap-5">
            <div className="text-center">
              <div className="text-2xs text-s-muted caps">Elo</div>
              <div className="text-2xl font-black tabular-nums" style={{ color: eloTextColor(team.elo) }}>{team.elo.toFixed(0)}</div>
              <div className="text-2xs text-s-muted">#{eloRank} of 365</div>
            </div>
          </div>
        </div>
        <div className="flex flex-wrap gap-x-6 gap-y-3 mt-4 pt-4" style={{ borderTop: "1px solid var(--color-border)" }}>
          <OddsPill label="Make" x={o.make} />
          <OddsPill label="R32" x={o.r32} />
          <OddsPill label="Sweet 16" x={o.s16} />
          <OddsPill label="Elite 8" x={o.e8} />
          <OddsPill label="Final 4" x={o.f4} />
          <OddsPill label="Champ" x={o.champ} />
        </div>
      </div>

      {/* stat tiles */}
      <div className="grid grid-cols-3 sm:grid-cols-5 lg:grid-cols-10 gap-2 mb-4">
        <Tile label="PPG" value={n1(ppg)} />
        <Tile label="Opp PPG" value={n1(oppg)} />
        <Tile label="Margin" value={margin == null ? "—" : `${margin > 0 ? "+" : ""}${margin.toFixed(1)}`} />
        <Tile label="FG%" value={pct(stats.fgPct)} sub={stats.fg} />
        <Tile label="3P%" value={pct(stats.tpPct)} sub={stats.tpm != null ? `${stats.tpm.toFixed(1)}/g` : undefined} />
        <Tile label="FT%" value={pct(stats.ftPct)} sub={stats.ft} />
        <Tile label="APG" value={n1(stats.apg)} />
        <Tile label="RPG" value={n1(stats.rpg)} />
        <Tile label="TOV" value={n1(stats.topg)} />
        <Tile label="Poss/g" value={n1(stats.poss)} />
      </div>

      {/* shot chart + trend */}
      <div className="grid lg:grid-cols-2 gap-4 mb-4">
        <NcaamShotChart profile={shots} />
        <div className="stat-card flex flex-col">
          <div className="section-heading">Elo trend</div>
          <div className="flex-1 flex items-center">
            <EloTrend trend={trend} color={team.color} />
          </div>
          <p className="text-2xs text-s-muted mt-2">
            Rating across the season (carried in from a 3-year preseason). Now {team.elo.toFixed(0)}, #{eloRank} in D-I.
          </p>
        </div>
      </div>

      {/* 538-style season profile: percentiles + opponent-quality splits */}
      <NcaamProfile profile={profile} />

      {/* game log */}
      <div className="stat-card !p-0">
        <div className="table-scroll">
          <table className="data-table">
            <thead>
              <tr>
                <th className="lft">Date</th>
                <th className="lft">Opponent</th>
                <th>Site</th>
                <th>Result</th>
                <th>Score</th>
                <th>Win prob</th>
              </tr>
            </thead>
            <tbody>
              {gamelog.map((g, i) => {
                const siteTxt = g.loc === "N" ? "N" : g.loc === "H" ? "vs" : "@";
                return (
                  <tr key={`${g.date}-${i}`}>
                    <td className="lft text-s-muted tabular">{fmtDate(g.date)}</td>
                    <td className="lft">
                      <Link href={`/ncaam/team/${encodeURIComponent(g.opp)}`} className="inline-flex items-center gap-2 font-semibold hover:underline">
                        {g.oppLogo && <img src={g.oppLogo} alt="" width={18} height={18} className="object-contain" loading="lazy" />}
                        <span className="text-s-muted text-2xs">{siteTxt}</span>{g.opp}
                      </Link>
                    </td>
                    <td className="text-s-muted text-2xs">{g.loc}</td>
                    <td className="font-bold" style={{ color: g.won == null ? undefined : g.won ? "var(--heat-green)" : "var(--color-muted)" }}>
                      {g.won == null ? "—" : g.won ? "W" : "L"}
                    </td>
                    <td className="tabular">{g.completed && g.pf != null ? `${g.pf}-${g.pa}` : "—"}</td>
                    <td className="tabular text-s-muted">{(g.winP * 100).toFixed(0)}%</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>
      <p className="text-2xs text-s-muted mt-3">Data through {updated}. Win prob is the pre-game Elo estimate (home court +100 unless neutral).</p>
    </>
  );
}
