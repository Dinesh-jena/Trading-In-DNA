import { useEffect, useState } from "react";
import api from "../../api/axios";
import { useSocket } from "../../context/SocketContext";

const IST_TZ = "Asia/Kolkata";

function formatIstDate(d) {
  return new Intl.DateTimeFormat("en-IN", {
    timeZone: IST_TZ,
    day: "2-digit",
    month: "short",
    year: "numeric",
  }).format(d);
}

function formatIstTime(d) {
  return new Intl.DateTimeFormat("en-IN", {
    timeZone: IST_TZ,
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
    hour12: false,
  }).format(d);
}

const FALLBACK = [
  { key: "NIFTY", label: "NIFTY 50", price: 22450, change: 0, changePercent: 0, isPositive: true },
  { key: "BANKNIFTY", label: "BANK NIFTY", price: 47850, change: 0, changePercent: 0, isPositive: true },
  { key: "SENSEX", label: "SENSEX", price: 73950, change: 0, changePercent: 0, isPositive: true },
  { key: "FINNIFTY", label: "FIN NIFTY", price: 21200, change: 0, changePercent: 0, isPositive: true },
  { key: "INDIAVIX", label: "INDIA VIX", price: 13.2, change: 0, changePercent: 0, isPositive: false },
];

export default function MarketTicker() {
  const { socket } = useSocket();
  const [items, setItems] = useState(FALLBACK);
  const [status, setStatus] = useState("CLOSED");
  const [updatedAt, setUpdatedAt] = useState(null);
  const [mode, setMode] = useState("mock");
  const [source, setSource] = useState("");
  const [now, setNow] = useState(() => new Date());

  useEffect(() => {
    const id = setInterval(() => setNow(new Date()), 1000);
    return () => clearInterval(id);
  }, []);

  useEffect(() => {
    let mounted = true;
    api.get("/market/ticker")
      .then(({ data }) => {
        if (!mounted) return;
        if (data?.items?.length) setItems(data.items);
        if (data?.marketStatus) setStatus(data.marketStatus);
        setUpdatedAt(data?.updatedAt || null);
        if (data?.mode) setMode(data.mode);
        if (data?.source) setSource(data.source);
      })
      .catch(() => {});
    return () => { mounted = false; };
  }, []);

  useEffect(() => {
    if (!socket) return;
    const onTick = (payload) => {
      if (payload?.items?.length) setItems(payload.items);
      if (payload?.marketStatus) setStatus(payload.marketStatus);
      setUpdatedAt(payload?.updatedAt || new Date().toISOString());
      if (payload?.mode) setMode(payload.mode);
      if (payload?.source) setSource(payload.source);
    };
    socket.on("ticker_update", onTick);
    return () => socket.off("ticker_update", onTick);
  }, [socket]);

  const loop = [...items, ...items];
  // Actual exchange quote timestamp (IST), different from our poll time
  const quoteTime = items.map((i) => i.marketTime).filter(Boolean).sort().pop() || null;
  const istTime = (v) => (v ? formatIstTime(new Date(v)) : "--:--:--");
  const istDate = (v) => (v ? formatIstDate(new Date(v)) : "-");

  return (
    <div className="border-b border-line bg-[#0b0f15]">
      <div className="h-10 flex items-center overflow-hidden">
        <div className="shrink-0 px-3 sm:px-4 h-full flex items-center gap-2 border-r border-line bg-[#0b0f15] z-10">
          <span className={`w-2 h-2 rounded-full ${status === "OPEN" ? "bg-emerald-400 animate-pulse" : "bg-zinc-500"}`} />
          <span className="text-[10px] tracking-[0.18em] uppercase text-zinc-400">Market {status}</span>
        </div>
        <div className="relative flex-1 overflow-hidden">
          <div className="ticker-track flex items-center gap-8 whitespace-nowrap px-4 min-w-max">
            {loop.map((it, idx) => {
              const positive = Number(it.change) >= 0;
              return (
                <div key={`${it.key}-${idx}`} className="flex items-center gap-2 text-xs">
                  <span className="text-zinc-300 font-medium">{it.label}</span>
                  <span className="text-white tabular-nums">{Number(it.price).toLocaleString("en-IN", { maximumFractionDigits: 2 })}</span>
                  <span className={`${positive ? "text-emerald-400" : "text-rose-400"} tabular-nums`}>
                    {positive ? "▲" : "▼"} {Math.abs(Number(it.change || 0)).toFixed(2)} ({Math.abs(Number(it.changePercent || 0)).toFixed(2)}%)
                  </span>
                </div>
              );
            })}
          </div>
        </div>
        <div
          className="shrink-0 px-3 sm:px-4 h-full flex items-center gap-2 sm:gap-3 border-l border-line bg-[#0b0f15] z-10 text-[10px] sm:text-[11px] text-zinc-400"
          title={`${source || mode} | Quote: ${istDate(quoteTime)} ${istTime(quoteTime)} IST | Polled: ${istTime(updatedAt)} IST`}
        >
          <span className={`hidden md:inline-flex px-1.5 py-0.5 rounded border ${mode === "yahoo_live" || mode === "nse_live" || mode === "provider_upstox" || mode === "provider_angelone" ? "border-emerald-500/30 text-emerald-300 bg-emerald-500/10" : "border-zinc-600 text-zinc-400 bg-white/5"}`}>
            {mode === "provider_angelone" ? "ANGEL ONE LIVE" : mode === "provider_upstox" ? "UPSTOX LIVE" : mode === "nse_live" ? "NSE LIVE*" : mode === "yahoo_live" ? "LIVE FEED*" : mode === "mock" ? "DEMO" : mode.toUpperCase()}
          </span>
          <div className="flex items-center gap-1.5 sm:gap-2 tabular-nums whitespace-nowrap">
            <span className="text-zinc-500">{formatIstDate(now)}</span>
            <span className="text-zinc-200 font-medium">{formatIstTime(now)}</span>
            <span className="hidden sm:inline text-zinc-500">IST</span>
          </div>
        </div>
      </div>
    </div>
  );
}
