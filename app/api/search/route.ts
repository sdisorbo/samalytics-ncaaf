import { NextResponse } from "next/server";
import { cfbd } from "../../lib/cfbdServer";
import searchIndex from "../../../data/search.json";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type TeamIdx = { school: string; abbr: string | null; mascot: string | null; conference: string | null; logo: string | null; color: string };
type CfbdPlayer = { id: string; team: string; name: string; position?: string };

const TEAMS = (searchIndex as { teams: TeamIdx[] }).teams;
const logoBySchool = new Map(TEAMS.map((t) => [t.school.toLowerCase(), t.logo]));

export async function GET(req: Request) {
  const q = (new URL(req.url).searchParams.get("q") || "").trim();
  if (q.length < 2) return NextResponse.json({ players: [], teams: [] });
  const ql = q.toLowerCase();

  // Teams: served from the committed index (scripts/build_search.py) — no live
  // API, so team search keeps working even when the CFBD free-tier quota is spent.
  const teams = TEAMS
    .filter((t) => t.school.toLowerCase().includes(ql) || t.abbr?.toLowerCase() === ql || t.mascot?.toLowerCase().includes(ql))
    .slice(0, 6)
    .map((t) => ({ school: t.school, conference: t.conference ?? undefined, logo: t.logo, color: t.color }));

  // Players: still live from CFBD — there is no local roster to index. Capped by
  // a short timeout so a slow or rate-limited API never holds up the (local) team
  // results; players come back empty in that case and recover on their own.
  type Hit = { id: string; name: string; team: string; position: string; logo: string | null };
  const fetchPlayers = async (): Promise<Hit[]> => {
    const raw = await cfbd<CfbdPlayer[]>("/player/search", { searchTerm: q }).catch(() => []);
    const seen = new Set<string>();
    const out: Hit[] = [];
    for (const p of raw) {
      const key = `${p.name}|${p.team}|${p.position}`;
      if (seen.has(key)) continue;
      seen.add(key);
      out.push({ id: p.id, name: p.name, team: p.team, position: p.position || "", logo: logoBySchool.get(p.team?.toLowerCase()) || null });
      if (out.length >= 20) break;
    }
    return out;
  };
  const players = await Promise.race([
    fetchPlayers().catch(() => [] as Hit[]),
    // Generous enough that a cold lambda / first CFBD hit still returns players;
    // teams already resolved locally above, so this only caps the live call.
    new Promise<Hit[]>((r) => setTimeout(() => r([]), 4500)),
  ]);

  return NextResponse.json({ players, teams });
}
