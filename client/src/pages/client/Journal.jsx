import { useEffect, useMemo, useState } from "react";
import { PieChart, Pie, Cell, Tooltip, ResponsiveContainer, Legend } from "recharts";
import * as XLSX from "xlsx";
import api from "../../api/axios";
import { formatDateTime, formatINR, pnlClass } from "../../utils/format";

const EMOTION_TAGS = ["RULE_FOLLOWED", "FOMO", "REVENGE_TRADE", "OVERTRADING", "GREED", "FEAR", "IMPATIENCE", "HESITATION"];
const LOT_SIZE = { NIFTY: 65, SENSEX: 20, BANKNIFTY: 30, FINNIFTY: 60 };
const PIE_COLORS = ["#22c55e", "#ef4444", "#a1a1aa", "#3b82f6", "#f59e0b", "#8b5cf6", "#14b8a6", "#f97316"];

const emptyForm = {
  tradeDate: new Date().toISOString().slice(0, 16),
  instrument: "",
  indexName: "NIFTY",
  tradeType: "BUY",
  lots: 1,
  quantity: 65,
  entryPrice: "",
  exitPrice: "",
  stopLoss: "",
  target: "",
  brokerage: 20,
  stt: 0,
  exchangeCharges: 0,
  gst: 0,
  sebiCharges: 0,
  stampDuty: 0,
  totalCharges: "",
  chargesMode: "MANUAL",
  strategyTag: "",
  emotionTag: "",
  emotionTags: [],
  setupQuality: "",
  followedStopLoss: "",
  followedPlan: "",
  notes: "",
};

function num(v) { const n = Number(v); return Number.isFinite(n) ? n : 0; }

function toTags(t) {
  return Array.isArray(t?.emotionTags) && t.emotionTags.length ? t.emotionTags : (t?.emotionTag ? [t.emotionTag] : []);
}

function PieTip({ active, payload }) {
  if (!active || !payload?.length) return null;
  const p = payload[0].payload;
  return (
    <div className="rounded-lg border border-line bg-panel px-3 py-2 text-xs shadow-soft">
      <div className="font-medium text-white">{p.name}</div>
      <div className="text-zinc-300 mt-1">Trades: {p.value}</div>
      <div className="text-zinc-300">Share: {p.percent.toFixed(1)}%</div>
      <div className={`${p.pnl >= 0 ? "text-emerald-400" : "text-rose-400"}`}>P&amp;L: ₹{formatINR(p.pnl)}</div>
    </div>
  );
}

export default function Journal() {
  const [trades, setTrades] = useState([]);
  const [summary, setSummary] = useState(null);
  const [form, setForm] = useState(emptyForm);
  const [editingId, setEditingId] = useState(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [chartMode, setChartMode] = useState("outcome"); // outcome | mistake | instrument
  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");
  const [aiLoading, setAiLoading] = useState(false);
  const [aiError, setAiError] = useState("");
  const [aiAnalysis, setAiAnalysis] = useState(null);

  const load = async (opts = {}) => {
    setLoading(true);
    try {
      const params = { limit: 100 };
      const f = opts.from ?? from;
      const t = opts.to ?? to;
      if (f) params.from = f;
      if (t) params.to = t;
      const [listRes, sumRes] = await Promise.all([
        api.get("/journal", { params }),
        api.get("/journal/summary", { params: { from: f || undefined, to: t || undefined } }),
      ]);
      setTrades(listRes.data.items || []);
      setSummary(sumRes.data.summary || null);
    } catch (e) {
      setError(e?.response?.data?.message || "Failed to load journal.");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => { load({ from: "", to: "" }); }, []);

  const onChange = (e) => {
    const { name, value } = e.target;
    setForm((p) => {
      const next = { ...p, [name]: value };
      if (name === "indexName" || name === "lots") {
        const idx = name === "indexName" ? value : p.indexName;
        const lots = Number(name === "lots" ? value : p.lots || 0);
        const lotSize = LOT_SIZE[idx];
        if (lotSize) next.quantity = Math.max(0, lots) * lotSize;
      }
      return next;
    });
  };

  const preview = useMemo(() => {
    const direction = form.tradeType === "SELL" ? -1 : 1;
    const points = (num(form.exitPrice) - num(form.entryPrice)) * direction;
    const gross = points * num(form.quantity);
    const charges = form.totalCharges !== "" ? num(form.totalCharges) : (num(form.brokerage)+num(form.stt)+num(form.exchangeCharges)+num(form.gst)+num(form.sebiCharges)+num(form.stampDuty));
    const net = gross - charges;
    return { points, gross, charges, net };
  }, [form]);

  const startEdit = (t) => {
    setEditingId(t._id);
    setForm({
      tradeDate: new Date(t.tradeDate).toISOString().slice(0,16),
      instrument: t.instrument || "",
      indexName: t.indexName || "NIFTY",
      tradeType: t.tradeType || "BUY",
      lots: t.lots ?? 1,
      quantity: t.quantity ?? 0,
      entryPrice: t.entryPrice ?? "",
      exitPrice: t.exitPrice ?? "",
      stopLoss: t.stopLoss ?? "",
      target: t.target ?? "",
      brokerage: t.brokerage ?? 0,
      stt: t.stt ?? 0,
      exchangeCharges: t.exchangeCharges ?? 0,
      gst: t.gst ?? 0,
      sebiCharges: t.sebiCharges ?? 0,
      stampDuty: t.stampDuty ?? 0,
      totalCharges: t.totalCharges ?? "",
      chargesMode: t.chargesMode || "MANUAL",
      strategyTag: t.strategyTag || "",
      emotionTag: t.emotionTag || "",
      emotionTags: Array.isArray(t.emotionTags) && t.emotionTags.length ? t.emotionTags : (t.emotionTag ? [t.emotionTag] : []),
      setupQuality: t.setupQuality || "",
      followedStopLoss: t.followedStopLoss === true ? "true" : t.followedStopLoss === false ? "false" : "",
      followedPlan: t.followedPlan === true ? "true" : t.followedPlan === false ? "false" : "",
      notes: t.notes || "",
    });
    window.scrollTo({ top: 0, behavior: "smooth" });
  };

  const reset = () => { setEditingId(null); setForm(emptyForm); setError(""); };

  const submit = async (e) => {
    e.preventDefault();
    setError(""); setNotice("");
    setSaving(true);
    try {
      const payload = {
        ...form,
        lots: Number(form.lots || 0),
        quantity: Number(form.quantity || 0),
        entryPrice: Number(form.entryPrice || 0),
        exitPrice: Number(form.exitPrice || 0),
        stopLoss: form.stopLoss === "" ? null : Number(form.stopLoss),
        target: form.target === "" ? null : Number(form.target),
        brokerage: Number(form.brokerage || 0),
        stt: Number(form.stt || 0),
        exchangeCharges: Number(form.exchangeCharges || 0),
        gst: Number(form.gst || 0),
        sebiCharges: Number(form.sebiCharges || 0),
        stampDuty: Number(form.stampDuty || 0),
        totalCharges: form.totalCharges === "" ? undefined : Number(form.totalCharges),
        followedStopLoss: form.followedStopLoss === "" ? null : form.followedStopLoss === "true",
        followedPlan: form.followedPlan === "" ? null : form.followedPlan === "true",
      };
      if (editingId) await api.put(`/journal/${editingId}`, payload);
      else await api.post("/journal", payload);
      setNotice(editingId ? "Trade updated." : "Trade saved. Feedback notification generated.");
      reset();
      await load();
    } catch (e2) {
      setError(e2?.response?.data?.message || "Failed to save trade.");
    } finally {
      setSaving(false);
    }
  };

  const removeTrade = async (id) => {
    if (!window.confirm("Delete this trade?")) return;
    try {
      await api.delete(`/journal/${id}`);
      await load();
    } catch (e) {
      setError(e?.response?.data?.message || "Failed to delete trade.");
    }
  };

  const chartData = useMemo(() => {
    const total = trades.length || 1;
    if (chartMode === "outcome") {
      const map = { WIN: { name: "Win", value: 0, pnl: 0 }, LOSS: { name: "Loss", value: 0, pnl: 0 }, BREAKEVEN: { name: "Breakeven", value: 0, pnl: 0 } };
      for (const t of trades) { const k = t.outcome || "BREAKEVEN"; map[k].value += 1; map[k].pnl += Number(t.netPnl || 0); }
      return Object.values(map).filter((x) => x.value > 0).map((x) => ({ ...x, percent: (x.value / total) * 100 }));
    }
    if (chartMode === "mistake") {
      const map = {};
      for (const t of trades) {
        const tags = toTags(t).filter((x) => x && x !== "RULE_FOLLOWED");
        const key = tags.length ? tags.join(", ") : (t.strategyTag || "Untagged");
        map[key] = map[key] || { name: key, value: 0, pnl: 0 };
        map[key].value += 1;
        map[key].pnl += Number(t.netPnl || 0);
      }
      return Object.values(map).sort((a,b)=>b.value-a.value).slice(0,8).map((x) => ({ ...x, percent: (x.value / total) * 100 }));
    }
    const map = {};
    for (const t of trades) {
      const key = t.indexName || t.instrument || "Other";
      map[key] = map[key] || { name: key, value: 0, pnl: 0 };
      map[key].value += 1;
      map[key].pnl += Number(t.netPnl || 0);
    }
    return Object.values(map).sort((a,b)=>b.value-a.value).slice(0,8).map((x) => ({ ...x, percent: (x.value / total) * 100 }));
  }, [trades, chartMode]);

  const exportExcel = () => {
    const rows = trades.map((t, i) => {
      const d = t.tradeDate ? new Date(t.tradeDate) : null;
      const dateStr = d ? d.toLocaleDateString("en-IN") : "";
      const timeStr = d ? d.toLocaleTimeString("en-IN", { hour: "2-digit", minute: "2-digit" }) : "";
      return {
        "Sr. No.": i + 1,
        "Trade ID": t._id,
        "Date": dateStr,
        "Entry Time": timeStr,
        "Exit Time": "",
        "Instrument / Symbol": t.instrument || "",
        "Index": t.indexName || "",
        "Direction / Type": t.tradeType || "",
        "Quantity / Lot Size": t.quantity ?? "",
        "Lots": t.lots ?? "",
        "Entry Price": t.entryPrice ?? "",
        "Exit Price": t.exitPrice ?? "",
        "Stop Loss": t.stopLoss ?? "",
        "Target": t.target ?? "",
        "Gross P&L": t.grossPnl ?? "",
        "Charges": t.totalCharges ?? "",
        "Net P&L": t.netPnl ?? "",
        "Outcome": t.outcome || "",
        "Strategy / Setup": t.strategyTag || "",
        "Emotion / Mistake Tags": toTags(t).join(", "),
        "Setup Quality": t.setupQuality || "",
        "Followed SL": t.followedStopLoss === true ? "Yes" : t.followedStopLoss === false ? "No" : "",
        "Followed Plan": t.followedPlan === true ? "Yes" : t.followedPlan === false ? "No" : "",
        "Notes": t.notes || "",
      };
    });

    const totalProfit = trades.filter((t) => Number(t.netPnl) > 0).reduce((s, t) => s + Number(t.netPnl || 0), 0);
    const totalLoss = trades.filter((t) => Number(t.netPnl) < 0).reduce((s, t) => s + Math.abs(Number(t.netPnl || 0)), 0);
    rows.push({});
    rows.push({
      "Sr. No.": "SUMMARY",
      "Trade ID": "",
      "Date": `Total Trades: ${summary?.totalTrades ?? trades.length}`,
      "Instrument / Symbol": `Win Rate: ${(summary?.winRate ?? 0)}%`,
      "Index": "",
      "Direction / Type": "",
      "Quantity / Lot Size": "",
      "Lots": "",
      "Entry Price": "",
      "Exit Price": "",
      "Stop Loss": "",
      "Target": "",
      "Gross P&L": summary?.grossPnl ?? "",
      "Charges": summary?.totalCharges ?? "",
      "Net P&L": summary?.netPnl ?? "",
      "Outcome": "",
      "Strategy / Setup": `Total Profit: ${totalProfit.toFixed(2)}`,
      "Emotion / Mistake Tags": `Total Loss: ${totalLoss.toFixed(2)}`,
      "Setup Quality": `Net P&L: ${(summary?.netPnl ?? 0)}`,
      "Followed SL": "",
      "Followed Plan": "",
      "Notes": "",
    });

    const ws = XLSX.utils.json_to_sheet(rows);
    const headers = Object.keys(rows[0] || { A: "" });
    ws["!cols"] = headers.map((h) => {
      const maxLen = Math.max(h.length, ...rows.slice(0, 200).map((r) => String(r[h] ?? "").length));
      return { wch: Math.min(40, Math.max(10, maxLen + 2)) };
    });
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, "Trading Journal");
    const name = `Trading_Journal_${new Date().toISOString().slice(0,10)}.xlsx`;
    XLSX.writeFile(wb, name);
  };

  const runAiAnalysis = async () => {
    setAiError("");
    setAiLoading(true);
    try {
      const { data } = await api.post("/journal/ai-analysis", { from: from || undefined, to: to || undefined, limit: 200 });
      setAiAnalysis(data.analysis);
    } catch (e) {
      setAiError(e?.response?.data?.message || "AI analysis failed.");
    } finally {
      setAiLoading(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end sm:justify-between gap-3">
        <div>
          <p className="text-xs tracking-[0.22em] uppercase text-zinc-500">Client Panel</p>
          <h1 className="mt-2 text-2xl sm:text-3xl font-semibold text-white">Trade Journal</h1>
          <p className="mt-1 text-sm text-zinc-400">Log trades, review performance, and get AI insights.</p>
        </div>
        <div className="flex flex-wrap gap-2">
          <input type="date" className="input w-auto" value={from} onChange={(e)=>setFrom(e.target.value)} />
          <input type="date" className="input w-auto" value={to} onChange={(e)=>setTo(e.target.value)} />
          <button onClick={() => load()} className="btn-secondary">Apply</button>
          <button onClick={exportExcel} className="btn-primary">Export to Excel</button>
        </div>
      </div>

      <div className="grid grid-cols-2 lg:grid-cols-5 gap-4">
        <div className="card-pad"><div className="label">Total Trades</div><div className="text-2xl font-semibold text-white">{summary?.totalTrades ?? 0}</div></div>
        <div className="card-pad"><div className="label">Win Rate</div><div className="text-2xl font-semibold text-emerald-400">{summary?.winRate ?? 0}%</div></div>
        <div className="card-pad"><div className="label">Net P&amp;L</div><div className={`text-2xl font-semibold ${pnlClass(summary?.netPnl ?? 0)}`}>₹{formatINR(summary?.netPnl ?? 0)}</div></div>
        <div className="card-pad"><div className="label">Charges</div><div className="text-2xl font-semibold text-white">₹{formatINR(summary?.totalCharges ?? 0)}</div></div>
        <div className="card-pad"><div className="label">Avg RR</div><div className="text-2xl font-semibold text-amber-300">{summary?.avgRiskReward ?? 0}R</div></div>
      </div>

      <div className="grid xl:grid-cols-2 gap-6">
        <div className="card-pad">
          <div className="flex items-center justify-between gap-3 mb-4">
            <div>
              <h2 className="text-base font-semibold text-white">Performance Chart</h2>
              <p className="text-xs text-zinc-500 mt-1">Interactive breakdown of your trades.</p>
            </div>
            <select className="select w-auto" value={chartMode} onChange={(e)=>setChartMode(e.target.value)}>
              <option value="outcome">Win / Loss / Breakeven</option>
              <option value="mistake">Mistake / Tag / Strategy</option>
              <option value="instrument">P&L by Instrument</option>
            </select>
          </div>
          {chartData.length ? (
            <div className="h-72">
              <ResponsiveContainer width="100%" height="100%">
                <PieChart>
                  <Pie data={chartData} dataKey="value" nameKey="name" innerRadius={60} outerRadius={100} paddingAngle={2}>
                    {chartData.map((_, i) => <Cell key={i} fill={PIE_COLORS[i % PIE_COLORS.length]} />)}
                  </Pie>
                  <Tooltip content={<PieTip />} />
                  <Legend />
                </PieChart>
              </ResponsiveContainer>
            </div>
          ) : (
            <div className="h-72 flex items-center justify-center text-sm text-zinc-500 border border-dashed border-line rounded-xl">No trade data for this chart yet.</div>
          )}
        </div>

        <div className="card-pad">
          <div className="flex items-start justify-between gap-3">
            <div>
              <h2 className="text-base font-semibold text-white">AI Trade Analysis</h2>
              <p className="text-xs text-zinc-500 mt-1">Find timing issues, repeated mistakes, and an action plan.</p>
            </div>
            <button onClick={runAiAnalysis} disabled={aiLoading} className="btn-primary">{aiLoading ? "Analyzing..." : "Analyze My Trades with AI"}</button>
          </div>
          {aiError && <div className="mt-4 rounded-lg border border-rose-500/30 bg-rose-500/10 px-4 py-3 text-sm text-rose-200">{aiError}</div>}
          {!aiAnalysis && !aiLoading && !aiError && (
            <div className="mt-4 rounded-xl border border-dashed border-line p-5 text-sm text-zinc-400">
              Click analyze to generate AI insights. You need at least 5 trades for reliable analysis.
            </div>
          )}
          {aiLoading && (
            <div className="mt-4 space-y-3">
              {[1,2,3].map((i)=>(<div key={i} className="h-20 rounded-xl bg-white/5 animate-pulse" />))}
            </div>
          )}
          {aiAnalysis && !aiLoading && (
            <div className="mt-4 space-y-3 max-h-[340px] overflow-auto pr-1">
              <div className="p-3 rounded-lg border border-line bg-panel2">
                <div className="text-xs uppercase tracking-[0.14em] text-zinc-500">Timing Analysis</div>
                <div className="mt-2 text-sm text-zinc-200">{aiAnalysis.timingAnalysis?.insight}</div>
                <div className="mt-2 text-xs text-emerald-400">Best: {(aiAnalysis.timingAnalysis?.bestWindows||[]).map(w=>w.label).join(", ") || "—"}</div>
                <div className="text-xs text-rose-400">Worst: {(aiAnalysis.timingAnalysis?.worstWindows||[]).map(w=>w.label).join(", ") || "—"}</div>
              </div>
              <div className="p-3 rounded-lg border border-line bg-panel2">
                <div className="text-xs uppercase tracking-[0.14em] text-zinc-500">Repeated Mistakes</div>
                <div className="mt-2 space-y-2">
                  {(aiAnalysis.repeatedMistakes||[]).slice(0,4).map((m,i)=>(
                    <div key={i} className="text-sm"><span className="text-amber-300">{m.mistake}:</span> <span className="text-zinc-300">{m.evidence}</span></div>
                  ))}
                </div>
              </div>
              <div className="p-3 rounded-lg border border-line bg-panel2">
                <div className="text-xs uppercase tracking-[0.14em] text-zinc-500">Biggest Loss Drivers</div>
                <div className="mt-2 space-y-1">
                  {(aiAnalysis.biggestLossDrivers||[]).slice(0,3).map((d,i)=>(
                    <div key={i} className="text-sm text-zinc-300">{d.driver} — <span className="text-rose-400">₹{formatINR(d.lossAmount||0)}</span> <span className="text-zinc-500">({d.evidence})</span></div>
                  ))}
                  {!(aiAnalysis.biggestLossDrivers||[]).length && <div className="text-sm text-zinc-500">No major loss driver found.</div>}
                </div>
              </div>
              <div className="p-3 rounded-lg border border-line bg-panel2">
                <div className="text-xs uppercase tracking-[0.14em] text-zinc-500">Action Plan</div>
                <div className="mt-2 space-y-2">
                  {(aiAnalysis.actionPlan||[]).slice(0,5).map((a,i)=>(
                    <div key={i} className="text-sm"><span className="text-emerald-400">{i+1}. {a.title}:</span> <span className="text-zinc-300">{a.rule}</span></div>
                  ))}
                </div>
              </div>
              {aiAnalysis.confidenceNote && <div className="text-[11px] text-zinc-500">{aiAnalysis.confidenceNote}</div>}
            </div>
          )}
        </div>
      </div>

      <div className="grid xl:grid-cols-[1.1fr_0.9fr] gap-6">
        <div className="card-pad">
          <div className="flex items-center justify-between mb-4">
            <h2 className="text-base font-semibold text-white">{editingId ? "Edit Trade" : "Add Trade"}</h2>
            {editingId && <button onClick={reset} className="text-xs text-zinc-400 hover:text-white">Cancel edit</button>}
          </div>
          {error && <div className="mb-4 rounded-lg border border-rose-500/30 bg-rose-500/10 px-4 py-3 text-sm text-rose-200">{error}</div>}
          {notice && <div className="mb-4 rounded-lg border border-emerald-500/30 bg-emerald-500/10 px-4 py-3 text-sm text-emerald-200">{notice}</div>}
          <form onSubmit={submit} className="space-y-4">
            <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-3">
              <div><label className="label">Trade Date & Time</label><input className="input" type="datetime-local" name="tradeDate" value={form.tradeDate} onChange={onChange} required /></div>
              <div><label className="label">Instrument / Strike</label><input className="input" name="instrument" value={form.instrument} onChange={onChange} placeholder="NIFTY 24500 CE" required /></div>
              <div><label className="label">Index</label><select className="select" name="indexName" value={form.indexName} onChange={onChange}><option>NIFTY</option><option>BANKNIFTY</option><option>FINNIFTY</option><option>SENSEX</option><option>OTHER</option></select></div>
              <div><label className="label">Trade Type</label><select className="select" name="tradeType" value={form.tradeType} onChange={onChange}><option>BUY</option><option>SELL</option></select></div>
              <div><label className="label">Lots</label><input className="input" type="number" min="0" name="lots" value={form.lots} onChange={onChange} /></div>
              <div><label className="label">Quantity</label><input className="input" type="number" min="1" name="quantity" value={form.quantity} onChange={onChange} required /></div>
              <div><label className="label">Entry Price</label><input className="input" type="number" step="0.05" name="entryPrice" value={form.entryPrice} onChange={onChange} required /></div>
              <div><label className="label">Exit Price</label><input className="input" type="number" step="0.05" name="exitPrice" value={form.exitPrice} onChange={onChange} required /></div>
              <div><label className="label">Stop Loss</label><input className="input" type="number" step="0.05" name="stopLoss" value={form.stopLoss} onChange={onChange} /></div>
              <div><label className="label">Target</label><input className="input" type="number" step="0.05" name="target" value={form.target} onChange={onChange} /></div>
              <div><label className="label">Strategy Tag</label><input className="input" name="strategyTag" value={form.strategyTag} onChange={onChange} placeholder="Breakout / VWAP" /></div>
              <div className="sm:col-span-2 lg:col-span-2">
                <label className="label">Emotion / Mistake Tags (multiple)</label>
                <div className="flex flex-wrap gap-2">
                  {EMOTION_TAGS.map((tag) => {
                    const active = (form.emotionTags || []).includes(tag);
                    return (
                      <button type="button" key={tag} onClick={() => setForm((p) => { const curr = Array.isArray(p.emotionTags) ? p.emotionTags : []; const next = curr.includes(tag) ? curr.filter((t)=>t!==tag) : [...curr, tag]; return { ...p, emotionTags: next, emotionTag: next[0] || "" }; })} className={`px-2.5 py-1.5 rounded-lg text-[11px] border transition ${active ? "bg-white text-black border-white" : "bg-panel2 text-zinc-300 border-line hover:border-zinc-500"}`}>{tag}</button>
                    );
                  })}
                </div>
                <p className="mt-1.5 text-[11px] text-zinc-500">Select one or more tags.</p>
              </div>
              <div><label className="label">Followed SL?</label><select className="select" name="followedStopLoss" value={form.followedStopLoss} onChange={onChange}><option value="">Not set</option><option value="true">Yes</option><option value="false">No</option></select></div>
              <div><label className="label">Followed Plan?</label><select className="select" name="followedPlan" value={form.followedPlan} onChange={onChange}><option value="">Not set</option><option value="true">Yes</option><option value="false">No</option></select></div>
              <div><label className="label">Setup Quality</label><select className="select" name="setupQuality" value={form.setupQuality} onChange={onChange}><option value="">Not set</option><option value="A">A</option><option value="B">B</option><option value="C">C</option></select></div>
            </div>

            <div className="border-t border-line pt-4">
              <div className="text-xs tracking-[0.16em] uppercase text-zinc-500 mb-3">Charges (Manual / Custom Total)</div>
              <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-3">
                <div><label className="label">Brokerage</label><input className="input" type="number" step="0.01" name="brokerage" value={form.brokerage} onChange={onChange} /></div>
                <div><label className="label">STT</label><input className="input" type="number" step="0.01" name="stt" value={form.stt} onChange={onChange} /></div>
                <div><label className="label">Exchange</label><input className="input" type="number" step="0.01" name="exchangeCharges" value={form.exchangeCharges} onChange={onChange} /></div>
                <div><label className="label">GST</label><input className="input" type="number" step="0.01" name="gst" value={form.gst} onChange={onChange} /></div>
                <div><label className="label">SEBI</label><input className="input" type="number" step="0.01" name="sebiCharges" value={form.sebiCharges} onChange={onChange} /></div>
                <div><label className="label">Stamp Duty</label><input className="input" type="number" step="0.01" name="stampDuty" value={form.stampDuty} onChange={onChange} /></div>
                <div className="lg:col-span-2"><label className="label">Total Charges (optional override)</label><input className="input" type="number" step="0.01" name="totalCharges" value={form.totalCharges} onChange={onChange} placeholder="Leave blank to use sum of charges" /></div>
              </div>
            </div>

            <div><label className="label">Notes</label><textarea className="input min-h-[88px]" name="notes" value={form.notes} onChange={onChange} placeholder="What went right/wrong?" /></div>

            <div className="rounded-xl border border-line bg-panel2 p-4 grid grid-cols-2 sm:grid-cols-4 gap-3">
              <div><div className="label">Points</div><div className={`text-lg font-semibold ${pnlClass(preview.points)}`}>{preview.points.toFixed(2)}</div></div>
              <div><div className="label">Gross P&L</div><div className={`text-lg font-semibold ${pnlClass(preview.gross)}`}>₹{formatINR(preview.gross)}</div></div>
              <div><div className="label">Charges</div><div className="text-lg font-semibold text-zinc-200">₹{formatINR(preview.charges)}</div></div>
              <div><div className="label">Net P&L</div><div className={`text-lg font-semibold ${pnlClass(preview.net)}`}>₹{formatINR(preview.net)}</div></div>
            </div>

            <div className="flex gap-3">
              <button disabled={saving} className="btn-primary">{saving ? "Saving..." : editingId ? "Update Trade" : "Save Trade"}</button>
              {editingId && <button type="button" onClick={reset} className="btn-secondary">Cancel</button>}
            </div>
          </form>
        </div>

        <div className="card-pad">
          <h2 className="text-base font-semibold text-white mb-1">Quick Notes</h2>
          <p className="text-sm text-zinc-400 mb-4">This journal auto-calculates net P&L and sends feedback notifications after save.</p>
          <ul className="space-y-2 text-sm text-zinc-300 list-disc pl-5">
            <li>Use tags like <span className="text-zinc-100">FOMO</span> or <span className="text-zinc-100">RULE_FOLLOWED</span>.</li>
            <li>Export your trades to Excel anytime.</li>
            <li>AI analysis needs at least 5 trades.</li>
          </ul>
          {loading && <div className="mt-4 text-sm text-zinc-500">Loading trades...</div>}
        </div>
      </div>

      <div className="card">
        <div className="p-4 border-b border-line flex items-center justify-between">
          <h2 className="text-base font-semibold text-white">Recent Trades</h2>
          <span className="text-xs text-zinc-500">Last 100 (filtered)</span>
        </div>
        <div className="table-wrap border-0 rounded-none">
          <table className="min-w-full">
            <thead>
              <tr>
                <th className="th">Date</th><th className="th">Instrument</th><th className="th">Type</th><th className="th">Qty</th><th className="th">Net P&L</th><th className="th">RR</th><th className="th">Tag</th><th className="th">Actions</th>
              </tr>
            </thead>
            <tbody>
              {trades.map((t) => (
                <tr key={t._id} className="hover:bg-white/[0.02]">
                  <td className="td text-zinc-300">{formatDateTime(t.tradeDate)}</td>
                  <td className="td"><div className="text-white">{t.instrument}</div><div className="text-[11px] text-zinc-500">{t.indexName}</div></td>
                  <td className="td"><span className={`pill ${t.tradeType === "BUY" ? "border-emerald-500/30 text-emerald-300 bg-emerald-500/10" : "border-rose-500/30 text-rose-300 bg-rose-500/10"}`}>{t.tradeType}</span></td>
                  <td className="td text-zinc-300">{t.quantity}</td>
                  <td className={`td font-medium ${pnlClass(t.netPnl)}`}>₹{formatINR(t.netPnl)}</td>
                  <td className="td text-zinc-300">{t.riskRewardRatio || 0}</td>
                  <td className="td text-zinc-400">{(Array.isArray(t.emotionTags) && t.emotionTags.length ? t.emotionTags : (t.emotionTag ? [t.emotionTag] : [])).join(", ") || "-"}</td>
                  <td className="td">
                    <div className="flex gap-2">
                      <button onClick={() => startEdit(t)} className="text-xs px-2 py-1 rounded border border-line hover:bg-white/5">Edit</button>
                      <button onClick={() => removeTrade(t._id)} className="text-xs px-2 py-1 rounded border border-rose-500/30 text-rose-300 hover:bg-rose-500/10">Delete</button>
                    </div>
                  </td>
                </tr>
              ))}
              {!trades.length && !loading && <tr><td className="td text-zinc-500" colSpan={8}>No trades yet. Add your first trade.</td></tr>}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
