import type { Metadata } from "next";
import { notFound } from "next/navigation";
import ArticleDetail from "../../components/articles/ArticleDetail";
import { getArticles, isPhotoCover } from "../../lib/articles";
import { logoUrl } from "../../lib/teams";

export const dynamicParams = false;
export const generateStaticParams = () => getArticles("ncaaf").map((a) => ({ slug: a.slug }));

const find = (slug: string) => getArticles("ncaaf").find((a) => a.slug === slug);

export function generateMetadata({ params }: { params: { slug: string } }): Metadata {
  const a = find(params.slug);
  return a ? { title: `${a.title} | Samalytics NCAAF`, description: a.dek } : {};
}

export default function Page({ params }: { params: { slug: string } }) {
  const a = find(params.slug);
  if (!a) notFound();
  return <ArticleDetail article={a} logo={isPhotoCover(a.cover) ? undefined : logoUrl(a.cover.team)} />;
}
