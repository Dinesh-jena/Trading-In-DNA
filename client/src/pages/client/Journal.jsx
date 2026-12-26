import { useEffect, useMemo, useState } from "react";
import api from "../../api/axios";
import { formatDateTime, formatINR, pnlClass } from "../../utils/format";

const emptyForm = {
  tradeDate: new Date().toISOString().slice(0, 16),
  instrument: "",
  indexName: "NIFTY",
  tradeType: "BUY",
  lots: 1,
  quantity: 50,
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
  setupQuality: "",
  followedStopLoss: "",
  followedPlan: "",
  notes: "",
};

function num(v) { const n = Number(v); return Number.isFinite(n) ? n : 0; }

export default function Journal() {
  const [trades, setTrades] = useState([]);
  const [summary, setSummary] = useState(null);
  const [form, setForm] = useState(emptyForm);
  const [editingId, setEditingId] = useState(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  const load = async () => {
    setLoading(true);
    try {
      const [listRes, sumRes] = await Promise.all([
        api.get("/journal", { params: { limit: 20 } }),
        api.get("/journal/summary"),
      ]);
      setTrades(listRes.data.items || []);
      setSummary(sumRes.data.summary || null);
    } catch (e) {
      setError(e?.response?.data?.message || "Failed to load journal.");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => { load(); }, []);

  const onChange = (e) => {
    const { name, value } = e.target;
    setForm((p) => ({ ...p, [name]: value }));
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

  const remove = async (id) => {
    if (!window.confirm("Delete this trade?")) return;
    try {
      await api.delete(`/journal/${id}`);
      await load();
    } catch (e) {
      setError(e?.response?.data?.message || "Delete failed.");
    }
  };

  return (
    <div className="space-y-6">
      <div>
        <p className="text-xs tracking-[0.22em] uppercase text-zinc-500">Client Panel</p>
        <h1 className="mt-2 text-2xl sm:text-3xl font-semibold text-white">Trading Journal</h1>
        <p className="mt-1 text-sm text-zinc-400">Log trades, auto-calculate P&L/charges, and track your behavior.</p>
      </div>

      {summary && (
        <div className="grid grid-cols-2 md:grid-cols-4 xl:grid-cols-7 gap-3">
          {[
            ["Trades", summary.totalTrades],
            ["Win %", `${summary.winRate}%`],
            ["Loss %", `${summary.lossRate}%`],
            ["Gross P&L", `₹${formatINR(summary.grossPnl)}`],
            ["Charges", `₹${formatINR(summary.totalCharges)}`],
            ["Net P&L", `₹${formatINR(summary.netPnl)}`],
            ["Avg R:R", `${summary.avgRiskReward}R`],
          ].map(([label, value]) => (
            <div key={label} className="card p-3">
              <div className="text-[10px] uppercase tracking-[0.14em] text-zinc-500">{label}</div>
              <div className={`mt-1 text-lg font-semibold ${label === "Net P&L" ? pnlClass(summary.netPnl) : "text-white"}`}>{value}</div>
            </div>
          ))}
        </div>
      )}

      <div className="grid xl:grid-cols-[1.1fr_0.9fr] gap-6">
        <div className="card-pad">
          <div className="flex items-center justify-between gap-3 mb-4">
            <h2 className="text-base font-semibold text-white">{editingId ? "Edit Trade" : "Add Trade"}</h2>
            {editingId && <button onClick={reset} className="btn-secondary px-3 py-2 text-xs">Cancel edit</button>}
          </div>
          {error && <div className="mb-4 rounded-lg border border-rose-500/30 bg-rose-500/10 px-3 py-2 text-sm text-rose-200">{error}</div>}
          {notice && <div className="mb-4 rounded-lg border border-emerald-500/30 bg-emerald-500/10 px-3 py-2 text-sm text-emerald-200">{notice}</div>}
          <form onSubmit={submit} className="space-y-4">
            <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-3">
              <div><label className="label">Date/Time</label><input className="input" type="datetime-local" name="tradeDate" value={form.tradeDate} onChange={onChange} required /></div>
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
              <div><label className="label">Emotion / Mistake Tag</label>
                <select className="select" name="emotionTag" value={form.emotionTag} onChange={onChange}>
                  <option value="">Select</option>
                  <option value="RULE_FOLLOWED">RULE_FOLLOWED</option>
                  <option value="FOMO">FOMO</option>
                  <option value="REVENGE_TRADE">REVENGE_TRADE</option>
                  <option value="OVERTRADING">OVERTRADING</option>
                  <option value="GREED">GREED</option>
                  <option value="FEAR">FEAR</option>
                  <option value="IMPATIENCE">IMPATIENCE</option>
                  <option value="HESITATION">HESITATION</option>
                </select>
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

            <div>
              <label className="label">Notes</label>
              <textarea className="input min-h-[90px]" name="notes" value={form.notes} onChange={onChange} placeholder="What went right/wrong? Execution notes..." />
            </div>

            <div className="flex flex-wrap items-center gap-3 pt-2">
              <button disabled={saving} className="btn-primary">{saving ? "Saving..." : editingId ? "Update Trade" : "Save Trade"}</button>
              <button type="button" onClick={reset} className="btn-secondary">Reset</button>
            </div>
          </form>
        </div>

        <div className="space-y-4">
          <div className="card-pad">
            <h3 className="text-sm font-semibold text-white mb-4">Live P&L Preview</h3>
            <div className="space-y-3 text-sm">
              <div className="flex justify-between"><span className="text-zinc-400">Points</span><span className={pnlClass(preview.points)}>{preview.points.toFixed(2)}</span></div>
              <div className="flex justify-between"><span className="text-zinc-400">Gross P&L</span><span className={pnlClass(preview.gross)}>₹{formatINR(preview.gross)}</span></div>
              <div className="flex justify-between"><span className="text-zinc-400">Total Charges</span><span className="text-zinc-200">₹{formatINR(preview.charges)}</span></div>
              <div className="border-t border-line pt-3 flex justify-between font-medium"><span className="text-zinc-300">Net P&L</span><span className={pnlClass(preview.net)}>₹{formatINR(preview.net)}</span></div>
            </div>
            <p className="mt-4 text-xs text-zinc-500">Server final calculation save hoti hai (source of truth). Ye preview quick estimate hai.</p>
          </div>

          <div className="card-pad">
            <h3 className="text-sm font-semibold text-white mb-3">Smart Feedback Rules (Active)</h3>
            <ul className="text-xs text-zinc-400 space-y-2 list-disc pl-4">
              <li>SL follow / strong R:R par positive notification.</li>
              <li>No SL, FOMO, Revenge, Overtrading tags par warning alert.</li>
              <li>Daily max trades/loss limit breach par warning.</li>
              <li>Notifications bell + history me save hoti hain.</li>
            </ul>
          </div>
        </div>
      </div>

      <div className="card">
        <div className="px-4 py-3 border-b border-line flex items-center justify-between">
          <h2 className="text-base font-semibold text-white">Recent Trades</h2>
          <span className="text-xs text-zinc-500">{trades.length} shown</span>
        </div>
        <div className="table-wrap border-0 rounded-none">
          <table className="min-w-full">
            <thead>
              <tr>
                <th className="th">Date</th>
                <th className="th">Instrument</th>
                <th className="th">Type</th>
                <th className="th">Qty</th>
                <th className="th">Entry</th>
                <th className="th">Exit</th>
                <th className="th">Charges</th>
                <th className="th">Net P&L</th>
                <th className="th">R:R</th>
                <th className="th">Tag</th>
                <th className="th">Actions</th>
              </tr>
            </thead>
            <tbody>
              {loading ? (
                <tr><td className="td text-zinc-400" colSpan={11}>Loading trades...</td></tr>
              ) : trades.length === 0 ? (
                <tr><td className="td text-zinc-400" colSpan={11}>No trades yet. Add your first trade above.</td></tr>
              ) : trades.map((t) => (
                <tr key={t._id} className="hover:bg-white/[0.02]">
                  <td className="td text-zinc-300">{formatDateTime(t.tradeDate)}</td>
                  <td className="td text-white">{t.instrument}</td>
                  <td className="td"><span className={`pill ${t.tradeType === "BUY" ? "border-emerald-500/30 text-emerald-300 bg-emerald-500/10" : "border-rose-500/30 text-rose-300 bg-rose-500/10"}`}>{t.tradeType}</span></td>
                  <td className="td text-zinc-300">{t.quantity}</td>
                  <td className="td text-zinc-300">{t.entryPrice}</td>
                  <td className="td text-zinc-300">{t.exitPrice}</td>
                  <td className="td text-zinc-300">₹{formatINR(t.totalCharges)}</td>
                  <td className={`td font-medium ${pnlClass(t.netPnl)}`}>₹{formatINR(t.netPnl)}</td>
                  <td className="td text-zinc-300">{t.riskRewardRatio || 0}R</td>
                  <td className="td text-zinc-400">{t.emotionTag || "-"}</td>
                  <td className="td">
                    <div className="flex gap-2">
                      <button onClick={() => startEdit(t)} className="px-2.5 py-1.5 rounded-md bg-white/5 hover:bg-white/10 text-xs text-zinc-200">Edit</button>
                      <button onClick={() => remove(t._id)} className="px-2.5 py-1.5 rounded-md bg-rose-500/10 hover:bg-rose-500/20 text-xs text-rose-300">Delete</button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
