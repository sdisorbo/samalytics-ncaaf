import Link from "next/link";

export type MoverTeam = { abbr: string; name: string; logo: string; elo: number; change: number; href: string };

function Row({ t, right }: { t: MoverTeam; right: React.ReactNode }) {
  return (
    <Link href={t.href} className="flex items-center gap-2 py-1.5 border-b border-s-border text-sm hover:bg-s-hover">
      {t.logo ? /* eslint-disable-next-line @next/next/no-img-element */ <img src={t.logo} alt="" width={24} height={18} className="object-contain shrink-0" /> : <span style={{ width: 24 }} />}
      <span className="font-bold flex-1 truncate">{t.name}</span>
      {right}
    </Link>
  );
}

export default function EloMovers({ teams, standingsHref }: { teams: MoverTeam[]; standingsHref: string }) {
  const all = [...teams].sort((a, b) => b.change - a.change);
  const moving = all.some((t) => t.change !== 0);
  const delta = (v: number) => (
    <span className="font-mono text-sm" style={{ color: `rgb(var(${v >= 0 ? "--high" : "--low"}))` }}>{v >= 0 ? "+" : "−"}{Math.abs(v).toFixed(1)}</span>
  );
  return (
    <div className="flex flex-col">
      <span className="caps">{moving ? "Elo movers · 7-day change" : "Elo leaders"}</span>
      {moving ? (
        <>
          <div className="caps mt-2">Rising</div>
          {all.slice(0, 3).map((t) => <Row key={t.abbr} t={t} right={delta(t.change)} />)}
          <div className="caps mt-3">Falling</div>
          {all.slice(-3).reverse().map((t) => <Row key={t.abbr} t={t} right={delta(t.change)} />)}
        </>
      ) : (
        [...teams].sort((a, b) => b.elo - a.elo).slice(0, 8).map((t) => <Row key={t.abbr} t={t} right={<span className="font-mono text-sm">{t.elo.toFixed(0)}</span>} />)
      )}
      <Link href={standingsHref} className="caps mt-3 text-brand hover:underline">Full standings →</Link>
    </div>
  );
}
