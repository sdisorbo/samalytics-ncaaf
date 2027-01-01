import Link from "next/link";

export type StripTeam = { abbr: string; name: string; logo: string };
export type StripGame = {
  date: string;            // ISO date (yyyy-mm-dd or full ISO)
  neutral: boolean;
  a: StripTeam; h: StripTeam;
  hwp: number;             // home win probability
  as: number | null; hs: number | null; // finals if played
};

const dayLabel = (iso: string) =>
  new Date(`${iso.slice(0, 10)}T12:00:00Z`).toLocaleDateString("en-US", { weekday: "short", month: "short", day: "numeric", timeZone: "UTC" });

function GameRow({ g }: { g: StripGame }) {
  const played = g.hs != null && g.as != null;
  const homeWon = played && (g.hs as number) > (g.as as number);
  const fav = g.hwp >= 0.5;
  const pct = Math.round((fav ? g.hwp : 1 - g.hwp) * 100);
  const Side = ({ t, win, score }: { t: StripTeam; win: boolean; score: number | null }) => (
    <div className="flex items-center gap-2 min-w-0">
      {t.logo ? /* eslint-disable-next-line @next/next/no-img-element */ <img src={t.logo} alt="" width={22} height={22} className="object-contain shrink-0" /> : <span style={{ width: 22 }} className="shrink-0" />}
      <span className={`truncate text-sm ${win ? "font-bold" : ""}`} style={!played && ((t === g.h) === fav) ? { fontWeight: 700 } : undefined}>{t.abbr}</span>
      {played && <span className={`font-mono text-sm ml-auto ${win ? "font-bold" : "text-s-muted"}`}>{score}</span>}
    </div>
  );
  return (
    <div className="grid items-center gap-x-3 py-2 border-b border-s-border" style={{ gridTemplateColumns: "1fr auto" }}>
      <div className="grid gap-y-0.5 min-w-0">
        <Side t={g.a} win={played && !homeWon} score={g.as} />
        <Side t={g.h} win={played && homeWon} score={g.hs} />
      </div>
      <div className="text-right">
        {played ? (
          <span className="caps">Final</span>
        ) : (
          <span className="font-mono text-sm" style={{ color: "rgb(var(--high))" }}>{pct}%</span>
        )}
        <div className="text-2xs text-s-muted mt-0.5">{played ? "" : (fav ? g.h.abbr : g.a.abbr)}</div>
      </div>
    </div>
  );
}

export default function ScheduleStrip({ games, gamesHref, title }: { games: StripGame[]; gamesHref: string; title: string }) {
  // group consecutive games by day
  const days: { day: string; games: StripGame[] }[] = [];
  for (const g of games) {
    const d = g.date.slice(0, 10);
    const last = days[days.length - 1];
    if (last && last.day === d) last.games.push(g);
    else days.push({ day: d, games: [g] });
  }
  return (
    <div>
      <div className="rule-head"><h2>{title}</h2><Link href={gamesHref} className="caps text-brand hover:underline">Full schedule →</Link></div>
      {games.length === 0 ? (
        <p className="text-sm text-s-muted">No games on the board right now.</p>
      ) : (
        <div className="grid sm:grid-cols-2 gap-x-8 gap-y-1">
          {days.map((d) => (
            <div key={d.day} className="break-inside-avoid">
              <div className="caps mt-2 mb-1">{dayLabel(d.day)}</div>
              {d.games.map((g, i) => <GameRow key={i} g={g} />)}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
