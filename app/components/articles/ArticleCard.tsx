import Link from "next/link";
import { articleBase, isPhotoCover, niceDate, type Article } from "../../lib/articles";

// `logo` is the resolved team-logo URL, supplied by the page for team-cover articles.
export default function ArticleCard({ article: a, logo, lead }: { article: Article; logo?: string; lead?: boolean }) {
  const cover = a.cover;
  const ratio = lead ? "16 / 10" : "16 / 9";
  return (
    <Link href={`${articleBase(a.sport)}/articles/${a.slug}`} className="group block">
      {isPhotoCover(cover) ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={cover.url} alt={cover.alt} className="w-full object-cover mb-3 rounded"
          style={{ aspectRatio: ratio, objectPosition: cover.position ?? "50% 20%", background: "var(--color-hover)" }} />
      ) : (
        <div className="w-full mb-3 rounded flex items-center justify-center overflow-hidden"
          style={{ aspectRatio: ratio, background: "linear-gradient(135deg, var(--color-hover), color-mix(in srgb, var(--color-accent) 16%, var(--color-surface)))" }}>
          {logo && /* eslint-disable-next-line @next/next/no-img-element */ <img src={logo} alt={cover.alt} className="object-contain" style={{ width: lead ? "38%" : "44%", height: lead ? "38%" : "44%", filter: "drop-shadow(0 2px 6px rgba(0,0,0,0.25))" }} />}
        </div>
      )}
      <span className="caps">{a.category} · {niceDate(a.date)}</span>
      <h2 className={`font-bold leading-tight mt-1 group-hover:underline ${lead ? "text-3xl" : "text-xl"}`}>{a.title}</h2>
      <p className={`text-s-muted mt-1.5 ${lead ? "text-base" : "text-sm"}`}>{a.dek}</p>
      {isPhotoCover(cover) && <p className="text-[10px] text-s-muted mt-1">Photo: {cover.artist}, {cover.license}</p>}
    </Link>
  );
}
