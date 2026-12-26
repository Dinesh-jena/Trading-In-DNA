import axios from "axios";

const api = axios.create({
  baseURL: import.meta.env.VITE_API_URL || "/api",
});

// Kept in sync by AuthContext so the attached token always matches the active
// React session (avoids stale client token after switching accounts / tabs).
let activeToken = localStorage.getItem("token");

export function setAuthToken(token) {
  activeToken = token || null;
}

api.interceptors.request.use((config) => {
  const token = activeToken || localStorage.getItem("token");
  if (token) config.headers.Authorization = `Bearer ${token}`;
  return config;
});

api.interceptors.response.use(
  (res) => res,
  (err) => {
    const status = err?.response?.status;
    const message = err?.response?.data?.message;
    if (status === 401) {
      localStorage.removeItem("token");
      localStorage.removeItem("user");
      setAuthToken(null);
    }
    // Disabled/kicked-out accounts get 403 "You are not authorized" from backend.
    if (status === 403 && message === "You are not authorized") {
      localStorage.removeItem("token");
      localStorage.removeItem("user");
      setAuthToken(null);
      window.dispatchEvent(new CustomEvent("auth:force-logout", { detail: { reason: message } }));
    }
    return Promise.reject(err);
  }
);

export default api;
