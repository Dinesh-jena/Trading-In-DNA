import { useEffect, useState } from "react";
import { Link, useParams } from "react-router-dom";
import api from "../../api/axios";

export default function OwnerAdminDetail() {
  const { id } = useParams();
  const [data, setData] = useState(null);
  const [err, setErr] = useState("");

  useEffect(() => {
    api.get(`/owner/admins/${id}`).then((r) => setData(r.data)).catch((e) => setErr(e?.response?.data?.message || e.message));
  }, [id]);

  if (err) return <div className="card p-5 text-rose-200">{err}</div>;
  if (!data) return <div className="text-zinc-400">Loading...</div>;

  const { admin, stats, clients, reviews, recentSignals } = data;
  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between gap-3">
        <div>
          <p className="text-xs tracking-[0.2em] uppercase text-zinc-500 mb-2">Owner / Admin Detail</p>
          <h1 className="font-display text-3xl">{admin.name}</h1>
          <p className="text-zinc-400 text-sm">{admin.email} · {admin.isActive ? "Active" : "Disabled"}</p>
        </div>
        <Link to="/owner" className="btn-secondary px-3 py-2 text-sm">Back</Link>
      </div>

      <div className="grid grid-cols-2 lg:grid-cols-6 gap-3">
        {[
          ["Clients", stats?.totalClients ?? 0],
          ["Referral", stats?.referralClients ?? 0],
          ["Organic", stats?.organicClients ?? 0],
          ["Accuracy", `${stats?.accuracy ?? 0}%`],
          ["Net Points", stats?.netPoints ?? 0],
          ["Rating", `${stats?.avgRating ?? 0} (${stats?.reviewCount ?? 0})`],
        ].map(([k, v]) => (
          <div key={k} className="card p-4"><div className="text-[11px] uppercase tracking-wider text-zinc-500">{k}</div><div className="text-xl text-white mt-2">{v}</div></div>
        ))}
      </div>

      <div className="grid lg:grid-cols-2 gap-6">
        <div className="card p-5">
          <h2 className="font-display text-2xl mb-3">Connected Clients</h2>
          <div className="space-y-2">
            {clients.map((c) => (
              <div key={c._id} className="flex items-center justify-between gap-3 border-b border-line/60 py-2">
                <div>
                  <div className="text-white text-sm">{c.name}</div>
                  <div className="text-xs text-zinc-500">{c.email} · {c.acquisitionSource || "—"}</div>
                </div>
                <Link to={`/owner/clients/${c._id}`} className="text-xs text-violet-300 hover:underline">View</Link>
              </div>
            ))}
            {!clients.length && <div className="text-sm text-zinc-500">No connected clients.</div>}
          </div>
        </div>

        <div className="card p-5">
          <h2 className="font-display text-2xl mb-3">Reviews</h2>
          <div className="space-y-3">
            {reviews.map((r) => (
              <div key={r._id} className="border-b border-line/60 pb-3">
                <div className="text-sm text-white">{r.clientId?.name || "Client"} <span className="text-amber-300">{"★".repeat(r.rating || 0)}</span></div>
                <div className="text-xs text-zinc-400 mt-1">{r.comment || "No comment"}</div>
              </div>
            ))}
            {!reviews.length && <div className="text-sm text-zinc-500">No reviews yet.</div>}
          </div>
        </div>
      </div>

      <div className="card p-5 overflow-x-auto">
        <h2 className="font-display text-2xl mb-3">Recent Signals</h2>
        <table className="w-full text-sm min-w-[760px]">
          <thead><tr className="text-left text-zinc-500 border-b border-line"><th className="py-2 pr-3">Contract</th><th className="py-2 pr-3">Action</th><th className="py-2 pr-3">Status</th><th className="py-2 pr-3">Points</th><th className="py-2">Published</th></tr></thead>
          <tbody>
            {recentSignals.map((s) => (
              <tr key={s._id} className="border-b border-line/60">
                <td className="py-2 pr-3 text-white">{s.contract}</td>
                <td className="py-2 pr-3 text-zinc-300">{s.action}</td>
                <td className="py-2 pr-3 text-zinc-300">{s.status}</td>
                <td className={`py-2 pr-3 ${Number(s.points) >= 0 ? "text-emerald-300" : "text-rose-300"}`}>{s.points}</td>
                <td className="py-2 text-zinc-500">{s.publishedAt ? new Date(s.publishedAt).toLocaleString("en-IN") : "—"}</td>
              </tr>
            ))}
            {!recentSignals.length && <tr><td className="py-4 text-zinc-500" colSpan={5}>No signals.</td></tr>}
          </tbody>
        </table>
      </div>
    </div>
  );
}
