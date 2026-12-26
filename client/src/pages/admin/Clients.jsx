import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import api from "../../api/axios";
import { formatINR, formatDate } from "../../utils/format";

export default function AdminClients() {
  const [items, setItems] = useState([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let mounted = true;
    api.get("/admin/clients")
      .then(({ data }) => { if (mounted) setItems(data.items || []); })
      .finally(() => { if (mounted) setLoading(false); });
    return () => { mounted = false; };
  }, []);

  return (
    <div className="space-y-5">
      <div>
        <p className="text-xs tracking-[0.22em] uppercase text-zinc-500">Admin Panel</p>
        <h1 className="mt-2 text-2xl sm:text-3xl font-semibold text-white">Client Overview & Mistake Analytics</h1>
        <p className="mt-1 text-sm text-zinc-400">Track client activity, win/loss performance, and bad-habit counts.</p>
      </div>

      <div className="card">
        <div className="px-4 py-3 border-b border-line flex items-center justify-between">
          <h2 className="text-base font-semibold text-white">Registered Clients</h2>
          <span className="text-xs text-zinc-500">{items.length} clients</span>
        </div>
        <div className="table-wrap border-0 rounded-none">
          <table className="min-w-full">
            <thead>
              <tr>
                <th className="th">Client</th>
                <th className="th">Joined</th>
                <th className="th">Trades</th>
                <th className="th">Win Rate</th>
                <th className="th">Net P&L</th>
                <th className="th">Bad Habit Flags</th>
                <th className="th">Action</th>
              </tr>
            </thead>
            <tbody>
              {loading ? (
                <tr><td className="td text-zinc-400" colSpan={7}>Loading clients...</td></tr>
              ) : items.length === 0 ? (
                <tr><td className="td text-zinc-400" colSpan={7}>No clients yet.</td></tr>
              ) : items.map((c) => (
                <tr key={c._id} className="hover:bg-white/[0.02]">
                  <td className="td">
                    <div className="text-white font-medium">{c.name}</div>
                    <div className="text-xs text-zinc-500">{c.email}</div>
                  </td>
                  <td className="td text-zinc-300">{formatDate(c.createdAt)}</td>
                  <td className="td text-zinc-200">{c.metrics?.totalTrades ?? 0}</td>
                  <td className="td text-emerald-400">{c.metrics?.winRate ?? 0}%</td>
                  <td className={`td font-medium ${(c.metrics?.netPnl ?? 0) >= 0 ? "text-emerald-400" : "text-rose-400"}`}>₹{formatINR(c.metrics?.netPnl ?? 0)}</td>
                  <td className="td">
                    <span className={`pill ${(c.metrics?.badHabitCount ?? 0) > 0 ? "border-amber-500/30 bg-amber-500/10 text-amber-300" : "border-emerald-500/30 bg-emerald-500/10 text-emerald-300"}`}>
                      {c.metrics?.badHabitCount ?? 0}
                    </span>
                  </td>
                  <td className="td">
                    <Link to={`/admin/clients/${c._id}`} className="text-xs text-white underline underline-offset-4">View details</Link>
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
