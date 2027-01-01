import { NextResponse } from "next/server";
import { cfbd, CURRENT_YEAR, FIRST_EPA_YEAR } from "../../lib/cfbdServer";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type PpaRow = { id: string | number; name: string; position?: string; team?: string; conference?: string;
  averagePPA?: Record<string, number>; totalPPA?: Record<string, number> };
type StatRow = { playerId: string | number; player: string; category: string; statType: string; stat: string | number };
type Stint = { team: string; startYear: number; endYear: number };
type SearchRow = { id: string | number; name: string; team?: string; position?: string;
  activeStartYear?: number; activeEndYear?: number; teamStints?: Stint[] };

const num = (v: string | number | undefined) => (v == null ? 0 : typeof v === "number" ? v : parseFloat(v) || 0);
const clampYear = (y: number) => Math.max(FIRST_EPA_YEAR, Math.min(CURRENT_YEAR, y));

function pick(rows: StatRow[], id: string, category: string): Record<string, number> {
  const out: Record<string, number> = {};
  for (const r of rows) if (String(r.playerId) === id && r.category === category) out[r.statType] = num(r.stat);
  return out;
}

// Resolve every (year, team) the player was active, clamped to the EPA era. Uses
// teamStints from /player/search (covers transfers exactly) with sensible fallbacks.
function seasonTeams(row: SearchRow | undefined, teamHint: string): { year: number; team: string }[] {
  const out: { year: number; team: string }[] = [];
  const add = (year: number, team: string) => {
    const y = clampYear(year);
    if (y >= FIRST_EPA_YEAR && y <= CURRENT_YEAR && team && !out.some((o) => o.year === y && o.team === team)) out.push({ year: y, team });
  };
  const stints = row?.teamStints?.filter((s) => s.team && s.startYear) ?? [];
  if (stints.length) {
    for (const s of stints) for (let y = clampYear(s.startYear); y <= clampYear(s.endYear || s.startYear); y++) add(y, s.team);
  } else if (row?.activeStartYear) {
    const team = row.team || teamHint;
    for (let y = clampYear(row.activeStartYear); y <= clampYear(row.activeEndYear || row.activeStartYear); y++) add(y, team);
  } else if (teamHint) {
    // last resort: no search metadata — scan the player's stated team over recent EPA years
    for (let y = CURRENT_YEAR; y >= Math.max(FIRST_EPA_YEAR, CURRENT_YEAR - 6); y--) add(y, teamHint);
  }
  return out.sort((a, b) => b.year - a.year);
}

// Run async tasks with a small concurrency cap so we never fan out a burst the
// CFBD free tier will 429. (The old code fired ~15 multi-MB unfiltered PPA calls
// at once; almost all came back 429 and the player's seasons silently vanished.)
async function pooled<T, R>(items: T[], limit: number, fn: (x: T) => Promise<R>): Promise<R[]> {
  const out: R[] = new Array(items.length);
  let i = 0;
  await Promise.all(Array.from({ length: Math.min(limit, items.length) }, async () => {
    while (i < items.length) { const idx = i++; out[idx] = await fn(items[idx]); }
  }));
  return out;
}

export async function GET(req: Request) {
  const sp = new URL(req.url).searchParams;
  const id = sp.get("id") || "";
  const name = sp.get("n") || "";
  const teamHint = sp.get("t") || "";
  const posHint = sp.get("p") || "";
  if (!id) return NextResponse.json({ error: "missing id" }, { status: 400 });

  // Find the player's team/year history. Team-filtered stat calls below are tiny
  // (~10KB) and fast, versus the full-league PPA dumps the route used to pull.
  const searchRows = name ? await cfbd<SearchRow[]>("/player/search", { searchTerm: name }).catch(() => [] as SearchRow[]) : [];
  const meta = searchRows.find((r) => String(r.id) === id);
  const slate = seasonTeams(meta, teamHint);

  if (!slate.length) {
    return NextResponse.json({ id, name, position: posHint, teams: [], seasons: [],
      note: "No EPA-era seasons found for this player (CFBD player PPA starts 2013)." });
  }

  // For each (year, team): team-filtered PPA + box stats. Both are small payloads.
  const perSeason = await pooled(slate, 4, async ({ year, team }) => {
    const [ppaRows, statRows] = await Promise.all([
      cfbd<PpaRow[]>("/ppa/players/season", { year, team }).catch(() => [] as PpaRow[]),
      cfbd<StatRow[]>("/stats/player/season", { year, team }).catch(() => [] as StatRow[]),
    ]);
    const ppa = ppaRows.find((r) => String(r.id) === id);
    return { year, team, ppa, statRows };
  });

  const seasons = perSeason
    .filter((x) => x.ppa)
    .map((x) => {
      const ppa = x.ppa!;
      const rec = pick(x.statRows, id, "receiving");
      const rush = pick(x.statRows, id, "rushing");
      const pass = pick(x.statRows, id, "passing");
      const ap = ppa.averagePPA || {}, tp = ppa.totalPPA || {};
      return {
        year: x.year, team: ppa.team || x.team, conference: ppa.conference, position: ppa.position,
        epa: { total: round(tp.all), perPlay: round(ap.all, 3), pass: round(tp.pass), rush: round(tp.rush) },
        rec: rec.REC ? { rec: rec.REC, yds: rec.YDS || 0, td: rec.TD || 0, ypr: rec.YPR || 0, long: rec.LONG || 0 } : null,
        rush: rush.CAR ? { car: rush.CAR, yds: rush.YDS || 0, td: rush.TD || 0, ypc: rush.YPC || 0, long: rush.LONG || 0 } : null,
        pass: pass.ATT || pass.YDS ? { att: pass.ATT || 0, cmp: pass.COMPLETIONS || pass.COMP || 0, yds: pass.YDS || 0, td: pass.TD || 0, int: pass.INT || 0, pct: pass.PCT || 0 } : null,
      };
    });

  if (!seasons.length) {
    return NextResponse.json({ id, name: name || meta?.name || "", position: meta?.position || posHint, teams: [], seasons: [],
      note: "No EPA-era seasons found for this player (CFBD player PPA starts 2013)." });
  }

  const teams = Array.from(new Set(seasons.map((s) => s.team).filter(Boolean)));
  const position = seasons[0].position || meta?.position || posHint;

  // team logo/color for the player's teams (for the field-map export)
  let teamMeta: Record<string, { logo: string | null; color: string }> = {};
  try {
    const fbs = await cfbd<{ school: string; color?: string; logos?: string[] }[]>("/teams/fbs");
    const want = new Set(teams);
    for (const t of fbs) {
      if (want.has(t.school)) {
        teamMeta[t.school] = {
          logo: (t.logos && t.logos[0]) || null,
          color: t.color ? (t.color.startsWith("#") ? t.color : `#${t.color}`) : "#7A7A7A",
        };
      }
    }
  } catch { /* logos optional */ }

  const headshot = `https://a.espncdn.com/i/headshots/college-football/players/full/${id}.png`;
  return NextResponse.json({ id, name: name || meta?.name || seasons[0].team, position, teams, seasons, teamMeta, headshot });
}

function round(v: number | undefined, d = 1) { if (v == null) return 0; const m = 10 ** d; return Math.round(v * m) / m; }
