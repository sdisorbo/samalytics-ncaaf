"use client";
import { usePathname } from "next/navigation";
import { sportFromPath } from "../lib/sport";

export default function SportFooter() {
  const sport = sportFromPath(usePathname());
  return (
    <footer className="max-w-screen-xl mx-auto px-4 py-6 caps" style={{ borderTop: "2px solid var(--color-border)" }}>
      {sport === "ncaam"
        ? "Samalytics NCAAM Engine · men's college-basketball team Elo from Division-I game results. Data & logos © ESPN."
        : "Samalytics NCAAF Engine · team Elo from FBS game results, committee-style CFP odds. Data & logos © ESPN / CollegeFootballData."}
    </footer>
  );
}
