import { useEffect, useState } from "react";
import api from "../../api/axios";
import TradingViewNifty from "../../components/signals/TradingViewNifty";
import { formatDateTime, formatPoints } from "../../utils/format";
import { useSocket } from "../../context/SocketContext";

const BIASES = ["BULLISH", "BEARISH", "SIDEWAYS", "NO_TRADE"];

function errorText(e) {
  const msg = e?.response?.data?.message || e?.message || "Request failed";
  if (e?.response?.status === 403) {
    return `${msg} — Apna client session logout karke /admin/login se admin password se login karo.`;
  }
  return msg;
}

export default function AdminSignalControl() {
  const { socket } = useSocket();
  const [bias, setBias] = useState(null);
  const [biasForm, setBiasForm] = useState({ bias: "NO_TRADE", note: "", indexName: "NIFTY" });
  const [form, setForm] = useState({
    contract: "", indexName: "NIFTY", expiry: "", strike: "", optionType: "CE", action: "BUY",
    entryPrice: "", stopLoss: "", target1: "", target2: "", logicRemarks: ""
  });
  const [overview, setOverview] = useState({ active: [], completed: [], performance: null });
  const [loading, setLoading] = useState(true);
  const [savingBias, setSavingBias] = useState(false);
  const [publishing, setPublishing] = useState(false);
  const [msg, setMsg] = useState("");
  const [err, setErr] = useState("");
  const [closeMap, setCloseMap] = useState({}); // id -> {exitPrice, proofNote}
  const [uploadingId, setUploadingId] = useState(null);

  const load = async () => {
    try {
      const [bRes, oRes] = await Promise.all([
        api.get("/market/bias", { params: { indexName: "NIFTY" } }),
        api.get("/signals/overview"),
      ]);
      setBias(bRes.data.bias);
      if (bRes.data.bias) setBiasForm((p) => ({ ...p, bias: bRes.data.bias.bias, note: bRes.data.bias.note || "" }));
      setOverview({ active: oRes.data.active || [], completed: oRes.data.completed || [], performance: oRes.data.performance || null });
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => { load(); }, []);

  useEffect(() => {
    if (!socket) return;
    const refresh = () => load();
    socket.on("new_admin_trade", refresh);
    socket.on("trade_closed", refresh);
    socket.on("market_bias_updated", ({ bias: b }) => { if (b) setBias(b); });
    return () => {
      socket.off("new_admin_trade", refresh);
      socket.off("trade_closed", refresh);
      socket.off("market_bias_updated");
    };
  }, [socket]);

  const p = overview.performance || { totalTrades:0,wins:0,losses:0,winRate:0,lossRate:0,totalWinPoints:0,totalLossPoints:0,netPoints:0 };

  const submitBias = async (e) => {
    e.preventDefault(); setErr(""); setMsg(""); setSavingBias(true);
    try {
      const { data } = await api.post("/market/bias", biasForm);
      setBias(data.bias);
      setMsg("Market bias updated and broadcast to clients.");
    } catch (e2) { setErr(errorText(e2)); }
    finally { setSavingBias(false); }
  };

  const onForm = (e) => setForm((prev) => ({ ...prev, [e.target.name]: e.target.value }));

  const publishSignal = async (e) => {
    e.preventDefault(); setErr(""); setMsg(""); setPublishing(true);
    try {
      const payload = {
        ...form,
        strike: form.strike === "" ? null : Number(form.strike),
        entryPrice: Number(form.entryPrice),
        stopLoss: Number(form.stopLoss),
        target1: Number(form.target1),
        target2: form.target2 === "" ? null : Number(form.target2),
      };
      await api.post("/signals", payload);
      setMsg("Signal published live to clients.");
      setForm({ contract: "", indexName: "NIFTY", expiry: "", strike: "", optionType: "CE", action: "BUY", entryPrice: "", stopLoss: "", target1: "", target2: "", logicRemarks: "" });
      await load();
    } catch (e2) { setErr(errorText(e2)); }
    finally { setPublishing(false); }
  };

  const setCloseVal = (id, key, value) => setCloseMap((p) => ({ ...p, [id]: { ...(p[id] || {}), [key]: value } }));

  const closeSignal = async (id, status) => {
    setErr(""); setMsg("");
    try {
      const v = closeMap[id] || {};
      const payload = { status };
      if (v.exitPrice !== undefined && v.exitPrice !== "") payload.exitPrice = Number(v.exitPrice);
      if (v.proofNote) payload.proofNote = v.proofNote;
      await api.patch(`/signals/${id}/close`, payload);
      setMsg(`Signal marked as ${status.replace("_", " ")}.`);
      await load();
    } catch (e2) { setErr(errorText(e2)); }
  };

  const uploadProof = async (id, file) => {
    if (!file) return;
    setErr(""); setMsg(""); setUploadingId(id);
    try {
      const fd = new FormData();
      fd.append("proof", file);
      const note = closeMap[id]?.proofNote;
      if (note) fd.append("proofNote", note);
      await api.post(`/signals/${id}/proof`, fd, { headers: { "Content-Type": "multipart/form-data" } });
      setMsg("Proof image uploaded.");
      await load();
    } catch (e2) { setErr(errorText(e2)); }
    finally { setUploadingId(null); }
  };

  return (
    <div className="space-y-6">
      <div>
        <p className="text-xs tracking-[0.22em] uppercase text-black/50">Admin Panel</p>
        <h1 className="mt-2 text-2xl sm:text-3xl font-semibold text-black">Live Market Control & Signal Panel</h1>
        <p className="mt-1 text-sm text-black/60">Set market bias, publish Nifty signals, close trades, and upload proof for clients.</p>
      </div>

      {err && <div className="rounded-lg border border-rose-500/30 bg-rose-500/10 px-4 py-3 text-sm text-rose-200">{err}</div>}
      {msg && <div className="rounded-lg border border-emerald-500/30 bg-emerald-500/10 px-4 py-3 text-sm text-emerald-200">{msg}</div>}

      <div className="grid xl:grid-cols-[1.2fr_0.8fr] gap-6">
        <TradingViewNifty symbol="NSE:NIFTY" />
        <div className="card-pad">
          <h2 className="text-base font-semibold text-black mb-1">Market Direction Control</h2>
          <p className="text-xs text-black/50 mb-4">Broadcasts in real time to all clients.</p>
          <form onSubmit={submitBias} className="space-y-3">
            <div>
              <label className="label">Bias</label>
              <select className="select" value={biasForm.bias} onChange={(e) => setBiasForm((p) => ({ ...p, bias: e.target.value }))}>
                {BIASES.map((b) => <option key={b} value={b}>{b.replace("_", " ")}</option>)}
              </select>
            </div>
            <div>
              <label className="label">Market Note</label>
              <textarea className="input min-h-[90px]" value={biasForm.note} onChange={(e) => setBiasForm((p) => ({ ...p, note: e.target.value }))} placeholder="e.g. Wait for breakout above 22550 / avoid overtrading" />
            </div>
            <button disabled={savingBias} className="btn-primary w-full">{savingBias ? "Updating..." : "Update Bias & Broadcast"}</button>
          </form>
          <div className="mt-4 p-3 rounded-lg bg-panel2 border border-line/70 text-sm">
            <div className="text-black/50 text-xs uppercase tracking-[0.14em]">Current</div>
            <div className="mt-1 text-black font-medium">{bias?.bias?.replace("_", " ") || "NO TRADE"}</div>
            {bias?.note && <div className="mt-1 text-black/60 text-xs">{bias.note}</div>}
          </div>
        </div>
      </div>

      <div className="grid xl:grid-cols-[1fr_1fr] gap-6">
        <div className="card-pad">
          <h2 className="text-base font-semibold text-black mb-4">Publish New Trade Signal</h2>
          <form onSubmit={publishSignal} className="grid sm:grid-cols-2 gap-3">
            <div className="sm:col-span-2"><label className="label">Option Contract</label><input className="input" name="contract" value={form.contract} onChange={onForm} placeholder="NIFTY 20 JUN 24500 CE" required /></div>
            <div><label className="label">Index</label><select className="select" name="indexName" value={form.indexName} onChange={onForm}><option>NIFTY</option><option>BANKNIFTY</option><option>FINNIFTY</option><option>SENSEX</option></select></div>
            <div><label className="label">Action</label><select className="select" name="action" value={form.action} onChange={onForm}><option>BUY</option><option>SELL</option></select></div>
            <div><label className="label">Expiry (optional)</label><input className="input" name="expiry" value={form.expiry} onChange={onForm} placeholder="20 JUN 2026" /></div>
            <div><label className="label">Strike</label><input className="input" type="number" name="strike" value={form.strike} onChange={onForm} placeholder="24500" /></div>
            <div><label className="label">Option Type</label><select className="select" name="optionType" value={form.optionType} onChange={onForm}><option>CE</option><option>PE</option><option>FUT</option><option>EQ</option></select></div>
            <div><label className="label">Entry Price</label><input className="input" type="number" step="0.05" name="entryPrice" value={form.entryPrice} onChange={onForm} required /></div>
            <div><label className="label">Stop Loss</label><input className="input" type="number" step="0.05" name="stopLoss" value={form.stopLoss} onChange={onForm} required /></div>
            <div><label className="label">Target 1</label><input className="input" type="number" step="0.05" name="target1" value={form.target1} onChange={onForm} required /></div>
            <div><label className="label">Target 2 (optional)</label><input className="input" type="number" step="0.05" name="target2" value={form.target2} onChange={onForm} /></div>
            <div className="sm:col-span-2"><label className="label">Logic / Remarks</label><textarea className="input min-h-[80px]" name="logicRemarks" value={form.logicRemarks} onChange={onForm} placeholder="Setup reason, risk note..." /></div>
            <div className="sm:col-span-2"><button disabled={publishing} className="btn-primary">{publishing ? "Publishing..." : "Publish Signal (Live)"}</button></div>
          </form>
        </div>

        <div className="card-pad">
          <h2 className="text-base font-semibold text-black mb-4">Performance Summary</h2>
          <div className="grid grid-cols-2 gap-3">
            <div className="bg-panel2 rounded-lg p-3 border border-line/70"><div className="text-[10px] uppercase tracking-[0.14em] text-black/50">Total Trades</div><div className="mt-1 text-xl font-semibold text-black">{p.totalTrades}</div></div>
            <div className="bg-panel2 rounded-lg p-3 border border-line/70"><div className="text-[10px] uppercase tracking-[0.14em] text-black/50">Win / Loss %</div><div className="mt-1 text-lg font-semibold"><span className="text-emerald-400">{p.winRate}%</span> <span className="text-black/50">/</span> <span className="text-rose-400">{p.lossRate}%</span></div></div>
            <div className="bg-panel2 rounded-lg p-3 border border-line/70"><div className="text-[10px] uppercase tracking-[0.14em] text-black/50">Win Points</div><div className="mt-1 text-xl font-semibold text-emerald-400">+{p.totalWinPoints}</div></div>
            <div className="bg-panel2 rounded-lg p-3 border border-line/70"><div className="text-[10px] uppercase tracking-[0.14em] text-black/50">Loss Points</div><div className="mt-1 text-xl font-semibold text-rose-400">-{p.totalLossPoints}</div></div>
            <div className="bg-panel2 rounded-lg p-3 border border-line/70 col-span-2"><div className="text-[10px] uppercase tracking-[0.14em] text-black/50">Net Nifty F&O Points</div><div className={`mt-1 text-2xl font-bold ${p.netPoints >= 0 ? "text-emerald-400" : "text-rose-400"}`}>{formatPoints(p.netPoints)}</div></div>
          </div>
        </div>
      </div>

      <div className="card">
        <div className="px-4 py-3 border-b border-line flex items-center justify-between">
          <h2 className="text-base font-semibold text-black">Active Trades (Manage)</h2>
          <span className="text-xs text-black/50">{overview.active.length} active</span>
        </div>
        <div className="p-4 space-y-4">
          {loading ? <div className="text-sm text-black/60">Loading...</div> : overview.active.length === 0 ? <div className="text-sm text-black/50">No active signals.</div> : overview.active.map((s) => {
            const v = closeMap[s._id] || {};
            return (
              <div key={s._id} className="rounded-lg border border-line bg-panel2 p-4">
                <div className="flex flex-col lg:flex-row lg:items-start lg:justify-between gap-3">
                  <div>
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="text-black font-medium">{s.contract}</span>
                      <span className={`pill ${s.action === "BUY" ? "border-emerald-500/30 bg-emerald-500/10 text-emerald-300" : "border-rose-500/30 bg-rose-500/10 text-rose-300"}`}>{s.action}</span>
                      <span className="pill border-sky-500/30 bg-sky-500/10 text-sky-300">ACTIVE</span>
                    </div>
                    <div className="mt-2 text-sm text-black/60">Entry: <span className="text-zinc-200">{s.entryPrice}</span> • SL: <span className="text-rose-300">{s.stopLoss}</span> • T1: <span className="text-emerald-300">{s.target1}</span>{s.target2 ? <> • T2: <span className="text-emerald-300">{s.target2}</span></> : null}</div>
                    <div className="mt-1 text-xs text-black/50">{formatDateTime(s.publishedAt || s.createdAt)}</div>
                  </div>
                  <div className="grid sm:grid-cols-2 gap-2 min-w-[280px]">
                    <input className="input" placeholder="Custom exit price (optional)" value={v.exitPrice || ""} onChange={(e) => setCloseVal(s._id, "exitPrice", e.target.value)} />
                    <input className="input" placeholder="Proof note (optional)" value={v.proofNote || ""} onChange={(e) => setCloseVal(s._id, "proofNote", e.target.value)} />
                  </div>
                </div>
                <div className="mt-3 flex flex-wrap gap-2">
                  <button onClick={() => closeSignal(s._id, "TARGET_HIT")} className="btn bg-emerald-500/15 text-emerald-300 border border-emerald-500/30 hover:bg-emerald-500/25">Mark Target Hit</button>
                  <button onClick={() => closeSignal(s._id, "SL_HIT")} className="btn bg-rose-500/15 text-rose-300 border border-rose-500/30 hover:bg-rose-500/25">Mark SL Hit</button>
                  <button onClick={() => closeSignal(s._id, "CLOSED")} className="btn-secondary">Close (Custom)</button>
                </div>
              </div>
            );
          })}
        </div>
      </div>

      <div className="card">
        <div className="px-4 py-3 border-b border-line">
          <h2 className="text-base font-semibold text-black">Completed Trades (Proof Upload)</h2>
        </div>
        <div className="p-4 space-y-3">
          {overview.completed.length === 0 ? <div className="text-sm text-black/50">No completed trades yet.</div> : overview.completed.map((s) => (
            <div key={s._id} className="rounded-lg border border-line bg-panel2 p-4 flex flex-col lg:flex-row lg:items-center gap-3 lg:justify-between">
              <div>
                <div className="flex items-center gap-2 flex-wrap">
                  <span className="text-black font-medium">{s.contract}</span>
                  <span className={`pill ${s.status === "TARGET_HIT" ? "border-emerald-500/30 bg-emerald-500/10 text-emerald-300" : s.status === "SL_HIT" ? "border-rose-500/30 bg-rose-500/10 text-rose-300" : "border-zinc-500/30 bg-zinc-500/10 text-black/70"}`}>{s.status.replace("_", " ")}</span>
                  <span className={`text-sm font-medium ${s.points >= 0 ? "text-emerald-400" : "text-rose-400"}`}>{formatPoints(s.points)} pts</span>
                </div>
                <div className="mt-1 text-xs text-black/50">Entry {s.entryPrice} ? Exit {s.exitPrice ?? "-"} • {formatDateTime(s.closedAt || s.updatedAt)}</div>
                {s.proofImageUrl && <a className="mt-1 inline-block text-xs text-black underline underline-offset-4" href={s.proofImageUrl} target="_blank" rel="noreferrer">View proof</a>}
              </div>
              <div className="flex items-center gap-2">
                <label className="btn-secondary cursor-pointer">
                  {uploadingId === s._id ? "Uploading..." : (s.proofImageUrl ? "Replace Proof" : "Upload Proof")}
                  <input type="file" accept="image/*" className="hidden" onChange={(e) => uploadProof(s._id, e.target.files?.[0])} disabled={uploadingId === s._id} />
                </label>
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
