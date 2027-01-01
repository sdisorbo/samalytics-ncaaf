import Link from "next/link";
import ArticleCard from "./components/articles/ArticleCard";
import EloMovers, { type MoverTeam } from "./components/home/EloMovers";
import ScheduleStrip, { type StripGame } from "./components/home/ScheduleStrip";
import { getArticles, isPhotoCover, type Article } from "./lib/articles";
import { ELO, DEFAULT_SEASON } from "./lib/data";
import { GAMES, team as gameTeam } from "./lib/games";
import { logoUrl } from "./lib/teams";
import searchIndex from "../data/search.json";

export const metadata = { title: "Samalytics | NCAAF Engine" };

const ABBR_TO_SCHOOL: Record<string, string> = Object.fromEntries(
  (searchIndex as { teams: { school: string; abbr: string | null }[] }).teams.filter((t) => t.abbr).map((t) => [t.abbr as string, t.school]),
);
const teamHref = (abbr: string) => (ABBR_TO_SCHOOL[abbr] ? `/team/${encodeURIComponent(ABBR_TO_SCHOOL[abbr])}` : "/standings");
const coverLogo = (a: Article) => (isPhotoCover(a.cover) ? undefined : logoUrl((a.cover as { team: string }).team));

// Elo change over the last seven days of games, per team.
function movers(): MoverTeam[] {
  const season = ELO[DEFAULT_SEASON];
  if (!season) return [];
  const { teams, trend } = season;
  const latest = teams.flatMap((t) => (trend[t.abbr] ?? []).map((p) => p.date ?? "")).filter(Boolean).sort().at(-1) ?? "";
  const cutoff = latest ? new Date(Date.parse(`${latest}T12:00:00Z`) - 7 * 86_400_000).toISOString().slice(0, 10) : "";
  return teams.map((t) => {
    const tr = trend[t.abbr] ?? [];
    const last = tr.at(-1);
    const before = tr.filter((p) => (p.date ?? "") <= cutoff).at(-1) ?? tr[0];
    return { abbr: t.abbr, name: t.name, logo: t.logo ?? "", elo: t.elo, change: last && before ? +(last.rating - before.rating).toFixed(1) : 0, href: teamHref(t.abbr) };
  });
}

function schedule(): StripGame[] {
  const games = GAMES[DEFAULT_SEASON] ?? [];
  const today = new Date().toISOString().slice(0, 10);
  const upcoming = games.filter((g) => g.hs == null && g.date.slice(0, 10) >= today).sort((a, b) => a.date.localeCompare(b.date));
  const base = upcoming.length
    ? upcoming.slice(0, 12)
    : [...games].filter((g) => g.hs != null).sort((a, b) => b.date.localeCompare(a.date)).slice(0, 10).reverse();
  return base.map((g) => {
    const a = gameTeam(g.away), h = gameTeam(g.home);
    return { date: g.date, neutral: g.neutral, a: { abbr: a.abbr, name: a.name, logo: a.logo }, h: { abbr: h.abbr, name: h.name, logo: h.logo }, hwp: g.hwp, as: g.as, hs: g.hs };
  });
}

export default function HomePage() {
  const [lead, ...rest] = getArticles("ncaaf");
  const mv = movers();
  const games = schedule();
  const schedTitle = games.some((g) => g.hs == null) ? "On the schedule" : "Latest results";

  return (
    <div className="space-y-12">
      <div>
        <div className="rule-head"><h1 className="text-2xl font-black tracking-tight">NCAAF Intel</h1>{lead && <Link href="/articles" className="caps text-brand hover:underline">All articles →</Link>}</div>
        {lead ? (
          <>
            <div className="grid lg:grid-cols-[minmax(0,2fr)_minmax(0,1fr)] gap-8">
              <ArticleCard article={lead} logo={coverLogo(lead)} lead />
              <div className="grid sm:grid-cols-2 lg:grid-cols-1 gap-8 content-start">
                {rest.slice(0, 2).map((a) => <ArticleCard key={a.slug} article={a} logo={coverLogo(a)} />)}
              </div>
            </div>
            {rest.length > 2 && (
              <div className="mt-10 grid sm:grid-cols-2 lg:grid-cols-3 gap-8">
                {rest.slice(2, 5).map((a) => <ArticleCard key={a.slug} article={a} logo={coverLogo(a)} />)}
              </div>
            )}
          </>
        ) : (
          <p className="text-sm text-s-muted">Articles are on the way. In the meantime, see the <Link className="text-brand underline" href="/standings">standings</Link> and <Link className="text-brand underline" href="/bracket">projected bracket</Link>.</p>
        )}
      </div>

      <div className="grid md:grid-cols-[minmax(0,1fr)_minmax(0,2fr)] gap-8 items-start">
        <EloMovers teams={mv} standingsHref="/standings" />
        <ScheduleStrip games={games} gamesHref="/games" title={schedTitle} />
      </div>
    </div>
  );
}
