"use client";
import { useEffect, useRef, useState } from "react";
import { type ShotProfile } from "../../lib/ncaam";

// half-court feet → the grid uses basket ≈ (25, 0), x 0-50, y -3..33
const FT = 11.4;                     // pixels per foot (logical)
const XMAX = 50, YLO = -3, YHI = 33;
const W = Math.round(XMAX * FT);     // logical canvas width
const H = Math.round((YHI - YLO) * FT);
const px = (x: number) => x * FT;
const py = (y: number) => (YHI - y) * FT;

// fixed dark "spray chart" palette (theme-independent, like the baseball field)
const COURT = "#141922", PAINT = "#1b2431", LINE = "rgba(228,233,240,0.32)";
// cold→hot ramp routed through a dark green so purple+green never muddy to gray:
// coldest fringe = purple, then dark green → medium green (not fluorescent).
const COOL: [number, number, number] = [110, 75, 166];   // #6E4BA6 purple
const MIDG: [number, number, number] = [28, 107, 69];    // #1C6B45 dark green
const HOT: [number, number, number] = [59, 165, 100];    // #3BA564 medium green
const RAMP_BREAK = 0.32;
const HOTCSS = "#53c07e";                                 // readable green for tooltip text
function ramp(c: number, k: 0 | 1 | 2): number {
  if (c < RAMP_BREAK) return lerp(COOL[k], MIDG[k], c / RAMP_BREAK);
  return lerp(MIDG[k], HOT[k], (c - RAMP_BREAK) / (1 - RAMP_BREAK));
}

type Mode = "density" | "fg";
const smooth = (t: number) => { const x = Math.max(0, Math.min(1, t)); return x * x * (3 - 2 * x); };
const lerp = (a: number, b: number, t: number) => a + (b - a) * t;

// radial Gaussian kernel (offsets within a 4-ft radius), built once
const KR = Math.round(4 * FT);
const KSIG2 = 2 * (KR / 2.3) ** 2;
const KERNEL: { dx: number; dy: number; w: number }[] = [];
for (let dy = -KR; dy <= KR; dy++)
  for (let dx = -KR; dx <= KR; dx++) {
    const d2 = dx * dx + dy * dy;
    if (d2 <= KR * KR) KERNEL.push({ dx, dy, w: Math.exp(-d2 / KSIG2) });
  }

function zoneLabel(x: number, y: number): string {
  const dx = x - 25, dy = y, dist = Math.hypot(dx, dy);
  if (dist >= 21) {
    if (dy <= 10 && Math.abs(dx) >= 17) return dx < 0 ? "Left corner 3" : "Right corner 3";
    if (Math.abs(dx) < 8) return "Top-of-key 3";
    return dx < 0 ? "Left wing 3" : "Right wing 3";
  }
  if (dist <= 4) return "At the rim";
  if (dist <= 9) return "In the paint";
  return "Mid-range";
}

type Tip = { left: number; top: number; zone: string; dist: number; made: number; att: number } | null;

export default function NcaamShotChart({ profile }: { profile?: ShotProfile }) {
  const ref = useRef<HTMLCanvasElement>(null);
  const [mode, setMode] = useState<Mode>("density");
  const [tip, setTip] = useState<Tip>(null);
  const has = !!profile && profile.att > 0;

  useEffect(() => {
    const cv = ref.current;
    if (!cv || !profile) return;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    cv.width = Math.round(W * dpr); cv.height = Math.round(H * dpr);
    const ctx = cv.getContext("2d")!;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

    // court panel
    ctx.fillStyle = COURT; ctx.fillRect(0, 0, W, H);
    ctx.fillStyle = PAINT; ctx.fillRect(px(19), py(14), px(31) - px(19), py(-2) - py(14));

    // ── splat attempts (and makes) into smooth fields ──
    const attF = new Float32Array(W * H), madeF = new Float32Array(W * H);
    for (const [k, v] of Object.entries(profile.grid)) {
      const [sx, sy] = k.split(",").map(Number);
      const cx = Math.round(px(sx)), cy = Math.round(py(sy));
      const att = v[1], made = v[0];
      for (const o of KERNEL) {
        const x = cx + o.dx, y = cy + o.dy;
        if (x < 0 || x >= W || y < 0 || y >= H) continue;
        const idx = y * W + x;
        attF[idx] += o.w * att; madeF[idx] += o.w * made;
      }
    }
    let maxAtt = 1e-6;
    for (let i = 0; i < attF.length; i++) if (attF[i] > maxAtt) maxAtt = attF[i];

    // ── colorize ──
    const img = ctx.createImageData(W, H);
    const d = img.data;
    for (let i = 0; i < attF.length; i++) {
      const a = attF[i], vol = a / maxAtt;
      let t: number, alpha: number;
      if (mode === "fg") {
        if (vol < 0.05) { d[i * 4 + 3] = 0; continue; }
        t = (madeF[i] / a - 0.30) / 0.30;         // 30%→purple, 60%→green
        alpha = 0.34 + 0.58 * smooth((vol - 0.05) / 0.4);
      } else {
        if (vol < 0.03) { d[i * 4 + 3] = 0; continue; }
        // gamma-compress so the whole shot distribution (not just the rim) shows
        t = Math.pow(vol, 0.5);
        alpha = 0.16 + 0.78 * smooth(Math.pow(vol, 0.55));
      }
      const c = smooth(t);
      d[i * 4] = ramp(c, 0);
      d[i * 4 + 1] = ramp(c, 1);
      d[i * 4 + 2] = ramp(c, 2);
      d[i * 4 + 3] = Math.round(255 * Math.min(1, alpha));
    }
    const off = document.createElement("canvas");
    off.width = W; off.height = H;
    off.getContext("2d")!.putImageData(img, 0, 0);
    ctx.drawImage(off, 0, 0, W, H);

    // ── court lines on top ──
    ctx.strokeStyle = LINE; ctx.lineWidth = 1.6; ctx.lineJoin = "round";
    const arc = (cx: number, cy: number, r: number, a0: number, a1: number, ccw = false) => {
      ctx.beginPath(); ctx.arc(cx, cy, r, a0, a1, ccw); ctx.stroke();
    };
    ctx.strokeRect(px(0) + 1, py(YHI) + 1, W - 2, H - 2);
    ctx.beginPath(); ctx.moveTo(px(0), py(-2)); ctx.lineTo(px(50), py(-2)); ctx.stroke();
    ctx.strokeRect(px(19), py(14), px(31) - px(19), py(-2) - py(14));
    arc(px(25), py(14), 6 * FT, 0, Math.PI * 2);
    arc(px(25), py(0), 0.9 * FT, 0, Math.PI * 2);
    ctx.beginPath(); ctx.moveTo(px(22), py(-1.2)); ctx.lineTo(px(28), py(-1.2)); ctx.stroke();
    const r3 = 22.15 * FT;
    const yBreak = Math.sqrt(Math.max(0, r3 * r3 - (22 * FT) * (22 * FT)));
    ctx.beginPath();
    ctx.moveTo(px(3), py(-2)); ctx.lineTo(px(3), py(0) - yBreak);
    const bx = px(25), by = py(0);
    ctx.arc(bx, by, r3, Math.atan2(-yBreak, px(3) - bx), Math.atan2(-yBreak, px(47) - bx), true);
    ctx.lineTo(px(47), py(-2)); ctx.stroke();
  }, [profile, mode]);

  function onMove(e: React.MouseEvent<HTMLCanvasElement>) {
    if (!profile) return;
    const cv = ref.current!;
    const rect = cv.getBoundingClientRect();
    const lx = ((e.clientX - rect.left) / rect.width) * W;
    const ly = ((e.clientY - rect.top) / rect.height) * H;
    const fx = lx / FT, fy = YHI - ly / FT;          // court feet
    let made = 0, att = 0;
    for (const [k, v] of Object.entries(profile.grid)) {
      const [sx, sy] = k.split(",").map(Number);
      if (Math.hypot(sx - fx, sy - fy) <= 3.6) { made += v[0]; att += v[1]; }
    }
    setTip({
      left: e.clientX - rect.left, top: e.clientY - rect.top,
      zone: zoneLabel(fx, fy), dist: Math.hypot(fx - 25, fy), made, att,
    });
  }

  return (
    <div className="stat-card">
      <div className="flex items-center justify-between mb-1">
        <div className="section-heading">Shot heatmap</div>
        {has && (
          <div className="flex gap-1">
            {(["density", "fg"] as Mode[]).map((m) => (
              <button key={m} onClick={() => setMode(m)}
                className="text-2xs font-bold uppercase tracking-widest px-2.5 py-1 rounded transition-colors"
                style={mode === m
                  ? { background: "var(--color-accent)", color: "#fff" }
                  : { background: "transparent", color: "var(--color-muted)", border: "1px solid var(--color-border)" }}>
                {m === "fg" ? "FG%" : "Density"}
              </button>
            ))}
          </div>
        )}
      </div>
      {!has ? (
        <p className="text-s-muted text-sm py-6 text-center">Shot data is being compiled for this team.</p>
      ) : (
        <>
          <div className="relative flex justify-center" style={{ maxWidth: 440, margin: "0 auto" }}>
            <canvas ref={ref} className="w-full h-auto rounded-lg" style={{ background: COURT }}
              onMouseMove={onMove} onMouseLeave={() => setTip(null)} />
            {tip && (
              <div className="pointer-events-none absolute z-10 rounded-lg px-2.5 py-1.5 text-2xs shadow-xl"
                style={{
                  left: Math.min(tip.left + 12, 440 - 120), top: Math.max(tip.top - 44, 2),
                  background: "rgba(10,13,18,0.94)", border: "1px solid rgba(228,233,240,0.18)", color: "#e6ebf2",
                  minWidth: 108,
                }}>
                <div className="font-bold">{tip.zone}</div>
                <div style={{ color: "#9aa4b2" }}>{tip.dist.toFixed(0)} ft from rim</div>
                <div className="mt-0.5 tabular">
                  {tip.att > 0 ? (
                    <><span className="font-bold" style={{ color: HOTCSS }}>{((tip.made / tip.att) * 100).toFixed(0)}%</span>
                      {" "}FG · {tip.made}/{tip.att}</>
                  ) : "no shots here"}
                </div>
              </div>
            )}
          </div>
          <div className="flex items-center justify-between text-2xs text-s-muted mt-2">
            <span>
              {mode === "fg"
                ? `FG% by location, where volume is enough · hover for detail`
                : `Shot volume across the half-court · hover for detail`}
            </span>
            <span className="inline-flex items-center gap-1">
              <span>{mode === "fg" ? "cold" : "low"}</span>
              <span className="inline-block rounded-sm" style={{ width: 44, height: 8, background: "linear-gradient(90deg, #6E4BA6 0%, #1C6B45 42%, #3BA564 100%)" }} />
              <span>{mode === "fg" ? "hot" : "high"}</span>
            </span>
          </div>
        </>
      )}
    </div>
  );
}
