import { useEffect, useState } from "react";
import { Link, Navigate, useLocation, useNavigate } from "react-router-dom";
import { GoogleLogin } from "@react-oauth/google";
import { useAuth } from "../../context/AuthContext";
import { useLoader } from "../../context/LoaderContext.jsx";
import api from "../../api/axios";

const isGmail = (email) => /^[a-zA-Z0-9._%+-]+@gmail\.com$/i.test(String(email || "").trim());
const strongPw = (pw) => /^(?=.*[A-Z])(?=.*\d).{8,}$/.test(String(pw || ""));

export default function AuthPage({ mode = "login" }) {
  const isLogin = mode === "login";
  const { user } = useAuth();
  const { showLoader, hideLoader } = useLoader();
  const location = useLocation();
  const referralCodeFromUrl = new URLSearchParams(location.search).get("ref")?.trim().toUpperCase() || "";

  const [loginTab, setLoginTab] = useState("password"); // password | otp
  const [step, setStep] = useState(1); // 1 details, 2 otp, 3 reset
  const [form, setForm] = useState({ name: "", email: "", password: "", confirm: "", referralCode: referralCodeFromUrl, newPassword: "", confirmNewPassword: "" });
  const [otp, setOtp] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [refInfo, setRefInfo] = useState(null);
  const [cooldown, setCooldown] = useState(0);
  const [showPw, setShowPw] = useState(false);

  const referralCode = (form.referralCode || referralCodeFromUrl || "").trim().toUpperCase();

  useEffect(() => { const msg = sessionStorage.getItem("auth_notice"); if (msg) { setNotice(msg); sessionStorage.removeItem("auth_notice"); } }, []);
  useEffect(() => {
    let mounted = true;
    if (!referralCodeFromUrl || isLogin) return;
    const guardKey = `ref_tracked_${referralCodeFromUrl}`;
    (async () => {
      try {
        if (sessionStorage.getItem(guardKey)) { const { data } = await api.get(`/analysts/referral/track/${encodeURIComponent(referralCodeFromUrl)}`); if (mounted) setRefInfo(data?.admin || null); return; }
        const { data } = await api.post(`/analysts/referral/track/${encodeURIComponent(referralCodeFromUrl)}`);
        sessionStorage.setItem(guardKey, "1"); if (mounted) setRefInfo(data?.admin || null);
      } catch { if (mounted) setRefInfo(null); }
    })();
    return () => { mounted = false; };
  }, [referralCodeFromUrl, isLogin]);
  useEffect(() => { setError(""); setNotice(""); setStep(1); setOtp(""); setForm((f)=>({...f,password:"",confirm:"",newPassword:"",confirmNewPassword:""})); }, [mode, loginTab]);
  useEffect(() => { if (cooldown <= 0) return; const t = setInterval(() => setCooldown((c) => Math.max(0, c - 1)), 1000); return () => clearInterval(t); }, [cooldown]);

  if (user) { const dest = user.role === "owner" ? "/owner" : user.role === "admin" ? "/admin" : "/client"; return <Navigate to={dest} replace />; }
  const onChange = (e) => setForm((p) => ({ ...p, [e.target.name]: e.target.value }));
  const persistAndGo = (data) => {
    localStorage.setItem("token", data.token); localStorage.setItem("user", JSON.stringify(data.user));
    const loggedIn = data.user; const from = location.state?.from?.pathname;
    const fallback = loggedIn.role === "owner" ? "/owner" : loggedIn.role === "admin" ? "/admin" : "/client";
    window.location.replace(from || fallback);
  };

  const sendSignupOtp = async (e) => {
    e?.preventDefault?.(); setError(""); setNotice("");
    const email = form.email.trim().toLowerCase();
    if (!form.name.trim()) return setError("Name is required.");
    if (!isGmail(email)) return setError("Only verified @gmail.com accounts are allowed.");
    if (!strongPw(form.password)) return setError("Password must be at least 8 characters and include 1 uppercase letter and 1 number.");
    if (form.password !== form.confirm) return setError("Passwords do not match.");
    setLoading(true);
    try {
      const { data } = await api.post("/auth/client/signup/send-otp", { name: form.name.trim(), email, password: form.password, referralCode });
      setNotice(data.message || "Verification code sent to your Gmail inbox.");
      setStep(2); setCooldown(60);
    } catch (err) { setError(err?.response?.data?.message || err.message || "Failed to send OTP."); }
    finally { setLoading(false); }
  };

  const verifySignupOtp = async (e) => {
    e.preventDefault(); setError(""); setNotice("");
    const email = form.email.trim().toLowerCase();
    if (!/^\d{6}$/.test(otp)) return setError("Enter valid 6-digit OTP.");
    setLoading(true);
    showLoader({ variant: "signup", message: "Building your Trading DNA profile...", subMessage: "Setting up your Trading Journal & Habit Engine...", minDuration: 1400 });
    try {
      const { data } = await api.post("/auth/client/signup/verify-otp", { email, purpose: "signup", otp, name: form.name.trim(), referralCode });
      showLoader({ variant: "signup", message: "Welcome aboard! Redirecting to your dashboard...", subMessage: "Your Trading DNA account is ready.", minDuration: 900 });
      persistAndGo(data);
    } catch (err) { hideLoader({ minDuration: 0 }); setError(err?.response?.data?.message || err.message || "OTP verification failed."); }
    finally { setLoading(false); }
  };

  const loginWithPassword = async (e) => {
    e.preventDefault(); setError(""); setNotice("");
    const email = form.email.trim().toLowerCase();
    if (!isGmail(email)) return setError("Only verified @gmail.com accounts are allowed.");
    if (!form.password) return setError("Password is required.");
    setLoading(true);
    showLoader({ variant: "login", message: "Wait a moment with Trading DNA...", subMessage: "Verifying your credentials & syncing workspace...", minDuration: 1200 });
    try {
      const { data } = await api.post("/auth/client/login/password", { email, password: form.password });
      showLoader({ variant: "login", message: "Launching your Client Terminal...", subMessage: "Your session is ready.", minDuration: 800 });
      persistAndGo(data);
    } catch (err) { hideLoader({ minDuration: 0 }); setError(err?.response?.data?.message || err.message || "Login failed."); }
    finally { setLoading(false); }
  };

  const sendLoginOtp = async (e) => {
    e?.preventDefault?.(); setError(""); setNotice("");
    const email = form.email.trim().toLowerCase();
    if (!isGmail(email)) return setError("Only verified @gmail.com accounts are allowed.");
    setLoading(true);
    try {
      const { data } = await api.post("/auth/client/login/send-otp", { email, purpose: "login" });
      setNotice(data.message || "Verification code sent to your Gmail inbox.");
      setStep(2); setCooldown(60);
    } catch (err) { setError(err?.response?.data?.message || err.message || "Failed to send OTP."); }
    finally { setLoading(false); }
  };

  const verifyLoginOtp = async (e) => {
    e.preventDefault(); setError(""); setNotice("");
    const email = form.email.trim().toLowerCase();
    if (!/^\d{6}$/.test(otp)) return setError("Enter valid 6-digit OTP.");
    setLoading(true);
    showLoader({ variant: "login", message: "Wait a moment with Trading DNA...", subMessage: "Verifying your Gmail & syncing workspace...", minDuration: 1200 });
    try {
      const { data } = await api.post("/auth/client/login/verify-otp", { email, purpose: "login", otp });
      showLoader({ variant: "login", message: "Launching your Client Terminal...", subMessage: "Your verified Gmail session is ready.", minDuration: 800 });
      persistAndGo(data);
    } catch (err) { hideLoader({ minDuration: 0 }); setError(err?.response?.data?.message || err.message || "OTP verification failed."); }
    finally { setLoading(false); }
  };

  const sendResetOtp = async (e) => {
    e?.preventDefault?.(); setError(""); setNotice("");
    const email = form.email.trim().toLowerCase();
    if (!isGmail(email)) return setError("Only verified @gmail.com accounts are allowed.");
    setLoading(true);
    try {
      const { data } = await api.post("/auth/client/reset-password/send-otp", { email });
      setNotice(data.message || "Password reset code sent.");
      setStep(3); setCooldown(60);
    } catch (err) { setError(err?.response?.data?.message || err.message || "Failed to send reset code."); }
    finally { setLoading(false); }
  };

  const confirmReset = async (e) => {
    e.preventDefault(); setError(""); setNotice("");
    const email = form.email.trim().toLowerCase();
    if (!/^\d{6}$/.test(otp)) return setError("Enter valid 6-digit OTP.");
    if (!strongPw(form.newPassword)) return setError("Password must be at least 8 characters and include 1 uppercase letter and 1 number.");
    if (form.newPassword !== form.confirmNewPassword) return setError("Passwords do not match.");
    setLoading(true);
    try {
      const { data } = await api.post("/auth/client/reset-password/confirm", { email, otp, newPassword: form.newPassword });
      setNotice(data.message || "Password updated. Please login.");
      setStep(1); setOtp(""); setForm((f)=>({...f,password:"",newPassword:"",confirmNewPassword:""})); setLoginTab("password");
    } catch (err) { setError(err?.response?.data?.message || err.message || "Password reset failed."); }
    finally { setLoading(false); }
  };

  const onGoogleSuccess = async (cred) => {
    setError(""); setNotice(""); setLoading(true);
    showLoader({ variant: isLogin ? "login" : "signup", message: "Wait a moment with Trading DNA...", subMessage: "Verifying your Google Gmail account...", minDuration: 1000 });
    try {
      const { data } = await api.post("/auth/client/google", { credential: cred?.credential, referralCode });
      showLoader({ variant: isLogin ? "login" : "signup", message: isLogin ? "Launching your Client Terminal..." : "Welcome aboard! Redirecting to your dashboard...", subMessage: "Your verified Gmail session is ready.", minDuration: 800 });
      persistAndGo(data);
    } catch (err) { hideLoader({ minDuration: 0 }); setError(err?.response?.data?.message || err.message || "Google verification failed."); }
    finally { setLoading(false); }
  };

  return (
    <div className="min-h-screen bg-bg text-text grid lg:grid-cols-2">
      <div className="relative hidden lg:flex flex-col justify-between p-10 border-r border-line overflow-hidden">
        <div className="absolute inset-0 bg-[radial-gradient(circle_at_top_right,rgba(255,255,255,0.08),transparent_35%),linear-gradient(180deg,#0a0c10,#10141b)]" />
        <div className="absolute -right-20 -top-20 w-80 h-80 border border-white/10 rounded-full" />
        <div className="absolute right-10 top-24 w-36 h-36 border border-white/10 rounded-full" />
        <div className="relative"><div className="flex items-center gap-3"><div className="w-9 h-9 rounded-full border border-white/30 flex items-center justify-center"><div className="w-3 h-3 rounded-full bg-white" /></div><div className="font-display text-2xl">Trading <span className="italic text-zinc-300">in</span> DNA</div></div></div>
        <div className="relative max-w-xl"><p className="text-xs tracking-[0.28em] uppercase text-zinc-400 mb-4">Trading Journal + Admin Signals</p><h1 className="font-display text-6xl leading-[1.02]">Trade with <span className="italic text-zinc-300">discipline.</span></h1><p className="mt-6 text-zinc-400 max-w-md leading-relaxed">Journal every trade, measure your habits, and follow admin Nifty signals with full transparency.</p><div className="mt-10 grid grid-cols-3 gap-6 max-w-md">{[["01","Track"],["02","Review"],["03","Improve"]].map(([n,t]) => (<div key={n}><div className="font-display text-3xl">{n}</div><div className="text-[11px] tracking-[0.2em] uppercase text-zinc-500 mt-1">{t}</div></div>))}</div></div>
        <div className="relative text-xs tracking-[0.2em] uppercase text-zinc-500">Ac 2026 Trading in DNA</div>
      </div>

      <div className="flex items-center justify-center p-6 sm:p-10">
        <div className="w-full max-w-md">
          <div className="lg:hidden flex items-center gap-3 mb-8"><div className="w-8 h-8 rounded-full border border-white/30 flex items-center justify-center"><div className="w-2.5 h-2.5 rounded-full bg-white" /></div><div className="font-display text-xl">Trading <span className="italic text-zinc-300">in</span> DNA</div></div>
          <div className="flex gap-6 border-b border-line mb-8">
            <Link to="/login" className={`pb-3 text-xs tracking-[0.2em] uppercase ${isLogin ? "text-white border-b border-white -mb-px" : "text-zinc-500 hover:text-zinc-300"}`}>Sign in</Link>
            <Link to={`/register${location.search || ""}`} className={`pb-3 text-xs tracking-[0.2em] uppercase ${!isLogin ? "text-white border-b border-white -mb-px" : "text-zinc-500 hover:text-zinc-300"}`}>Create account</Link>
          </div>

          <p className="text-xs tracking-[0.24em] uppercase text-zinc-400 mb-3">{isLogin ? "Welcome back" : "Begin here"}</p>
          <h2 className="font-display text-4xl sm:text-5xl leading-tight mb-3">{isLogin ? <>Sign in to <span className="italic text-zinc-300">your journal.</span></> : <>Create your <span className="italic text-zinc-300">account.</span></>}</h2>
          <p className="text-zinc-400 mb-8">{step === 3 ? "Reset/set your password using Gmail verification code." : (step === 2 ? "Enter the 6-digit code sent to your Gmail inbox." : "Verified Gmail only. Secure & free.")}</p>

          {notice && <div className="mb-5 rounded-lg border border-emerald-500/30 bg-emerald-500/10 px-4 py-3 text-sm text-emerald-200">{notice}</div>}
          {!isLogin && referralCode && (<div className="mb-5 rounded-lg border border-emerald-500/30 bg-emerald-500/10 px-4 py-3 text-sm text-emerald-200">Referral code applied: <span className="font-medium">{referralCode}</span>{refInfo?.name ? <span className="text-emerald-300/80"> (Analyst: {refInfo.name})</span> : null}</div>)}
          {error && <div className="mb-5 rounded-lg border border-rose-500/30 bg-rose-500/10 px-4 py-3 text-sm text-rose-200">{error}</div>}

          {step === 1 && (
            <>
              <div className="mb-5"><div className="w-full flex justify-center"><GoogleLogin onSuccess={onGoogleSuccess} onError={() => setError("Google login failed. Please try again.")} theme="outline" shape="rectangular" text={isLogin ? "signin_with" : "signup_with"} width="100%" /></div><p className="mt-2 text-[11px] text-zinc-500">Only verified <span className="text-zinc-300">@gmail.com</span> Google accounts are allowed.</p></div>
              <div className="flex items-center gap-3 my-6"><div className="h-px bg-line flex-1" /><span className="text-[11px] tracking-[0.16em] uppercase text-zinc-500">{isLogin ? "Or continue with" : "Or create with Gmail"}</span><div className="h-px bg-line flex-1" /></div>

              {isLogin && (
                <div className="grid grid-cols-2 gap-2 mb-5">
                  <button type="button" onClick={()=>setLoginTab("password")} className={`px-3 py-2 rounded-lg text-sm border ${loginTab==="password" ? "bg-white text-black border-white" : "border-line text-zinc-400 hover:bg-white/5"}`}>Password</button>
                  <button type="button" onClick={()=>setLoginTab("otp")} className={`px-3 py-2 rounded-lg text-sm border ${loginTab==="otp" ? "bg-white text-black border-white" : "border-line text-zinc-400 hover:bg-white/5"}`}>Gmail Code</button>
                </div>
              )}

              {!isLogin && (
                <form onSubmit={sendSignupOtp} className="space-y-4">
                  <div><label className="label">Full Name</label><input className="input" name="name" value={form.name} onChange={onChange} placeholder="Your name" autoComplete="name" /></div>
                  <div><label className="label">Gmail Address</label><input className="input" type="email" name="email" value={form.email} onChange={onChange} placeholder="you@gmail.com" autoComplete="email" /><p className="mt-1 text-[11px] text-zinc-500">Only verified <span className="text-zinc-300">@gmail.com</span> accounts are allowed.</p></div>
                  <div><label className="label">Create Password</label><div className="relative"><input className="input pr-16" type={showPw ? "text":"password"} name="password" value={form.password} onChange={onChange} placeholder="Min 8 chars, 1 uppercase, 1 number" autoComplete="new-password" /><button type="button" onClick={()=>setShowPw(v=>!v)} className="absolute right-3 top-1/2 -translate-y-1/2 text-xs text-zinc-400 hover:text-white">{showPw ? "Hide":"Show"}</button></div></div>
                  <div><label className="label">Confirm Password</label><input className="input" type={showPw ? "text":"password"} name="confirm" value={form.confirm} onChange={onChange} placeholder="Re-enter password" autoComplete="new-password" /></div>
                  <div><label className="label">Referral Code (Optional)</label><input className="input" name="referralCode" value={form.referralCode} onChange={onChange} placeholder="e.g. RA_RAHUL89" autoComplete="off" /></div>
                  <button disabled={loading} className="btn-primary w-full mt-2">{loading ? "Sending code..." : "Verify Gmail & Create Account"}</button>
                </form>
              )}

              {isLogin && loginTab === "password" && (
                <form onSubmit={loginWithPassword} className="space-y-4">
                  <div><label className="label">Gmail Address</label><input className="input" type="email" name="email" value={form.email} onChange={onChange} placeholder="you@gmail.com" autoComplete="email" /></div>
                  <div><label className="label">Password</label><div className="relative"><input className="input pr-16" type={showPw ? "text":"password"} name="password" value={form.password} onChange={onChange} placeholder="Enter password" autoComplete="current-password" /><button type="button" onClick={()=>setShowPw(v=>!v)} className="absolute right-3 top-1/2 -translate-y-1/2 text-xs text-zinc-400 hover:text-white">{showPw ? "Hide":"Show"}</button></div></div>
                  <div className="flex justify-end"><button type="button" onClick={()=>{ setStep(3); setError(""); setNotice(""); }} className="text-xs text-zinc-300 hover:text-white underline underline-offset-4">Forgot / Set Password?</button></div>
                  <button disabled={loading} className="btn-primary w-full">{loading ? "Signing in..." : "Sign in"}</button>
                </form>
              )}

              {isLogin && loginTab === "otp" && (
                <form onSubmit={sendLoginOtp} className="space-y-4">
                  <div><label className="label">Gmail Address</label><input className="input" type="email" name="email" value={form.email} onChange={onChange} placeholder="you@gmail.com" autoComplete="email" /><p className="mt-1 text-[11px] text-zinc-500">We'll send a 6-digit verification code to your Gmail.</p></div>
                  <button disabled={loading} className="btn-primary w-full">{loading ? "Sending code..." : "Send Verification Code"}</button>
                </form>
              )}
            </>
          )}

          {step === 2 && (
            <form onSubmit={isLogin ? verifyLoginOtp : verifySignupOtp} className="space-y-4">
              <div className="rounded-lg border border-line bg-panel2/60 p-4 text-sm"><div className="text-zinc-400">Code sent to</div><div className="text-zinc-200 mt-1">{form.email.trim().toLowerCase()}</div></div>
              <div><label className="label">6-Digit Gmail Verification Code</label><input className="input tracking-[0.35em] text-center text-lg" value={otp} onChange={(e) => setOtp(e.target.value.replace(/\D/g, "").slice(0, 6))} placeholder="000000" inputMode="numeric" autoFocus /><p className="mt-1 text-[11px] text-zinc-500">Code expires in 5 minutes.</p></div>
              <button disabled={loading} className="btn-primary w-full mt-2">{loading ? "Verifying..." : (isLogin ? "Verify & Sign in" : "Verify & Create Account")}</button>
              <div className="flex items-center justify-between gap-3 text-sm">
                <button type="button" className="text-zinc-300 hover:text-white underline underline-offset-4 disabled:opacity-50" disabled={loading || cooldown > 0} onClick={isLogin ? sendLoginOtp : sendSignupOtp}>{cooldown > 0 ? `Resend in ${cooldown}s` : "Resend code"}</button>
                <button type="button" className="text-zinc-400 hover:text-white" onClick={() => { setStep(1); setOtp(""); setError(""); }}>Back</button>
              </div>
            </form>
          )}

          {step === 3 && (
            <form onSubmit={otp && form.newPassword ? confirmReset : sendResetOtp} className="space-y-4">
              <div><label className="label">Gmail Address</label><input className="input" type="email" name="email" value={form.email} onChange={onChange} placeholder="you@gmail.com" autoComplete="email" /></div>
              {notice && <div className="text-xs text-emerald-300">Code sent. Enter OTP and new password below.</div>}
              <div><label className="label">6-Digit Gmail Code</label><input className="input tracking-[0.35em] text-center text-lg" value={otp} onChange={(e) => setOtp(e.target.value.replace(/\D/g, "").slice(0, 6))} placeholder="000000" inputMode="numeric" /></div>
              <div><label className="label">New Password</label><input className="input" type={showPw ? "text":"password"} name="newPassword" value={form.newPassword} onChange={onChange} placeholder="Min 8 chars, 1 uppercase, 1 number" autoComplete="new-password" /></div>
              <div><label className="label">Confirm New Password</label><input className="input" type={showPw ? "text":"password"} name="confirmNewPassword" value={form.confirmNewPassword} onChange={onChange} placeholder="Re-enter password" autoComplete="new-password" /></div>
              <div className="flex gap-2">
                <button type="button" onClick={sendResetOtp} disabled={loading || cooldown>0} className="btn-secondary flex-1">{cooldown>0 ? `Resend ${cooldown}s` : "Send/Resend Code"}</button>
                <button type="submit" disabled={loading} className="btn-primary flex-1">{loading ? "Please wait..." : "Reset Password"}</button>
              </div>
              <button type="button" className="text-sm text-zinc-400 hover:text-white" onClick={() => { setStep(1); setOtp(""); setError(""); setNotice(""); }}>Back to login</button>
            </form>
          )}

          <div className="mt-6 text-sm text-zinc-400">{isLogin ? (<>New here? <Link to={`/register${location.search || ""}`} className="text-white underline underline-offset-4">Create an account</Link></>) : (<>Already a member? <Link to="/login" className="text-white underline underline-offset-4">Sign in</Link></>)}</div>
          <div className="mt-8 pt-5 border-t border-line flex items-center justify-between gap-3"><p className="text-xs text-zinc-500 leading-relaxed">Built with MERN. Sessions are secured with JWT.</p><Link to="/admin/login" className="text-xs text-zinc-300 hover:text-white underline underline-offset-4 shrink-0">Admin Portal �+'</Link></div>
        </div>
      </div>
    </div>
  );
}
