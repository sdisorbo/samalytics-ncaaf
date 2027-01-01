import ArticleCard from "../components/articles/ArticleCard";
import { getArticles, isPhotoCover } from "../lib/articles";
import { logoUrl } from "../lib/teams";

export const metadata = { title: "Articles | Samalytics NCAAF Engine" };

export default function Page() {
  const arts = getArticles("ncaaf");
  return (
    <div>
      <div className="rule-head"><h2>All articles</h2></div>
      {arts.length ? (
        <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-x-6 gap-y-10">
          {arts.map((a) => <ArticleCard key={a.slug} article={a} logo={isPhotoCover(a.cover) ? undefined : logoUrl(a.cover.team)} />)}
        </div>
      ) : (
        <p className="text-sm text-s-muted">No articles yet.</p>
      )}
    </div>
  );
}
