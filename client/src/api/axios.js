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
    if (err?.response?.status === 401) {
      localStorage.removeItem("token");
      localStorage.removeItem("user");
      setAuthToken(null);
    }
    return Promise.reject(err);
  }
);

export default api;
