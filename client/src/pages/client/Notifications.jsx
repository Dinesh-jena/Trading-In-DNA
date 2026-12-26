import { useEffect, useState } from "react";
import api from "../../api/axios";
import { formatDateTime } from "../../utils/format";

export default function NotificationsPage() {
  const [items, setItems] = useState([]);
  const [loading, setLoading] = useState(true);

  const load = async () => {
    setLoading(true);
    try {
      const { data } = await api.get("/notifications", { params: { limit: 50 } });
      setItems(data.items || []);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => { load(); }, []);

  const markAll = async () => {
    await api.patch("/notifications/read-all");
    await load();
  };

  const markOne = async (id) => {
    await api.patch(`/notifications/${id}/read`);
    setItems((prev) => prev.map((n) => n._id === id ? { ...n, isRead: true } : n));
  };

  return (
    <div className="space-y-5">
      <div className="flex items-start justify-between gap-4">
        <div>
          <p className="text-xs tracking-[0.22em] uppercase text-zinc-500">Client Panel</p>
          <h1 className="mt-2 text-2xl sm:text-3xl font-semibold text-white">Notifications</h1>
          <p className="mt-1 text-sm text-zinc-400">Trade feedback, admin signal alerts, and market bias updates.</p>
        </div>
        <button onClick={markAll} className="btn-secondary">Mark all read</button>
      </div>

      <div className="card">
        <div className="divide-y divide-line/70">
          {loading ? (
            <div className="p-4 text-sm text-zinc-400">Loading notifications...</div>
          ) : items.length === 0 ? (
            <div className="p-4 text-sm text-zinc-400">No notifications yet.</div>
          ) : items.map((n) => (
            <div key={n._id} className={`p-4 flex gap-3 ${n.isRead ? "opacity-80" : "bg-white/[0.02]"}`}>
              <div className={`mt-1 w-2 h-2 rounded-full shrink-0 ${n.isRead ? "bg-zinc-600" : n.meta?.severity === "warning" ? "bg-amber-400" : n.meta?.severity === "success" ? "bg-emerald-400" : "bg-sky-400"}`} />
              <div className="min-w-0 flex-1">
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <div className="text-sm font-medium text-white">{n.title}</div>
                    <div className="mt-1 text-sm text-zinc-400 leading-relaxed">{n.message}</div>
                  </div>
                  {!n.isRead && <button onClick={() => markOne(n._id)} className="text-xs text-zinc-300 hover:text-white shrink-0">Mark read</button>}
                </div>
                <div className="mt-2 text-[11px] text-zinc-500">{formatDateTime(n.createdAt)} • {n.type}</div>
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
