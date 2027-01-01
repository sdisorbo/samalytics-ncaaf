import Link from "next/link";
import ArticleCard from "../components/articles/ArticleCard";
import EloMovers, { type MoverTeam } from "../components/home/EloMovers";
import ScheduleStrip, { type StripGame } from "../components/home/ScheduleStrip";
import { getArticles, isPhotoCover, type Article } from "../lib/articles";
import { ELO, GAMES, TEAM_BY_ABBR } from "../lib/ncaam";

export const metadata = { title: "Samalytics | NCAAM Engine" };

const nm = (abbr: string) => TEAM_BY_ABBR[abbr]?.name ?? abbr;
const coverLogo = (a: Article) => (isPhotoCover(a.cover) ? undefined : (TEAM_BY_ABBR[(a.cover as { team: string }).team]?.logo ?? ""));

function movers(): MoverTeam[] {
  const { teams, trend } = ELO;
  const latest = teams.flatMap((t) => (trend[t.abbr] ?? []).map((p) => p.date ?? "")).filter(Boolean).sort().at(-1) ?? "";
  const cutoff = latest ? new Date(Date.parse(`${latest.slice(0, 10)}T12:00:00Z`) - 7 * 86_400_000).toISOString().slice(0, 10) : "";
  return teams.map((t) => {
    const tr = trend[t.abbr] ?? [];
    const last = tr.at(-1);
    const before = tr.filter((p) => (p.date ?? "").slice(0, 10) <= cutoff).at(-1) ?? tr[0];
    return { abbr: t.abbr, name: t.name, logo: t.logo ?? "", elo: t.elo, change: last && before ? +(last.rating - before.rating).toFixed(1) : 0, href: `/ncaam/team/${encodeURIComponent(t.abbr)}` };
  });
}

function schedule(): StripGame[] {
  const today = new Date().toISOString().slice(0, 10);
  const upcoming = GAMES.filter((g) => !g.completed).sort((a, b) => a.date.localeCompare(b.date));
  const fromToday = upcoming.filter((g) => g.date.slice(0, 10) >= today);
  const base = (fromToday.length ? fromToday : upcoming).slice(0, 12);
  const pick = base.length ? base : [...GAMES].filter((g) => g.completed).sort((a, b) => b.date.localeCompare(a.date)).slice(0, 10).reverse();
  return pick.map((g) => ({
    date: g.date, neutral: g.neutral,
    a: { abbr: g.away, name: nm(g.away), logo: g.awayLogo ?? TEAM_BY_ABBR[g.away]?.logo ?? "" },
    h: { abbr: g.home, name: nm(g.home), logo: g.homeLogo ?? TEAM_BY_ABBR[g.home]?.logo ?? "" },
    hwp: g.homeWinP, as: g.as, hs: g.hs,
  }));
}

export default function HomePage() {
  const [lead, ...rest] = getArticles("ncaam");
  const mv = movers();
  const games = schedule();
  const schedTitle = games.some((g) => g.hs == null) ? "On the schedule" : "Latest results";

  return (
    <div className="space-y-12">
      <div>
        <div className="rule-head"><h1 className="text-2xl font-black tracking-tight">NCAAM Intel</h1>{lead && <Link href="/ncaam/articles" className="caps text-brand hover:underline">All articles →</Link>}</div>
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
          <p className="text-sm text-s-muted">Articles are on the way. In the meantime, see the <Link className="text-brand underline" href="/ncaam/standings">standings</Link>.</p>
        )}
      </div>

      <div className="grid md:grid-cols-[minmax(0,1fr)_minmax(0,2fr)] gap-8 items-start">
        <EloMovers teams={mv} standingsHref="/ncaam/standings" />
        <ScheduleStrip games={games} gamesHref="/ncaam/games" title={schedTitle} />
      </div>
    </div>
  );
}
