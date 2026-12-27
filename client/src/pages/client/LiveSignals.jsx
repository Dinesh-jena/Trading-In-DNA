import { useEffect, useState } from "react";
import api from "../../api/axios";
import NiftyInteractiveChart from "../../components/signals/NiftyInteractiveChart";
import { formatDateTime, formatPoints } from "../../utils/format";
import { useSocket } from "../../context/SocketContext";

const biasStyles = {
  BULLISH: "bg-emerald-500/15 text-emerald-300 border-emerald-500/30",
  BEARISH: "bg-rose-500/15 text-rose-300 border-rose-500/30",
  SIDEWAYS: "bg-amber-500/15 text-amber-300 border-amber-500/30",
  NO_TRADE: "bg-zinc-500/15 text-zinc-300 border-zinc-500/30",
};

function StatusBadge({ status }) {
  const map = {
    ACTIVE: "border-sky-500/30 bg-sky-500/10 text-sky-300",
    TARGET_HIT: "border-emerald-500/30 bg-emerald-500/10 text-emerald-300",
    SL_HIT: "border-rose-500/30 bg-rose-500/10 text-rose-300",
    CLOSED: "border-zinc-500/30 bg-zinc-500/10 text-zinc-300",
  };
  return <span className={`pill ${map[status] || map.CLOSED}`}>{status?.replace("_", " ")}</span>;
}

export default function LiveSignals() {
  const { socket } = useSocket();
  const [bias, setBias] = useState(null);
  const [overview, setOverview] = useState({ active: [], completed: [], performance: null });
  const [loading, setLoading] = useState(true);
  const [proofModal, setProofModal] = useState(null);
  const [analystStatus, setAnalystStatus] = useState({ checked: false, assigned: false, available: false, name: "" });

  useEffect(() => {
    let mounted = true;
    (async () => {
      try {
        const me = JSON.parse(localStorage.getItem("user") || "null");
        const assignedAdminId = me?.assignedAdminId;
        if (!assignedAdminId) {
          if (mounted) setAnalystStatus({ checked: true, assigned: false, available: false, name: "" });
          return;
        }
        const { data } = await api.get("/analysts/suggested");
        const found = (data?.items || []).find((a) => String(a.id) === String(assignedAdminId));
        if (mounted) setAnalystStatus({ checked: true, assigned: true, available: !!found, name: found?.name || "" });
      } catch {
        if (mounted) setAnalystStatus({ checked: true, assigned: !!(JSON.parse(localStorage.getItem("user") || "null")?.assignedAdminId), available: true, name: "" });
      }
    })();
    return () => { mounted = false; };
  }, []);

  const load = async () => {
    try {
      const [biasRes, ovRes] = await Promise.all([
        api.get("/market/bias", { params: { indexName: "NIFTY" } }),
        api.get("/signals/overview"),
      ]);
      setBias(biasRes.data.bias);
      setOverview({
        active: ovRes.data.active || [],
        completed: ovRes.data.completed || [],
        performance: ovRes.data.performance || null,
      });
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => { load(); }, []);

  useEffect(() => {
    if (!socket) return;
    const onNew = ({ signal }) => {
      if (!signal) return;
      setOverview((p) => ({ ...p, active: [signal, ...(p.active || []).filter((s) => s._id !== signal._id)] }));
    };
    const onClosed = ({ signal, performance }) => {
      if (!signal) return;
      setOverview((p) => ({
        ...p,
        active: (p.active || []).filter((s) => s._id !== signal._id),
        completed: [signal, ...(p.completed || []).filter((s) => s._id !== signal._id)].slice(0, 20),
        performance: performance || p.performance,
      }));
    };
    const onBias = ({ bias: b }) => { if (b) setBias(b); };
    socket.on("new_admin_trade", onNew);
    socket.on("trade_closed", onClosed);
    socket.on("market_bias_updated", onBias);
    return () => {
      socket.off("new_admin_trade", onNew);
      socket.off("trade_closed", onClosed);
      socket.off("market_bias_updated", onBias);
    };
  }, [socket]);

  const p = overview.performance || { totalTrades:0,wins:0,losses:0,winRate:0,lossRate:0,totalWinPoints:0,totalLossPoints:0,netPoints:0 };

  return (
    <div className="space-y-6">
      <div>
        <p className="text-xs tracking-[0.22em] uppercase text-zinc-500">Client Panel</p>
        <h1 className="mt-2 text-2xl sm:text-3xl font-semibold text-white">Live Nifty Signals</h1>
        <p className="mt-1 text-sm text-zinc-400">Live chart, admin bias, and real-time trade signals with transparent results.</p>
      </div>

      {analystStatus.checked && !analystStatus.assigned && (
        <div className="rounded-xl border border-amber-500/30 bg-amber-500/10 px-4 py-4 text-sm text-amber-200">
          <div className="font-medium">No research analyst selected yet.</div>
          <div className="mt-1 text-amber-100/80">Select an analyst from your dashboard to receive live Nifty signals and market bias updates.</div>
          <a href="/client" className="inline-block mt-3 text-amber-300 underline">Go to Dashboard & choose analyst</a>
        </div>
      )}
      {analystStatus.checked && analystStatus.assigned && !analystStatus.available && (
        <div className="rounded-xl border border-rose-500/30 bg-rose-500/10 px-4 py-4 text-sm text-rose-200">
          <div className="font-medium">Your assigned analyst is currently unavailable.</div>
          <div className="mt-1 text-rose-100/80">Your journal and past history are safe. You can choose another active analyst from the dashboard.</div>
          <a href="/client" className="inline-block mt-3 text-rose-200 underline">Go to Dashboard & select another analyst</a>
        </div>
      )}

      <div className={`card p-4 sm:p-5 border ${biasStyles[bias?.bias || "NO_TRADE"]}`}>
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
          <div>
            <div className="text-[11px] uppercase tracking-[0.18em] opacity-80">Today's Market Direction (NIFTY)</div>
            <div className="mt-1 text-2xl sm:text-3xl font-bold tracking-wide">{bias?.bias?.replace("_", " ") || "NO TRADE"}</div>
            {bias?.note ? <div className="mt-2 text-sm opacity-90">{bias.note}</div> : <div className="mt-2 text-sm opacity-75">No note from admin yet.</div>}
          </div>
          <div className="text-xs opacity-75">
            <div>Updated: {bias?.updatedAt ? formatDateTime(bias.updatedAt) : "-"}</div>
            <div className="mt-1">By: {bias?.updatedBy?.name || "Admin"}</div>
          </div>
        </div>
      </div>

      <div className="grid xl:grid-cols-[1.4fr_0.9fr] gap-6">
        <NiftyInteractiveChart symbol="NSE:NIFTY" />
        <div className="card-pad">
          <h3 className="text-sm font-semibold text-white mb-4">Admin Performance (Nifty F&O)</h3>
          <div className="grid grid-cols-2 gap-3">
            <div className="bg-panel2 rounded-lg p-3 border border-line/70"><div className="text-[10px] uppercase tracking-[0.14em] text-zinc-500">Total Trades</div><div className="mt-1 text-xl font-semibold text-white">{p.totalTrades}</div></div>
            <div className="bg-panel2 rounded-lg p-3 border border-line/70"><div className="text-[10px] uppercase tracking-[0.14em] text-zinc-500">Win / Loss %</div><div className="mt-1 text-xl font-semibold"><span className="text-emerald-400">{p.winRate}%</span> <span className="text-zinc-500">/</span> <span className="text-rose-400">{p.lossRate}%</span></div></div>
            <div className="bg-panel2 rounded-lg p-3 border border-line/70"><div className="text-[10px] uppercase tracking-[0.14em] text-zinc-500">Win Points</div><div className="mt-1 text-xl font-semibold text-emerald-400">+{p.totalWinPoints}</div></div>
            <div className="bg-panel2 rounded-lg p-3 border border-line/70"><div className="text-[10px] uppercase tracking-[0.14em] text-zinc-500">Loss Points</div><div className="mt-1 text-xl font-semibold text-rose-400">-{p.totalLossPoints}</div></div>
            <div className="bg-panel2 rounded-lg p-3 border border-line/70 col-span-2"><div className="text-[10px] uppercase tracking-[0.14em] text-zinc-500">Net Nifty F&O Points</div><div className={`mt-1 text-2xl font-bold ${p.netPoints >= 0 ? "text-emerald-400" : "text-rose-400"}`}>{formatPoints(p.netPoints)}</div></div>
          </div>
          <p className="mt-4 text-xs text-zinc-500">Points are calculated from admin entry/exit on signal close (BUY: exit-entry, SELL: entry-exit).</p>
        </div>
      </div>

      <div className="grid xl:grid-cols-2 gap-6">
        <div className="card">
          <div className="px-4 py-3 border-b border-line flex items-center justify-between">
            <h2 className="text-base font-semibold text-white">Active Admin Trades</h2>
            <span className="text-xs text-zinc-500">{overview.active.length} active</span>
          </div>
          <div className="p-4 space-y-3">
            {loading ? <div className="text-sm text-zinc-400">Loading...</div> : overview.active.length === 0 ? (
              <div className="text-sm text-zinc-500">No active trade right now. Wait for admin signal.</div>
            ) : overview.active.map((s) => (
              <div key={s._id} className="rounded-lg border border-line bg-panel2 p-4">
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <div className="text-white font-medium">{s.contract}</div>
                    <div className="text-xs text-zinc-500 mt-1">{formatDateTime(s.publishedAt || s.createdAt)}</div>
                  </div>
                  <div className="flex items-center gap-2">
                    <span className={`pill ${s.action === "BUY" ? "border-emerald-500/30 bg-emerald-500/10 text-emerald-300" : "border-rose-500/30 bg-rose-500/10 text-rose-300"}`}>{s.action}</span>
                    <StatusBadge status={s.status} />
                  </div>
                </div>
                <div className="mt-3 grid grid-cols-2 sm:grid-cols-4 gap-2 text-sm">
                  <div><div className="text-zinc-500 text-xs">Entry</div><div className="text-zinc-200">{s.entryPrice}</div></div>
                  <div><div className="text-zinc-500 text-xs">Stop Loss</div><div className="text-rose-300">{s.stopLoss}</div></div>
                  <div><div className="text-zinc-500 text-xs">Target 1</div><div className="text-emerald-300">{s.target1}</div></div>
                  <div><div className="text-zinc-500 text-xs">Target 2</div><div className="text-emerald-300">{s.target2 ?? "-"}</div></div>
                </div>
                {s.logicRemarks && <div className="mt-3 text-xs text-zinc-400 leading-relaxed"><span className="text-zinc-500">Logic:</span> {s.logicRemarks}</div>}
              </div>
            ))}
          </div>
        </div>

        <div className="card">
          <div className="px-4 py-3 border-b border-line flex items-center justify-between">
            <h2 className="text-base font-semibold text-white">Completed Trades & Transparency</h2>
            <span className="text-xs text-zinc-500">Recent</span>
          </div>
          <div className="p-4 space-y-3">
            {overview.completed.length === 0 ? (
              <div className="text-sm text-zinc-500">No completed trades yet.</div>
            ) : overview.completed.map((s) => (
              <div key={s._id} className="rounded-lg border border-line bg-panel2 p-4">
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <div className="text-white font-medium">{s.contract}</div>
                    <div className="text-xs text-zinc-500 mt-1">Closed: {formatDateTime(s.closedAt || s.updatedAt)}</div>
                  </div>
                  <StatusBadge status={s.status} />
                </div>
                <div className="mt-3 grid grid-cols-2 sm:grid-cols-4 gap-2 text-sm">
                  <div><div className="text-zinc-500 text-xs">Entry</div><div className="text-zinc-200">{s.entryPrice}</div></div>
                  <div><div className="text-zinc-500 text-xs">Exit</div><div className="text-zinc-200">{s.exitPrice ?? "-"}</div></div>
                  <div><div className="text-zinc-500 text-xs">Points</div><div className={s.points >= 0 ? "text-emerald-400 font-medium" : "text-rose-400 font-medium"}>{formatPoints(s.points)}</div></div>
                  <div><div className="text-zinc-500 text-xs">Result</div><div className="text-zinc-200">{s.resultType}</div></div>
                </div>
                <div className="mt-3 flex items-center justify-between gap-3">
                  <div className="text-xs text-zinc-500">{s.proofNote || ""}</div>
                  {s.proofImageUrl ? (
                    <button onClick={() => setProofModal(s)} className="text-xs text-white underline underline-offset-4">View Proof</button>
                  ) : (
                    <span className="text-xs text-zinc-600">No proof image</span>
                  )}
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>

      {proofModal && (
        <div className="fixed inset-0 z-50 bg-black/70 flex items-center justify-center p-4" onClick={() => setProofModal(null)}>
          <div className="max-w-5xl w-full bg-panel border border-line rounded-xl overflow-hidden" onClick={(e) => e.stopPropagation()}>
            <div className="px-4 py-3 border-b border-line flex items-center justify-between gap-3">
              <div>
                <div className="text-sm font-medium text-white">Trade Proof - {proofModal.contract}</div>
                <div className="text-xs text-zinc-500">{proofModal.status} • {formatPoints(proofModal.points)} pts</div>
              </div>
              <button onClick={() => setProofModal(null)} className="btn-secondary px-3 py-2 text-xs">Close</button>
            </div>
            <div className="p-3 bg-black">
              <img src={proofModal.proofImageUrl} alt="Trade proof" className="w-full max-h-[75vh] object-contain rounded" />
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
