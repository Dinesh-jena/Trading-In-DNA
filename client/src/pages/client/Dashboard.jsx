import { useEffect, useState } from "react";
import api from "../../api/axios";
import StatCard from "../../components/common/StatCard";
import { formatINR } from "../../utils/format";

function HabitList({ title, items, kind }) {
  return (
    <div className="card-pad">
      <div className="flex items-center justify-between mb-4">
        <h3 className="text-sm font-semibold text-white">{title}</h3>
        <span className={`text-[11px] px-2 py-1 rounded-full border ${kind === "good" ? "border-emerald-500/30 text-emerald-300 bg-emerald-500/10" : "border-rose-500/30 text-rose-300 bg-rose-500/10"}`}>
          {kind === "good" ? "Good Habits" : "Bad Habits"}
        </span>
      </div>
      <div className="space-y-3">
        {items.map((it) => {
          const valueText = it.format === "pct" ? `${it.value}%` : it.format === "rr" ? `${it.value}R` : `${it.value}`;
          const good = kind === "good" ? it.status === "strong" : it.status === "ok";
          return (
            <div key={it.key} className="p-3 rounded-lg bg-panel2 border border-line/70">
              <div className="flex items-center justify-between gap-3">
                <div className="text-sm text-zinc-200">{it.label}</div>
                <div className={`text-sm font-medium ${good ? "text-emerald-400" : "text-amber-300"}`}>{valueText}</div>
              </div>
              <div className="mt-1 text-xs text-zinc-500">{it.suggestion}</div>
            </div>
          );
        })}
        {!items.length && <div className="text-sm text-zinc-500">No data yet.</div>}
      </div>
    </div>
  );
}

export default function ClientDashboard() {
  const [summary, setSummary] = useState(null);
  const [habits, setHabits] = useState(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let mounted = true;
    async function load() {
      try {
        const [sRes, hRes] = await Promise.all([api.get("/journal/summary"), api.get("/journal/habits")]);
        if (!mounted) return;
        setSummary(sRes.data.summary);
        setHabits(hRes.data);
      } finally {
        if (mounted) setLoading(false);
      }
    }
    load();
    return () => { mounted = false; };
  }, []);

  if (loading) return <div className="text-zinc-400">Loading dashboard...</div>;

  const s = summary || {};

  return (
    <div className="space-y-6">
      <div>
        <p className="text-xs tracking-[0.22em] uppercase text-zinc-500">Client Panel</p>
        <h1 className="mt-2 text-2xl sm:text-3xl font-semibold text-white">Trading Dashboard</h1>
        <p className="mt-1 text-sm text-zinc-400">Your performance, discipline, and habit signals at a glance.</p>
      </div>

      <div className="grid grid-cols-2 lg:grid-cols-3 xl:grid-cols-6 gap-4">
        <StatCard label="Total Trades" value={s.totalTrades ?? 0} />
        <StatCard label="Win Rate" value={`${s.winRate ?? 0}%`} tone="up" sub={`${s.wins ?? 0} wins`} />
        <StatCard label="Loss Rate" value={`${s.lossRate ?? 0}%`} tone="down" sub={`${s.losses ?? 0} losses`} />
        <StatCard label="Net P&L" value={`₹${formatINR(s.netPnl ?? 0)}`} tone={(s.netPnl ?? 0) >= 0 ? "up" : "down"} />
        <StatCard label="Total Charges" value={`₹${formatINR(s.totalCharges ?? 0)}`} sub="Brokerage + taxes" />
        <StatCard label="Avg Risk:Reward" value={`${s.avgRiskReward ?? 0}R`} tone="warn" />
      </div>

      <div className="grid lg:grid-cols-2 gap-4">
        <HabitList title="Achhi Aadatein" kind="good" items={habits?.goodHabits || []} />
        <HabitList title="Buri Aadatein" kind="bad" items={habits?.badHabits || []} />
      </div>

      <div className="card-pad">
        <h3 className="text-sm font-semibold text-white mb-3">Top Repeat Mistakes</h3>
        <div className="flex flex-wrap gap-2">
          {(habits?.topMistakes || []).length ? habits.topMistakes.map((m) => (
            <span key={m.key} className="pill border-rose-500/30 bg-rose-500/10 text-rose-300">{m.label}: {m.count}</span>
          )) : <span className="text-sm text-zinc-500">No major mistake tags yet. Keep journaling honestly.</span>}
        </div>
      </div>
    </div>
  );
}
