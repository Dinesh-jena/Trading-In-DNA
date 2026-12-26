import { useEffect, useState } from "react";
import { Link, useParams } from "react-router-dom";
import api from "../../api/axios";
import { formatDateTime, formatINR, pnlClass } from "../../utils/format";

export default function AdminClientDetail() {
  const { id } = useParams();
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    let mounted = true;
    setLoading(true);
    api.get(`/admin/clients/${id}`)
      .then((res) => { if (mounted) setData(res.data); })
      .catch((e) => { if (mounted) setError(e?.response?.data?.message || "Failed to load client"); })
      .finally(() => { if (mounted) setLoading(false); });
    return () => { mounted = false; };
  }, [id]);

  if (loading) return <div className="text-zinc-400">Loading client details...</div>;
  if (error) return <div className="text-rose-300">{error}</div>;
  if (!data) return null;

  const { client, habits, mistakeBreakdown, ruleViolations, recentTrades } = data;
  const m = habits?.metrics || {};

  return (
    <div className="space-y-6">
      <div className="flex items-start justify-between gap-4">
        <div>
          <p className="text-xs tracking-[0.22em] uppercase text-zinc-500">Admin Panel</p>
          <h1 className="mt-2 text-2xl sm:text-3xl font-semibold text-white">{client.name}</h1>
          <p className="mt-1 text-sm text-zinc-400">{client.email}</p>
        </div>
        <Link to="/admin/clients" className="btn-secondary">Back</Link>
      </div>

      <div className="grid grid-cols-2 lg:grid-cols-3 xl:grid-cols-6 gap-4">
        <div className="card-pad"><div className="text-[11px] uppercase tracking-[0.16em] text-zinc-500">Total Trades</div><div className="mt-2 text-2xl font-semibold text-white">{m.totalTrades ?? 0}</div></div>
        <div className="card-pad"><div className="text-[11px] uppercase tracking-[0.16em] text-zinc-500">Win Rate</div><div className="mt-2 text-2xl font-semibold text-emerald-400">{m.winRate ?? 0}%</div></div>
        <div className="card-pad"><div className="text-[11px] uppercase tracking-[0.16em] text-zinc-500">Loss Rate</div><div className="mt-2 text-2xl font-semibold text-rose-400">{m.lossRate ?? 0}%</div></div>
        <div className="card-pad"><div className="text-[11px] uppercase tracking-[0.16em] text-zinc-500">Net P&L</div><div className={`mt-2 text-2xl font-semibold ${pnlClass(m.netPnl ?? 0)}`}>₹{formatINR(m.netPnl ?? 0)}</div></div>
        <div className="card-pad"><div className="text-[11px] uppercase tracking-[0.16em] text-zinc-500">Avg R:R</div><div className="mt-2 text-2xl font-semibold text-amber-300">{m.avgRiskReward ?? 0}R</div></div>
        <div className="card-pad"><div className="text-[11px] uppercase tracking-[0.16em] text-zinc-500">SL Discipline</div><div className="mt-2 text-2xl font-semibold text-white">{m.stopLossDisciplinePct ?? 0}%</div></div>
      </div>

      <div className="grid lg:grid-cols-2 gap-4">
        <div className="card-pad">
          <h3 className="text-base font-semibold text-white mb-4">Mistake Breakdown</h3>
          <div className="space-y-2">
            {(mistakeBreakdown || []).length ? mistakeBreakdown.map((m) => (
              <div key={m.tag} className="flex items-center justify-between p-3 rounded-lg bg-panel2 border border-line/70">
                <span className="text-sm text-zinc-200">{m.tag}</span>
                <span className="text-sm font-medium text-rose-300">{m.count}</span>
              </div>
            )) : <div className="text-sm text-zinc-500">No repeated mistake tags found.</div>}
          </div>
        </div>

        <div className="card-pad">
          <h3 className="text-base font-semibold text-white mb-4">Rule Violations / Risk Flags</h3>
          <div className="space-y-2">
            {[
              ["Stop-loss not followed", ruleViolations?.stopLossNotFollowed ?? 0],
              ["Loss trades", ruleViolations?.negativeTrades ?? 0],
              ["Low R:R trades (< 1R)", ruleViolations?.lowRRTrades ?? 0],
              ["Revenge trades (count)", habits?.metrics?.revengeCount ?? 0],
              ["FOMO entries (count)", habits?.metrics?.fomoCount ?? 0],
              ["Overtrading days", habits?.metrics?.overtradeDays ?? 0],
            ].map(([label, value]) => (
              <div key={label} className="flex items-center justify-between p-3 rounded-lg bg-panel2 border border-line/70">
                <span className="text-sm text-zinc-200">{label}</span>
                <span className={`text-sm font-medium ${Number(value) > 0 ? "text-amber-300" : "text-emerald-400"}`}>{value}</span>
              </div>
            ))}
          </div>
        </div>
      </div>

      <div className="grid lg:grid-cols-2 gap-4">
        <div className="card-pad">
          <h3 className="text-base font-semibold text-white mb-4">Good Habits</h3>
          <div className="space-y-2">
            {(habits?.goodHabits || []).map((h) => (
              <div key={h.key} className="p-3 rounded-lg bg-panel2 border border-line/70">
                <div className="flex items-center justify-between gap-3">
                  <span className="text-sm text-zinc-200">{h.label}</span>
                  <span className={`text-sm ${h.status === "strong" ? "text-emerald-400" : "text-amber-300"}`}>
                    {h.format === "pct" ? `${h.value}%` : h.format === "rr" ? `${h.value}R` : h.value}
                  </span>
                </div>
                <div className="text-xs text-zinc-500 mt-1">{h.suggestion}</div>
              </div>
            ))}
          </div>
        </div>
        <div className="card-pad">
          <h3 className="text-base font-semibold text-white mb-4">Bad Habits</h3>
          <div className="space-y-2">
            {(habits?.badHabits || []).map((h) => (
              <div key={h.key} className="p-3 rounded-lg bg-panel2 border border-line/70">
                <div className="flex items-center justify-between gap-3">
                  <span className="text-sm text-zinc-200">{h.label}</span>
                  <span className={`text-sm ${h.status === "issue" ? "text-rose-400" : "text-emerald-400"}`}>
                    {h.format === "pct" ? `${h.value}%` : h.format === "rr" ? `${h.value}R` : h.value}
                  </span>
                </div>
                <div className="text-xs text-zinc-500 mt-1">{h.suggestion}</div>
              </div>
            ))}
          </div>
        </div>
      </div>

      <div className="card">
        <div className="px-4 py-3 border-b border-line">
          <h3 className="text-base font-semibold text-white">Recent Trades</h3>
        </div>
        <div className="table-wrap border-0 rounded-none">
          <table className="min-w-full">
            <thead>
              <tr>
                <th className="th">Date</th>
                <th className="th">Instrument</th>
                <th className="th">Type</th>
                <th className="th">Net P&L</th>
                <th className="th">R:R</th>
                <th className="th">Emotion Tag</th>
                <th className="th">SL Followed</th>
              </tr>
            </thead>
            <tbody>
              {(recentTrades || []).length ? recentTrades.map((t) => (
                <tr key={t._id} className="hover:bg-white/[0.02]">
                  <td className="td text-zinc-300">{formatDateTime(t.tradeDate)}</td>
                  <td className="td text-white">{t.instrument}</td>
                  <td className="td text-zinc-300">{t.tradeType}</td>
                  <td className={`td font-medium ${pnlClass(t.netPnl)}`}>₹{formatINR(t.netPnl)}</td>
                  <td className="td text-zinc-300">{t.riskRewardRatio || 0}R</td>
                  <td className="td text-zinc-400">{t.emotionTag || "-"}</td>
                  <td className="td text-zinc-300">{t.followedStopLoss === true ? "Yes" : t.followedStopLoss === false ? "No" : "-"}</td>
                </tr>
              )) : (
                <tr><td className="td text-zinc-400" colSpan={7}>No trades logged by this client.</td></tr>
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}