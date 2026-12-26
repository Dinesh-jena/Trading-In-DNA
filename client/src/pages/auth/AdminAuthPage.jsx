import { useEffect, useState } from "react";
import { Link, Navigate, useNavigate } from "react-router-dom";
import { useAuth } from "../../context/AuthContext";

export default function AdminAuthPage({ mode = "login" }) {
  const isLogin = mode === "login";
  const { user, adminLogin, adminRegister } = useAuth();
  const navigate = useNavigate();
  const [form, setForm] = useState({ name: "", email: "", password: "", confirm: "", adminKey: "" });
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

  useEffect(() => {
    setError("");
    setForm((f) => ({ ...f, password: "", confirm: "" }));
  }, [mode]);

  if (user?.role === "owner") return <Navigate to="/owner" replace />;
  if (user?.role === "admin") return <Navigate to="/admin" replace />;

  const onChange = (e) => setForm((p) => ({ ...p, [e.target.name]: e.target.value }));

  const submit = async (e) => {
    e.preventDefault();
    setError("");
    if (!form.email.trim() || !form.password) return setError("Email and password are required.");
    if (!isLogin) {
      if (!form.name.trim()) return setError("Name is required.");
      if (form.password.length < 6) return setError("Password must be at least 6 characters.");
      if (form.password !== form.confirm) return setError("Passwords do not match.");
      if (!form.adminKey.trim()) return setError("Admin registration key is required.");
    }
    setLoading(true);
    try {
      const loggedIn = isLogin
        ? await adminLogin(form.email.trim(), form.password)
        : await adminRegister(form.name.trim(), form.email.trim(), form.password, form.adminKey.trim());
      navigate(loggedIn.role === "admin" ? "/admin" : "/client", { replace: true });
    } catch (err) {
      setError(err?.response?.data?.message || err.message || "Something went wrong.");
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-bg text-text grid lg:grid-cols-[0.9fr_1.1fr]">
      {/* Brand / info panel */}
      <div className="relative hidden lg:flex flex-col justify-between p-10 border-r border-line overflow-hidden bg-[#0c0f14]">
        <div className="absolute inset-0 bg-[radial-gradient(circle_at_bottom_left,rgba(251,191,36,0.07),transparent_45%)]" />
        <div className="absolute -left-24 -bottom-24 w-80 h-80 border border-amber-400/10 rounded-full" />
        <div className="relative flex items-center gap-3">
          <div className="w-9 h-9 rounded-full border border-amber-300/40 flex items-center justify-center">
            <div className="w-3 h-3 rounded-full bg-amber-300" />
          </div>
          <div>
            <div className="font-display text-2xl">Trading <span className="italic text-zinc-300">in</span> DNA</div>
            <div className="text-[10px] tracking-[0.25em] uppercase text-amber-300/80 mt-0.5">Admin Console</div>
          </div>
        </div>

        <div className="relative max-w-lg">
          <p className="text-xs tracking-[0.28em] uppercase text-amber-300/80 mb-4">Restricted Access</p>
          <h1 className="font-display text-5xl leading-[1.06]">
            Command the <span className="italic text-zinc-300">market room.</span>
          </h1>
          <p className="mt-6 text-zinc-400 leading-relaxed">
            Set market bias, publish live Nifty signals, upload proof, and review every client&apos;s trading discipline from one console.
          </p>
          <div className="mt-10 grid grid-cols-2 gap-4 text-xs text-zinc-400">
            <div className="p-4 rounded-lg border border-line bg-panel/60">
              <div className="text-amber-300 text-sm font-medium">Live Broadcast</div>
              <div className="mt-1">Signals &amp; bias reach all clients instantly.</div>
            </div>
            <div className="p-4 rounded-lg border border-line bg-panel/60">
              <div className="text-amber-300 text-sm font-medium">Invite Only</div>
              <div className="mt-1">Admin signup requires a server key.</div>
            </div>
          </div>
        </div>

        <div className="relative flex items-center justify-between text-xs tracking-[0.18em] uppercase text-zinc-500">
          <span>© 2026 Trading in DNA</span>
          <Link to="/login" className="text-zinc-400 hover:text-white transition">Client login →</Link>
        </div>
      </div>

      {/* Form panel */}
      <div className="flex items-center justify-center p-6 sm:p-10">
        <div className="w-full max-w-md">
          <div className="lg:hidden flex items-center justify-between mb-8">
            <div className="flex items-center gap-2">
              <div className="w-8 h-8 rounded-full border border-amber-300/40 flex items-center justify-center">
                <div className="w-2.5 h-2.5 rounded-full bg-amber-300" />
              </div>
              <span className="font-display text-xl">Trading <span className="italic text-zinc-300">in</span> DNA</span>
            </div>
            <Link to="/login" className="text-xs text-zinc-400 hover:text-white">Client login</Link>
          </div>

          <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full border border-amber-400/30 bg-amber-400/10 text-amber-300 text-[11px] tracking-[0.16em] uppercase mb-6">
            <span className="w-1.5 h-1.5 rounded-full bg-amber-300" /> Admin Portal
          </div>

          <div className="flex gap-6 border-b border-line mb-8">
            <Link
              to="/admin/login"
              className={`pb-3 text-xs tracking-[0.2em] uppercase ${isLogin ? "text-white border-b border-white -mb-px" : "text-zinc-500 hover:text-zinc-300"}`}
            >
              Admin Sign in
            </Link>
            <Link
              to="/admin/register"
              className={`pb-3 text-xs tracking-[0.2em] uppercase ${!isLogin ? "text-white border-b border-white -mb-px" : "text-zinc-500 hover:text-zinc-300"}`}
            >
              Register Admin
            </Link>
          </div>

          <h2 className="font-display text-4xl leading-tight mb-3">
            {isLogin ? <>Admin <span className="italic text-zinc-300">sign in.</span></> : <>Create <span className="italic text-zinc-300">admin.</span></>}
          </h2>
          <p className="text-zinc-400 mb-7">
            {isLogin
              ? "Restricted to admin accounts only. Client logins are rejected here."
              : "Enter the server admin key to create a new admin account."}
          </p>

          {notice && <div className="mb-5 rounded-lg border border-amber-500/30 bg-amber-500/10 px-4 py-3 text-sm text-amber-200">{notice}</div>}
          {user?.role === "client" && (
            <div className="mb-5 rounded-lg border border-amber-500/30 bg-amber-500/10 px-4 py-3 text-sm text-amber-200">
              You are currently signed in as a client. Logging in here will switch this browser to your admin session.
            </div>
          )}
          {error && <div className="mb-5 rounded-lg border border-rose-500/30 bg-rose-500/10 px-4 py-3 text-sm text-rose-200">{error}</div>}

          <form onSubmit={submit} className="space-y-4">
            {!isLogin && (
              <div>
                <label className="label">Full Name</label>
                <input className="input" name="name" value={form.name} onChange={onChange} placeholder="Admin name" autoComplete="name" />
              </div>
            )}
            <div>
              <label className="label">Admin Email</label>
              <input className="input" type="email" name="email" value={form.email} onChange={onChange} placeholder="admin@tradingindna.com" autoComplete="email" />
            </div>
            <div>
              <label className="label">Password</label>
              <input className="input" type="password" name="password" value={form.password} onChange={onChange} placeholder={isLogin ? "Enter password" : "At least 6 characters"} autoComplete={isLogin ? "current-password" : "new-password"} />
            </div>
            {!isLogin && (
              <>
                <div>
                  <label className="label">Confirm Password</label>
                  <input className="input" type="password" name="confirm" value={form.confirm} onChange={onChange} placeholder="Re-enter password" autoComplete="new-password" />
                </div>
                <div>
                  <label className="label">Admin Registration Key</label>
                  <input className="input" type="password" name="adminKey" value={form.adminKey} onChange={onChange} placeholder="ADMIN_REGISTER_KEY from server .env" autoComplete="off" />
                  <p className="mt-1.5 text-xs text-zinc-500">Key is set in <code>server/.env</code> as ADMIN_REGISTER_KEY.</p>
                </div>
              </>
            )}
            <button disabled={loading} className="btn-primary w-full mt-2">
              {loading ? "Please wait..." : isLogin ? "Enter Admin Console" : "Create Admin Account"}
            </button>
          </form>

          <div className="mt-6 text-sm text-zinc-400">
            Looking for the client journal? <Link to="/login" className="text-white underline underline-offset-4">Go to client login</Link>
          </div>
        </div>
      </div>
    </div>
  );
}
