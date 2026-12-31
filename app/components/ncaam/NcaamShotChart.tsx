"use client";
import { type ShotProfile } from "../../lib/ncaam";

// chip centers on a stylized half-court (viewBox 0 0 460 400), basket at (230,372)
const ZONES: { key: string; label: string; x: number; y: number }[] = [
  { key: "rim", label: "Rim", x: 230, y: 358 },
  { key: "paint", label: "Paint", x: 230, y: 308 },
  { key: "mid", label: "Mid", x: 230, y: 250 },
  { key: "t3", label: "Top 3", x: 230, y: 158 },
  { key: "w3L", label: "L wing 3", x: 92, y: 238 },
  { key: "w3R", label: "R wing 3", x: 368, y: 238 },
  { key: "c3L", label: "L corner 3", x: 48, y: 360 },
  { key: "c3R", label: "R corner 3", x: 412, y: 360 },
];

function heat(pct: number) {
  const t = Math.max(0, Math.min(1, (pct - 28) / (60 - 28))); // 28%→red, 60%→green
  return `hsl(${Math.round(t * 135)} 62% 42%)`;
}

export default function NcaamShotChart({ profile, updated }: { profile?: ShotProfile; updated?: string }) {
  const has = profile && profile.att > 0;
  const line = "var(--color-border)";

  return (
    <div className="stat-card">
      <div className="section-heading">Shot chart</div>
      {!has ? (
        <p className="text-s-muted text-sm py-6 text-center">Shot data is being compiled for this team.</p>
      ) : (
        <>
          <svg viewBox="0 0 460 400" className="w-full" style={{ maxHeight: 420 }} role="img" aria-label="Shot chart by court zone">
            {/* court */}
            <rect x="8" y="8" width="444" height="387" rx="4" fill="none" stroke={line} strokeWidth="2" />
            <line x1="8" y1="395" x2="452" y2="395" stroke={line} strokeWidth="2" />
            {/* lane + FT circle */}
            <rect x="182" y="275" width="96" height="120" fill="none" stroke={line} strokeWidth="2" />
            <circle cx="230" cy="275" r="34" fill="none" stroke={line} strokeWidth="2" />
            {/* 3pt line: corner verticals + arc */}
            <path d="M 66 395 L 66 311 A 176 176 0 0 1 394 311 L 394 395" fill="none" stroke={line} strokeWidth="2" />
            {/* backboard + rim */}
            <line x1="212" y1="384" x2="248" y2="384" stroke="var(--color-muted)" strokeWidth="2.5" />
            <circle cx="230" cy="375" r="7" fill="none" stroke="var(--color-muted)" strokeWidth="2" />
            {/* zone chips */}
            {ZONES.map((z) => {
              const cell = profile!.zones[z.key] || [0, 0];
              const [made, att] = cell;
              const pct = att ? (made / att) * 100 : 0;
              const w = 70, h = 40;
              return (
                <g key={z.key} transform={`translate(${z.x - w / 2}, ${z.y - h / 2})`}>
                  <rect width={w} height={h} rx="7" fill={att ? heat(pct) : "var(--color-surface)"}
                    stroke={line} strokeWidth="1" opacity={att ? 0.95 : 0.5} />
                  <text x={w / 2} y={16} textAnchor="middle" fontSize="15" fontWeight="800" fill="#fff">
                    {att ? `${pct.toFixed(0)}%` : "—"}
                  </text>
                  <text x={w / 2} y={31} textAnchor="middle" fontSize="9.5" fill="#fff" opacity="0.9">
                    {att ? `${made}/${att}` : z.label}
                  </text>
                </g>
              );
            })}
          </svg>
          <div className="flex items-center justify-between text-2xs text-s-muted mt-2">
            <span>FG% by zone · color red→green = cold→hot · {profile!.made}/{profile!.att} on the season</span>
            <span className="inline-flex items-center gap-1">
              <span className="inline-block w-3 h-2 rounded-sm" style={{ background: heat(30) }} />
              <span className="inline-block w-3 h-2 rounded-sm" style={{ background: heat(45) }} />
              <span className="inline-block w-3 h-2 rounded-sm" style={{ background: heat(60) }} />
            </span>
          </div>
        </>
      )}
    </div>
  );
}
