import { useEffect, useState } from "react";
import { Link, useParams } from "react-router-dom";
import api from "../../api/axios";

export default function OwnerClientDetail() {
  const { id } = useParams();
  const [data, setData] = useState(null);
  const [err, setErr] = useState("");

  useEffect(() => {
    api.get(`/owner/clients/${id}`).then((r) => setData(r.data)).catch((e) => setErr(e?.response?.data?.message || e.message));
  }, [id]);

  if (err) return <div className="card p-5 text-rose-200">{err}</div>;
  if (!data) return <div className="text-zinc-400">Loading...</div>;

  const { client, habits, mistakeBreakdown, recentTrades } = data;
  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between gap-3">
        <div>
          <p className="text-xs tracking-[0.2em] uppercase text-zinc-500 mb-2">Owner / Client Detail</p>
          <h1 className="font-display text-3xl">{client.name}</h1>
          <p className="text-zinc-400 text-sm">{client.email}</p>
          <p className="text-zinc-500 text-xs mt-1">Assigned admin: {client.assignedAdminId?.name || "Unassigned"} {client.acquisitionSource ? `· ${client.acquisitionSource}` : ""}</p>
        </div>
        <Link to="/owner" className="btn-secondary px-3 py-2 text-sm">Back</Link>
      </div>

      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        {[
          ["Total Trades", habits?.totalTrades ?? 0],
          ["Win Rate", `${habits?.winRate ?? 0}%`],
          ["Net PnL", habits?.netPnl ?? 0],
          ["Bad Habits", (habits?.fomoCount || 0) + (habits?.revengeCount || 0) + (habits?.overtradingCount || 0)],
        ].map(([k, v]) => (
          <div key={k} className="card p-4"><div className="text-[11px] uppercase tracking-wider text-zinc-500">{k}</div><div className="text-xl text-white mt-2">{v}</div></div>
        ))}
      </div>

      <div className="grid lg:grid-cols-2 gap-6">
        <div className="card p-5">
          <h2 className="font-display text-2xl mb-3">Mistake Breakdown</h2>
          <div className="space-y-2">
            {(mistakeBreakdown || []).map((m) => (
              <div key={m.tag} className="flex items-center justify-between border-b border-line/60 py-2 text-sm">
                <span className="text-zinc-300">{m.tag}</span>
                <span className="text-rose-300">{m.count}</span>
              </div>
            ))}
            {!mistakeBreakdown?.length && <div className="text-sm text-zinc-500">No mistakes recorded.</div>}
          </div>
        </div>

        <div className="card p-5">
          <h2 className="font-display text-2xl mb-3">Habit Summary</h2>
          <div className="space-y-2 text-sm">
            <div className="flex justify-between border-b border-line/60 py-2"><span className="text-zinc-400">FOMO</span><span className="text-zinc-200">{habits?.fomoCount ?? 0}</span></div>
            <div className="flex justify-between border-b border-line/60 py-2"><span className="text-zinc-400">Revenge Trades</span><span className="text-zinc-200">{habits?.revengeCount ?? 0}</span></div>
            <div className="flex justify-between border-b border-line/60 py-2"><span className="text-zinc-400">Overtrading</span><span className="text-zinc-200">{habits?.overtradingCount ?? 0}</span></div>
            <div className="flex justify-between border-b border-line/60 py-2"><span className="text-zinc-400">SL Not Followed</span><span className="text-zinc-200">{habits?.stopLossNotFollowedCount ?? 0}</span></div>
          </div>
        </div>
      </div>

      <div className="card p-5 overflow-x-auto">
        <h2 className="font-display text-2xl mb-3">Recent Trades</h2>
        <table className="w-full text-sm min-w-[900px]">
          <thead><tr className="text-left text-zinc-500 border-b border-line"><th className="py-2 pr-3">Date</th><th className="py-2 pr-3">Symbol</th><th className="py-2 pr-3">Type</th><th className="py-2 pr-3">Outcome</th><th className="py-2 pr-3">Net PnL</th><th className="py-2">Emotion</th></tr></thead>
          <tbody>
            {(recentTrades || []).map((t) => (
              <tr key={t._id} className="border-b border-line/60">
                <td className="py-2 pr-3 text-zinc-400">{t.tradeDate ? new Date(t.tradeDate).toLocaleDateString("en-IN") : "—"}</td>
                <td className="py-2 pr-3 text-white">{t.symbol || "—"}</td>
                <td className="py-2 pr-3 text-zinc-300">{t.tradeType || "—"}</td>
                <td className={`py-2 pr-3 ${t.outcome === "WIN" ? "text-emerald-300" : t.outcome === "LOSS" ? "text-rose-300" : "text-zinc-300"}`}>{t.outcome || "—"}</td>
                <td className={`py-2 pr-3 ${Number(t.netPnl) >= 0 ? "text-emerald-300" : "text-rose-300"}`}>{t.netPnl ?? 0}</td>
                <td className="py-2 text-zinc-400">{t.emotionTag || "—"}</td>
              </tr>
            ))}
            {!recentTrades?.length && <tr><td className="py-4 text-zinc-500" colSpan={6}>No trades.</td></tr>}
          </tbody>
        </table>
      </div>
    </div>
  );
}
