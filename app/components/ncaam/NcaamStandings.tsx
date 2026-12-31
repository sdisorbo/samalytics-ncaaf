"use client";
import { Fragment, useMemo, useState } from "react";
import Link from "next/link";
import { ELO, ELO_RANK, SOS_RANK, type NcaamTeam, type OddsKey } from "../../lib/ncaam";
import { eloTextColor, oddsHeat } from "../../lib/teams";

type Mode = "all" | "conf";
type SortKey = "elo" | "win_pct" | "ap" | "sos" | OddsKey;

const CONF_ORDER = ["Big Ten", "SEC", "Big 12", "ACC", "Big East", "WCC", "Mountain West", "American", "A10", "MVC"];
const confRank = (c: string) => { const i = CONF_ORDER.indexOf(c); return i < 0 ? 99 : i; };

const ODDS_COLS: { key: OddsKey; label: string }[] = [
  { key: "make", label: "Make" }, { key: "r32", label: "R32" }, { key: "s16", label: "S16" },
  { key: "e8", label: "E8" }, { key: "f4", label: "F4" }, { key: "champ", label: "Champ" },
];

function oddsCell(x: number | undefined) {
  if (x == null || x <= 0) return <span className="text-s-muted">-</span>;
  const p = x * 100;
  const label = x >= 0.9995 ? "100%" : p < 1 ? "<1%" : `${p.toFixed(0)}%`;
  const { bg, fg } = oddsHeat(x);
  return <span className="inline-block rounded px-1.5 py-0.5 font-semibold" style={{ background: bg, color: fg }}>{label}</span>;
}

export default function NcaamStandings() {
  const [mode, setMode] = useState<Mode>("all");
  const [sortKey, setSortKey] = useState<SortKey>("elo");
  const [q, setQ] = useState("");
  const [conf, setConf] = useState("all");
  const teams = ELO.teams;

  const confs = useMemo(() => {
    const set = new Map<string, string>(); // short -> full
    for (const t of teams) set.set(t.conf_short, t.conf);
    return [...set.keys()].sort((a, b) => confRank(a) - confRank(b) || a.localeCompare(b));
  }, [teams]);

  const sections = useMemo(() => {
    let rows = teams.slice();
    const query = q.trim().toLowerCase();
    if (query) rows = rows.filter((t) => t.name.toLowerCase().includes(query) || t.abbr.toLowerCase().includes(query));
    if (conf !== "all") rows = rows.filter((t) => t.conf_short === conf);

    if (mode === "conf") {
      const groups = new Map<string, NcaamTeam[]>();
      for (const t of rows) (groups.get(t.conf_short) ?? groups.set(t.conf_short, []).get(t.conf_short)!).push(t);
      const order = [...groups.keys()].sort((a, b) => confRank(a) - confRank(b) || a.localeCompare(b));
      const confPct = (t: NcaamTeam) => { const g = t.conf_record.w + t.conf_record.l; return g ? t.conf_record.w / g : -1; };
      return order.map((c) => ({
        title: c,
        rows: groups.get(c)!.sort((a, b) => confPct(b) - confPct(a) || b.elo - a.elo),
      }));
    }

    const get = (t: NcaamTeam): number =>
      sortKey === "ap" ? (t.ap_rank ? 100 - t.ap_rank : -1)
        : sortKey === "elo" || sortKey === "win_pct" || sortKey === "sos" ? (t[sortKey] as number)
          : (t.odds[sortKey] ?? -1);
    rows.sort((a, b) => get(b) - get(a) || b.elo - a.elo);
    return [{ title: null as string | null, rows }];
  }, [teams, mode, sortKey, q, conf]);

  const sortable = mode === "all";
  const th = (k: SortKey, label: string) => (
    <th key={k} onClick={sortable ? () => setSortKey(k) : undefined} style={{ cursor: sortable ? "pointer" : "default" }}>
      {label}{sortable && sortKey === k ? " ↓" : ""}
    </th>
  );
  const colSpan = 9 + ODDS_COLS.length;

  return (
    <>
      <div className="flex flex-wrap items-center gap-2 mb-4">
        <div className="segment">
          <button className={mode === "all" ? "on" : ""} onClick={() => setMode("all")}>All</button>
          <button className={mode === "conf" ? "on" : ""} onClick={() => setMode("conf")}>Conference</button>
        </div>
        <select className="ctl" value={conf} onChange={(e) => setConf(e.target.value)} aria-label="Filter by conference">
          <option value="all">All conferences</option>
          {confs.map((c) => <option key={c} value={c}>{c}</option>)}
        </select>
        <input className="ctl w-36" placeholder="Search team…" value={q} onChange={(e) => setQ(e.target.value)} />
        <span className="text-2xs text-s-muted ml-auto hidden md:block">
          SoS = average opponent Elo. Odds are a Monte-Carlo of selection + the bracket. Click a team for its page.
        </span>
      </div>

      <div className="stat-card !p-0">
        <div className="table-scroll">
          <table className="data-table">
            <thead>
              <tr>
                <th className="lft stk stk0">#</th>
                <th className="lft stk stk1">Team</th>
                <th className="lft">Conf</th>
                <th>Record</th>
                {th("win_pct", "PCT")}
                {th("elo", "Elo")}
                <th>Elo rk</th>
                {th("sos", "SoS")}
                {th("ap", "AP")}
                {ODDS_COLS.map((c) => th(c.key, c.label))}
              </tr>
            </thead>
            <tbody>
              {sections.map((sec, si) => (
                <Fragment key={sec.title ?? `s${si}`}>
                  {sec.title && <tr className="grp-row"><td className="lft" colSpan={colSpan}>{sec.title}</td></tr>}
                  {sec.rows.map((t, ri) => (
                    <tr key={t.abbr}>
                      <td className="lft text-s-muted stk stk0 font-semibold">{ri + 1}</td>
                      <td className="lft stk stk1">
                        <Link href={`/ncaam/team/${encodeURIComponent(t.abbr)}`} className="inline-flex items-center gap-2.5 font-semibold hover:underline">
                          {t.logo ? <img src={t.logo} alt="" width={22} height={22} className="object-contain" loading="lazy" /> : <span style={{ width: 22 }} />}
                          <span className="hidden sm:inline">{t.name}</span>
                          <span className="sm:hidden">{t.abbr}</span>
                        </Link>
                      </td>
                      <td className="lft text-s-muted text-2xs tabular">{mode === "conf" ? `${t.conf_record.w}-${t.conf_record.l}` : t.conf_short}</td>
                      <td className="tabular">{t.record.w}-{t.record.l}</td>
                      <td>{t.win_pct.toFixed(3).replace(/^0/, "")}</td>
                      <td className="font-bold" style={{ color: eloTextColor(t.elo) }}>{t.elo.toFixed(0)}</td>
                      <td className="text-s-muted tabular">#{ELO_RANK[t.abbr]}</td>
                      <td className="tabular whitespace-nowrap">
                        <span className="font-semibold" style={{ color: eloTextColor(t.sos) }}>{t.sos.toFixed(0)}</span>
                        <span className="text-s-muted text-2xs ml-1">#{SOS_RANK[t.abbr]}</span>
                      </td>
                      <td className="text-s-muted tabular">{t.ap_rank ? `#${t.ap_rank}` : "-"}</td>
                      {ODDS_COLS.map((c) => <td key={c.key}>{oddsCell(t.odds[c.key])}</td>)}
                    </tr>
                  ))}
                </Fragment>
              ))}
            </tbody>
          </table>
        </div>
      </div>
      <p className="text-2xs text-s-muted mt-3 max-w-3xl leading-relaxed">
        Tournament odds are a Monte-Carlo of the 68-team field: each run picks a weighted conference-tournament
        champion for all 32 auto-bids, fills the 36 at-large spots with the best remaining teams, seeds the 68,
        and plays the bracket out by Elo. It&apos;s early, so these are broad projections that will sharpen as the
        season goes. <b>Make</b> = reach the field; the rest are the odds of reaching each round.
      </p>
    </>
  );
}
