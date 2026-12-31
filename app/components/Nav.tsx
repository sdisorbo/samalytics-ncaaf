"use client";
import { useState, useEffect } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import clsx from "clsx";
import SiteSwitcher from "./SiteSwitcher";
import GlobalSearch from "./GlobalSearch";
import NcaamSearch from "./ncaam/NcaamSearch";
import { sportFromPath, SPORT_LABEL, SPORT_HOME, NAV_LINKS } from "../lib/sport";

function ThemeToggle() {
  const [dark, setDark] = useState(false);
  useEffect(() => { setDark(document.documentElement.getAttribute("data-theme") === "dark"); }, []);
  function toggle() {
    const next = !dark; setDark(next);
    if (next) { document.documentElement.setAttribute("data-theme", "dark"); localStorage.setItem("theme", "dark"); }
    else { document.documentElement.removeAttribute("data-theme"); localStorage.setItem("theme", "light"); }
  }
  return (
    <button onClick={toggle} aria-label="Toggle dark mode" title="Toggle dark mode"
      className="w-8 h-8 flex items-center justify-center rounded-full transition-colors"
      style={{ color: "var(--color-muted)" }}>
      {dark ? (
        <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
          <circle cx="12" cy="12" r="5" /><line x1="12" y1="1" x2="12" y2="3" /><line x1="12" y1="21" x2="12" y2="23" />
          <line x1="4.22" y1="4.22" x2="5.64" y2="5.64" /><line x1="18.36" y1="18.36" x2="19.78" y2="19.78" />
          <line x1="1" y1="12" x2="3" y2="12" /><line x1="21" y1="12" x2="23" y2="12" />
          <line x1="4.22" y1="19.78" x2="5.64" y2="18.36" /><line x1="18.36" y1="5.64" x2="19.78" y2="4.22" />
        </svg>
      ) : (
        <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
          <path d="M21 12.79A9 9 0 1 1 11.21 3 7 7 0 0 0 21 12.79z" />
        </svg>
      )}
    </button>
  );
}

export default function Nav() {
  const pathname = usePathname();
  const sport = sportFromPath(pathname);
  const LINKS = NAV_LINKS[sport];
  const home = SPORT_HOME[sport];
  const [menuOpen, setMenuOpen] = useState(false);
  useEffect(() => { setMenuOpen(false); }, [pathname]);
  const isActive = (href: string) => (href === home ? pathname === home : pathname === href || pathname.startsWith(href + "/"));

  return (
    <header className="sticky top-0 z-50" style={{ backgroundColor: "var(--color-surface)", borderBottom: "2px solid var(--color-text)" }}>
      <div className="max-w-screen-xl mx-auto px-4">
        <div className="flex items-center gap-2 h-14">
          <Link href={home} className="shrink-0 flex items-center gap-2 text-xl sm:text-[28px] font-black leading-none" style={{ letterSpacing: "-1.1px" }}>
            <img src="/logo-mark.svg" alt="" width={28} height={28} className="w-6 h-6 sm:w-7 sm:h-7" />
            <span>Samalytics<span className="font-normal" style={{ color: "var(--color-muted)" }}> | </span><span className="font-bold" style={{ color: "var(--color-accent)" }}>{SPORT_LABEL[sport]}</span></span>
          </Link>
          <div className="-ml-1.5"><SiteSwitcher /></div>
          <div className="flex items-center gap-1 ml-auto">
            {sport === "ncaaf" ? <GlobalSearch /> : <NcaamSearch />}
            <ThemeToggle />
            <button className="sm:hidden w-9 h-9 flex flex-col items-center justify-center gap-1.5"
              onClick={() => setMenuOpen((v) => !v)} aria-label={menuOpen ? "Close menu" : "Open menu"}>
              <span className={clsx("block h-0.5 w-5 transition-all duration-200", menuOpen && "translate-y-2 rotate-45")} style={{ background: "var(--color-text)" }} />
              <span className={clsx("block h-0.5 w-5 transition-all duration-200", menuOpen && "opacity-0")} style={{ background: "var(--color-text)" }} />
              <span className={clsx("block h-0.5 w-5 transition-all duration-200", menuOpen && "-translate-y-2 -rotate-45")} style={{ background: "var(--color-text)" }} />
            </button>
          </div>
        </div>

        {/* desktop tabs */}
        <nav className="hidden sm:flex items-center gap-x-4 overflow-x-auto">
          {LINKS.map(({ href, label }) => {
            const active = isActive(href);
            return (
              <Link key={href} href={href}
                className="caps whitespace-nowrap py-1.5 border-b-[3px] transition-colors"
                style={{ borderColor: active ? "var(--color-accent)" : "transparent", color: active ? "var(--color-text)" : undefined }}>
                {label}
              </Link>
            );
          })}
        </nav>
      </div>

      {/* mobile menu */}
      {menuOpen && (
        <nav className="sm:hidden border-t" style={{ borderColor: "var(--color-border)", backgroundColor: "var(--color-surface)" }}>
          <div className="max-w-screen-xl mx-auto px-4 py-2 grid grid-cols-2 gap-x-4">
            {LINKS.map(({ href, label }) => (
              <Link key={href} href={href} onClick={() => setMenuOpen(false)}
                className="caps py-2.5 border-b" style={{ borderColor: "var(--color-border)", color: isActive(href) ? "var(--color-text)" : undefined }}>
                {label}
              </Link>
            ))}
          </div>
        </nav>
      )}
    </header>
  );
}
