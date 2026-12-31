"use client";
import { useEffect, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { ELO } from "../../lib/ncaam";

export default function NcaamSearch() {
  const [open, setOpen] = useState(false);
  const [q, setQ] = useState("");
  const inputRef = useRef<HTMLInputElement>(null);
  const router = useRouter();

  useEffect(() => {
    function onKey(e: KeyboardEvent) {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") { e.preventDefault(); setOpen((v) => !v); }
      if (e.key === "Escape") setOpen(false);
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);
  useEffect(() => { if (open) setTimeout(() => inputRef.current?.focus(), 30); }, [open]);

  const hits = useMemo(() => {
    const term = q.trim().toLowerCase();
    if (!term) return ELO.teams.slice(0, 8);
    return ELO.teams.filter((t) => t.name.toLowerCase().includes(term) || t.abbr.toLowerCase().includes(term)).slice(0, 12);
  }, [q]);

  function go(abbr: string) { setOpen(false); setQ(""); router.push(`/ncaam/team/${encodeURIComponent(abbr)}`); }

  return (
    <>
      <button onClick={() => setOpen(true)} aria-label="Search teams" title="Search teams (⌘K)"
        className="w-8 h-8 flex items-center justify-center rounded-full text-s-muted hover:text-s-text hover:bg-s-hover transition-colors">
        <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
          <circle cx="11" cy="11" r="8" /><line x1="21" y1="21" x2="16.65" y2="16.65" />
        </svg>
      </button>

      {open && (
        <div className="fixed inset-0 z-[100] flex items-start justify-center pt-[12vh] px-4"
          style={{ background: "rgba(0,0,0,0.45)" }} onClick={() => setOpen(false)}>
          <div className="w-full max-w-lg rounded-2xl overflow-hidden shadow-2xl" onClick={(e) => e.stopPropagation()}
            style={{ background: "var(--color-surface)", border: "1px solid var(--color-border)" }}>
            <div className="flex items-center gap-2 px-4 border-b" style={{ borderColor: "var(--color-border)" }}>
              <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="var(--color-muted)" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                <circle cx="11" cy="11" r="8" /><line x1="21" y1="21" x2="16.65" y2="16.65" />
              </svg>
              <input ref={inputRef} value={q} onChange={(e) => setQ(e.target.value)}
                onKeyDown={(e) => { if (e.key === "Enter" && hits[0]) go(hits[0].abbr); }}
                placeholder="Search any team…"
                className="flex-1 bg-transparent outline-none py-3 text-sm" style={{ color: "var(--color-text)" }} />
            </div>
            <div className="max-h-[55vh] overflow-y-auto py-1">
              {hits.map((t) => (
                <button key={t.abbr} onClick={() => go(t.abbr)}
                  className="w-full flex items-center gap-3 px-4 py-2 hover:bg-s-hover text-left transition-colors">
                  {t.logo ? <img src={t.logo} alt="" width={22} height={22} className="object-contain shrink-0" /> : <span style={{ width: 22 }} />}
                  <span className="text-sm font-semibold">{t.name}</span>
                  <span className="text-2xs text-s-muted ml-auto">{t.conf_short} · {t.record.w}-{t.record.l}</span>
                </button>
              ))}
              {hits.length === 0 && <div className="px-4 py-6 text-sm text-s-muted text-center">No team found.</div>}
            </div>
          </div>
        </div>
      )}
    </>
  );
}
