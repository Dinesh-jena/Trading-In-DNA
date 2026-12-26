import { useEffect, useState } from "react";
import api from "../../api/axios";

const TYPES = ["MISTAKE_TAG", "DAILY_RULE", "ANNOUNCEMENT", "STRATEGY_TAG"];

export default function AdminJournalSettings() {
  const [items, setItems] = useState([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [form, setForm] = useState({
    type: "MISTAKE_TAG",
    label: "",
    value: "",
    description: "",
    priority: 0,
    isActive: true,
    config: { maxTradesPerDay: "", maxLossPerDay: "", minRiskReward: "", requireStopLoss: "" },
  });
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  const load = async () => {
    setLoading(true);
    try {
      const { data } = await api.get("/admin/journal-settings");
      setItems(data.items || []);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => { load(); }, []);

  const onChange = (e) => {
    const { name, value, type, checked } = e.target;
    setForm((p) => ({ ...p, [name]: type === "checkbox" ? checked : value }));
  };
  const onConfigChange = (e) => {
    const { name, value } = e.target;
    setForm((p) => ({ ...p, config: { ...p.config, [name]: value } }));
  };

  const submit = async (e) => {
    e.preventDefault();
    setError(""); setNotice("");
    setSaving(true);
    try {
      const payload = {
        ...form,
        priority: Number(form.priority || 0),
        config: {
          maxTradesPerDay: form.config.maxTradesPerDay === "" ? null : Number(form.config.maxTradesPerDay),
          maxLossPerDay: form.config.maxLossPerDay === "" ? null : Number(form.config.maxLossPerDay),
          minRiskReward: form.config.minRiskReward === "" ? null : Number(form.config.minRiskReward),
          requireStopLoss: form.config.requireStopLoss === "" ? null : form.config.requireStopLoss === "true",
        },
      };
      await api.post("/admin/journal-settings", payload);
      setNotice("Setting saved.");
      setForm({ type: form.type, label: "", value: "", description: "", priority: 0, isActive: true, config: { maxTradesPerDay: "", maxLossPerDay: "", minRiskReward: "", requireStopLoss: "" } });
      await load();
    } catch (e2) {
      setError(e2?.response?.data?.message || "Failed to save setting.");
    } finally {
      setSaving(false);
    }
  };

  const remove = async (id) => {
    if (!window.confirm("Delete this setting?")) return;
    await api.delete(`/admin/journal-settings/${id}`);
    await load();
  };

  const toggleActive = async (item) => {
    await api.put(`/admin/journal-settings/${item._id}`, { isActive: !item.isActive });
    await load();
  };

  return (
    <div className="space-y-6">
      <div>
        <p className="text-xs tracking-[0.22em] uppercase text-black/50">Admin Panel</p>
        <h1 className="mt-2 text-2xl sm:text-3xl font-semibold text-black">Journal Settings</h1>
        <p className="mt-1 text-sm text-black/60">Manage mistake tags, daily rules, strategy tags, and announcements for clients.</p>
      </div>

      <div className="grid xl:grid-cols-[0.9fr_1.1fr] gap-6">
        <div className="card-pad">
          <h2 className="text-base font-semibold text-black mb-4">Add Setting</h2>
          {error && <div className="mb-4 rounded-lg border border-rose-500/30 bg-rose-500/10 px-3 py-2 text-sm text-rose-200">{error}</div>}
          {notice && <div className="mb-4 rounded-lg border border-emerald-500/30 bg-emerald-500/10 px-3 py-2 text-sm text-emerald-200">{notice}</div>}
          <form onSubmit={submit} className="space-y-4">
            <div className="grid sm:grid-cols-2 gap-3">
              <div>
                <label className="label">Type</label>
                <select className="select" name="type" value={form.type} onChange={onChange}>
                  {TYPES.map((t) => <option key={t} value={t}>{t}</option>)}
                </select>
              </div>
              <div>
                <label className="label">Priority</label>
                <input className="input" type="number" name="priority" value={form.priority} onChange={onChange} />
              </div>
            </div>
            <div>
              <label className="label">Label</label>
              <input className="input" name="label" value={form.label} onChange={onChange} placeholder="e.g. No Trade After 2 Losses" required />
            </div>
            <div>
              <label className="label">Value / Slug (optional)</label>
              <input className="input" name="value" value={form.value} onChange={onChange} placeholder="e.g. NO_TRADE_AFTER_2_LOSSES" />
            </div>
            <div>
              <label className="label">Description / Announcement</label>
              <textarea className="input min-h-[90px]" name="description" value={form.description} onChange={onChange} placeholder="Details shown to clients/admins" />
            </div>

            {form.type === "DAILY_RULE" && (
              <div className="border border-line rounded-lg p-3 bg-panel2/50">
                <div className="text-xs uppercase tracking-[0.14em] text-black/50 mb-3">Daily Rule Config (optional)</div>
                <div className="grid sm:grid-cols-2 gap-3">
                  <div><label className="label">Max Trades / Day</label><input className="input" type="number" name="maxTradesPerDay" value={form.config.maxTradesPerDay} onChange={onConfigChange} /></div>
                  <div><label className="label">Max Loss / Day (?)</label><input className="input" type="number" name="maxLossPerDay" value={form.config.maxLossPerDay} onChange={onConfigChange} /></div>
                  <div><label className="label">Min Risk:Reward</label><input className="input" type="number" step="0.1" name="minRiskReward" value={form.config.minRiskReward} onChange={onConfigChange} /></div>
                  <div><label className="label">Require Stop Loss</label><select className="select" name="requireStopLoss" value={form.config.requireStopLoss} onChange={onConfigChange}><option value="">Not set</option><option value="true">Yes</option><option value="false">No</option></select></div>
                </div>
              </div>
            )}

            <label className="inline-flex items-center gap-2 text-sm text-black/70">
              <input type="checkbox" name="isActive" checked={form.isActive} onChange={onChange} />
              Active
            </label>

            <div>
              <button disabled={saving} className="btn-primary">{saving ? "Saving..." : "Save Setting"}</button>
            </div>
          </form>
        </div>

        <div className="card">
          <div className="px-4 py-3 border-b border-line flex items-center justify-between">
            <h2 className="text-base font-semibold text-black">Existing Settings</h2>
            <span className="text-xs text-black/50">{items.length}</span>
          </div>
          <div className="divide-y divide-line/70">
            {loading ? <div className="p-4 text-sm text-black/60">Loading...</div> : items.length === 0 ? <div className="p-4 text-sm text-black/50">No settings yet.</div> : items.map((item) => (
              <div key={item._id} className="p-4 flex items-start justify-between gap-3">
                <div>
                  <div className="flex items-center gap-2 flex-wrap">
                    <span className="pill border-zinc-600 text-black/70 bg-black/5">{item.type}</span>
                    <span className="text-sm font-medium text-black">{item.label}</span>
                    {!item.isActive && <span className="text-[11px] text-black/50">(inactive)</span>}
                  </div>
                  {item.description && <p className="mt-1 text-sm text-black/60">{item.description}</p>}
                  {item.type === "DAILY_RULE" && (
                    <div className="mt-2 text-xs text-black/50">
                      MaxTrades: {item.config?.maxTradesPerDay ?? "-"} | MaxLoss: {item.config?.maxLossPerDay ?? "-"} | MinRR: {item.config?.minRiskReward ?? "-"} | SL Required: {item.config?.requireStopLoss === null || item.config?.requireStopLoss === undefined ? "-" : String(item.config.requireStopLoss)}
                    </div>
                  )}
                </div>
                <div className="flex gap-2 shrink-0">
                  <button onClick={() => toggleActive(item)} className="btn-secondary px-3 py-1.5 text-xs">{item.isActive ? "Disable" : "Enable"}</button>
                  <button onClick={() => remove(item._id)} className="btn-danger px-3 py-1.5 text-xs">Delete</button>
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
