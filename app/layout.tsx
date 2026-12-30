import type { Metadata } from "next";
import Nav from "./components/Nav";
import Ticker from "./components/Ticker";
import "./globals.css";

export const metadata: Metadata = {
  title: "Samalytics | NCAAF Engine",
  description: "Team Elo ratings, standings, and Monte-Carlo College Football Playoff odds for FBS. A sister to the Samalytics NHL, MLB & NFL engines.",
  icons: { icon: [{ url: "/logo-mark.svg", type: "image/svg+xml" }] },
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: `
          (function(){try{var t=localStorage.getItem('theme');
          if(t==='dark')document.documentElement.setAttribute('data-theme','dark');}catch(e){}})();
        `}} />
      </head>
      <body style={{ backgroundColor: "var(--color-bg)", color: "var(--color-text)" }}>
        <Nav />
        <Ticker />
        <main className="max-w-screen-xl mx-auto px-3 sm:px-4 py-4 sm:py-6 overflow-x-hidden">{children}</main>
        <footer className="max-w-screen-xl mx-auto px-4 py-6 caps" style={{ borderTop: "2px solid var(--color-border)" }}>
          Samalytics NCAAF Engine · team Elo from FBS game results, committee-style CFP odds. Data & logos © ESPN / CollegeFootballData.
        </footer>
      </body>
    </html>
  );
}
