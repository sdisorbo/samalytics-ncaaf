import Link from "next/link";
import ArticleChart from "./ArticleChart";
import { articleBase, isPhotoCover, niceDate, type Article } from "../../lib/articles";

export default function ArticleDetail({ article: a, logo }: { article: Article; logo?: string }) {
  const base = articleBase(a.sport);
  const cover = a.cover;
  return (
    <article className="max-w-2xl mx-auto py-2">
      <Link href={`${base}/articles`} className="text-xs text-s-muted hover:text-s-text">← All articles</Link>
      <p className="caps mt-6">{a.category} · {niceDate(a.date)}</p>
      <h1 className="text-3xl font-black tracking-tight mt-2">{a.title}</h1>
      <p className="text-lg text-s-muted mt-2">{a.dek}</p>
      {isPhotoCover(cover) ? (
        <figure className="mt-5">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={cover.url} alt={cover.alt} className="w-full object-cover rounded" style={{ aspectRatio: "16 / 10", objectPosition: cover.position ?? "50% 20%" }} />
          <figcaption className="text-[10px] text-s-muted text-right mt-1">
            Photo: {cover.artist}, {cover.license}, cropped. <a className="underline" href={cover.page} target="_blank" rel="noopener noreferrer">Wikimedia Commons</a>
          </figcaption>
        </figure>
      ) : (
        <div className="mt-5 rounded flex items-center justify-center overflow-hidden"
          style={{ aspectRatio: "16 / 9", background: "linear-gradient(135deg, var(--color-hover), color-mix(in srgb, var(--color-accent) 16%, var(--color-surface)))" }}>
          {logo && /* eslint-disable-next-line @next/next/no-img-element */ <img src={logo} alt={cover.alt} className="object-contain" style={{ width: "30%", height: "30%", filter: "drop-shadow(0 2px 6px rgba(0,0,0,0.25))" }} />}
        </div>
      )}
      <div className="mt-6">
        {a.blocks.map((b, i) =>
          b.type === "p" ? <p key={i} className="text-[17px] leading-relaxed mb-4">{b.text}</p>
          : b.type === "h" ? <h2 key={i} className="text-xl font-bold mt-8 mb-3">{b.text}</h2>
          : <ArticleChart key={i} chart={b.chart} />)}
      </div>
      <div className="mt-10 border-t border-s-border pt-3 text-xs text-s-muted">
        <p className="caps mb-1">Sources</p>
        <ul className="space-y-1">
          {a.sources.map((s) => <li key={s.url}><a className="underline" href={s.url} target="_blank" rel="noopener noreferrer">{s.label}</a></li>)}
        </ul>
        <p className="mt-3">Researched and written by an AI model from the sources above and Samalytics data.</p>
      </div>
    </article>
  );
}
