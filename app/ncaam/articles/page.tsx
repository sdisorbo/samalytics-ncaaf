import ArticleCard from "../../components/articles/ArticleCard";
import { getArticles, isPhotoCover } from "../../lib/articles";
import { TEAM_BY_ABBR } from "../../lib/ncaam";

export const metadata = { title: "Articles | Samalytics NCAAM Engine" };

export default function Page() {
  const arts = getArticles("ncaam");
  return (
    <div>
      <div className="rule-head"><h2>All articles</h2></div>
      {arts.length ? (
        <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-x-6 gap-y-10">
          {arts.map((a) => <ArticleCard key={a.slug} article={a} logo={isPhotoCover(a.cover) ? undefined : (TEAM_BY_ABBR[a.cover.team]?.logo ?? "")} />)}
        </div>
      ) : (
        <p className="text-sm text-s-muted">No articles yet.</p>
      )}
    </div>
  );
}
