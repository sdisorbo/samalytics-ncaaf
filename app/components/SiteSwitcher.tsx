"use client";
import { useState, useEffect, useRef } from "react";
import { usePathname } from "next/navigation";
import clsx from "clsx";
import { sportFromPath } from "../lib/sport";

// NCAAF and NCAAM live in this same project (internal links); the others are
// separate Samalytics deployments.
const SITES = [
  { code: "MLB", href: "https://samalytics-mlb.vercel.app" },
  { code: "NFL", href: "https://samalytics-nfl.vercel.app" },
  { code: "NBA", href: "https://sdisorbo.github.io/samalytics-nba/" },
  { code: "NCAAF", href: "/" },
  { code: "NCAAM", href: "/ncaam" },
  { code: "NHL", href: "https://samalytics-nhl.vercel.app" },
];

// Triangle button beside the wordmark that jumps between the Samalytics sites.
export default function SiteSwitcher() {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  const pathname = usePathname();
  const CURRENT = sportFromPath(pathname) === "ncaam" ? "NCAAM" : "NCAAF";

  useEffect(() => {
    if (!open) return;
    const onDown = (e: MouseEvent) => { if (!ref.current?.contains(e.target as Node)) setOpen(false); };
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape") setOpen(false); };
    document.addEventListener("mousedown", onDown);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onDown);
      document.removeEventListener("keydown", onKey);
    };
  }, [open]);

  return (
    <div ref={ref} className="relative shrink-0">
      <button type="button" onClick={() => setOpen((v) => !v)}
        className="w-7 h-8 flex items-center justify-center text-[color:var(--color-muted)] hover:text-[color:var(--color-text)]"
        aria-label="Switch Samalytics site" aria-expanded={open}>
        <svg width="12" height="8" viewBox="0 0 12 8" fill="currentColor" aria-hidden="true"
          className={clsx("transition-transform", open && "rotate-180")}>
          <path d="M0 0h12L6 8z" />
        </svg>
      </button>

      {open && (
        <ul className="absolute right-0 top-full mt-1 z-10 min-w-[8rem] border-2"
          style={{ backgroundColor: "var(--color-surface)", borderColor: "var(--color-text)" }}>
          {SITES.map(({ code, href }) => (
            <li key={code} className="border-b last:border-b-0" style={{ borderColor: "var(--color-border)" }}>
              <a href={href} onClick={() => setOpen(false)}
                aria-current={code === CURRENT ? "page" : undefined}
                className={clsx("caps block px-3 py-2.5 hover:!text-[color:var(--color-text)]",
                  code === CURRENT && "!text-[color:var(--color-text)] font-bold")}>
                {code}
              </a>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
