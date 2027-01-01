// Articles that lead the NCAAF (/) and NCAAM (/ncaam) home pages. Each is a JSON
// file under content/articles/<sport>/, added by the cloud run (see docs/articles.md).
import fs from "fs";
import path from "path";

export type Sport = "ncaaf" | "ncaam";

export type Chart =
  | { kind: "bars"; title: string; subtitle?: string; note?: string; prefix?: string; suffix?: string; decimals?: number; items: { label: string; value: number; detail?: string; highlight?: boolean }[] }
  | { kind: "scatter"; title: string; subtitle?: string; note?: string; xLabel: string; yLabel: string; trend?: boolean; points: { x: number; y: number; label?: string }[] }
  | { kind: "line"; title: string; subtitle?: string; note?: string; x: string[]; suffix?: string; series: { name: string; values: (number | null)[] }[] }
  | { kind: "table"; title: string; subtitle?: string; note?: string; columns: string[]; rows: (string | number)[][] };

export type Block = { type: "p"; text: string } | { type: "h"; text: string } | { type: "chart"; chart: Chart };

// A cover is either a freely licensed Commons photo (recorded inline, found at
// authoring time) or a team-logo hero fallback when no free photo fits.
export type PhotoCover = { url: string; alt: string; artist: string; license: string; page: string; position?: string };
export type TeamCover = { team: string; alt: string };
export type Cover = PhotoCover | TeamCover;
export const isPhotoCover = (c: Cover): c is PhotoCover => typeof (c as PhotoCover).url === "string";

export interface Article {
  slug: string;
  sport: Sport;
  date: string;
  category: string;
  title: string;
  dek: string;
  cover: Cover;
  blocks: Block[];
  sources: { label: string; url: string }[];
}

const DIR = (sport: Sport) => path.join(process.cwd(), "content", "articles", sport);

/** Newest first. The file name (date-title) is the address within a sport. */
export function getArticles(sport: Sport): Article[] {
  let files: string[] = [];
  try { files = fs.readdirSync(DIR(sport)).filter((f) => f.endsWith(".json")); } catch { return []; }
  return files.flatMap((f) => {
    try {
      const a = JSON.parse(fs.readFileSync(path.join(DIR(sport), f), "utf-8"));
      return [{ ...a, sport, slug: f.replace(/\.json$/, "") } as Article];
    } catch { return []; }
  }).sort((a, b) => b.date.localeCompare(a.date) || a.slug.localeCompare(b.slug));
}

export const articleBase = (sport: Sport) => (sport === "ncaam" ? "/ncaam" : "");

export const niceDate = (d: string) =>
  new Date(`${d}T12:00:00Z`).toLocaleDateString("en-US", { month: "long", day: "numeric", year: "numeric", timeZone: "UTC" });
