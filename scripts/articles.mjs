// Helpers for the articles cloud run (see docs/articles.md).
//   node scripts/articles.mjs due     says whether a new set of articles is due (every 3 days)
//   node scripts/articles.mjs check   validates every article in both sports; exits 1 on any problem
import fs from "fs";

const SPORTS = ["ncaaf", "ncaam"];
const DIR = (s) => `content/articles/${s}`;
const CATEGORIES = {
  ncaaf: ["Moves", "Playoff", "Data"],
  ncaam: ["Moves", "Bracket", "Data"],
};

const list = (s) => { try { return fs.readdirSync(DIR(s)).filter((f) => f.endsWith(".json")).sort(); } catch { return []; } };

if (process.argv[2] === "due") {
  const all = SPORTS.flatMap(list).sort();
  const last = all.at(-1)?.slice(0, 10);
  const days = last ? Math.floor((Date.now() - Date.parse(`${last}T00:00:00Z`)) / 86_400_000) : Infinity;
  console.log(days >= 3 ? `DUE (last articles: ${last ?? "none"})` : `NOT DUE (last articles: ${last}, ${days} day(s) ago)`);
  process.exit(0);
}

// validate team abbreviations against the Elo data each sport ships
const teamAbbrs = (s) => {
  try {
    if (s === "ncaaf") return new Set(Object.values(JSON.parse(fs.readFileSync("data/elo.json", "utf-8"))).flatMap((y) => (y.teams ?? []).map((t) => t.abbr)));
    return new Set(JSON.parse(fs.readFileSync("data/ncaam/elo.json", "utf-8")).teams.map((t) => t.abbr));
  } catch { return new Set(); }
};

const BANNED = ["delve", "testament", "landscape", "tapestry", "game-changer", "game changer", "underscore", "showcase", "pivotal", "crucial",
  "leverage", "robust", "seamless", "elevate", "unleash", "in the world of", "it's worth noting", "it is worth noting", "it's important to",
  "in conclusion", "moreover", "furthermore", "not just", "whether you", "let's dive", "deep dive", "navigate", "realm", "boasts", "stands out as"];

const num = (v) => typeof v === "number" && Number.isFinite(v);
const str = (v) => typeof v === "string" && v.trim() !== "";
const problems = [];

for (const s of SPORTS) {
  const abbrs = teamAbbrs(s);
  for (const f of list(s)) {
    const bad = (m) => problems.push(`${s}/${f}: ${m}`);
    if (!/^\d{4}-\d{2}-\d{2}-[a-z0-9-]+\.json$/.test(f)) bad("file name must be YYYY-MM-DD-words.json");
    let a;
    try { a = JSON.parse(fs.readFileSync(`${DIR(s)}/${f}`, "utf-8")); } catch (e) { bad(`not valid JSON: ${e.message}`); continue; }
    if (a.date !== f.slice(0, 10)) bad("date must match the file name");
    if (!CATEGORIES[s].includes(a.category)) bad(`category must be one of ${CATEGORIES[s].join(", ")}`);
    if (!str(a.title) || a.title.length > 80) bad("title is missing or over 80 characters");
    if (!str(a.dek) || a.dek.length > 180) bad("dek is missing or over 180 characters");
    // cover: either a Commons photo (url + credit) or a team-logo hero (team abbr)
    const c = a.cover ?? {};
    if (!str(c.alt)) bad("cover.alt is missing");
    if (str(c.url)) {
      if (!/^https:\/\//.test(c.url)) bad("cover.url must be https");
      if (!str(c.artist) || !str(c.license) || !/^https:\/\//.test(c.page ?? "")) bad("photo cover needs artist, license and an https page url");
    } else if (str(c.team)) {
      if (!abbrs.has(c.team)) bad(`cover.team "${c.team}" is not a known team abbreviation`);
    } else {
      bad("cover needs either a photo (url/artist/license/page) or a team abbreviation");
    }
    if (!a.sources?.length || !a.sources.every((x) => str(x.label) && /^https:\/\//.test(x.url))) bad("sources need a label and an https url");
    const blocks = a.blocks ?? [];
    if (!blocks.some((b) => b.type === "chart")) bad("needs at least one chart");
    for (const b of blocks) {
      if (b.type === "p" || b.type === "h") { if (!str(b.text)) bad("empty text block"); continue; }
      const ch = b.chart;
      if (b.type !== "chart" || !str(ch?.title)) { bad("unknown block, or chart without a title"); continue; }
      const ok =
        ch.kind === "bars" ? ch.items?.length && ch.items.every((i) => str(i.label) && num(i.value)) :
        ch.kind === "scatter" ? str(ch.xLabel) && str(ch.yLabel) && ch.points?.length > 2 && ch.points.every((p) => num(p.x) && num(p.y)) :
        ch.kind === "line" ? ch.x?.length > 1 && ch.series?.length && ch.series.length <= 4 && ch.series.every((se) => str(se.name) && se.values?.length === ch.x.length && se.values.some(num) && se.values.every((v) => v === null || num(v))) :
        ch.kind === "table" ? ch.columns?.length && ch.rows?.length && ch.rows.every((r) => r.length === ch.columns.length) : false;
      if (!ok) bad(`chart "${ch.title}" has missing or invalid data for kind "${ch.kind}"`);
    }
    const words = blocks.filter((b) => b.type === "p").map((b) => b.text).join(" ").split(/\s+/).filter(Boolean).length;
    if (words < 120 || words > 500) bad(`body is ${words} words; keep it between 120 and 500`);
    const prose = JSON.stringify([a.title, a.dek, blocks]).toLowerCase();
    for (const w of BANNED) if (prose.includes(w)) bad(`banned phrase: "${w}"`);
    if (prose.includes("—")) bad("no em dashes");
  }
}

if (problems.length) { console.error(problems.join("\n")); process.exit(1); }
console.log(`OK: ${SPORTS.map((s) => `${list(s).length} ${s}`).join(", ")} article(s)`);
