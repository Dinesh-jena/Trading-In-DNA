import { useEffect, useState } from "react";
import api from "../../api/axios";
import StatCard from "../../components/common/StatCard";
import { formatINR } from "../../utils/format";

export default function AdminDashboard() {
  const [stats, setStats] = useState(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let mounted = true;
    api.get("/admin/stats")
      .then(({ data }) => { if (mounted) setStats(data.stats); })
      .finally(() => { if (mounted) setLoading(false); });
    return () => { mounted = false; };
  }, []);

  if (loading) return <div className="text-zinc-400">Loading admin dashboard...</div>;
  const s = stats || {};

  return (
    <div className="space-y-6">
      <div>
        <p className="text-xs tracking-[0.22em] uppercase text-zinc-500">Admin Panel</p>
        <h1 className="mt-2 text-2xl sm:text-3xl font-semibold text-white">Platform Dashboard</h1>
        <p className="mt-1 text-sm text-zinc-400">Monitor users, trading activity, and platform performance.</p>
      </div>

      <div className="grid grid-cols-2 lg:grid-cols-3 xl:grid-cols-6 gap-4">
        <StatCard label="Total Users" value={s.totalUsers ?? 0} />
        <StatCard label="Total Clients" value={s.totalClients ?? 0} />
        <StatCard label="Active Traders" value={s.activeTraders ?? 0} />
        <StatCard label="Total Logged Trades" value={s.totalTrades ?? 0} />
        <StatCard label="Platform Net P&L" value={`₹${formatINR(s.platformNetPnl ?? 0)}`} tone={(s.platformNetPnl ?? 0) >= 0 ? "up" : "down"} />
        <StatCard label="Platform Win Rate" value={`${s.platformWinRate ?? 0}%`} tone="up" sub={`Loss ${s.platformLossRate ?? 0}%`} />
      </div>

      <div className="grid lg:grid-cols-2 gap-4">
        <div className="card-pad">
          <h3 className="text-base font-semibold text-white mb-2">Admin Controls</h3>
          <p className="text-sm text-zinc-400 mb-4">Use the navigation to manage the platform.</p>
          <div className="space-y-2 text-sm text-zinc-300">
            <div className="flex justify-between border-b border-line/60 py-2"><span>Client monitoring & mistake analytics</span><span className="text-zinc-500">/admin/clients</span></div>
            <div className="flex justify-between border-b border-line/60 py-2"><span>Live Nifty signal publish / close / proof</span><span className="text-zinc-500">/admin/signals</span></div>
            <div className="flex justify-between py-2"><span>Journal rules, tags, announcements</span><span className="text-zinc-500">/admin/journal-settings</span></div>
          </div>
        </div>
        <div className="card-pad">
          <h3 className="text-base font-semibold text-white mb-2">Operations Note</h3>
          <p className="text-sm text-zinc-400 leading-relaxed">
            Publish trade signals from the Signal Control page. When you close a signal (Target Hit / SL Hit), the system calculates Nifty option points automatically, updates win/loss performance, notifies clients in real time, and stores proof images for transparency.
          </p>
          <div className="mt-4 p-3 rounded-lg bg-panel2 border border-line/70 text-xs text-zinc-400">
            Tip: set market bias before market hours so clients see a clear directional plan.
          </div>
        </div>
      </div>
    </div>
  );
}
