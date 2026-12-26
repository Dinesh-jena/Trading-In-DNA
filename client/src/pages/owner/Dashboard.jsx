import { useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import api from "../../api/axios";

const emptyAdmin = { name: "", email: "", password: "", referralPercent: 0, organicPercent: 0, bio: "", tradingStyle: "", sebiRegNo: "" };

export default function OwnerDashboard() {
  const [stats, setStats] = useState(null);
  const [admins, setAdmins] = useState([]);
  const [clients, setClients] = useState([]);
  const [ledger, setLedger] = useState([]);
  const [form, setForm] = useState(emptyAdmin);
  const [busy, setBusy] = useState("");
  const [msg, setMsg] = useState("");
  const [err, setErr] = useState("");
  const [ledgerForm, setLedgerForm] = useState({ adminId: "", month: new Date().toISOString().slice(0, 7), referralClientsCount: 0, organicClientsCount: 0, totalAmount: 0, status: "Pending", notes: "" });

  const load = async () => {
    const [s, a, c, l] = await Promise.all([
      api.get("/owner/stats"),
      api.get("/owner/admins"),
      api.get("/owner/clients"),
      api.get("/owner/commissions"),
    ]);
    setStats(s.data.stats);
    setAdmins(a.data.items || []);
    setClients(c.data.items || []);
    setLedger(l.data.items || []);
  };

  useEffect(() => { load().catch((e) => setErr(e?.response?.data?.message || e.message)); }, []);

  const run = async (key, fn) => {
    setBusy(key); setErr(""); setMsg("");
    try { await fn(); await load(); }
    catch (e) { setErr(e?.response?.data?.message || e.message); }
    finally { setBusy(""); }
  };

  const createAdmin = async (e) => {
    e.preventDefault();
    await run("create-admin", async () => {
      await api.post("/owner/admins", {
        name: form.name,
        email: form.email,
        password: form.password,
        commissionRates: { referralPercent: Number(form.referralPercent) || 0, organicPercent: Number(form.organicPercent) || 0 },
        analystProfile: { bio: form.bio, tradingStyle: form.tradingStyle, sebiRegNo: form.sebiRegNo },
      });
      setForm(emptyAdmin);
      setMsg("Admin created.");
    });
  };

  const toggleAdmin = (admin) => run(`toggle-${admin.id}`, async () => {
    const { data } = await api.patch(`/owner/admins/${admin.id}/toggle-active`, { isActive: !admin.isActive });
    setMsg(data.message || "Updated");
  });

  const generateReferral = (admin) => run(`ref-${admin.id}`, async () => {
    const { data } = await api.post(`/owner/admins/${admin.id}/referral-code`);
    setMsg(`Referral link generated: ${window.location.origin}/signup?ref=${data.referralCode}`);
  });

  const saveCommissionRates = (admin) => run(`rates-${admin.id}`, async () => {
    await api.patch(`/owner/admins/${admin.id}`, {
      commissionRates: {
        referralPercent: Number(admin._referralPercent ?? admin.commissionRates?.referralPercent ?? 0),
        organicPercent: Number(admin._organicPercent ?? admin.commissionRates?.organicPercent ?? 0),
      },
    });
    setMsg("Commission rates updated.");
  });

  const submitLedger = async (e) => {
    e.preventDefault();
    await run("ledger", async () => {
      await api.post("/owner/commissions", {
        ...ledgerForm,
        referralClientsCount: Number(ledgerForm.referralClientsCount) || 0,
        organicClientsCount: Number(ledgerForm.organicClientsCount) || 0,
        totalAmount: Number(ledgerForm.totalAmount) || 0,
      });
      setMsg("Commission ledger saved.");
    });
  };

  const markLedger = (item, status) => run(`ledger-${item._id}`, async () => {
    await api.patch(`/owner/commissions/${item._id}/status`, { status });
    setMsg(`Ledger marked ${status}.`);
  });

  const transferClient = (clientId, adminId) => run(`assign-${clientId}`, async () => {
    await api.post(`/owner/clients/${clientId}/assign-admin`, { adminId });
    setMsg("Client transferred.");
  });

  const adminOptions = useMemo(() => admins.filter((a) => a.isActive), [admins]);

  return (
    <div className="space-y-6">
      <div>
        <p className="text-xs tracking-[0.2em] uppercase text-zinc-500 mb-2">Owner Panel</p>
        <h1 className="font-display text-3xl sm:text-4xl">Master <span className="italic text-zinc-300">control.</span></h1>
        <p className="text-zinc-400 mt-2 text-sm">Manage admins, referrals, commissions, and view all platform data.</p>
      </div>

      {msg && <div className="rounded-lg border border-emerald-500/30 bg-emerald-500/10 px-4 py-3 text-sm text-emerald-200">{msg}</div>}
      {err && <div className="rounded-lg border border-rose-500/30 bg-rose-500/10 px-4 py-3 text-sm text-rose-200">{err}</div>}

      <div className="grid grid-cols-2 lg:grid-cols-5 gap-3">
        {[
          ["Total Admins", stats?.totalAdmins ?? "-", `${stats?.activeAdmins ?? 0} active / ${stats?.disabledAdmins ?? 0} disabled`],
          ["Total Clients", stats?.totalClients ?? "-", `${stats?.referralClients ?? 0} referral / ${stats?.organicClients ?? 0} organic`],
          ["Unassigned Clients", stats?.unassignedClients ?? "-", "Need analyst selection"],
          ["Platform Trades", stats?.totalPlatformTrades ?? "-", "All client trades"],
          ["Commissions", `₹${stats?.pendingCommissions ?? 0}`, `Paid ₹${stats?.paidCommissions ?? 0}`],
        ].map(([label, value, sub]) => (
          <div key={label} className="card p-4">
            <div className="text-[11px] uppercase tracking-wider text-zinc-500">{label}</div>
            <div className="text-2xl font-semibold text-white mt-2">{value}</div>
            <div className="text-xs text-zinc-500 mt-1">{sub}</div>
          </div>
        ))}
      </div>

      <div className="grid xl:grid-cols-[420px_1fr] gap-6">
        <div className="card p-5">
          <h2 className="font-display text-2xl mb-1">Create Admin</h2>
          <p className="text-sm text-zinc-400 mb-4">Only owner can create admin (research analyst) accounts.</p>
          <form onSubmit={createAdmin} className="space-y-3">
            <input className="input" placeholder="Name" value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} />
            <input className="input" placeholder="Email" type="email" value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} />
            <input className="input" placeholder="Password (min 6)" type="password" value={form.password} onChange={(e) => setForm({ ...form, password: e.target.value })} />
            <div className="grid grid-cols-2 gap-3">
              <input className="input" placeholder="Referral %" type="number" min="0" value={form.referralPercent} onChange={(e) => setForm({ ...form, referralPercent: e.target.value })} />
              <input className="input" placeholder="Organic %" type="number" min="0" value={form.organicPercent} onChange={(e) => setForm({ ...form, organicPercent: e.target.value })} />
            </div>
            <input className="input" placeholder="Trading style (optional)" value={form.tradingStyle} onChange={(e) => setForm({ ...form, tradingStyle: e.target.value })} />
            <input className="input" placeholder="SEBI Reg. No. (optional)" value={form.sebiRegNo} onChange={(e) => setForm({ ...form, sebiRegNo: e.target.value })} />
            <textarea className="input min-h-[90px]" placeholder="Bio (optional)" value={form.bio} onChange={(e) => setForm({ ...form, bio: e.target.value })} />
            <button className="btn-primary w-full" disabled={busy === "create-admin"}>{busy === "create-admin" ? "Creating..." : "Create Admin"}</button>
          </form>
        </div>

        <div className="card p-5 overflow-x-auto">
          <div className="flex items-center justify-between gap-3 mb-4">
            <div>
              <h2 className="font-display text-2xl">Admins</h2>
              <p className="text-sm text-zinc-400">Enable/disable, referral links, commission rates, drill-down.</p>
            </div>
          </div>
          <table className="w-full text-sm min-w-[980px]">
            <thead>
              <tr className="text-left text-zinc-500 border-b border-line">
                <th className="py-2 pr-3">Admin</th>
                <th className="py-2 pr-3">Status</th>
                <th className="py-2 pr-3">Clients</th>
                <th className="py-2 pr-3">Accuracy</th>
                <th className="py-2 pr-3">Referral</th>
                <th className="py-2 pr-3">Commission % (Ref / Org)</th>
                <th className="py-2">Actions</th>
              </tr>
            </thead>
            <tbody>
              {admins.map((a) => (
                <tr key={a.id} className="border-b border-line/60 align-top">
                  <td className="py-3 pr-3">
                    <div className="text-white font-medium">{a.name}</div>
                    <div className="text-xs text-zinc-500">{a.email}</div>
                    <Link className="text-xs text-violet-300 hover:underline" to={`/owner/admins/${a.id}`}>View details</Link>
                  </td>
                  <td className="py-3 pr-3">
                    <span className={`text-xs px-2 py-1 rounded border ${a.isActive ? "border-emerald-500/30 text-emerald-300 bg-emerald-500/10" : "border-rose-500/30 text-rose-300 bg-rose-500/10"}`}>
                      {a.isActive ? "Active" : "Disabled"}
                    </span>
                  </td>
                  <td className="py-3 pr-3 text-zinc-300">
                    <div>{a.stats?.totalClients ?? 0} total</div>
                    <div className="text-xs text-zinc-500">{a.stats?.referralClients ?? 0} ref / {a.stats?.organicClients ?? 0} org</div>
                  </td>
                  <td className="py-3 pr-3 text-zinc-300">
                    <div>{a.stats?.accuracy ?? 0}%</div>
                    <div className="text-xs text-zinc-500">{a.stats?.netPoints ?? 0} pts</div>
                  </td>
                  <td className="py-3 pr-3 text-zinc-300">
                    <div className="text-xs">{a.referralCode || "—"}</div>
                    <div className="text-xs text-zinc-500">{a.referralClicks ?? 0} clicks</div>
                    {a.referralCode && <div className="text-[11px] text-zinc-500 break-all max-w-[220px]">{window.location.origin}/signup?ref={a.referralCode}</div>}
                  </td>
                  <td className="py-3 pr-3">
                    <div className="flex items-center gap-2">
                      <input className="input !py-1 !px-2 w-20" type="number" min="0" defaultValue={a.commissionRates?.referralPercent ?? 0}
                        onChange={(e) => { a._referralPercent = e.target.value; }} />
                      <input className="input !py-1 !px-2 w-20" type="number" min="0" defaultValue={a.commissionRates?.organicPercent ?? 0}
                        onChange={(e) => { a._organicPercent = e.target.value; }} />
                      <button className="btn-secondary px-2 py-1 text-xs" disabled={busy === `rates-${a.id}`} onClick={() => saveCommissionRates(a)}>Save</button>
                    </div>
                  </td>
                  <td className="py-3">
                    <div className="flex flex-wrap gap-2">
                      <button className="btn-secondary px-2 py-1 text-xs" disabled={busy === `toggle-${a.id}`} onClick={() => toggleAdmin(a)}>
                        {a.isActive ? "Disable" : "Enable"}
                      </button>
                      <button className="btn-secondary px-2 py-1 text-xs" disabled={busy === `ref-${a.id}`} onClick={() => generateReferral(a)}>
                        {a.referralCode ? "Regenerate Link" : "Generate Link"}
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
              {!admins.length && <tr><td className="py-4 text-zinc-500" colSpan={7}>No admins yet.</td></tr>}
            </tbody>
          </table>
        </div>
      </div>

      <div className="grid xl:grid-cols-[420px_1fr] gap-6">
        <div className="card p-5">
          <h2 className="font-display text-2xl mb-1">Commission Ledger</h2>
          <p className="text-sm text-zinc-400 mb-4">Track per-admin monthly commission and payout status.</p>
          <form onSubmit={submitLedger} className="space-y-3">
            <select className="input" value={ledgerForm.adminId} onChange={(e) => setLedgerForm({ ...ledgerForm, adminId: e.target.value })}>
              <option value="">Select admin</option>
              {admins.map((a) => <option key={a.id} value={a.id}>{a.name} ({a.email})</option>)}
            </select>
            <input className="input" type="month" value={ledgerForm.month} onChange={(e) => setLedgerForm({ ...ledgerForm, month: e.target.value })} />
            <div className="grid grid-cols-2 gap-3">
              <input className="input" type="number" min="0" placeholder="Referral clients" value={ledgerForm.referralClientsCount} onChange={(e) => setLedgerForm({ ...ledgerForm, referralClientsCount: e.target.value })} />
              <input className="input" type="number" min="0" placeholder="Organic clients" value={ledgerForm.organicClientsCount} onChange={(e) => setLedgerForm({ ...ledgerForm, organicClientsCount: e.target.value })} />
            </div>
            <input className="input" type="number" min="0" placeholder="Total amount" value={ledgerForm.totalAmount} onChange={(e) => setLedgerForm({ ...ledgerForm, totalAmount: e.target.value })} />
            <select className="input" value={ledgerForm.status} onChange={(e) => setLedgerForm({ ...ledgerForm, status: e.target.value })}>
              <option value="Pending">Pending</option>
              <option value="Paid">Paid</option>
            </select>
            <input className="input" placeholder="Notes (optional)" value={ledgerForm.notes} onChange={(e) => setLedgerForm({ ...ledgerForm, notes: e.target.value })} />
            <button className="btn-primary w-full" disabled={busy === "ledger"}>{busy === "ledger" ? "Saving..." : "Save Ledger Entry"}</button>
          </form>
        </div>

        <div className="card p-5 overflow-x-auto">
          <h2 className="font-display text-2xl mb-1">Ledger Entries</h2>
          <p className="text-sm text-zinc-400 mb-4">Per-admin commission history.</p>
          <table className="w-full text-sm min-w-[760px]">
            <thead>
              <tr className="text-left text-zinc-500 border-b border-line">
                <th className="py-2 pr-3">Month</th>
                <th className="py-2 pr-3">Admin</th>
                <th className="py-2 pr-3">Ref / Org</th>
                <th className="py-2 pr-3">Amount</th>
                <th className="py-2 pr-3">Status</th>
                <th className="py-2">Action</th>
              </tr>
            </thead>
            <tbody>
              {ledger.map((l) => (
                <tr key={l._id} className="border-b border-line/60">
                  <td className="py-3 pr-3 text-zinc-300">{l.month}</td>
                  <td className="py-3 pr-3">
                    <div className="text-white">{l.adminId?.name || "—"}</div>
                    <div className="text-xs text-zinc-500">{l.adminId?.email || ""}</div>
                  </td>
                  <td className="py-3 pr-3 text-zinc-300">{l.referralClientsCount} / {l.organicClientsCount}</td>
                  <td className="py-3 pr-3 text-zinc-300">₹{l.totalAmount}</td>
                  <td className="py-3 pr-3">
                    <span className={`text-xs px-2 py-1 rounded border ${l.status === "Paid" ? "border-emerald-500/30 text-emerald-300 bg-emerald-500/10" : "border-amber-500/30 text-amber-300 bg-amber-500/10"}`}>{l.status}</span>
                  </td>
                  <td className="py-3">
                    {l.status !== "Paid" ? (
                      <button className="btn-secondary px-2 py-1 text-xs" disabled={busy === `ledger-${l._id}`} onClick={() => markLedger(l, "Paid")}>Mark Paid</button>
                    ) : (
                      <button className="btn-secondary px-2 py-1 text-xs" disabled={busy === `ledger-${l._id}`} onClick={() => markLedger(l, "Pending")}>Mark Pending</button>
                    )}
                  </td>
                </tr>
              ))}
              {!ledger.length && <tr><td className="py-4 text-zinc-500" colSpan={6}>No ledger entries yet.</td></tr>}
            </tbody>
          </table>
        </div>
      </div>

      <div className="card p-5 overflow-x-auto">
        <h2 className="font-display text-2xl mb-1">All Clients</h2>
        <p className="text-sm text-zinc-400 mb-4">Owner can view any client and transfer to another active admin.</p>
        <table className="w-full text-sm min-w-[900px]">
          <thead>
            <tr className="text-left text-zinc-500 border-b border-line">
              <th className="py-2 pr-3">Client</th>
              <th className="py-2 pr-3">Assigned Admin</th>
              <th className="py-2 pr-3">Source</th>
              <th className="py-2 pr-3">Transfer</th>
              <th className="py-2">View</th>
            </tr>
          </thead>
          <tbody>
            {clients.map((c) => (
              <tr key={c._id} className="border-b border-line/60">
                <td className="py-3 pr-3">
                  <div className="text-white">{c.name}</div>
                  <div className="text-xs text-zinc-500">{c.email}</div>
                </td>
                <td className="py-3 pr-3 text-zinc-300">
                  {c.assignedAdminId?.name || <span className="text-amber-300">Unassigned</span>}
                  {c.assignedAdminId?.email ? <div className="text-xs text-zinc-500">{c.assignedAdminId.email}</div> : null}
                </td>
                <td className="py-3 pr-3 text-zinc-300">{c.acquisitionSource || "—"}</td>
                <td className="py-3 pr-3">
                  <div className="flex items-center gap-2">
                    <select className="input !py-1 !px-2 w-56" defaultValue="" onChange={(e) => { c._nextAdmin = e.target.value; }}>
                      <option value="">Select active admin</option>
                      {adminOptions.map((a) => <option key={a.id} value={a.id}>{a.name}</option>)}
                    </select>
                    <button className="btn-secondary px-2 py-1 text-xs" disabled={busy === `assign-${c._id}`} onClick={() => c._nextAdmin && transferClient(c._id, c._nextAdmin)}>Assign</button>
                  </div>
                </td>
                <td className="py-3">
                  <Link className="text-violet-300 hover:underline text-xs" to={`/owner/clients/${c._id}`}>Open</Link>
                </td>
              </tr>
            ))}
            {!clients.length && <tr><td className="py-4 text-zinc-500" colSpan={5}>No clients yet.</td></tr>}
          </tbody>
        </table>
      </div>
    </div>
  );
}
