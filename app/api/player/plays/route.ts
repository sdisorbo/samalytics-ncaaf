import { NextResponse } from "next/server";
import { cfbd } from "../../../lib/cfbdServer";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type Play = { playText?: string; playType?: string; yardsGained?: number | null; ppa?: number | null; down?: number; scoring?: boolean };

// Reduce a name to { initial, last } so we can match the target whether the
// play text spells it out ("Jeremiah Smith", pre-2026 format) or abbreviates it
// ("#4 J.Smith", the 2026+ format).
function nameKey(raw: string): { i: string; last: string } | null {
  const cleaned = raw.replace(/^#\d+\s*/, "").trim();
  if (!cleaned) return null;
  let first: string, last: string;
  const abbr = cleaned.match(/^([A-Za-z])\.\s*(.+)$/); // "J.Smith"
  if (abbr) { first = abbr[1]; last = abbr[2]; }
  else { const p = cleaned.split(/\s+/); first = p[0]; last = p.length > 1 ? p.slice(1).join(" ") : p[0]; }
  const clean = (s: string) => s.toLowerCase().replace(/[.'’]/g, "").replace(/\b(jr|sr|ii|iii|iv|v)\b/g, "").replace(/[-\s]+/g, " ").trim();
  const l = clean(last);
  if (!first || !l) return null;
  return { i: first[0].toLowerCase(), last: l };
}

function nameMatch(captured: string | null, target: { i: string; last: string }): boolean {
  if (!captured) return false;
  const a = nameKey(captured);
  if (!a) return false;
  return a.i === target.i && (a.last === target.last || a.last.endsWith(target.last) || target.last.endsWith(a.last));
}

// Pull the passer / receiver / rusher out of a play, tolerant of both formats
// (optional "#NN " jersey prefix, optional formation words, directional words).
const NAME = String.raw`([A-Z][A-Za-z.'’\-]*(?:\s+[A-Za-z.'’\-]+)*?)`;
const passer = (t: string) => t.match(new RegExp(`(?:#\\d+\\s+)?${NAME}\\s+pass complete\\b`, "i"))?.[1] ?? null;
const receiver = (t: string) => t.match(new RegExp(`\\bto\\s+(?:#\\d+\\s+)?${NAME}\\s+(?:caught|for)\\b`, "i"))?.[1] ?? null;
const rusher = (t: string) => t.match(new RegExp(`(?:#\\d+\\s+)?${NAME}\\s+(?:run|rush)\\b`, "i"))?.[1] ?? null;

// /plays requires a week, so fetch the regular-season weeks for one team-year.
export async function GET(req: Request) {
  const sp = new URL(req.url).searchParams;
  const name = sp.get("n") || "";
  const year = sp.get("year") || "";
  const team = sp.get("team") || "";
  const pos = sp.get("pos") || "";
  const isQB = pos === "QB";
  if (!name || !year || !team) return NextResponse.json({ error: "missing n/year/team" }, { status: 400 });
  const target = nameKey(name);
  if (!target) return NextResponse.json({ plays: [] });

  const weeks = Array.from({ length: 15 }, (_, i) => i + 1);
  const byWeek = await Promise.all(weeks.map((w) =>
    cfbd<Play[]>("/plays", { year, week: w, team, seasonType: "regular", classification: "fbs" }).catch(() => [] as Play[])));

  const out: { type: "rec" | "rush" | "pass"; yards: number; ppa: number; down: number; td: boolean }[] = [];
  for (const plays of byWeek) {
    for (const p of plays) {
      const t = p.playText || "";
      const pt = p.playType || "";
      const yards = typeof p.yardsGained === "number" ? p.yardsGained : 0;
      const ppa = typeof p.ppa === "number" ? p.ppa : 0;
      const down = p.down || 0;
      const td = /touchdown/i.test(pt) || /\bTOUCHDOWN\b/.test(t);

      if (pt === "Pass Reception" || pt === "Passing Touchdown") {
        if (isQB) { if (nameMatch(passer(t), target)) out.push({ type: "pass", yards, ppa, down, td }); }
        else { if (nameMatch(receiver(t), target)) out.push({ type: "rec", yards, ppa, down, td }); }
      } else if (pt === "Rush" || pt === "Rushing Touchdown") {
        if (nameMatch(rusher(t), target)) out.push({ type: "rush", yards, ppa, down, td });
      }
    }
  }
  return NextResponse.json({ plays: out });
}
