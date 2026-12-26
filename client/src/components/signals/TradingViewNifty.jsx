import { useCallback, useEffect, useRef, useState } from "react";
import api from "../../api/axios";
import { useSocket } from "../../context/SocketContext";

const INDEX_OPTIONS = [
  { key: "NIFTY", label: "NIFTY 50", tv: "NSE:NIFTY" },
  { key: "BANKNIFTY", label: "BANK NIFTY", tv: "NSE:BANKNIFTY" },
  { key: "SENSEX", label: "SENSEX", tv: "BSE:SENSEX" },
  { key: "FINNIFTY", label: "FIN NIFTY", tv: "NSE:FINNIFTY" },
  { key: "INDIAVIX", label: "INDIA VIX", tv: "NSE:INDIAVIX" },
];

const INTERVALS = [
  { key: "1m", label: "1 Min", yahoo: "1m", intraday: true, maxRange: "5d" },
  { key: "5m", label: "5 Min", yahoo: "5m", intraday: true, maxRange: "1mo" },
  { key: "15m", label: "15 Min", yahoo: "15m", intraday: true, maxRange: "1mo" },
  { key: "30m", label: "30 Min", yahoo: "30m", intraday: true, maxRange: "1mo" },
  { key: "1h", label: "1 Hour", yahoo: "60m", intraday: true, maxRange: "1y" },
  { key: "1d", label: "1 Day", yahoo: "1d", intraday: false, maxRange: "20y" },
  { key: "1wk", label: "1 Week", yahoo: "1wk", intraday: false, maxRange: "20y" },
  { key: "1mo", label: "1 Month", yahoo: "1mo", intraday: false, maxRange: "20y" },
];
const TV_INTERVAL = { "1m": "1", "5m": "5", "15m": "15", "30m": "30", "60m": "60", "1d": "D", "1wk": "W", "1mo": "M" };

const IST_TZ = "Asia/Kolkata";

function formatIstTime(tsSec) {
  return new Intl.DateTimeFormat("en-IN", {
    timeZone: IST_TZ,
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  }).format(new Date(tsSec * 1000));
}

function formatIstTickMark(tsSec, tickMarkType, TickMarkType) {
  const d = new Date(tsSec * 1000);
  const opts =
    tickMarkType === TickMarkType?.Year
      ? { year: "numeric" }
      : tickMarkType === TickMarkType?.Month
        ? { month: "short", year: "2-digit" }
        : tickMarkType === TickMarkType?.DayOfMonth
          ? { day: "2-digit", month: "short" }
          : { hour: "2-digit", minute: "2-digit", hour12: false };
  return new Intl.DateTimeFormat("en-IN", { timeZone: IST_TZ, ...opts }).format(d);
}

function calcEma(bars, period) {
  const k = 2 / (period + 1);
  let ema = null;
  const out = [];
  for (const b of bars) {
    const v = Number(b.close);
    if (!Number.isFinite(v)) continue;
    ema = ema == null ? v : v * k + ema * (1 - k);
    out.push({ time: b.time, value: Number(ema.toFixed(2)) });
  }
  return out;
}

function CandleChart({ data, dataRef, height, showVolume, showEma20, showEma50, levels }) {
  const containerRef = useRef(null);
  const chartRef = useRef(null);
  const seriesRef = useRef(null);
  const volumeRef = useRef(null);
  const ema20Ref = useRef(null);
  const ema50Ref = useRef(null);
  const levelLinesRef = useRef([]);

  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;
    let chart = null;
    let observer = null;
    let cancelled = false;

    import("lightweight-charts").then(({ createChart, ColorType, CrosshairMode, TickMarkType }) => {
      if (cancelled || !containerRef.current) return;
      chart = createChart(el, {
        width: el.clientWidth,
        height,
        layout: {
          background: { type: ColorType.Solid, color: "#0a0c10" },
          textColor: "#8a93a3",
          fontFamily: "DM Sans, system-ui, sans-serif",
          fontSize: 11,
        },
        grid: {
          vertLines: { color: "rgba(42,46,57,0.35)" },
          horzLines: { color: "rgba(42,46,57,0.35)" },
        },
        crosshair: {
          mode: CrosshairMode.Normal,
          vertLine: { color: "#525b6b", style: 3, labelBackgroundColor: "#232a36" },
          horzLine: { color: "#525b6b", style: 3, labelBackgroundColor: "#232a36" },
        },
        rightPriceScale: { borderColor: "#232a36", scaleMargins: { top: 0.08, bottom: 0.2 } },
        timeScale: {
          borderColor: "#232a36",
          timeVisible: true,
          secondsVisible: false,
          rightOffset: 6,
          tickMarkFormatter: (time, tickMarkType) => formatIstTickMark(time, tickMarkType, TickMarkType),
        },
        localization: {
          locale: "en-IN",
          timeFormatter: (t) => formatIstTime(typeof t === "number" ? t : (t?.timestamp ?? 0)),
        },
        handleScroll: true,
        handleScale: true,
      });
      const series = chart.addCandlestickSeries({
        upColor: "#34d399",
        downColor: "#fb7185",
        borderUpColor: "#34d399",
        borderDownColor: "#fb7185",
        wickUpColor: "#34d399",
        wickDownColor: "#fb7185",
      });
      const volume = chart.addHistogramSeries({
        priceFormat: { type: "volume" },
        priceScaleId: "vol",
      });
      chart.priceScale("vol").applyOptions({ scaleMargins: { top: 0.82, bottom: 0 } });
      const ema20 = chart.addLineSeries({ color: "#60a5fa", lineWidth: 1, priceLineVisible: false, lastValueVisible: false });
      const ema50 = chart.addLineSeries({ color: "#f59e0b", lineWidth: 1, priceLineVisible: false, lastValueVisible: false });

      chartRef.current = chart;
      seriesRef.current = series;
      volumeRef.current = volume;
      ema20Ref.current = ema20;
      ema50Ref.current = ema50;

      const bars = dataRef?.current || [];
      if (bars.length) {
        series.setData(bars);
        volume.setData(bars.map((b) => ({ time: b.time, value: Number(b.volume || 0), color: b.close >= b.open ? "rgba(52,211,153,0.35)" : "rgba(251,113,133,0.35)" })));
        ema20.setData(calcEma(bars, 20));
        ema50.setData(calcEma(bars, 50));
        chart.timeScale().fitContent();
      }

      observer = new ResizeObserver(() => {
        if (containerRef.current) chart.applyOptions({ width: containerRef.current.clientWidth });
      });
      observer.observe(el);
    });

    return () => {
      cancelled = true;
      observer?.disconnect();
      chart?.remove();
      chartRef.current = null;
      seriesRef.current = null;
      volumeRef.current = null;
      ema20Ref.current = null;
      ema50Ref.current = null;
      levelLinesRef.current = [];
    };
  }, [height]);

  useEffect(() => {
    if (!seriesRef.current || !data?.length) return;
    seriesRef.current.setData(data);
    volumeRef.current?.setData(
      data.map((b) => ({ time: b.time, value: Number(b.volume || 0), color: b.close >= b.open ? "rgba(52,211,153,0.35)" : "rgba(251,113,133,0.35)" }))
    );
    ema20Ref.current?.setData(calcEma(data, 20));
    ema50Ref.current?.setData(calcEma(data, 50));
  }, [data]);

  useEffect(() => { volumeRef.current?.applyOptions({ visible: !!showVolume }); }, [showVolume]);
  useEffect(() => { ema20Ref.current?.applyOptions({ visible: !!showEma20 }); }, [showEma20]);
  useEffect(() => { ema50Ref.current?.applyOptions({ visible: !!showEma50 }); }, [showEma50]);

  useEffect(() => {
    const series = seriesRef.current;
    if (!series) return;
    for (const line of levelLinesRef.current) {
      try { series.removePriceLine(line); } catch { /* ignore */ }
    }
    levelLinesRef.current = (levels || [])
      .map((lvl) => {
        const price = Number(lvl.price);
        if (!Number.isFinite(price)) return null;
        return series.createPriceLine({
          price,
          color: lvl.color || "#f59e0b",
          lineWidth: 1,
          lineStyle: 2,
          axisLabelVisible: true,
          title: lvl.label || `Lvl ${price}`,
        });
      })
      .filter(Boolean);
  }, [levels, data]);

  return <div ref={containerRef} style={{ height, width: "100%" }} />;
}

function TradingViewEmbed({ symbol, interval, height }) {
  const ref = useRef(null);

  useEffect(() => {
    if (!ref.current) return;
    ref.current.innerHTML = "";
    const container = document.createElement("div");
    container.className = "tradingview-widget-container__widget";
    container.style.height = "100%";
    container.style.width = "100%";
    const script = document.createElement("script");
    script.type = "text/javascript";
    script.src = "https://s3.tradingview.com/external-embedding/embed-widget-advanced-chart.js";
    script.async = true;
    script.innerHTML = JSON.stringify({
      autosize: true,
      symbol,
      interval: TV_INTERVAL[interval] || "15",
      timezone: "Asia/Kolkata",
      theme: "dark",
      style: "1",
      locale: "en",
      backgroundColor: "rgba(10,12,16,1)",
      gridColor: "rgba(42,46,57,0.4)",
      hide_top_toolbar: false,
      hide_legend: false,
      allow_symbol_change: true,
      save_image: false,
      calendar: false,
      support_host: "https://www.tradingview.com",
    });
    ref.current.appendChild(container);
    ref.current.appendChild(script);
  }, [symbol, interval]);

  return <div className="tradingview-widget-container" ref={ref} style={{ height, width: "100%" }} />;
}

export default function TradingViewNifty({ symbol = "NSE:NIFTY", height = 460 }) {
  const { socket } = useSocket();
  const [tab, setTab] = useState("candles");
  const initial = INDEX_OPTIONS.find((o) => o.tv === symbol) || INDEX_OPTIONS[0];
  const [indexKey, setIndexKey] = useState(initial.key);
  const [timeframe, setTimeframe] = useState("1d");
  const [showVolume, setShowVolume] = useState(false);
  const [showEma20, setShowEma20] = useState(false);
  const [showEma50, setShowEma50] = useState(false);
  const [levels, setLevels] = useState([]);
  const [levelInput, setLevelInput] = useState("");
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [lastUpdated, setLastUpdated] = useState(null);
  const [providerStatus, setProviderStatus] = useState("");
  const seriesDataRef = useRef([]);

  const selected = INDEX_OPTIONS.find((o) => o.key === indexKey) || INDEX_OPTIONS[0];
  const activeInterval = INTERVALS.find((i) => i.key === timeframe) || INTERVALS.find((i) => i.key === "1d");
  const activeRange = { key: activeInterval.maxRange, intraday: activeInterval.intraday };

  const load = useCallback(async (silent = false) => {
    if (!silent) setLoading(true);
    try {
      const { data: res } = await api.get("/market/candles", {
        params: { symbol: indexKey, interval: activeInterval.yahoo, range: activeInterval.maxRange },
      });
      const bars = (res.candles || []).map((c) => ({
        time: c.time,
        open: c.open,
        high: c.high,
        low: c.low,
        close: c.close,
        volume: Number(c.volume || 0),
      }));
      seriesDataRef.current = bars;
      setData({ quote: res.quote, bars, source: res.source || "" });
      setLastUpdated(res.updatedAt || new Date().toISOString());
      setError("");
    } catch (e) {
      setError(e?.response?.data?.message || "Chart data unavailable");
    } finally {
      if (!silent) setLoading(false);
    }
  }, [indexKey, activeInterval.yahoo, activeInterval.maxRange]);

  useEffect(() => {
    load();
    // Auto-refresh only for intraday live view; long history is static.
    if (!activeRange.intraday) return undefined;
    const timer = window.setInterval(() => load(true), 15000);
    return () => window.clearInterval(timer);
  }, [load, activeRange.intraday]);

  // Live ticks (Upstox <1s or Yahoo poll) update the latest candle in real time.
  // Candle timestamp uses the EXCHANGE quote time (ltt), not local wall-clock.
  useEffect(() => {
    if (!socket) return;
    const onStatus = (p) => setProviderStatus(p?.status || "");
    socket.on("provider_status", onStatus);
    return () => socket.off("provider_status", onStatus);
  }, [socket]);

  useEffect(() => {
    if (!socket || tab !== "candles" || !activeRange.intraday) return;
    const intervalSecMap = { "1m": 60, "5m": 300, "15m": 900, "30m": 1800, "1h": 3600, "60m": 3600 };
    const intervalSec = intervalSecMap[timeframe] || 60;

    const applyTick = (item, ohlc = []) => {
      if (!item || !Number.isFinite(Number(item.price))) return;
      const price = Number(item.price);
      const quoteMs = item.marketTime ? new Date(item.marketTime).getTime() : Date.now();
      const tickSec = Number.isFinite(quoteMs) ? Math.floor(quoteMs / 1000) : Math.floor(Date.now() / 1000);
      const map = new Map(seriesDataRef.current.map((b) => [b.time, b]));

      // Exchange-provided OHLC bars take priority over price-only ticks
      for (const bar of ohlc || []) {
        const barMs = bar.marketTime ? new Date(bar.marketTime).getTime() : null;
        const rawSec = barMs ? Math.floor(barMs / 1000) : Number(bar.time);
        if (!Number.isFinite(rawSec)) continue;
        const bucket = Math.floor(rawSec / intervalSec) * intervalSec;
        const prev = map.get(bucket);
        map.set(bucket, prev
          ? {
              ...prev,
              open: Number(bar.open ?? prev.open),
              high: Math.max(prev.high, Number(bar.high ?? price)),
              low: Math.min(prev.low, Number(bar.low ?? price)),
              close: Number(bar.close ?? price),
            }
          : {
              time: bucket,
              open: Number(bar.open ?? price),
              high: Number(bar.high ?? price),
              low: Number(bar.low ?? price),
              close: Number(bar.close ?? price),
            });
      }

      const bucket = Math.floor(tickSec / intervalSec) * intervalSec;
      const last = map.get(bucket);
      map.set(bucket, last
        ? { ...last, high: Math.max(last.high, price), low: Math.min(last.low, price), close: price }
        : { time: bucket, open: price, high: price, low: price, close: price });

      const bars = [...map.values()].sort((a, b) => a.time - b.time).slice(-1500);
      seriesDataRef.current = bars;
      setData((prev) => prev ? {
        ...prev,
        quote: {
          ...(prev.quote || {}),
          price,
          change: item.change ?? prev.quote?.change,
          changePercent: item.changePercent ?? prev.quote?.changePercent,
          high: Math.max(Number(prev.quote?.high || 0), price),
          low: Math.min(Number(prev.quote?.low || price), price),
          marketTime: item.marketTime || prev.quote?.marketTime,
        },
        bars,
      } : prev);
      setLastUpdated(item.marketTime || new Date().toISOString());
    };

    const onTicker = (payload) => {
      const item = (payload?.items || []).find((i) => i.key === indexKey);
      applyTick(item);
    };
    const onChartTick = (payload) => {
      const item = (payload?.items || []).find((i) => i.key === indexKey);
      applyTick(item, item?.ohlc || []);
    };

    socket.on("ticker_update", onTicker);
    socket.on("chart_tick", onChartTick);
    return () => {
      socket.off("ticker_update", onTicker);
      socket.off("chart_tick", onChartTick);
    };
  }, [socket, indexKey, timeframe, tab, activeRange.intraday]);

  const quote = data?.quote;
  const up = Number(quote?.change) >= 0;
  const tvInterval = TV_INTERVAL[timeframe] || "15";
  const sourceStr = String(data?.source || "");
  const isNseDirect = sourceStr.includes("NSE India direct");
  const isBrokerLive =
    (sourceStr.includes("Upstox") || sourceStr.includes("Angel One")) &&
    !sourceStr.toLowerCase().includes("fallback") &&
    (providerStatus === "OPEN" || providerStatus === "CONNECTED" || !providerStatus);
  const brokerBadge = sourceStr.includes("Angel One") ? "ANGEL ONE LIVE" : "UPSTOX LIVE";

  return (
    <div className="card overflow-hidden">
      <div className="px-4 py-3 border-b border-line flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <div className="flex items-center gap-2 flex-wrap">
            <span className="text-sm font-medium text-white">{selected.label} Live Chart</span>
            <span className="pill border-emerald-500/30 bg-emerald-500/10 text-emerald-300 text-[10px]">
              <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-pulse mr-1.5" />
              {isBrokerLive ? brokerBadge : isNseDirect ? "NSE LIVE*" : "LIVE FEED*"}
            </span>
          </div>
          {quote ? (
            <div className="mt-1 flex items-center gap-2 text-xs">
              <span className="text-white font-semibold tabular-nums">{quote.price.toLocaleString("en-IN")}</span>
              <span className={`${up ? "text-emerald-400" : "text-rose-400"} tabular-nums`}>
                {up ? "▲" : "▼"} {Math.abs(quote.change).toFixed(2)} ({Math.abs(quote.changePercent).toFixed(2)}%)
              </span>
              <span className="text-zinc-500">H {quote.high} · L {quote.low}</span>
            </div>
          ) : (
            <div className="text-xs text-zinc-500 mt-1">OHLC chart from market feed</div>
          )}
        </div>

        <div className="flex items-center gap-2 flex-wrap">
          <select className="select w-auto py-1.5 text-xs" value={indexKey} onChange={(e) => setIndexKey(e.target.value)} aria-label="Select index">
            {INDEX_OPTIONS.map((o) => <option key={o.key} value={o.key}>{o.label}</option>)}
          </select>
          <select className="select w-auto py-1.5 text-xs" value={timeframe} onChange={(e) => setTimeframe(e.target.value)} aria-label="Select timeframe">
            {INTERVALS.map((i) => <option key={i.key} value={i.key}>{i.label}</option>)}
          </select>
          <div className="flex rounded-lg border border-line bg-panel2 p-0.5">
            <button onClick={() => setTab("candles")} className={`px-2.5 py-1 rounded-md text-xs ${tab === "candles" ? "bg-white text-black font-medium" : "text-zinc-400 hover:text-white"}`}>Live Candles</button>
            <button onClick={() => setTab("tradingview")} className={`px-2.5 py-1 rounded-md text-xs ${tab === "tradingview" ? "bg-white text-black font-medium" : "text-zinc-400 hover:text-white"}`}>TradingView</button>
          </div>
          {tab === "candles" && <button onClick={() => load()} className="btn-secondary px-2.5 py-1.5 text-xs">Refresh</button>}
        </div>
      </div>

      {tab === "candles" ? (
        <div className="relative">
          <div className="px-4 py-2 border-b border-line flex flex-wrap items-center gap-2 text-xs">
            <span className="text-zinc-500">Indicators:</span>
            <button onClick={() => setShowEma20((v) => !v)} className={`px-2 py-1 rounded border ${showEma20 ? "border-blue-400/40 bg-blue-500/10 text-blue-300" : "border-line text-zinc-400"}`}>EMA 20</button>
            <button onClick={() => setShowEma50((v) => !v)} className={`px-2 py-1 rounded border ${showEma50 ? "border-amber-400/40 bg-amber-500/10 text-amber-300" : "border-line text-zinc-400"}`}>EMA 50</button>
            <button onClick={() => setShowVolume((v) => !v)} className={`px-2 py-1 rounded border ${showVolume ? "border-emerald-400/40 bg-emerald-500/10 text-emerald-300" : "border-line text-zinc-400"}`}>Volume</button>
            <span className="text-zinc-600">|</span>
            <span className="text-zinc-500">Level:</span>
            <input
              value={levelInput}
              onChange={(e) => setLevelInput(e.target.value)}
              placeholder="e.g. 25200"
              className="input w-28 py-1 text-xs"
            />
            <button
              onClick={() => {
                const p = Number(levelInput);
                if (!Number.isFinite(p) || p <= 0) return;
                setLevels((prev) => [...prev.filter((l) => l.price !== p), { price: p, label: `L ${p}`, color: "#f59e0b" }]);
                setLevelInput("");
              }}
              className="btn-secondary px-2 py-1 text-xs"
            >Add</button>
            {levels.length > 0 && (
              <button onClick={() => setLevels([])} className="px-2 py-1 text-xs text-zinc-400 hover:text-white">Clear levels</button>
            )}
            {levels.slice(-3).map((l) => (
              <span key={l.price} className="px-2 py-0.5 rounded bg-amber-500/10 text-amber-300 border border-amber-500/20">{l.price}</span>
            ))}
          </div>
          {loading && !data && <div className="absolute inset-0 z-10 flex items-center justify-center bg-bg/70 text-sm text-zinc-400">Loading chart...</div>}
          {error && <div className="absolute top-14 left-3 right-3 z-10 rounded-lg border border-rose-500/30 bg-rose-500/10 px-3 py-2 text-xs text-rose-200">{error}</div>}
          <CandleChart data={data?.bars || []} dataRef={seriesDataRef} height={height} showVolume={showVolume} showEma20={showEma20} showEma50={showEma50} levels={levels} />
        </div>
      ) : (
        <TradingViewEmbed symbol={selected.tv} interval={activeInterval.yahoo} height={height} />
      )}

      <div className="px-4 py-2 border-t border-line flex items-center justify-between text-[11px] text-zinc-500">
        <span>
          {activeRange.intraday
            ? `${isBrokerLive ? (sourceStr.includes("Angel One") ? "Angel One live" : "Upstox live") : "Live feed"} · intraday history limited by source (1m~5D, 5m/15m/30m~1M, 1H~1Y).`
            : "Full available history loaded (Max). Candle size changes by selected timeframe."}
        </span>
        <span className="hidden sm:inline">
          {tab === "candles"
            ? (() => {
                const t = quote?.marketTime || lastUpdated;
                return t
                  ? `Quote: ${new Date(t).toLocaleDateString("en-IN", { timeZone: "Asia/Kolkata", day: "2-digit", month: "short", year: "numeric" })} ${new Date(t).toLocaleTimeString("en-IN", { timeZone: "Asia/Kolkata", hour: "2-digit", minute: "2-digit", second: "2-digit", hour12: false })} IST`
                  : "Waiting for quote...";
              })()
            : `TradingView ${selected.tv} · ${tvInterval}m`}
        </span>
      </div>
    </div>
  );
}
