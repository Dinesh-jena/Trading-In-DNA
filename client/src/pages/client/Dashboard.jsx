import { useEffect, useState } from "react";
import api from "../../api/axios";
import StatCard from "../../components/common/StatCard";
import { formatINR } from "../../utils/format";
import { useAuth } from "../../context/AuthContext";

function HabitList({ title, items, kind }) {
  const goodTheme = kind === "good";
  return (
    <div className={`rounded-xl border p-4 ${goodTheme ? "border-emerald-500/20 bg-emerald-500/[0.04]" : "border-rose-500/20 bg-rose-500/[0.04]"}`}>
      <div className="flex items-center gap-3 mb-4">
        <div className={`w-10 h-10 rounded-xl flex items-center justify-center text-lg ${goodTheme ? "bg-emerald-500/15 text-emerald-400 border border-emerald-500/20" : "bg-rose-500/15 text-rose-400 border border-rose-500/20"}`}>
          {goodTheme ? "✓" : "!"}
        </div>
        <div>
          <h3 className="text-sm font-semibold text-white">{title}</h3>
          <div className={`text-[11px] ${goodTheme ? "text-emerald-300/80" : "text-rose-300/80"}`}>{goodTheme ? "Good Habits" : "Bad Habits"}</div>
        </div>
        <div className={`ml-auto text-xs px-2.5 py-1 rounded-full border ${goodTheme ? "border-emerald-500/30 text-emerald-300" : "border-rose-500/30 text-rose-300"}`}>{items.length}</div>
      </div>
      <div className="space-y-3">
        {items.map((it) => {
          const valueText = it.format === "pct" ? `${it.value}%` : it.format === "rr" ? `${it.value}R` : `${it.value}`;
          const good = goodTheme ? it.status === "strong" : it.status === "ok";
          return (
            <div key={it.key} className="p-3 rounded-lg bg-panel/70 border border-line/70">
              <div className="flex items-center justify-between gap-3">
                <div className="flex items-center gap-2 min-w-0">
                  <span className={`w-6 h-6 rounded-full flex items-center justify-center text-[11px] shrink-0 ${goodTheme ? "bg-emerald-500/15 text-emerald-400" : "bg-rose-500/15 text-rose-400"}`}>
                    {goodTheme ? "●" : "▲"}
                  </span>
                  <div className="text-sm text-zinc-200 truncate">{it.label}</div>
                </div>
                <div className={`text-sm font-semibold ${good ? "text-emerald-400" : "text-amber-300"}`}>{valueText}</div>
              </div>
              <div className="mt-1 pl-8 text-xs text-zinc-500">{it.suggestion}</div>
            </div>
          );
        })}
        {!items.length && <div className="text-sm text-zinc-500">No data yet.</div>}
      </div>
    </div>
  );
}

const BIAS_GUIDE = {
  BULLISH: { label: "Bullish", color: "text-emerald-400", border: "border-emerald-500/25 bg-emerald-500/10", hint: "Bias bullish hai — buy-side setups pe focus karo, confirmation ke baad hi entry lo." },
  BEARISH: { label: "Bearish", color: "text-rose-400", border: "border-rose-500/25 bg-rose-500/10", hint: "Bias bearish hai — sell-side setups pe focus karo, counter-trend trade avoid karo." },
  SIDEWAYS: { label: "Sideways", color: "text-amber-300", border: "border-amber-500/25 bg-amber-500/10", hint: "Market sideways hai — range ke edges pe trade karo, beech me overtrade mat karo." },
  NO_TRADE: { label: "No Trade", color: "text-zinc-300", border: "border-zinc-500/25 bg-zinc-500/10", hint: "No-trade zone — capital protect karo, aaj sirf observation best hai." },
};

export default function ClientDashboard() {
  const { user } = useAuth();
  const [summary, setSummary] = useState(null);
  const [habits, setHabits] = useState(null);
  const [bias, setBias] = useState(null);
  const [loading, setLoading] = useState(true);
  const [analysts, setAnalysts] = useState([]);
  const [analystMsg, setAnalystMsg] = useState("");
  const [analystErr, setAnalystErr] = useState("");
  const [selectingId, setSelectingId] = useState("");
  const [assignedAdmin, setAssignedAdmin] = useState(null);
  const [review, setReview] = useState({ rating: 5, comment: "" });
  const [reviewBusy, setReviewBusy] = useState(false);
  const [myAssignedAdminId, setMyAssignedAdminId] = useState(user?.assignedAdminId || null);

  useEffect(() => {
    let mounted = true;
    async function load() {
      try {
        const [sRes, hRes, bRes, aRes] = await Promise.all([
          api.get("/journal/summary"),
          api.get("/journal/habits"),
          api.get("/market/bias?indexName=NIFTY").catch(() => ({ data: { bias: null } })),
          api.get("/analysts/suggested").catch(() => ({ data: { items: [] } })),
        ]);
        if (!mounted) return;
        setSummary(sRes.data.summary);
        setHabits(hRes.data);
        setBias(bRes.data?.bias || null);
        const list = aRes.data?.items || [];
        setAnalysts(list);
        const myId = user?.assignedAdminId || null;
        if (myId) setAssignedAdmin(list.find((a) => String(a.id) === String(myId)) || null);
      } finally {
        if (mounted) setLoading(false);
      }
    }
    load();
    return () => { mounted = false; };
  }, [user?.assignedAdminId]);

  if (loading) return <div className="text-zinc-400">Loading dashboard...</div>;

  const s = summary || {};
  const net = Number(s.netPnl ?? 0);
  const gross = Number(s.grossPnl ?? 0);
  const wins = Number(s.wins ?? 0);
  const losses = Number(s.losses ?? 0);
  const total = Number(s.totalTrades ?? 0);
  const winRate = Number(s.winRate ?? 0);
  const profileName = user?.name || "Trader";
  const initial = profileName.trim().charAt(0).toUpperCase() || "T";
  const bestTrade = s.bestTradePnl ?? s.bestPnl;
  const worstTrade = s.worstTradePnl ?? s.worstPnl;

  const refreshAnalysts = async () => {
    try {
      const { data } = await api.get("/analysts/suggested");
      const list = data?.items || [];
      setAnalysts(list);
      const myId = (JSON.parse(localStorage.getItem("user") || "null")?.assignedAdminId) || user?.assignedAdminId || null;
      if (myId) setAssignedAdmin(list.find((a) => String(a.id) === String(myId)) || null);
    } catch {}
  };

  const selectAnalyst = async (adminId) => {
    setAnalystErr(""); setAnalystMsg(""); setSelectingId(adminId);
    try {
      const { data } = await api.post("/analysts/select", { adminId });
      const stored = JSON.parse(localStorage.getItem("user") || "null") || {};
      const updated = { ...stored, assignedAdminId: data.assignedAdminId, acquisitionSource: data.acquisitionSource || "organic" };
      localStorage.setItem("user", JSON.stringify(updated));
      setMyAssignedAdminId(data.assignedAdminId);
      setAnalystMsg("Analyst selected. Live signals will now come from this analyst.");
      await refreshAnalysts();
      // Ask socket to join the analyst room without full reload.
      try { window.dispatchEvent(new CustomEvent("analyst:selected")); } catch {}
    } catch (e) {
      setAnalystErr(e?.response?.data?.message || e.message);
    } finally {
      setSelectingId("");
    }
  };

  const submitReview = async (e) => {
    e.preventDefault();
    const adminId = myAssignedAdminId || assignedAdmin?.id;
    if (!adminId) return;
    setReviewBusy(true); setAnalystErr(""); setAnalystMsg("");
    try {
      await api.post("/analysts/reviews", { adminId, rating: Number(review.rating), comment: review.comment });
      setAnalystMsg("Review submitted.");
      setReview((r) => ({ ...r, comment: "" }));
      await refreshAnalysts();
    } catch (e) {
      setAnalystErr(e?.response?.data?.message || e.message);
    } finally {
      setReviewBusy(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="card overflow-hidden">
        <div className="p-5 sm:p-6 border-b border-line bg-[radial-gradient(circle_at_top_right,rgba(255,255,255,0.08),transparent_35%)]">
          <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-5">
            <div className="flex items-center gap-4">
              <div className="w-14 h-14 rounded-2xl border border-white/15 bg-white/5 flex items-center justify-center text-xl font-semibold text-white">
                {initial}
              </div>
              <div>
                <p className="text-xs tracking-[0.22em] uppercase text-zinc-500">Client Dashboard</p>
                <h1 className="mt-1 text-2xl sm:text-3xl font-semibold text-white">
                  Welcome, <span className="text-zinc-300">{profileName}</span>
                </h1>
                <p className="mt-1 text-sm text-zinc-400">{user?.email || "Your trading account"} · Track discipline, performance and growth.</p>
              </div>
            </div>
            <div className={`px-4 py-3 rounded-xl border ${net >= 0 ? "border-emerald-500/25 bg-emerald-500/10" : "border-rose-500/25 bg-rose-500/10"}`}>
              <div className="text-[11px] tracking-[0.16em] uppercase text-zinc-400">Net P&L</div>
              <div className={`mt-1 text-2xl font-semibold ${net >= 0 ? "text-emerald-400" : "text-rose-400"}`}>₹{formatINR(net)}</div>
              <div className="mt-1 text-xs text-zinc-500">Gross ₹{formatINR(gross)}</div>
            </div>
          </div>
        </div>

        <div className="grid grid-cols-2 md:grid-cols-4 gap-px bg-line">
          {[
            { label: "Total Trades", value: total, tone: "text-white" },
            { label: "Win Rate", value: `${winRate}%`, tone: "text-emerald-400" },
            { label: "Wins / Losses", value: `${wins} / ${losses}`, tone: "text-zinc-200" },
            { label: "Avg R:R", value: `${s.avgRiskReward ?? 0}R`, tone: "text-amber-300" },
          ].map((item) => (
            <div key={item.label} className="bg-panel p-4 sm:p-5">
              <div className="text-[11px] tracking-[0.14em] uppercase text-zinc-500">{item.label}</div>
              <div className={`mt-2 text-xl sm:text-2xl font-semibold ${item.tone}`}>{item.value}</div>
            </div>
          ))}
        </div>
      </div>

      {(() => {
        const b = BIAS_GUIDE[bias?.bias] || null;
        return (
          <div className={`card-pad ${b ? b.border : "border-line bg-panel"}`}>
            <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-3">
              <div>
                <p className="text-[11px] tracking-[0.16em] uppercase text-zinc-500">Market Bias (NIFTY) · Admin</p>
                <div className={`mt-2 text-2xl font-semibold ${b ? b.color : "text-white"}`}>{b ? b.label : "No bias set"}</div>
                <p className="mt-2 text-sm text-zinc-400">{b ? b.hint : "Admin ne abhi bias set nahi kiya. Neutral rehkar sirf clear setup lo."}</p>
                {bias?.note && <p className="mt-2 text-xs text-zinc-500">Note: {bias.note}</p>}
              </div>
              <div className="text-xs text-zinc-500 md:text-right">
                <div>Plan your trade by bias</div>
                <div className="mt-1">Risk manage karo, revenge trade mat karo.</div>
              </div>
            </div>
          </div>
        );
      })()}

      <div className="card-pad">
        <div className="flex flex-col sm:flex-row sm:items-end sm:justify-between gap-3 mb-4">
          <div>
            <p className="text-[11px] tracking-[0.16em] uppercase text-zinc-500">Research Analyst</p>
            <h2 className="mt-1 text-xl font-semibold text-white">
              {myAssignedAdminId ? "Your Assigned Analyst" : "Suggested Research Analysts"}
            </h2>
            <p className="mt-1 text-sm text-zinc-400">
              {user?.assignedAdminId
                ? "You receive live signals from this analyst. You can also submit a verified review."
                : "Choose an analyst to receive live Nifty signals. Ranked by accuracy and verified reviews."}
            </p>
          </div>
        </div>

        {analystMsg && <div className="mb-4 rounded-lg border border-emerald-500/30 bg-emerald-500/10 px-4 py-3 text-sm text-emerald-200">{analystMsg}</div>}
        {analystErr && <div className="mb-4 rounded-lg border border-rose-500/30 bg-rose-500/10 px-4 py-3 text-sm text-rose-200">{analystErr}</div>}

        {myAssignedAdminId ? (
          <div className="space-y-4">
            <div className="rounded-xl border border-line bg-panel/50 p-4">
              <div className="flex flex-col md:flex-row md:items-start md:justify-between gap-4">
                <div>
                  <div className="text-lg font-semibold text-white">{assignedAdmin?.name || "Assigned Analyst"}</div>
                  <div className="text-sm text-zinc-400 mt-1">{assignedAdmin?.analystProfile?.tradingStyle || "Trading analyst"}</div>
                  {assignedAdmin?.analystProfile?.bio && <p className="text-sm text-zinc-500 mt-2 max-w-2xl">{assignedAdmin.analystProfile.bio}</p>}
                  {assignedAdmin?.analystProfile?.sebiRegNo && <div className="text-xs text-zinc-500 mt-2">SEBI Reg: {assignedAdmin.analystProfile.sebiRegNo}</div>}
                </div>
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-sm">
                  <div><div className="text-zinc-500 text-xs">Accuracy</div><div className="text-emerald-300 font-semibold">{assignedAdmin?.accuracy ?? 0}%</div></div>
                  <div><div className="text-zinc-500 text-xs">Rating</div><div className="text-amber-300 font-semibold">{assignedAdmin?.avgRating ?? 0}/5 ({assignedAdmin?.reviewCount ?? 0})</div></div>
                  <div><div className="text-zinc-500 text-xs">Closed Signals</div><div className="text-white font-semibold">{assignedAdmin?.totalClosedSignals ?? 0}</div></div>
                  <div><div className="text-zinc-500 text-xs">Net Points</div><div className={`font-semibold ${(assignedAdmin?.netPoints ?? 0) >= 0 ? "text-emerald-300" : "text-rose-300"}`}>{assignedAdmin?.netPoints ?? 0}</div></div>
                </div>
              </div>
            </div>

            <form onSubmit={submitReview} className="rounded-xl border border-line bg-panel/40 p-4 space-y-3">
              <div className="text-sm font-medium text-white">Leave a verified review</div>
              <div className="grid sm:grid-cols-[140px_1fr] gap-3">
                <select className="input" value={review.rating} onChange={(e) => setReview({ ...review, rating: e.target.value })}>
                  {[5,4,3,2,1].map((r) => <option key={r} value={r}>{r} Star{r > 1 ? "s" : ""}</option>)}
                </select>
                <input className="input" placeholder="Share your experience (optional)" value={review.comment} onChange={(e) => setReview({ ...review, comment: e.target.value })} />
              </div>
              <button className="btn-secondary px-4 py-2 text-sm" disabled={reviewBusy}>{reviewBusy ? "Submitting..." : "Submit Review"}</button>
            </form>
          </div>
        ) : (
          <div className="grid md:grid-cols-2 xl:grid-cols-3 gap-4">
            {analysts.map((a) => (
              <div key={a.id} className="rounded-xl border border-line bg-panel/50 p-4">
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <div className="text-white font-semibold">{a.name}</div>
                    <div className="text-xs text-zinc-400 mt-1">{a.analystProfile?.tradingStyle || "Research Analyst"}</div>
                  </div>
                  <div className="text-xs px-2 py-1 rounded border border-amber-500/30 bg-amber-500/10 text-amber-300">{a.avgRating || 0}/5</div>
                </div>
                {a.analystProfile?.bio && <p className="text-sm text-zinc-500 mt-3 line-clamp-3">{a.analystProfile.bio}</p>}
                <div className="grid grid-cols-2 gap-2 mt-4 text-xs">
                  <div className="rounded bg-white/5 px-2 py-2"><div className="text-zinc-500">Accuracy</div><div className="text-emerald-300 font-medium mt-1">{a.accuracy}%</div></div>
                  <div className="rounded bg-white/5 px-2 py-2"><div className="text-zinc-500">Net Points</div><div className={`font-medium mt-1 ${a.netPoints >= 0 ? "text-emerald-300" : "text-rose-300"}`}>{a.netPoints}</div></div>
                  <div className="rounded bg-white/5 px-2 py-2"><div className="text-zinc-500">Closed Signals</div><div className="text-white font-medium mt-1">{a.totalClosedSignals}</div></div>
                  <div className="rounded bg-white/5 px-2 py-2"><div className="text-zinc-500">Reviews</div><div className="text-white font-medium mt-1">{a.reviewCount}</div></div>
                </div>
                {a.analystProfile?.sebiRegNo && <div className="mt-3 text-[11px] text-zinc-500">SEBI Reg: {a.analystProfile.sebiRegNo}</div>}
                <button className="btn-primary w-full mt-4" disabled={selectingId === a.id} onClick={() => selectAnalyst(a.id)}>
                  {selectingId === a.id ? "Selecting..." : "Follow / Select Analyst"}
                </button>
              </div>
            ))}
            {!analysts.length && <div className="text-sm text-zinc-500">No active analysts available yet.</div>}
          </div>
        )}
      </div>

      <div className="grid grid-cols-2 lg:grid-cols-3 xl:grid-cols-6 gap-4">
        <StatCard label="Total Trades" value={s.totalTrades ?? 0} />
        <StatCard label="Win Rate" value={`${s.winRate ?? 0}%`} tone="up" sub={`${s.wins ?? 0} wins`} />
        <StatCard label="Loss Rate" value={`${s.lossRate ?? 0}%`} tone="down" sub={`${s.losses ?? 0} losses`} />
        <StatCard label="Net P&L" value={`₹${formatINR(s.netPnl ?? 0)}`} tone={(s.netPnl ?? 0) >= 0 ? "up" : "down"} />
        <StatCard label="Total Charges" value={`₹${formatINR(s.totalCharges ?? 0)}`} sub="Brokerage + taxes" />
        <StatCard label="Avg Risk:Reward" value={`${s.avgRiskReward ?? 0}R`} tone="warn" />
      </div>

      <div className="grid md:grid-cols-3 gap-4">
        <div className="card-pad">
          <div className="text-[11px] tracking-[0.16em] uppercase text-zinc-500">Best Trade</div>
          <div className="mt-2 text-2xl font-semibold text-emerald-400">{total > 0 && bestTrade != null ? `₹${formatINR(bestTrade)}` : "—"}</div>
          <div className="mt-1 text-xs text-zinc-500">Highest single-trade net P&L</div>
        </div>
        <div className="card-pad">
          <div className="text-[11px] tracking-[0.16em] uppercase text-zinc-500">Worst Trade</div>
          <div className="mt-2 text-2xl font-semibold text-rose-400">{total > 0 && worstTrade != null ? `₹${formatINR(worstTrade)}` : "—"}</div>
          <div className="mt-1 text-xs text-zinc-500">Lowest single-trade net P&L</div>
        </div>
        <div className="card-pad">
          <div className="text-[11px] tracking-[0.16em] uppercase text-zinc-500">Discipline Score</div>
          <div className="mt-2 text-2xl font-semibold text-white">{total > 0 ? `${Math.max(0, Math.min(100, Math.round(winRate)))}%` : "—"}</div>
          <div className="mt-2 h-2 rounded-full bg-white/5 overflow-hidden">
            <div className="h-full bg-emerald-400 rounded-full" style={{ width: `${Math.max(0, Math.min(100, winRate))}%` }} />
          </div>
          <div className="mt-1 text-xs text-zinc-500">Based on current win rate</div>
        </div>
      </div>

      <div className="card-pad">
        <div className="flex flex-col sm:flex-row sm:items-end sm:justify-between gap-3 mb-4">
          <div>
            <p className="text-[11px] tracking-[0.16em] uppercase text-zinc-500">Habit Report</p>
            <h2 className="mt-1 text-xl font-semibold text-white">Habits — Good & Bad</h2>
            <p className="mt-1 text-sm text-zinc-400">Track your trading habits and improve discipline. This section shows what is working and what needs control.</p>
          </div>
          <div className="flex gap-2 text-xs">
            <span className="pill border-emerald-500/30 bg-emerald-500/10 text-emerald-300">Good: {(habits?.goodHabits || []).filter((h) => h.status === "strong").length}/{(habits?.goodHabits || []).length}</span>
            <span className="pill border-rose-500/30 bg-rose-500/10 text-rose-300">Bad: {(habits?.badHabits || []).filter((h) => h.status === "issue").length}/{(habits?.badHabits || []).length}</span>
          </div>
        </div>

        {habits?.highlight && (
          <div className="mb-4 rounded-xl border border-rose-500/25 bg-rose-500/10 p-4">
            <div className="flex items-start gap-3">
              <div className="w-10 h-10 rounded-xl bg-rose-500/15 border border-rose-500/20 text-rose-300 flex items-center justify-center text-lg shrink-0">!</div>
              <div>
                <p className="text-[11px] tracking-[0.16em] uppercase text-rose-300/80">Most Repeated Issue</p>
                <div className="mt-1 text-base font-semibold text-white">{habits.highlight.label} <span className="text-rose-300">({habits.highlight.count})</span></div>
                <p className="mt-1 text-sm text-zinc-300">{habits.highlight.message}</p>
                <p className="mt-2 text-xs text-zinc-500">This is highlighted for you and also sent to notifications.</p>
              </div>
            </div>
          </div>
        )}
        <div className="grid lg:grid-cols-2 gap-4">
          <HabitList title="Good Habits" kind="good" items={habits?.goodHabits || []} />
          <HabitList title="Bad Habits" kind="bad" items={habits?.badHabits || []} />
        </div>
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

