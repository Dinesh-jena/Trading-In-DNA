import { useEffect, useMemo, useState } from "react";
import { useLoader } from "../../context/LoaderContext.jsx";

const ROUTE_MESSAGES = [
  "Wait a moment with Trading DNA...",
  "Syncing charts & levels...",
  "Preparing your workspace...",
  "Fetching live Nifty data...",
];

const VARIANT_ICONS = {
  login: "Secure access",
  signup: "Create profile",
  route: "Workspace sync",
  logout: "Session lock",
};

function DnaCandles() {
  const bars = [
    { h: 18, up: true, delay: "0s" },
    { h: 30, up: false, delay: "0.05s" },
    { h: 42, up: true, delay: "0.1s" },
    { h: 28, up: true, delay: "0.15s" },
    { h: 46, up: false, delay: "0.2s" },
    { h: 34, up: true, delay: "0.25s" },
    { h: 48, up: true, delay: "0.3s" },
    { h: 26, up: false, delay: "0.35s" },
    { h: 40, up: true, delay: "0.4s" },
    { h: 24, up: false, delay: "0.45s" },
    { h: 36, up: true, delay: "0.5s" },
    { h: 20, up: true, delay: "0.55s" },
  ];
  return (
    <div className="tdna-bars" aria-hidden="true">
      {bars.map((b, i) => (
        <div key={i} className="tdna-bar-wrap" style={{ animationDelay: b.delay }}>
          <div className={`tdna-wick ${b.up ? "up" : "down"}`} style={{ height: `${b.h + 14}px` }} />
          <div className={`tdna-body ${b.up ? "up" : "down"}`} style={{ height: `${b.h}px` }} />
        </div>
      ))}
    </div>
  );
}

function DnaHelix() {
  return (
    <svg viewBox="0 0 220 120" className="tdna-helix" role="img" aria-label="Trading DNA loading animation">
      <defs>
        <linearGradient id="tdnaG1" x1="0%" y1="0%" x2="100%" y2="0%">
          <stop offset="0%" stopColor="#059669" stopOpacity="0.25" />
          <stop offset="50%" stopColor="#059669" stopOpacity="1" />
          <stop offset="100%" stopColor="#0f766e" stopOpacity="0.8" />
        </linearGradient>
        <linearGradient id="tdnaG2" x1="0%" y1="0%" x2="100%" y2="0%">
          <stop offset="0%" stopColor="#dc2626" stopOpacity="0.2" />
          <stop offset="50%" stopColor="#dc2626" stopOpacity="0.95" />
          <stop offset="100%" stopColor="#b91c1c" stopOpacity="0.75" />
        </linearGradient>
        <filter id="tdnaGlow">
          <feGaussianBlur stdDeviation="1.8" result="blur" />
          <feMerge>
            <feMergeNode in="blur" />
            <feMergeNode in="SourceGraphic" />
          </feMerge>
        </filter>
      </defs>
      <path className="tdna-strand tdna-strand-a" d="M10 60 C 35 20, 55 20, 75 60 S 115 100, 140 60 S 180 20, 210 60" />
      <path className="tdna-strand tdna-strand-b" d="M10 60 C 35 100, 55 100, 75 60 S 115 20, 140 60 S 180 100, 210 60" />
      {[20, 45, 75, 105, 140, 170, 200].map((x, i) => (
        <g key={x} className="tdna-rung" style={{ animationDelay: `${i * 0.12}s` }}>
          <line x1={x} y1={35 + (i % 2 ? 8 : 0)} x2={x} y2={85 - (i % 2 ? 8 : 0)} />
          <circle cx={x} cy={35 + (i % 2 ? 8 : 0)} r="2.5" className="tdna-node up" />
          <circle cx={x} cy={85 - (i % 2 ? 8 : 0)} r="2.5" className="tdna-node down" />
        </g>
      ))}
      <circle r="4" className="tdna-pulse-dot">
        <animateMotion dur="2.4s" repeatCount="indefinite" path="M10 60 C 35 20, 55 20, 75 60 S 115 100, 140 60 S 180 20, 210 60" />
      </circle>
      <circle r="3" className="tdna-pulse-dot tdna-pulse-dot-b">
        <animateMotion dur="2.4s" repeatCount="indefinite" path="M10 60 C 35 100, 55 100, 75 60 S 115 20, 140 60 S 180 100, 210 60" />
      </circle>
    </svg>
  );
}

export default function TradingDnaLoader() {
  const { visible, phase, message, subMessage, variant } = useLoader();
  const [routeMsgIndex, setRouteMsgIndex] = useState(0);

  useEffect(() => {
    if (!visible || variant !== "route") return;
    setRouteMsgIndex(0);
    const t = setInterval(() => {
      setRouteMsgIndex((i) => (i + 1) % ROUTE_MESSAGES.length);
    }, 900);
    return () => clearInterval(t);
  }, [visible, variant]);

  const activeSubMessage = useMemo(() => {
    if (variant === "route") return ROUTE_MESSAGES[routeMsgIndex] || subMessage;
    return subMessage;
  }, [variant, routeMsgIndex, subMessage]);

  if (!visible && phase === "hidden") return null;

  return (
    <div className={`tdna-overlay ${phase === "exit" ? "tdna-exit" : "tdna-enter"}`} aria-live="polite" aria-busy="true">
      <div className="tdna-bg-grid" />
      <div className="tdna-glow tdna-glow-a" />
      <div className="tdna-glow tdna-glow-b" />
      <div className="tdna-card">
        <div className="tdna-logo-wrap">
          <div className="tdna-ring tdna-ring-1" />
          <div className="tdna-ring tdna-ring-2" />
          <div className="tdna-ring tdna-ring-3" />
          <div className="tdna-logo-core"><DnaHelix /></div>
        </div>
        <div className="tdna-brand-kicker">{VARIANT_ICONS[variant] || "Trading DNA"}</div>
        <h2 className="tdna-title">Trading <span className="tdna-title-italic">DNA</span></h2>
        <p className="tdna-message">{message}</p>
        <p className="tdna-submessage">{activeSubMessage}</p>
        <DnaCandles />
        <div className="tdna-progress-track"><div className="tdna-progress-fill" /></div>
        <div className="tdna-foot">Secure. Synced. Real-time.</div>
      </div>

      <style>{`
        .tdna-overlay{
          position:fixed; inset:0; z-index:9999; display:flex; align-items:center; justify-content:center;
          background: rgba(255,255,255,0.95);
          backdrop-filter: blur(14px); -webkit-backdrop-filter: blur(14px);
          pointer-events: all;
        }
        .tdna-enter{ animation: tdnaFadeIn .28s ease-out forwards; }
        .tdna-exit{ animation: tdnaFadeOut .24s ease-in forwards; }
        @keyframes tdnaFadeIn { from { opacity:0 } to { opacity:1 } }
        @keyframes tdnaFadeOut { from { opacity:1 } to { opacity:0 } }
        .tdna-bg-grid{ position:absolute; inset:0; opacity:.55; background-image: linear-gradient(rgba(15,23,42,.04) 1px, transparent 1px), linear-gradient(90deg, rgba(15,23,42,.04) 1px, transparent 1px); background-size: 36px 36px; mask-image: radial-gradient(circle at center, black 35%, transparent 90%); }
        .tdna-glow{ position:absolute; border-radius:999px; filter: blur(40px); opacity:.55; }
        .tdna-glow-a{ width:260px; height:260px; left:12%; top:18%; background:rgba(16,185,129,.16); animation: tdnaFloat 6s ease-in-out infinite; }
        .tdna-glow-b{ width:240px; height:240px; right:12%; bottom:18%; background:rgba(220,38,38,.08); animation: tdnaFloat 7s ease-in-out infinite reverse; }
        @keyframes tdnaFloat { 0%,100%{ transform:translateY(0px)} 50%{ transform:translateY(-14px)} }
        .tdna-card{ position:relative; width:min(560px, calc(100vw - 32px)); padding:34px 28px 28px; border:1px solid #e2e8f0; border-radius:28px; background: linear-gradient(180deg, rgba(255,255,255,.98), rgba(248,250,252,.98)); box-shadow: 0 20px 60px rgba(15,23,42,.10), 0 2px 8px rgba(15,23,42,.04); text-align:center; overflow:hidden; }
        .tdna-card:before{ content:""; position:absolute; inset:-1px; border-radius:28px; padding:1px; background: linear-gradient(120deg, rgba(5,150,105,.25), rgba(15,23,42,.06), rgba(220,38,38,.18)); -webkit-mask: linear-gradient(#000 0 0) content-box, linear-gradient(#000 0 0); -webkit-mask-composite: xor; mask-composite: exclude; pointer-events:none; }
        .tdna-logo-wrap{ position:relative; width:240px; height:160px; margin:0 auto 10px; display:flex; align-items:center; justify-content:center; }
        .tdna-ring{ position:absolute; border-radius:999px; border:1px solid rgba(15,23,42,.10); }
        .tdna-ring-1{ width:220px; height:220px; animation: tdnaSpin 10s linear infinite; border-top-color: rgba(5,150,105,.75); border-right-color: rgba(5,150,105,.12); }
        .tdna-ring-2{ width:170px; height:170px; animation: tdnaSpinReverse 7s linear infinite; border-bottom-color: rgba(220,38,38,.45); border-left-color: rgba(220,38,38,.08); }
        .tdna-ring-3{ width:260px; height:260px; animation: tdnaPulse 2.4s ease-in-out infinite; border-color: rgba(15,23,42,.08); }
        @keyframes tdnaSpin { to { transform: rotate(360deg); } }
        @keyframes tdnaSpinReverse { to { transform: rotate(-360deg); } }
        @keyframes tdnaPulse { 0%,100%{ transform:scale(.96); opacity:.45 } 50%{ transform:scale(1.03); opacity:.9 } }
        .tdna-logo-core{ position:relative; width:220px; height:120px; display:flex; align-items:center; justify-content:center; border-radius:18px; }
        .tdna-helix{ width:220px; height:120px; filter: drop-shadow(0 0 8px rgba(5,150,105,.10)); }
        .tdna-strand{ fill:none; stroke-width:2.6; stroke-linecap:round; filter:url(#tdnaGlow); stroke-dasharray: 260; stroke-dashoffset: 260; animation: tdnaDraw 2.2s ease-in-out infinite; }
        .tdna-strand-a{ stroke:url(#tdnaG1); } .tdna-strand-b{ stroke:url(#tdnaG2); animation-delay:.2s; }
        @keyframes tdnaDraw { 0%{ stroke-dashoffset: 260; opacity:.55 } 45%{ stroke-dashoffset: 0; opacity:1 } 100%{ stroke-dashoffset: -260; opacity:.55 } }
        .tdna-rung line{ stroke: rgba(71,85,105,.28); stroke-width:1; }
        .tdna-rung{ animation: tdnaRung 1.8s ease-in-out infinite; transform-origin:center; }
        @keyframes tdnaRung { 0%,100%{ opacity:.25 } 50%{ opacity:.9 } }
        .tdna-node.up{ fill:#059669; } .tdna-node.down{ fill:#dc2626; }
        .tdna-pulse-dot{ fill:#10b981; filter:url(#tdnaGlow); } .tdna-pulse-dot-b{ fill:#ef4444; }
        .tdna-brand-kicker{ margin-top:4px; font-size:11px; letter-spacing:.28em; text-transform:uppercase; color:#475569; font-family:'Inter',sans-serif; font-weight:600; }
        .tdna-title{ margin-top:10px; font-size:40px; line-height:1; font-weight:700; color:#0f172a; font-family:'Plus Jakarta Sans','Inter',sans-serif; letter-spacing:-0.02em; }
        .tdna-title-italic{ color:#334155; font-style:italic; font-weight:600; }
        .tdna-message{ margin-top:16px; font-size:16px; color:#0f172a; font-weight:600; font-family:'Inter',sans-serif; }
        .tdna-submessage{ margin-top:8px; min-height:20px; font-size:13px; color:#475569; transition: opacity .25s ease; animation: tdnaTextFade .9s ease; font-family:'Inter',sans-serif; }
        @keyframes tdnaTextFade { from{ opacity:.25; transform: translateY(2px)} to{ opacity:1; transform: translateY(0)} }
        .tdna-bars{ display:flex; align-items:flex-end; justify-content:center; gap:8px; height:72px; margin:20px auto 18px; }
        .tdna-bar-wrap{ position:relative; width:8px; height:60px; display:flex; align-items:flex-end; justify-content:center; animation: tdnaBarFloat 1.8s ease-in-out infinite; }
        .tdna-wick{ position:absolute; bottom:0; width:2px; border-radius:2px; opacity:.75; }
        .tdna-body{ position:relative; width:8px; border-radius:2px; box-shadow:0 0 10px rgba(15,23,42,.06); }
        .tdna-wick.up, .tdna-body.up{ background: linear-gradient(180deg, #34d399, #059669); }
        .tdna-wick.down, .tdna-body.down{ background: linear-gradient(180deg, #f87171, #dc2626); }
        @keyframes tdnaBarFloat { 0%,100%{ transform: translateY(0) scaleY(.92); opacity:.65 } 50%{ transform: translateY(-4px) scaleY(1); opacity:1 } }
        .tdna-progress-track{ width:100%; height:4px; border-radius:999px; background:#e2e8f0; overflow:hidden; position:relative; }
        .tdna-progress-fill{ width:40%; height:100%; border-radius:999px; background: linear-gradient(90deg, rgba(5,150,105,0), rgba(5,150,105,.95), rgba(15,23,42,.75), rgba(5,150,105,0)); animation: tdnaProgress 1.2s ease-in-out infinite; box-shadow: 0 0 14px rgba(5,150,105,.20); }
        @keyframes tdnaProgress { 0%{ transform: translateX(-120%) } 100%{ transform: translateX(320%) } }
        .tdna-foot{ margin-top:14px; font-size:10px; letter-spacing:.22em; text-transform:uppercase; color:#64748b; font-family:'Inter',sans-serif; font-weight:600; }
        @media (max-width: 480px){ .tdna-card{ padding:28px 18px 22px; } .tdna-title{ font-size:34px; } .tdna-logo-wrap, .tdna-helix{ width:190px; } .tdna-bars{ gap:6px; } }
      `}</style>
    </div>
  );
}
