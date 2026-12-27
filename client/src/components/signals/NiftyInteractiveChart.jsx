import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import api from "../../api/axios";
import { useSocket } from "../../context/SocketContext";
import { calculateTimeframeStats } from "../../utils/calculateTimeframeStats";

const INDEX_OPTIONS = [
  { key: "NIFTY", label: "NIFTY 50", symbol: "NIFTY50" },
  { key: "BANKNIFTY", label: "BANK NIFTY", symbol: "BANKNIFTY" },
  { key: "SENSEX", label: "SENSEX", symbol: "SENSEX" },
];

const TIMEFRAMES = [
  // Max available history per timeframe (source/Yahoo interval limits apply).
  { key: "1m", label: "1m", interval: "1m", range: "7d", intraday: true, window: "1m" },      // max available (~7 days)
  { key: "5m", label: "5m", interval: "5m", range: "60d", intraday: true, window: "5m" },     // max available (~60 days)
  { key: "15m", label: "15m", interval: "15m", range: "60d", intraday: true, window: "15m" },  // max available (~60 days)
  { key: "30m", label: "30m", interval: "30m", range: "60d", intraday: true, window: "30m" },  // max available (~60 days)
  { key: "1h", label: "1H", interval: "60m", range: "2y", intraday: true, window: "1h" },     // max available (~730 days)
  { key: "1d", label: "1D", interval: "1d", range: "max", intraday: false, window: "1d" },     // full history
  { key: "1w", label: "1W", interval: "1wk", range: "max", intraday: false, window: "1w" },    // full history
  { key: "1M", label: "1M", interval: "1mo", range: "max", intraday: false, window: "1M" },    // full history
];

const LEVEL_TYPES = [
  { key: "support", label: "Support", color: "#34d399", lineStyle: "solid" },
  { key: "resistance", label: "Resistance", color: "#fb7185", lineStyle: "solid" },
  { key: "entry", label: "Entry / Breakout", color: "#60a5fa", lineStyle: "solid" },
  { key: "sl", label: "Stop Loss", color: "#f97316", lineStyle: "dashed" },
  { key: "target", label: "Target", color: "#2dd4bf", lineStyle: "dashed" },
  { key: "custom", label: "Custom Note", color: "#f59e0b", lineStyle: "solid" },
];

const IST_TZ = "Asia/Kolkata";

function formatIstTime(tsSec) {
  return new Intl.DateTimeFormat("en-IN", { timeZone: IST_TZ, hour: "2-digit", minute: "2-digit", hour12: false }).format(new Date(tsSec * 1000));
}
function formatIstTickMark(tsSec, tickMarkType, TickMarkType) {
  const d = new Date(tsSec * 1000);
  const opts =
    tickMarkType === TickMarkType?.Year ? { year: "numeric" }
      : tickMarkType === TickMarkType?.Month ? { month: "short", year: "2-digit" }
      : tickMarkType === TickMarkType?.DayOfMonth ? { day: "2-digit", month: "short" }
      : { hour: "2-digit", minute: "2-digit", hour12: false };
  return new Intl.DateTimeFormat("en-IN", { timeZone: IST_TZ, ...opts }).format(d);
}

function playAlertSound() {
  try {
    const Ctx = window.AudioContext || window.webkitAudioContext;
    if (!Ctx) return;
    const ctx = new Ctx();
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = "sine";
    osc.frequency.value = 880;
    gain.gain.value = 0.04;
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start();
    osc.stop(ctx.currentTime + 0.18);
    setTimeout(() => ctx.close?.(), 300);
  } catch {}
}

function typeMeta(type) {
  return LEVEL_TYPES.find((t) => t.key === type) || LEVEL_TYPES[LEVEL_TYPES.length - 1];
}

function toChartLineStyle(style, LineStyle) {
  if (!LineStyle) return 0;
  if (style === "dashed") return LineStyle.Dashed;
  if (style === "dotted") return LineStyle.Dotted;
  return LineStyle.Solid;
}

export default function NiftyInteractiveChart({ symbol = "NSE:NIFTY", height = 500 }) {
  const { socket } = useSocket();
  const initial = INDEX_OPTIONS.find((o) => o.key === symbol?.replace("NSE:", "").replace("BSE:", "")) || INDEX_OPTIONS[0];
  const [indexKey, setIndexKey] = useState(initial.key);
  const [timeframe, setTimeframe] = useState("1d");
  const [data, setData] = useState({ quote: null, bars: [], source: "" });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [lastUpdated, setLastUpdated] = useState(null);

  const [levels, setLevels] = useState([]);
  const [addMode, setAddMode] = useState(false);
  const [pendingLevel, setPendingLevel] = useState(null); // {price, type, label}
  const [levelBusy, setLevelBusy] = useState(false);
  const [levelMsg, setLevelMsg] = useState("");
  const [levelErr, setLevelErr] = useState("");
  const [toasts, setToasts] = useState([]);
  const [selectedLevelId, setSelectedLevelId] = useState(null);
  const [hoveredCandle, setHoveredCandle] = useState(null);
  const [pinnedCandle, setPinnedCandle] = useState(null);
  const [chartTheme, setChartTheme] = useState("dark"); // dark | light
  const [drawTool, setDrawTool] = useState("none"); // none | hline | trend
  const [trendDraft, setTrendDraft] = useState(null); // {time, price}
  const [trendLines, setTrendLines] = useState([]); // [{id, points:[{time,price},{time,price}]}]
  const [selectedTrendLineId, setSelectedTrendLineId] = useState(null);
  const [editingTrendPoint, setEditingTrendPoint] = useState(null); // {id, pointIndex:0|1}

  const containerRef = useRef(null);
  const chartRef = useRef(null);
  const seriesRef = useRef(null);
  const lineStyleRef = useRef(null);
  const linesMapRef = useRef(new Map());
  const trendSeriesMapRef = useRef(new Map());
  const trendPreviewSeriesRef = useRef(null);
  const dataRef = useRef([]);
  const drawToolRef = useRef("none");
  const trendDraftRef = useRef(null);
  const selectedTrendLineIdRef = useRef(null);
  const editingTrendPointRef = useRef(null);
  const trendLinesRef = useRef([]);
  useEffect(() => { trendLinesRef.current = trendLines; }, [trendLines]);
  const addModeRef = useRef(false);
  const lastPriceRef = useRef(null);
  const triggeredRef = useRef(new Set());
  const levelsRef = useRef([]);
  const deleteLevelRef = useRef(async () => {});
  const fitNextLoadRef = useRef(true);
  useEffect(() => { levelsRef.current = levels; }, [levels]);

  const selectedIndex = INDEX_OPTIONS.find((o) => o.key === indexKey) || INDEX_OPTIONS[0];
  const selectedTf = TIMEFRAMES.find((t) => t.key === timeframe) || TIMEFRAMES[5];

  const THEME_OPTS = {
    dark: {
      layout: { background: { color: "#0a0c10" }, textColor: "#8a93a3" },
      grid: { vertLines: { color: "rgba(42,46,57,0.35)" }, horzLines: { color: "rgba(42,46,57,0.35)" } },
      crosshair: { vertLine: { color: "#525b6b", labelBackgroundColor: "#232a36" }, horzLine: { color: "#525b6b", labelBackgroundColor: "#232a36" } },
      rightPriceScale: { borderColor: "#232a36" },
      timeScale: { borderColor: "#232a36" },
      up: "#34d399", down: "#fb7185",
    },
    light: {
      layout: { background: { color: "#FFFFFF" }, textColor: "#111827" },
      grid: { vertLines: { color: "#F1F5F9" }, horzLines: { color: "#F1F5F9" } },
      crosshair: { vertLine: { color: "#64748B", labelBackgroundColor: "#0F172A" }, horzLine: { color: "#64748B", labelBackgroundColor: "#0F172A" } },
      rightPriceScale: { borderColor: "#E2E8F0" },
      timeScale: { borderColor: "#E2E8F0" },
      up: "#059669", down: "#DC2626",
    },
  };

  useEffect(() => { addModeRef.current = addMode; }, [addMode]);
  useEffect(() => { drawToolRef.current = drawTool; }, [drawTool]);
  useEffect(() => { trendDraftRef.current = trendDraft; }, [trendDraft]);
  useEffect(() => { selectedTrendLineIdRef.current = selectedTrendLineId; }, [selectedTrendLineId]);
  useEffect(() => { editingTrendPointRef.current = editingTrendPoint; }, [editingTrendPoint]);

  useEffect(() => {
    const onKeyDown = (e) => {
      const tag = (document.activeElement?.tagName || '').toLowerCase();
      if (tag === 'input' || tag === 'textarea' || tag === 'select' || document.activeElement?.isContentEditable) return;

      if (e.key === 'Escape') {
        setEditingTrendPoint(null);
        setSelectedTrendLineId(null);
        setTrendDraft(null);
        try { trendPreviewSeriesRef.current?.setData([]); } catch {}
        return;
      }

      if (e.key !== 'Delete' && e.key !== 'Backspace') return;
      if (selectedLevelId) {
        e.preventDefault();
        deleteLevelRef.current(selectedLevelId);
        setSelectedLevelId(null);
        return;
      }
      if (selectedTrendLineIdRef.current) {
        e.preventDefault();
        const id = selectedTrendLineIdRef.current;
        setTrendLines((prev) => prev.filter((x) => x.id !== id));
        setSelectedTrendLineId(null);
        if (editingTrendPointRef.current?.id === id) setEditingTrendPoint(null);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [selectedLevelId]);

  const showToast = useCallback((text, tone = "info") => {
    const id = `${Date.now()}-${Math.random()}`;
    setToasts((t) => [...t, { id, text, tone }]);
    setTimeout(() => setToasts((t) => t.filter((x) => x.id !== id)), 4500);
  }, []);

  const loadCandles = useCallback(async (silent = false) => {
    if (!silent) setLoading(true);
    try {
      const { data: res } = await api.get("/market/candles", {
        params: { symbol: indexKey, interval: selectedTf.interval, range: selectedTf.range },
      });
      const bars = (res.candles || []).map((c) => ({
        time: c.time,
        open: c.open,
        high: c.high,
        low: c.low,
        close: c.close,
        volume: Number(c.volume || 0),
      }));
      dataRef.current = bars;
      setData({ quote: res.quote || null, bars, source: res.source || "" });
      setLastUpdated(res.updatedAt || new Date().toISOString());
      setError("");
    } catch (e) {
      setError(e?.response?.data?.message || "Chart data unavailable");
    } finally {
      if (!silent) setLoading(false);
    }
  }, [indexKey, selectedTf.interval, selectedTf.range]);

  useEffect(() => { fitNextLoadRef.current = true; loadCandles(); setPinnedCandle(null); setHoveredCandle(null); }, [loadCandles]);
  useEffect(() => {
    if (!selectedTf.intraday) return undefined;
    const t = window.setInterval(() => loadCandles(true), 15000);
    return () => window.clearInterval(t);
  }, [loadCandles, selectedTf.intraday]);

  // Load saved chart levels
  const loadLevels = useCallback(async () => {
    try {
      const { data: res } = await api.get("/chart-levels", { params: { symbol: selectedIndex.symbol } });
      setLevels(res.items || []);
    } catch (e) {
      // non-blocking
      console.error("Load chart levels failed:", e?.response?.data?.message || e.message);
    }
  }, [selectedIndex.symbol]);

  useEffect(() => { loadLevels(); }, [loadLevels]);

  // Chart setup
  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;
    let chart = null;
    let observer = null;
    let cancelled = false;
    let clickHandler = null;

    import("lightweight-charts").then(({ createChart, ColorType, CrosshairMode, TickMarkType, LineStyle }) => {
      if (cancelled || !containerRef.current) return;
      lineStyleRef.current = LineStyle;
      chart = createChart(el, {
        width: el.clientWidth,
        height,
        layout: { background: { type: ColorType.Solid, color: "#0a0c10" }, textColor: "#8a93a3", fontFamily: "DM Sans, system-ui, sans-serif", fontSize: 11 },
        grid: { vertLines: { color: "rgba(42,46,57,0.35)" }, horzLines: { color: "rgba(42,46,57,0.35)" } },
        crosshair: { mode: CrosshairMode.Normal, vertLine: { color: "#525b6b", style: 3, labelBackgroundColor: "#232a36" }, horzLine: { color: "#525b6b", style: 3, labelBackgroundColor: "#232a36" } },
        rightPriceScale: { borderColor: "#232a36", scaleMargins: { top: 0.08, bottom: 0.2 } },
        timeScale: { borderColor: "#232a36", timeVisible: true, secondsVisible: false, rightOffset: 6, tickMarkFormatter: (time, tickMarkType) => formatIstTickMark(time, tickMarkType, TickMarkType) },
        localization: { locale: "en-IN", timeFormatter: (t) => formatIstTime(typeof t === "number" ? t : (t?.timestamp ?? 0)) },
        handleScroll: true,
        handleScale: true,
      });
      const series = chart.addCandlestickSeries({
        upColor: "#34d399", downColor: "#fb7185", borderUpColor: "#34d399", borderDownColor: "#fb7185", wickUpColor: "#34d399", wickDownColor: "#fb7185",
      });
      chartRef.current = chart;
      seriesRef.current = series;
      if (dataRef.current.length) {
        series.setData(dataRef.current);
        chart.timeScale().fitContent();
      }

      clickHandler = (param) => {
        if (!param?.point || !seriesRef.current) return;
        const priceRaw = seriesRef.current.coordinateToPrice(param.point.y);
        const price = priceRaw == null ? null : Number(Number(priceRaw).toFixed(2));

        // Add level mode: place horizontal level
        if (addModeRef.current || drawToolRef.current === "hline") {
          if (price == null || !Number.isFinite(price)) return;
          const meta = typeMeta("support");
          setPendingLevel({ price, type: "support", label: `Level ${price}`, color: meta.color, lineStyle: meta.lineStyle });
          return;
        }

        // Edit existing trend line point (reposition)
        const edit = editingTrendPointRef.current;
        if (edit && price != null && Number.isFinite(price) && param.time) {
          const p = { time: param.time, price };
          setTrendLines((prev) => prev.map((tl) => {
            if (tl.id !== edit.id) return tl;
            const pts = [...tl.points];
            pts[edit.pointIndex] = p;
            return { ...tl, points: pts };
          }));
          setEditingTrendPoint(null);
          showToast("Trend line point updated.", "info");
          return;
        }

        // Trend line drawing tool (2 clicks)
        if (drawToolRef.current === "trend") {
          if (price == null || !Number.isFinite(price) || !param.time) return;
          const p = { time: param.time, price };
          const draft = trendDraftRef.current;
          if (!draft) {
            setTrendDraft(p);
            showToast("Point 1 selected. Move mouse to preview, then click Point 2.", "info");
          } else {
            const id = `tl_${Date.now()}_${Math.random().toString(36).slice(2,7)}`;
            setTrendLines((prev) => [...prev, { id, points: [draft, p], color: "#60a5fa" }]);
            setTrendDraft(null);
            showToast("Trend line added. Select it below to edit/delete.", "info");
          }
          return;
        }

        // Normal mode: pin clicked candle OHLC
        if (param.time) {
          const c = param.seriesData?.get(seriesRef.current);
          if (c && c.open != null) {
            setPinnedCandle({ time: param.time, open: c.open, high: c.high, low: c.low, close: c.close });
            setHoveredCandle({ time: param.time, open: c.open, high: c.high, low: c.low, close: c.close });
          }
        }
      };
      chart.subscribeClick(clickHandler);

      let lastHoverKey = "";
      let lastPreviewKey = "";
      chart.subscribeCrosshairMove((param) => {
        // Trend line preview (while placing 2nd point or editing a point)
        try {
          const draft = trendDraftRef.current;
          const edit = editingTrendPointRef.current;
          const priceRaw = (param?.point && seriesRef.current) ? seriesRef.current.coordinateToPrice(param.point.y) : null;
          const hoverPrice = priceRaw == null ? null : Number(priceRaw);
          const hoverTime = param?.time || null;
          let previewPoints = null;
          if (draft && hoverTime && hoverPrice != null && Number.isFinite(hoverPrice)) {
            previewPoints = [draft, { time: hoverTime, price: hoverPrice }].sort((a,b)=>a.time-b.time);
          } else if (edit && hoverTime && hoverPrice != null && Number.isFinite(hoverPrice)) {
            const tl = (trendLinesRef.current || []).find(x => x.id === edit.id);
            if (tl && tl.points?.length === 2) {
              const pts = [...tl.points];
              pts[edit.pointIndex] = { time: hoverTime, price: hoverPrice };
              previewPoints = pts.sort((a,b)=>a.time-b.time);
            }
          }
          if (previewPoints) {
            const key = previewPoints.map(p => `${p.time}:${p.price.toFixed(2)}`).join("|");
            if (key !== lastPreviewKey) {
              lastPreviewKey = key;
              if (!trendPreviewSeriesRef.current) {
                trendPreviewSeriesRef.current = chart.addLineSeries({ color: "#3b82f6", lineWidth: 2, lineStyle: 0, priceLineVisible: false, lastValueVisible: false, crosshairMarkerVisible: false });
              }
              trendPreviewSeriesRef.current.setData(previewPoints.map(p => ({ time: p.time, value: p.price })));
            }
          } else if (trendPreviewSeriesRef.current && lastPreviewKey !== "") {
            lastPreviewKey = "";
            try { trendPreviewSeriesRef.current.setData([]); } catch {}
          }
        } catch {}

        // Hover OHLC overlay disabled here to avoid rerender loops; pinned/last candle is shown.
      });

      observer = new ResizeObserver(() => { if (containerRef.current) chart.applyOptions({ width: containerRef.current.clientWidth }); });
      observer.observe(el);
    });

    return () => {
      cancelled = true;
      observer?.disconnect();
      try { if (clickHandler && chart) chart.unsubscribeClick(clickHandler); } catch {}
      chart?.remove();
      chartRef.current = null;
      seriesRef.current = null;
      linesMapRef.current.clear();
    };
  }, [height]);

  // Apply chart theme (dark/light)
  useEffect(() => {
    const chart = chartRef.current;
    const series = seriesRef.current;
    if (!chart || !series) return;
    const t = THEME_OPTS[chartTheme] || THEME_OPTS.dark;
    chart.applyOptions({
      layout: { background: { color: t.layout.background.color }, textColor: t.layout.textColor },
      grid: t.grid,
      crosshair: {
        vertLine: { color: t.crosshair.vertLine.color, labelBackgroundColor: t.crosshair.vertLine.labelBackgroundColor },
        horzLine: { color: t.crosshair.horzLine.color, labelBackgroundColor: t.crosshair.horzLine.labelBackgroundColor },
      },
      rightPriceScale: { borderColor: t.rightPriceScale.borderColor },
      timeScale: { borderColor: t.timeScale.borderColor },
    });
    series.applyOptions({
      upColor: t.up, downColor: t.down, borderUpColor: t.up, borderDownColor: t.down, wickUpColor: t.up, wickDownColor: t.down,
    });
  }, [chartTheme]);

  // Update bars
  useEffect(() => {
    dataRef.current = data.bars || [];
    if (seriesRef.current && data.bars?.length) {
      seriesRef.current.setData(data.bars);
      if (fitNextLoadRef.current) {
        chartRef.current?.timeScale().fitContent();
        fitNextLoadRef.current = false;
      }
    }
    if (data.bars?.length && !pinnedCandle) setHoveredCandle((prev) => prev || data.bars[data.bars.length - 1]);
  }, [data.bars, pinnedCandle]);

  // Sync price lines
  useEffect(() => {
    const series = seriesRef.current;
    if (!series) return;
    // remove old
    for (const line of linesMapRef.current.values()) {
      try { series.removePriceLine(line); } catch {}
    }
    linesMapRef.current.clear();
    const LineStyle = lineStyleRef.current;
    for (const lvl of levels) {
      if (!lvl.isVisible) continue;
      const price = Number(lvl.price);
      if (!Number.isFinite(price)) continue;
      try {
        const line = series.createPriceLine({
          price,
          color: lvl.color || typeMeta(lvl.type).color,
          lineStyle: toChartLineStyle(lvl.lineStyle || typeMeta(lvl.type).lineStyle, LineStyle),
          axisLabelVisible: true,
          title: `${(lvl.label || typeMeta(lvl.type).label).slice(0, 18)}${String(lvl._id) === String(selectedLevelId) ? ' [DEL]' : ''}`, 
          lineWidth: String(lvl._id) === String(selectedLevelId) ? 3 : 2,
        });
        linesMapRef.current.set(String(lvl._id), line);
      } catch {}
    }
  }, [levels, selectedLevelId]);

  // Sync trend line drawings
  useEffect(() => {
    const chart = chartRef.current;
    if (!chart) return;
    // remove old trend series
    for (const s of trendSeriesMapRef.current.values()) {
      try { chart.removeSeries(s); } catch {}
    }
    trendSeriesMapRef.current.clear();
    for (const tl of trendLines) {
      try {
        const selected = tl.id === selectedTrendLineId;
        const ls = chart.addLineSeries({ color: selected ? "#f59e0b" : (tl.color || "#3b82f6"), lineWidth: selected ? 3 : 2, priceLineVisible: false, lastValueVisible: false, crosshairMarkerVisible: selected });
        const pts = [...tl.points].sort((a,b) => a.time - b.time);
        ls.setData(pts.map(p => ({ time: p.time, value: p.price })));
        trendSeriesMapRef.current.set(tl.id, ls);
      } catch {}
    }
  }, [trendLines, chartTheme, selectedTrendLineId]);

  const handlePriceAlerts = useCallback((price) => {
    const prev = lastPriceRef.current;
    lastPriceRef.current = price;
    if (prev == null) return;
    for (const lvl of levelsRef.current) {
      if (!lvl.alertEnabled || !lvl.isVisible) continue;
      const id = String(lvl._id);
      if (triggeredRef.current.has(id) || lvl.alertTriggered) continue;
      const target = Number(lvl.price);
      if (!Number.isFinite(target)) continue;
      const crossed = (prev < target && price >= target) || (prev > target && price <= target) || Math.abs(price - target) < 0.05;
      if (crossed) {
        triggeredRef.current.add(id);
        showToast(`Price alert: ${lvl.label || typeMeta(lvl.type).label} touched ${target}`, "warn");
        playAlertSound();
        // best-effort persist triggered state
        api.patch(`/chart-levels/${id}`, { alertTriggered: true, alertEnabled: false }).then((res) => {
          setLevels((prevLevels) => prevLevels.map((x) => (String(x._id) === id ? (res.data.item || { ...x, alertTriggered: true, alertEnabled: false }) : x)));
        }).catch(() => {});
      }
    }
  }, [showToast]);

  // Live tick updates
  useEffect(() => {
    if (!socket || !selectedTf.intraday) return;
    const intervalSecMap = { "1m": 60, "5m": 300, "15m": 900, "30m": 1800, "60m": 3600, "1h": 3600 };
    const intervalSec = intervalSecMap[selectedTf.key] || 60;
    const onTicker = (payload) => {
      const item = (payload?.items || []).find((i) => i.key === indexKey);
      if (!item || !Number.isFinite(Number(item.price))) return;
      const price = Number(item.price);
      const quoteMs = item.marketTime ? new Date(item.marketTime).getTime() : Date.now();
      const tickSec = Math.floor(quoteMs / 1000);
      const bucket = Math.floor(tickSec / intervalSec) * intervalSec;
      const bars = [...dataRef.current];
      const last = bars[bars.length - 1];
      if (last && last.time === bucket) {
        bars[bars.length - 1] = { ...last, high: Math.max(last.high, price), low: Math.min(last.low, price), close: price };
      } else if (!last || bucket > last.time) {
        bars.push({ time: bucket, open: price, high: price, low: price, close: price, volume: 0 });
      } else {
        return;
      }
      const trimmed = bars.slice(-2000);
      dataRef.current = trimmed;
      setData((prev) => ({ ...prev, quote: { ...(prev.quote || {}), price, change: item.change ?? prev.quote?.change, changePercent: item.changePercent ?? prev.quote?.changePercent, marketTime: item.marketTime || prev.quote?.marketTime }, bars: trimmed }));
      setLastUpdated(item.marketTime || new Date().toISOString());
      handlePriceAlerts(price);
    };
    socket.on("ticker_update", onTicker);
    return () => socket.off("ticker_update", onTicker);
  }, [socket, indexKey, selectedTf.key, selectedTf.intraday, handlePriceAlerts]);

  const stats = useMemo(() => {
    const livePrice = data?.quote?.price ?? data?.bars?.[data.bars.length - 1]?.close ?? null;
    return calculateTimeframeStats(data?.bars || [], selectedTf.window, livePrice);
  }, [data?.bars, data?.quote?.price, selectedTf.window]);

  const quote = data.quote;
  const up = Number(quote?.change) >= 0;

  const savePendingLevel = async () => {
    if (!pendingLevel) return;
    setLevelBusy(true); setLevelErr("");
    try {
      const payload = {
        symbol: selectedIndex.symbol,
        price: pendingLevel.price,
        type: pendingLevel.type,
        label: pendingLevel.label,
        color: pendingLevel.color,
        lineStyle: pendingLevel.lineStyle,
        isVisible: true,
        alertEnabled: false,
      };
      const { data: res } = await api.post("/chart-levels", payload);
      setLevels((prev) => [res.item, ...prev]);
      setPendingLevel(null);
      setLevelMsg("Level saved.");
      setTimeout(() => setLevelMsg(""), 1500);
    } catch (e) {
      setLevelErr(e?.response?.data?.message || e.message);
    } finally {
      setLevelBusy(false);
    }
  };

  const updateLevel = async (id, patch) => {
    try {
      const { data: res } = await api.patch(`/chart-levels/${id}`, patch);
      setLevels((prev) => prev.map((l) => (String(l._id) === String(id) ? res.item : l)));
    } catch (e) {
      showToast(e?.response?.data?.message || "Failed to update level", "error");
    }
  };

  const deleteLevel = async (id) => {
    try {
      await api.delete(`/chart-levels/${id}`);
      setLevels((prev) => prev.filter((l) => String(l._id) !== String(id)));
      triggeredRef.current.delete(String(id));
    } catch (e) {
      showToast(e?.response?.data?.message || "Failed to delete level", "error");
    }
  };
  deleteLevelRef.current = deleteLevel;

  const clearAllLevels = async () => {
    const ids = levels.map((l) => l._id);
    for (const id of ids) {
      try { await api.delete(`/chart-levels/${id}`); } catch {}
    }
    setLevels([]);
    triggeredRef.current.clear();
  };

  return (
    <div className="space-y-4">
      {/* Toasts */}
      <div className="fixed top-20 right-4 z-50 space-y-2">
        {toasts.map((t) => (
          <div key={t.id} className={`px-4 py-3 rounded-lg border text-sm shadow-lg ${t.tone === "error" ? "bg-rose-500/15 border-rose-500/30 text-rose-200" : "bg-amber-500/15 border-amber-500/30 text-amber-200"}`}>
            {t.text}
          </div>
        ))}
      </div>

      <div className="card overflow-hidden">
        <div className="px-4 py-3 border-b border-line flex flex-col xl:flex-row xl:items-center xl:justify-between gap-3">
          <div>
            <div className="flex items-center gap-2 flex-wrap">
              <span className="text-sm font-medium text-white">{selectedIndex.label} Live Chart</span>
              <span className="pill border-emerald-500/30 bg-emerald-500/10 text-emerald-300 text-[10px]">
                <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-pulse mr-1.5" />
                LIVE CANDLES
              </span>
            </div>
            {quote ? (
              <div className="mt-1 flex items-center gap-2 text-xs">
                <span className="text-white font-semibold tabular-nums">{Number(quote.price).toLocaleString("en-IN")}</span>
                <span className={`${up ? "text-emerald-400" : "text-rose-400"} tabular-nums`}>
                  {up ? "▲" : "▼"} {Math.abs(Number(quote.change || 0)).toFixed(2)} ({Math.abs(Number(quote.changePercent || 0)).toFixed(2)}%)
                </span>
              </div>
            ) : <div className="text-xs text-zinc-500 mt-1">Loading market data...</div>}
          </div>

          <div className="flex items-center gap-2 flex-wrap">
            <select className="select w-auto py-1.5 text-xs" value={indexKey} onChange={(e) => setIndexKey(e.target.value)}>
              {INDEX_OPTIONS.map((o) => <option key={o.key} value={o.key}>{o.label}</option>)}
            </select>
            <div className="flex flex-wrap gap-1">
              {TIMEFRAMES.map((tf) => (
                <button key={tf.key} onClick={() => setTimeframe(tf.key)}
                  className={`px-2.5 py-1.5 rounded-md text-xs border ${timeframe === tf.key ? "bg-white text-black border-white font-medium" : "border-line text-zinc-400 hover:text-white hover:bg-white/5"}`}>
                  {tf.label}
                </button>
              ))}
            </div>
            <button onClick={() => setAddMode((v) => { const next=!v; if(next) setDrawTool('none'); return next; })} className={`px-3 py-1.5 rounded-md text-xs border ${addMode ? "bg-emerald-500/15 border-emerald-500/40 text-emerald-300" : "border-line text-zinc-300 hover:bg-white/5"}`}>
              {addMode ? "Add Level: ON" : "Add Level"}
            </button>
            <button onClick={() => setDrawTool((t) => { const next = t==='trend' ? 'none' : 'trend'; if(next!=='none') setAddMode(false); setTrendDraft(null); return next; })} className={`px-3 py-1.5 rounded-md text-xs border ${drawTool==='trend' ? "bg-sky-500/15 border-sky-500/40 text-sky-300" : "border-line text-zinc-300 hover:bg-white/5"}`}>
              {drawTool==='trend' ? 'Trend Line: ON' : 'Trend Line'}
            </button>
            <button onClick={() => { setTrendLines([]); setTrendDraft(null); setSelectedTrendLineId(null); setEditingTrendPoint(null); try{ trendPreviewSeriesRef.current?.setData([]);}catch{} }} className="px-3 py-1.5 rounded-md text-xs border border-line text-zinc-300 hover:bg-white/5">Clear Drawings</button>
            <button onClick={() => chartRef.current?.timeScale().fitContent()} className="px-3 py-1.5 rounded-md text-xs border border-line text-zinc-300 hover:bg-white/5">Fit All</button>
            <button onClick={() => setChartTheme((t) => t === 'dark' ? 'light' : 'dark')} className={`px-3 py-1.5 rounded-md text-xs border ${chartTheme==='light' ? 'bg-amber-500/15 border-amber-500/40 text-amber-300' : 'border-line text-zinc-300 hover:bg-white/5'}`}>
              {chartTheme === 'dark' ? '☀ White' : '🌙 Dark'}
            </button>
          </div>
        </div>

        {/* Timeframe Performance Summary */}
        <div className="px-4 py-3 border-b border-line bg-panel2/40">
          <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-3">
            <div className="flex flex-wrap items-center gap-x-5 gap-y-2">
              <div>
                <div className="text-[10px] uppercase tracking-[0.16em] text-zinc-500">{stats.label}</div>
                <div className={`mt-1 text-lg font-semibold ${stats.isPositive ? "text-emerald-400" : "text-rose-400"}`}>
                  {stats.isPositive ? "+" : ""}{stats.change.toFixed(2)} pts
                  <span className="ml-2 text-sm">({stats.isPositive ? "+" : ""}{stats.changePercent.toFixed(2)}%)</span>
                </div>
              </div>
              <div className="text-xs text-zinc-400">
                <span className="text-zinc-500">Start</span> <span className="text-zinc-200 tabular-nums">{stats.startPrice.toLocaleString("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</span>
                <span className="mx-2 text-zinc-600">→</span>
                <span className="text-zinc-500">End/Current</span> <span className="text-zinc-200 tabular-nums">{stats.endPrice.toLocaleString("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</span>
              </div>
              <div className="text-xs text-zinc-400">
                <span className="text-zinc-500">Period High</span> <span className="text-emerald-300 tabular-nums">{stats.periodHigh.toLocaleString("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</span>
                <span className="mx-2 text-zinc-600">|</span>
                <span className="text-zinc-500">Period Low</span> <span className="text-rose-300 tabular-nums">{stats.periodLow.toLocaleString("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</span>
              </div>
            </div>
            <div className="text-[11px] text-zinc-500">
              {addMode
                ? "Click on chart to place a level (or Shift+Click). "
                : drawTool === 'trend'
                  ? (trendDraft ? "Trend line: click second point." : "Trend line: click first point on chart.")
                  : "Hover candle to see OHLC. Click candle to pin OHLC. "}
              {selectedTf.intraday ? "Auto-refresh 15s + live ticks." : "Higher timeframe candle view."}
            </div>
          </div>
        </div>

        <div className="relative">
          {loading && !data.bars.length && <div className="absolute inset-0 z-10 flex items-center justify-center bg-bg/70 text-sm text-zinc-400">Loading chart...</div>}
          {error && <div className="absolute top-3 left-3 right-3 z-10 rounded-lg border border-rose-500/30 bg-rose-500/10 px-3 py-2 text-xs text-rose-200">{error}</div>}
          {(() => {
            const c = hoveredCandle || pinnedCandle || (data.bars?.length ? data.bars[data.bars.length - 1] : null);
            if (!c) return null;
            const diff = Number(c.close) - Number(c.open);
            const pct = c.open ? (diff / Number(c.open)) * 100 : 0;
            const up = diff >= 0;
            return (
              <div className="pointer-events-none absolute top-3 left-3 z-10 rounded-lg border border-line bg-[#0d1118]/90 backdrop-blur px-3 py-2 text-[11px] sm:text-xs flex flex-wrap gap-x-3 gap-y-1 items-center">
                {pinnedCandle && !hoveredCandle && <span className="text-[10px] px-1.5 py-0.5 rounded bg-amber-500/15 text-amber-300 border border-amber-500/30 mr-1">Pinned</span>}
                <span className="text-zinc-400">O <span className="text-zinc-100 tabular-nums">{Number(c.open).toFixed(2)}</span></span>
                <span className="text-zinc-400">H <span className="text-emerald-300 tabular-nums">{Number(c.high).toFixed(2)}</span></span>
                <span className="text-zinc-400">L <span className="text-rose-300 tabular-nums">{Number(c.low).toFixed(2)}</span></span>
                <span className="text-zinc-400">C <span className="text-zinc-100 tabular-nums">{Number(c.close).toFixed(2)}</span></span>
                <span className={up ? "text-emerald-400 tabular-nums" : "text-rose-400 tabular-nums"}>{up ? "+" : ""}{diff.toFixed(2)} ({up ? "+" : ""}{pct.toFixed(2)}%)</span>
              </div>
            );
          })()}
          <div ref={containerRef} style={{ height, width: "100%" }} onMouseDownCapture={(e) => {
            if (e.shiftKey) addModeRef.current = true;
          }} onMouseUpCapture={() => { if (!addMode) addModeRef.current = false; }} />

          {/* Quick add popup */}
          {pendingLevel && (
            <div className="absolute top-4 left-4 z-20 w-[320px] rounded-xl border border-line bg-[#111722]/95 backdrop-blur p-4 shadow-2xl">
              <div className="flex items-center justify-between gap-2 mb-3">
                <div>
                  <div className="text-sm font-medium text-white">Add Chart Level</div>
                  <div className="text-xs text-zinc-500">Price: {pendingLevel.price}</div>
                </div>
                <button onClick={() => setPendingLevel(null)} className="text-zinc-400 hover:text-white text-xs">✕</button>
              </div>
              <div className="space-y-3">
                <div>
                  <label className="label">Type</label>
                  <select className="input" value={pendingLevel.type} onChange={(e) => {
                    const meta = typeMeta(e.target.value);
                    setPendingLevel((p) => ({ ...p, type: e.target.value, color: meta.color, lineStyle: meta.lineStyle, label: p.label?.startsWith("Level ") ? `${meta.label} ${p.price}` : p.label }));
                  }}>
                    {LEVEL_TYPES.map((t) => <option key={t.key} value={t.key}>{t.label}</option>)}
                  </select>
                </div>
                <div>
                  <label className="label">Label</label>
                  <input className="input" value={pendingLevel.label} onChange={(e) => setPendingLevel((p) => ({ ...p, label: e.target.value }))} placeholder="e.g. PDH, Demand Zone" />
                </div>
                <div className="flex gap-2">
                  <button className="btn-primary flex-1" disabled={levelBusy} onClick={savePendingLevel}>{levelBusy ? "Saving..." : "Save Level"}</button>
                  <button className="btn-secondary px-3" onClick={() => setPendingLevel(null)}>Cancel</button>
                </div>
                {levelErr && <div className="text-xs text-rose-300">{levelErr}</div>}
              </div>
            </div>
          )}
        </div>

        <div className="px-4 py-2 border-t border-line flex items-center justify-between text-[11px] text-zinc-500">
          <span>{levelMsg || "Click chart in Add Level Mode to mark Support/Resistance/SL/Target levels."}</span>
          <span>{lastUpdated ? `Updated: ${new Date(lastUpdated).toLocaleTimeString("en-IN", { timeZone: "Asia/Kolkata", hour:"2-digit", minute:"2-digit", second:"2-digit", hour12:false })} IST` : ""}</span>
        </div>
      </div>

      {/* Trend Lines */}
      <div className="card-pad">
        <div className="flex flex-col sm:flex-row sm:items-end sm:justify-between gap-3 mb-4">
          <div>
            <p className="text-[11px] tracking-[0.16em] uppercase text-zinc-500">Drawing Tools</p>
            <h3 className="mt-1 text-lg font-semibold text-white">Trend Lines ({trendLines.length})</h3>
            <p className="mt-1 text-sm text-zinc-400">
              {drawTool === 'trend'
                ? (trendDraft ? "Point 1 selected. Mouse move par preview dikhega, click karke Point 2 set karo." : "Trend Line tool ON hai: chart par Point 1 click karo, phir preview dekhkar Point 2 click karo.")
                : "Trend Line button ON karo, phir 2 clicks se line draw karo. Select karke Edit/Delete kar sakte ho."}
              {editingTrendPoint ? " (Editing mode: chart par naya point click karo, phir Save/Done dabao)" : ""}
            </p>
          </div>
          {(editingTrendPoint || selectedTrendLineId) && (
            <button className="btn-secondary px-3 py-2 text-xs" onClick={() => { setEditingTrendPoint(null); setSelectedTrendLineId(null); setTrendDraft(null); try{ trendPreviewSeriesRef.current?.setData([]);}catch{} }}>
              Done / Save
            </button>
          )}
        </div>

        <div className="space-y-2">
          {trendLines.map((tl, idx) => {
            const selected = tl.id === selectedTrendLineId;
            const p1 = tl.points?.[0]; const p2 = tl.points?.[1];
            return (
              <div key={tl.id} onClick={() => setSelectedTrendLineId(tl.id)} className={`rounded-lg border p-3 flex flex-col lg:flex-row lg:items-center gap-3 cursor-pointer ${selected ? 'border-amber-400/50 bg-amber-500/10' : 'border-line bg-panel2/60'}`}>
                <div className="min-w-0 flex-1">
                  <div className="text-sm text-white">Trend Line #{idx + 1} {selected ? <span className="text-amber-300">(Selected)</span> : null}</div>
                  <div className="text-xs text-zinc-500 tabular-nums">
                    P1: {p1 ? Number(p1.price).toFixed(2) : '-'} | P2: {p2 ? Number(p2.price).toFixed(2) : '-'}
                  </div>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <button className={`px-2.5 py-1.5 rounded border text-xs ${editingTrendPoint?.id===tl.id && editingTrendPoint?.pointIndex===0 ? 'border-sky-400/40 bg-sky-500/10 text-sky-300' : 'border-line text-zinc-300'}`} onClick={(e)=>{ e.stopPropagation(); setSelectedTrendLineId(tl.id); setEditingTrendPoint({id: tl.id, pointIndex:0}); setDrawTool('none'); setAddMode(false); }}>Move P1</button>
                  <button className={`px-2.5 py-1.5 rounded border text-xs ${editingTrendPoint?.id===tl.id && editingTrendPoint?.pointIndex===1 ? 'border-sky-400/40 bg-sky-500/10 text-sky-300' : 'border-line text-zinc-300'}`} onClick={(e)=>{ e.stopPropagation(); setSelectedTrendLineId(tl.id); setEditingTrendPoint({id: tl.id, pointIndex:1}); setDrawTool('none'); setAddMode(false); }}>Move P2</button>
                  <button className="px-2.5 py-1.5 rounded border border-rose-500/30 text-xs text-rose-300 hover:bg-rose-500/10" onClick={(e)=>{ e.stopPropagation(); setTrendLines((prev)=>prev.filter(x=>x.id!==tl.id)); if(selectedTrendLineId===tl.id) setSelectedTrendLineId(null); if(editingTrendPoint?.id===tl.id) setEditingTrendPoint(null); }}>✕ Delete</button>
                </div>
              </div>
            );
          })}
          {!trendLines.length && <div className="text-sm text-zinc-500">No trend lines yet. “Trend Line” ON karke chart par 2 clicks karo.</div>}
        </div>
      </div>

      {/* My Chart Levels */}
      <div className="card-pad">
        <div className="flex flex-col sm:flex-row sm:items-end sm:justify-between gap-3 mb-4">
          <div>
            <p className="text-[11px] tracking-[0.16em] uppercase text-zinc-500">My Chart Levels</p>
            <h3 className="mt-1 text-lg font-semibold text-white">Saved Levels ({levels.length})</h3>
            <p className="mt-1 text-sm text-zinc-400">Manage your marked Nifty levels. Click a level to select it, then press <span className="text-zinc-200">Delete</span> key (or use ✕ Delete). Alerts trigger when live price touches/crosses a level.</p>
          </div>
          {levels.length > 0 && <button className="btn-secondary px-3 py-2 text-xs" onClick={clearAllLevels}>Clear All Levels</button>}
        </div>

        <div className="space-y-2">
          {levels.map((lvl) => {
            const meta = typeMeta(lvl.type);
            return (
              <div key={lvl._id} onClick={() => setSelectedLevelId(String(lvl._id))} className={`rounded-lg border p-3 flex flex-col lg:flex-row lg:items-center gap-3 cursor-pointer ${String(selectedLevelId)===String(lvl._id) ? 'border-amber-400/50 bg-amber-500/10' : 'border-line bg-panel2/60'}`}>
                <div className="flex items-center gap-3 min-w-0 flex-1">
                  <span className="w-3 h-3 rounded-full shrink-0" style={{ background: lvl.color || meta.color }} />
                  <div className="min-w-0">
                    <div className="text-sm text-white truncate">{lvl.label || meta.label} <span className="text-zinc-500">({meta.label})</span></div>
                    <div className="text-xs text-zinc-500 tabular-nums">{Number(lvl.price).toLocaleString("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 })} • {lvl.lineStyle}</div>
                  </div>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <button className={`px-2.5 py-1.5 rounded border text-xs ${lvl.alertEnabled ? "border-amber-400/40 bg-amber-500/10 text-amber-300" : "border-line text-zinc-400"}`} onClick={(e) => { e.stopPropagation(); updateLevel(lvl._id, { alertEnabled: !lvl.alertEnabled, alertTriggered: false }); }}>
                    {lvl.alertEnabled ? "🔔 Alert ON" : "🔕 Alert OFF"}
                  </button>
                  <button className={`px-2.5 py-1.5 rounded border text-xs ${lvl.isVisible ? "border-emerald-400/40 bg-emerald-500/10 text-emerald-300" : "border-line text-zinc-400"}`} onClick={(e) => { e.stopPropagation(); updateLevel(lvl._id, { isVisible: !lvl.isVisible }); }}>
                    {lvl.isVisible ? "Hide" : "Show"}
                  </button>
                  <button className="px-2.5 py-1.5 rounded border border-line text-xs text-zinc-300 hover:text-white" onClick={(e) => { e.stopPropagation();
                    const next = window.prompt("Edit label", lvl.label || "");
                    if (next === null) return;
                    const nextPrice = window.prompt("Edit price", String(lvl.price));
                    if (nextPrice === null) return;
                    const p = Number(nextPrice);
                    if (!Number.isFinite(p) || p <= 0) return;
                    updateLevel(lvl._id, { label: next.trim(), price: p });
                  }}>Edit</button>
                  <button className="px-2.5 py-1.5 rounded border border-rose-500/30 text-xs text-rose-300 hover:bg-rose-500/10" onClick={(e) => { e.stopPropagation(); deleteLevel(lvl._id); if(String(selectedLevelId)===String(lvl._id)) setSelectedLevelId(null); }} title="Delete level">✕ Delete</button>
                </div>
              </div>
            );
          })}
          {!levels.length && <div className="text-sm text-zinc-500">No levels saved yet. Turn on “Add Level Mode” and click on the chart.</div>}
        </div>
      </div>
    </div>
  );
}
