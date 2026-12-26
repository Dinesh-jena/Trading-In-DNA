import { useEffect, useState } from "react";
import api from "../../api/axios";
import StatCard from "../../components/common/StatCard";
import { formatINR } from "../../utils/format";

export default function AdminDashboard() {
  const [stats, setStats] = useState(null);
  const [loading, setLoading] = useState(true);
  const [referral, setReferral] = useState(null);

  useEffect(() => {
    let mounted = true;
    Promise.all([
      api.get("/admin/stats"),
      api.get("/admin/referral-stats").catch(() => ({ data: null })),
    ])
      .then(([sRes, rRes]) => {
        if (!mounted) return;
        setStats(sRes.data.stats);
        setReferral(rRes.data || null);
      })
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

      <div className="card-pad">
        <div className="flex flex-col sm:flex-row sm:items-end sm:justify-between gap-3 mb-4">
          <div>
            <p className="text-[11px] tracking-[0.16em] uppercase text-zinc-500">My Referral & Earnings</p>
            <h2 className="mt-1 text-xl font-semibold text-white">Referral Link & Commission Summary</h2>
            <p className="mt-1 text-sm text-zinc-400">Your referral stats and commission are read-only (set by owner).</p>
          </div>
        </div>

        <div className="grid md:grid-cols-2 xl:grid-cols-5 gap-3 mb-4">
          <div className="bg-panel2 rounded-lg p-3 border border-line/70"><div className="text-[10px] uppercase tracking-[0.14em] text-zinc-500">Referral Clicks</div><div className="mt-1 text-xl font-semibold text-white">{referral?.referralClicks ?? 0}</div></div>
          <div className="bg-panel2 rounded-lg p-3 border border-line/70"><div className="text-[10px] uppercase tracking-[0.14em] text-zinc-500">Referral Signups</div><div className="mt-1 text-xl font-semibold text-white">{referral?.referralSignups ?? 0}</div></div>
          <div className="bg-panel2 rounded-lg p-3 border border-line/70"><div className="text-[10px] uppercase tracking-[0.14em] text-zinc-500">Organic Clients</div><div className="mt-1 text-xl font-semibold text-white">{referral?.organicClients ?? 0}</div></div>
          <div className="bg-panel2 rounded-lg p-3 border border-line/70"><div className="text-[10px] uppercase tracking-[0.14em] text-zinc-500">Referral Comm.</div><div className="mt-1 text-xl font-semibold text-emerald-300">{referral?.commissionRates?.referralPercent ?? 0}%</div></div>
          <div className="bg-panel2 rounded-lg p-3 border border-line/70"><div className="text-[10px] uppercase tracking-[0.14em] text-zinc-500">Organic Comm.</div><div className="mt-1 text-xl font-semibold text-emerald-300">{referral?.commissionRates?.organicPercent ?? 0}%</div></div>
        </div>

        <div className="rounded-lg border border-line bg-panel2 p-4">
          <div className="text-xs text-zinc-500 mb-2">Your Referral Link</div>
          {referral?.referralCode ? (
            <div className="flex flex-col sm:flex-row sm:items-center gap-3">
              <code className="text-sm text-zinc-200 break-all">{window.location.origin}/signup?ref={referral.referralCode}</code>
              <button
                className="btn-secondary px-3 py-2 text-xs shrink-0"
                onClick={async () => {
                  try { await navigator.clipboard.writeText(`${window.location.origin}/signup?ref=${referral.referralCode}`); } catch {}
                }}
              >
                Copy Link
              </button>
            </div>
          ) : (
            <div className="text-sm text-zinc-400">Referral link not generated yet. Ask the owner to generate your link.</div>
          )}
        </div>

        {referral?.ledger?.length ? (
          <div className="mt-4 overflow-x-auto">
            <table className="w-full text-sm min-w-[560px]">
              <thead><tr className="text-left text-zinc-500 border-b border-line"><th className="py-2 pr-3">Month</th><th className="py-2 pr-3">Ref / Org</th><th className="py-2 pr-3">Amount</th><th className="py-2">Status</th></tr></thead>
              <tbody>
                {referral.ledger.map((l) => (
                  <tr key={l._id} className="border-b border-line/60">
                    <td className="py-2 pr-3 text-zinc-300">{l.month}</td>
                    <td className="py-2 pr-3 text-zinc-300">{l.referralClientsCount} / {l.organicClientsCount}</td>
                    <td className="py-2 pr-3 text-zinc-300">₹{l.totalAmount}</td>
                    <td className="py-2"><span className={`text-xs px-2 py-1 rounded border ${l.status === "Paid" ? "border-emerald-500/30 text-emerald-300 bg-emerald-500/10" : "border-amber-500/30 text-amber-300 bg-amber-500/10"}`}>{l.status}</span></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : null}
      </div>
    </div>
  );
}
