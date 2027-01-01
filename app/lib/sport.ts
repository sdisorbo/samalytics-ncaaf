// The site hosts two "sports" in one project: NCAAF (football, at the root) and
// NCAAM (men's basketball, under /ncaam). The nav, ticker and site-switcher pick
// their branding and links from the current path via these helpers.
export type Sport = "ncaaf" | "ncaam";

export function sportFromPath(pathname: string): Sport {
  return pathname === "/ncaam" || pathname.startsWith("/ncaam/") ? "ncaam" : "ncaaf";
}

export const SPORT_LABEL: Record<Sport, string> = { ncaaf: "NCAAF", ncaam: "NCAAM" };
export const SPORT_HOME: Record<Sport, string> = { ncaaf: "/", ncaam: "/ncaam" };

export const NAV_LINKS: Record<Sport, { href: string; label: string }[]> = {
  ncaaf: [
    { href: "/articles", label: "Articles" },
    { href: "/standings", label: "Standings" },
    { href: "/games", label: "Games" },
    { href: "/bracket", label: "Bracket" },
    { href: "/wins", label: "Win Totals" },
    { href: "/models", label: "Models" },
    { href: "/elo", label: "Elo Ratings" },
  ],
  ncaam: [
    { href: "/ncaam/articles", label: "Articles" },
    { href: "/ncaam/standings", label: "Standings" },
    { href: "/ncaam/games", label: "Games" },
    { href: "/ncaam/elo", label: "Elo Ratings" },
  ],
};
