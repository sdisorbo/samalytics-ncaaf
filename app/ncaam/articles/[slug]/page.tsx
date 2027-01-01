import type { Metadata } from "next";
import { notFound } from "next/navigation";
import ArticleDetail from "../../../components/articles/ArticleDetail";
import { getArticles, isPhotoCover } from "../../../lib/articles";
import { TEAM_BY_ABBR } from "../../../lib/ncaam";

export const dynamicParams = false;
export const generateStaticParams = () => getArticles("ncaam").map((a) => ({ slug: a.slug }));

const find = (slug: string) => getArticles("ncaam").find((a) => a.slug === slug);

export function generateMetadata({ params }: { params: { slug: string } }): Metadata {
  const a = find(params.slug);
  return a ? { title: `${a.title} | Samalytics NCAAM`, description: a.dek } : {};
}

export default function Page({ params }: { params: { slug: string } }) {
  const a = find(params.slug);
  if (!a) notFound();
  return <ArticleDetail article={a} logo={isPhotoCover(a.cover) ? undefined : (TEAM_BY_ABBR[a.cover.team]?.logo ?? "")} />;
}
