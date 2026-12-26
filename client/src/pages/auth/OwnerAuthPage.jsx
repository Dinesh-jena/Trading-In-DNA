import { useEffect, useState } from "react";
import { Navigate, useNavigate } from "react-router-dom";
import { useAuth } from "../../context/AuthContext";

export default function OwnerAuthPage() {
  const { user, ownerLogin } = useAuth();
  const navigate = useNavigate();
  const [form, setForm] = useState({ email: "", password: "" });
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  useEffect(() => {
    const msg = sessionStorage.getItem("auth_notice");
    if (msg) {
      setNotice(msg);
      sessionStorage.removeItem("auth_notice");
    }
  }, []);

  if (user?.role === "owner") return <Navigate to="/owner" replace />;
  if (user?.role === "admin") return <Navigate to="/admin" replace />;
  if (user?.role === "client") return <Navigate to="/client" replace />;

  const onChange = (e) => setForm((p) => ({ ...p, [e.target.name]: e.target.value }));

  const submit = async (e) => {
    e.preventDefault();
    setError("");
    if (!form.email.trim() || !form.password) return setError("Email and password are required.");
    setLoading(true);
    try {
      const loggedIn = await ownerLogin(form.email.trim(), form.password);
      navigate(loggedIn.role === "owner" ? "/owner" : "/", { replace: true });
    } catch (err) {
      setError(err?.response?.data?.message || err.message || "Something went wrong.");
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-bg text-text flex items-center justify-center px-4">
      <div className="w-full max-w-md rounded-2xl border border-line bg-[#0d1118] p-6 sm:p-8 shadow-soft">
        <div className="flex items-center gap-3 mb-6">
          <div className="w-9 h-9 rounded-full border border-violet-300/40 flex items-center justify-center">
            <div className="w-3 h-3 rounded-full bg-violet-300" />
          </div>
          <div>
            <div className="font-display text-2xl">Trading <span className="italic text-zinc-300">in</span> DNA</div>
            <div className="text-[10px] tracking-[0.25em] uppercase text-violet-300/80 mt-0.5">Owner Access</div>
          </div>
        </div>

        <p className="text-xs tracking-[0.24em] uppercase text-zinc-400 mb-3">Restricted</p>
        <h1 className="font-display text-4xl leading-tight mb-2">Owner <span className="italic text-zinc-300">login.</span></h1>
        <p className="text-zinc-400 mb-6 text-sm">This route is for the platform owner only.</p>

        {notice && <div className="mb-4 rounded-lg border border-amber-500/30 bg-amber-500/10 px-4 py-3 text-sm text-amber-200">{notice}</div>}
        {error && <div className="mb-4 rounded-lg border border-rose-500/30 bg-rose-500/10 px-4 py-3 text-sm text-rose-200">{error}</div>}

        <form onSubmit={submit} className="space-y-4">
          <div>
            <label className="label">Email</label>
            <input className="input" name="email" type="email" value={form.email} onChange={onChange} placeholder="owner@email.com" autoComplete="email" />
          </div>
          <div>
            <label className="label">Password</label>
            <input className="input" name="password" type="password" value={form.password} onChange={onChange} placeholder="••••••••" autoComplete="current-password" />
          </div>
          <button type="submit" className="btn-primary w-full" disabled={loading}>
            {loading ? "Signing in..." : "Sign in as Owner"}
          </button>
        </form>
      </div>
    </div>
  );
}
