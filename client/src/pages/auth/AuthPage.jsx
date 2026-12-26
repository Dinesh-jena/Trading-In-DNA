import { useEffect, useState } from "react";
import { Link, Navigate, useLocation, useNavigate } from "react-router-dom";
import { useAuth } from "../../context/AuthContext";

export default function AuthPage({ mode = "login" }) {
  const isLogin = mode === "login";
  const { user, login, register } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const [form, setForm] = useState({ name: "", email: "", password: "", confirm: "" });
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    setError("");
    setForm((f) => ({ ...f, password: "", confirm: "" }));
  }, [mode]);

  if (user) return <Navigate to={user.role === "admin" ? "/admin" : "/client"} replace />;

  const onChange = (e) => setForm((p) => ({ ...p, [e.target.name]: e.target.value }));

  const submit = async (e) => {
    e.preventDefault();
    setError("");
    if (!isLogin) {
      if (!form.name.trim()) return setError("Name is required.");
      if (form.password.length < 6) return setError("Password must be at least 6 characters.");
      if (form.password !== form.confirm) return setError("Passwords do not match.");
    }
    if (!form.email.trim() || !form.password) return setError("Email and password are required.");
    setLoading(true);
    try {
      const loggedIn = isLogin
        ? await login(form.email.trim(), form.password)
        : await register(form.name.trim(), form.email.trim(), form.password);
      const from = location.state?.from?.pathname;
      navigate(from || (loggedIn.role === "admin" ? "/admin" : "/client"), { replace: true });
    } catch (err) {
      setError(err?.response?.data?.message || err.message || "Something went wrong.");
    } finally {
      setLoading(false);
    }
  };

  const inputCls = "w-full rounded-lg border border-black/20 bg-white px-4 py-3 text-black placeholder:text-black/35 outline-none focus:border-black transition";
  const labelCls = "block text-xs tracking-[0.16em] uppercase text-black/60 mb-2";

  return (
    <div className="min-h-screen bg-white text-black grid lg:grid-cols-2">
      <div className="relative hidden lg:flex flex-col justify-between p-10 border-r border-black/10 overflow-hidden bg-white">
        <div className="absolute -right-20 -top-20 w-80 h-80 border border-black/10 rounded-full" />
        <div className="absolute right-10 top-24 w-36 h-36 border border-black/10 rounded-full" />
        <div className="relative">
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 rounded-full border border-black flex items-center justify-center">
              <div className="w-3 h-3 rounded-full bg-black" />
            </div>
            <div className="font-display text-2xl">Trading <span className="italic text-black/60">in</span> DNA</div>
          </div>
        </div>
        <div className="relative max-w-xl">
          <p className="text-xs tracking-[0.28em] uppercase text-black/50 mb-4">Trading Journal + Admin Signals</p>
          <h1 className="font-display text-6xl leading-[1.02]">
            Trade with <span className="italic text-black/55">discipline.</span>
          </h1>
          <p className="mt-6 text-black/65 max-w-md leading-relaxed">
            Journal every trade, measure your habits, and follow admin Nifty signals with full transparency.
          </p>
          <div className="mt-10 grid grid-cols-3 gap-6 max-w-md">
            {[["01", "Track"], ["02", "Review"], ["03", "Improve"]].map(([n, t]) => (
              <div key={n}>
                <div className="font-display text-3xl">{n}</div>
                <div className="text-[11px] tracking-[0.2em] uppercase text-black/45 mt-1">{t}</div>
              </div>
            ))}
          </div>
        </div>
        <div className="relative text-xs tracking-[0.2em] uppercase text-black/40">© 2026 Trading in DNA</div>
      </div>

      <div className="flex items-center justify-center p-6 sm:p-10 bg-white">
        <div className="w-full max-w-md">
          <div className="lg:hidden flex items-center gap-3 mb-8">
            <div className="w-8 h-8 rounded-full border border-black flex items-center justify-center">
              <div className="w-2.5 h-2.5 rounded-full bg-black" />
            </div>
            <div className="font-display text-xl">Trading <span className="italic text-black/60">in</span> DNA</div>
          </div>

          <div className="flex gap-6 border-b border-black/10 mb-8">
            <Link to="/login" className={`pb-3 text-xs tracking-[0.2em] uppercase ${isLogin ? "text-black border-b-2 border-black -mb-px" : "text-black/45 hover:text-black"}`}>Sign in</Link>
            <Link to="/register" className={`pb-3 text-xs tracking-[0.2em] uppercase ${!isLogin ? "text-black border-b-2 border-black -mb-px" : "text-black/45 hover:text-black"}`}>Create account</Link>
          </div>

          <p className="text-xs tracking-[0.24em] uppercase text-black/50 mb-3">{isLogin ? "Welcome back" : "Begin here"}</p>
          <h2 className="font-display text-4xl sm:text-5xl leading-tight mb-3">
            {isLogin ? <>Sign in to <span className="italic text-black/55">your journal.</span></> : <>Create your <span className="italic text-black/55">account.</span></>}
          </h2>
          <p className="text-black/60 mb-8">
            {isLogin ? "Access your trading journal and live signal room." : "Set up your Trading in DNA account to start journaling."}
          </p>

          {error && <div className="mb-5 rounded-lg border border-black/20 bg-black/5 px-4 py-3 text-sm text-black">{error}</div>}

          <form onSubmit={submit} className="space-y-4">
            {!isLogin && (
              <div>
                <label className={labelCls}>Full Name</label>
                <input className={inputCls} name="name" value={form.name} onChange={onChange} placeholder="Your name" autoComplete="name" />
              </div>
            )}
            <div>
              <label className={labelCls}>Email</label>
              <input className={inputCls} type="email" name="email" value={form.email} onChange={onChange} placeholder="you@example.com" autoComplete="email" />
            </div>
            <div>
              <label className={labelCls}>Password</label>
              <input className={inputCls} type="password" name="password" value={form.password} onChange={onChange} placeholder={isLogin ? "Enter password" : "At least 6 characters"} autoComplete={isLogin ? "current-password" : "new-password"} />
            </div>
            {!isLogin && (
              <div>
                <label className={labelCls}>Confirm Password</label>
                <input className={inputCls} type="password" name="confirm" value={form.confirm} onChange={onChange} placeholder="Re-enter password" autoComplete="new-password" />
              </div>
            )}
            <button disabled={loading} className="w-full mt-2 rounded-lg bg-black text-white px-4 py-3 text-sm font-medium tracking-wide hover:bg-black/85 disabled:opacity-60 transition">
              {loading ? "Please wait..." : isLogin ? "Sign in" : "Create account"}
            </button>
          </form>

          <div className="mt-6 text-sm text-black/60">
            {isLogin ? (
              <>New here? <Link to="/register" className="text-black underline underline-offset-4">Create an account</Link></>
            ) : (
              <>Already a member? <Link to="/login" className="text-black underline underline-offset-4">Sign in</Link></>
            )}
          </div>
          <div className="mt-8 pt-5 border-t border-black/10 flex items-center justify-between gap-3">
            <p className="text-xs text-black/45 leading-relaxed">Built with MERN. Sessions are secured with JWT.</p>
            <Link to="/admin/login" className="text-xs text-black hover:text-black/70 underline underline-offset-4 shrink-0">Admin Portal →</Link>
          </div>
        </div>
      </div>
    </div>
  );
}
