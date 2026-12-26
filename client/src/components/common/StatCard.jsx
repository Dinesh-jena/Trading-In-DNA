export default function StatCard({ label, value, sub, tone = "default" }) {
  const toneClass = tone === "up" ? "text-emerald-400" : tone === "down" ? "text-rose-400" : tone === "warn" ? "text-black" : "text-black";
  return (
    <div className="card-pad">
      <div className="text-[11px] uppercase tracking-[0.16em] text-black/50">{label}</div>
      <div className={`mt-2 text-2xl font-semibold ${toneClass}`}>{value}</div>
      {sub ? <div className="mt-1 text-xs text-black/50">{sub}</div> : null}
    </div>
  );
}