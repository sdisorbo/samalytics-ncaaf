"use client";
import { type TeamProfile, type PctMetric, type MetricUnit } from "../../lib/ncaam";

const GROUPS = ["Overall", "Offense", "Defense"] as const;

function fmt(v: number, u: MetricUnit): string {
  if (u === "int") return Math.round(v).toString();
  if (u === "pct") return `${v.toFixed(1)}%`;
  if (u === "pm1") return `${v > 0 ? "+" : ""}${v.toFixed(1)}`;
  return v.toFixed(1);
}

function ord(p: number): string {
  const n = Math.round(p);
  const s = ["th", "st", "nd", "rd"], v = n % 100;
  return n + (s[(v - 20) % 10] || s[v] || s[0]);
}

// cold→hot percentile fill, same purple→green family as the shot heatmap
function pctColor(p: number): string {
  const t = Math.max(0, Math.min(1, p / 100));
  const cool = [110, 75, 166], mid = [28, 107, 69], hot = [59, 165, 100];
  const l = (a: number, b: number, x: number) => Math.round(a + (b - a) * x);
  const [r, g, b] = t < 0.32
    ? [0, 1, 2].map((k) => l(cool[k], mid[k], t / 0.32))
    : [0, 1, 2].map((k) => l(mid[k], hot[k], (t - 0.32) / 0.68));
  return `rgb(${r},${g},${b})`;
}

function PctRow({ m }: { m: PctMetric }) {
  return (
    <div className="grid items-center gap-2 py-1" style={{ gridTemplateColumns: "104px 54px 1fr 40px" }}>
      <span className="text-xs text-s-muted truncate">{m.label}</span>
      <span className="text-sm font-bold tabular text-right">{fmt(m.v, m.unit)}</span>
      <div className="h-2.5 rounded-full overflow-hidden" style={{ background: "var(--color-border)" }}>
        <div className="h-full rounded-full" style={{ width: `${Math.max(2, m.p)}%`, background: pctColor(m.p) }} />
      </div>
      <span className="text-2xs tabular text-right" style={{ color: pctColor(m.p) }}>{ord(m.p)}</span>
    </div>
  );
}

export default function NcaamProfile({ profile }: { profile?: TeamProfile }) {
  if (!profile) return null;
  const byGroup = (g: string) => profile.pct.filter((m) => m.group === g);

  return (
    <div className="grid lg:grid-cols-2 gap-4 mb-4">
      {/* percentile panel */}
      <div className="stat-card">
        <div className="section-heading flex items-baseline justify-between">
          <span>Season profile</span>
          <span className="text-2xs text-s-muted font-normal normal-case tracking-normal">percentile vs 365 D-I teams</span>
        </div>
        {GROUPS.map((g) => {
          const rows = byGroup(g);
          if (!rows.length) return null;
          return (
            <div key={g} className="mt-2 first:mt-1">
              <div className="caps text-2xs text-s-muted mb-0.5" style={{ letterSpacing: "0.08em" }}>{g}</div>
              {rows.map((m) => <PctRow key={m.key} m={m} />)}
            </div>
          );
        })}
      </div>

      {/* opponent-quality splits */}
      <div className="stat-card flex flex-col">
        <div className="section-heading">By opponent quality</div>
        <div className="table-scroll">
          <table className="data-table">
            <thead>
              <tr>
                <th className="lft">Tier</th>
                <th>G</th>
                <th>Record</th>
                <th>Margin</th>
                <th>PPG</th>
                <th>Opp</th>
              </tr>
            </thead>
            <tbody>
              {profile.splits.map((s) => {
                const range = s.hi == null ? `${s.lo}+ Elo` : `${s.lo}–${s.hi}`;
                return (
                  <tr key={s.tier}>
                    <td className="lft">
                      <span className="font-semibold">{s.label}</span>
                      <span className="text-2xs text-s-muted ml-1.5">{range}</span>
                    </td>
                    <td className="tabular">{s.g}</td>
                    <td className="tabular font-semibold">{s.w}-{s.l}</td>
                    <td className="tabular font-bold" style={{ color: s.margin > 0 ? "var(--heat-green)" : "var(--color-muted)" }}>
                      {s.margin > 0 ? "+" : ""}{s.margin.toFixed(1)}
                    </td>
                    <td className="tabular text-s-muted">{s.ppg.toFixed(1)}</td>
                    <td className="tabular text-s-muted">{s.oppg.toFixed(1)}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
        <p className="text-2xs text-s-muted mt-2">
          Opponents grouped by their end-of-season Elo: Elite 1700+, Strong 1600–1700, Average 1500–1600, Weak under 1500.
        </p>
      </div>
    </div>
  );
}
