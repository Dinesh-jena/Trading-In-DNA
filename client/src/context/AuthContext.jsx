import { createContext, useContext, useEffect, useMemo, useState } from "react";
import api, { setAuthToken } from "../api/axios";

const AuthContext = createContext(null);

function readStoredUser() {
  try { return JSON.parse(localStorage.getItem("user") || "null"); } catch { return null; }
}

export function AuthProvider({ children }) {
  const [user, setUser] = useState(readStoredUser);
  const [token, setToken] = useState(() => {
    const t = localStorage.getItem("token");
    setAuthToken(t);
    return t;
  });
  const [loading, setLoading] = useState(true);

  // Keep token + user in sync when another tab logs in/out or switches role.
  useEffect(() => {
    const onStorage = (e) => {
      if (e.key === "token" || e.key === "user" || e.key === null) {
        const nextToken = localStorage.getItem("token");
        const nextUser = readStoredUser();
        setAuthToken(nextToken);
        setToken(nextToken);
        setUser(nextUser);
      }
    };
    window.addEventListener("storage", onStorage);
    return () => window.removeEventListener("storage", onStorage);
  }, []);

  useEffect(() => {
    let mounted = true;
    async function bootstrap() {
      if (!token) { if (mounted) setLoading(false); return; }
      try {
        const { data } = await api.get("/auth/me");
        if (!mounted) return;
        setUser(data.user);
        localStorage.setItem("user", JSON.stringify(data.user));
      } catch {
        if (!mounted) return;
        localStorage.removeItem("token");
        localStorage.removeItem("user");
        setAuthToken(null);
        setToken(null);
        setUser(null);
      } finally {
        if (mounted) setLoading(false);
      }
    }
    bootstrap();
    return () => { mounted = false; };
  }, [token]);

  const persistSession = (data) => {
    localStorage.setItem("token", data.token);
    localStorage.setItem("user", JSON.stringify(data.user));
    setAuthToken(data.token);
    setToken(data.token);
    setUser(data.user);
    return data.user;
  };

  const login = async (email, password) => {
    const { data } = await api.post("/auth/login", { email, password });
    return persistSession(data);
  };

  const register = async (name, email, password, referralCode) => {
    const payload = { name, email, password };
    if (referralCode) payload.referralCode = referralCode;
    const { data } = await api.post("/auth/register", payload);
    return persistSession(data);
  };

  const adminLogin = async (email, password) => {
    const { data } = await api.post("/auth/admin/login", { email, password });
    return persistSession(data);
  };

  const adminRegister = async (name, email, password, adminKey) => {
    const { data } = await api.post("/auth/admin/register", { name, email, password, adminKey });
    return persistSession(data);
  };

  const ownerLogin = async (email, password) => {
    const { data } = await api.post("/auth/owner/login", { email, password });
    return persistSession(data);
  };

  const logout = (reason) => {
    localStorage.removeItem("token");
    localStorage.removeItem("user");
    setAuthToken(null);
    setToken(null);
    setUser(null);
    if (reason) {
      // Stored so the login page can show the message after redirect.
      sessionStorage.setItem("auth_notice", String(reason));
    }
  };

  // Instant kick-out: backend/socket can force logout when account is disabled.
  useEffect(() => {
    const onForceLogout = (e) => {
      const reason = e?.detail?.reason || "You are not authorized";
      logout(reason);
      // Hard redirect ensures protected route state resets cleanly.
      window.location.assign("/login");
    };
    window.addEventListener("auth:force-logout", onForceLogout);
    return () => window.removeEventListener("auth:force-logout", onForceLogout);
  }, []);

  const value = useMemo(
    () => ({ user, token, loading, login, register, adminLogin, adminRegister, ownerLogin, logout, isAdmin: user?.role === "admin", isOwner: user?.role === "owner" }),
    [user, token, loading]
  );
  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error("useAuth must be used within AuthProvider");
  return ctx;
}
