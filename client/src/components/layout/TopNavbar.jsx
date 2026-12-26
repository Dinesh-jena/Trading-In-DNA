import { Link, NavLink, useNavigate } from "react-router-dom";
import { useAuth } from "../../context/AuthContext";
import { useEffect, useState } from "react";
import api from "../../api/axios";
import { useSocket } from "../../context/SocketContext";

export default function TopNavbar() {
  const { user, logout } = useAuth();
  const { socket, connected } = useSocket();
  const navigate = useNavigate();
  const [unread, setUnread] = useState(0);

  const fetchUnread = async () => {
    try {
      const { data } = await api.get("/notifications", { params: { limit: 1 } });
      setUnread(data.unreadCount || 0);
    } catch {}
  };

  useEffect(() => { fetchUnread(); }, []);

  useEffect(() => {
    if (!socket) return;
    const bump = () => setUnread((u) => u + 1);
    socket.on("client_feedback_alert", bump);
    socket.on("new_admin_trade", bump);
    socket.on("trade_closed", bump);
    socket.on("market_bias_updated", bump);
    return () => {
      socket.off("client_feedback_alert", bump);
      socket.off("new_admin_trade", bump);
      socket.off("trade_closed", bump);
      socket.off("market_bias_updated", bump);
    };
  }, [socket]);

  const onLogout = () => { logout(); navigate("/login"); };
  const navLink = ({ isActive }) => `px-3 py-2 rounded-lg text-sm transition ${isActive ? "bg-white/10 text-white" : "text-zinc-400 hover:text-white hover:bg-white/5"}`;
  const notifPath = user?.role === "owner" ? "/owner" : user?.role === "admin" ? "/admin" : "/client/notifications";
  const homePath = user?.role === "owner" ? "/owner" : user?.role === "admin" ? "/admin" : "/client";

  return (
    <div className="border-b border-line bg-[#0d1118]/95 backdrop-blur sticky top-0 z-30">
      <div className="px-4 sm:px-6 h-14 flex items-center justify-between gap-4">
        <div className="flex items-center gap-4 min-w-0">
          <Link to={homePath} className="flex items-center gap-2 shrink-0">
            <div className="w-7 h-7 rounded-full border border-white/30 flex items-center justify-center">
              <div className="w-2.5 h-2.5 rounded-full bg-white" />
            </div>
            <span className="font-display text-lg hidden sm:block">Trading <span className="italic text-zinc-300">in</span> DNA</span>
          </Link>
          <nav className="hidden lg:flex items-center gap-1">
            {user?.role === "owner" ? (
              <>
                <NavLink to="/owner" end className={navLink}>Owner Dashboard</NavLink>
              </>
            ) : user?.role === "admin" ? (
              <>
                <NavLink to="/admin" end className={navLink}>Dashboard</NavLink>
                <NavLink to="/admin/clients" className={navLink}>Clients</NavLink>
                <NavLink to="/admin/signals" className={navLink}>Signal Control</NavLink>
                <NavLink to="/admin/journal-settings" className={navLink}>Journal Settings</NavLink>
              </>
            ) : (
              <>
                <NavLink to="/client" end className={navLink}>Dashboard</NavLink>
                <NavLink to="/client/journal" className={navLink}>Journal</NavLink>
                <NavLink to="/client/live-signals" className={navLink}>Live Signals</NavLink>
                <NavLink to="/client/notifications" className={navLink}>Notifications</NavLink>
              </>
            )}
          </nav>
        </div>

        <div className="flex items-center gap-2 sm:gap-3">
          <div className="hidden sm:flex items-center gap-2 text-[11px] text-zinc-500 mr-1">
            <span className={`w-1.5 h-1.5 rounded-full ${connected ? "bg-emerald-400" : "bg-zinc-600"}`} />
            {connected ? "Live" : "Offline"}
          </div>
          <button onClick={() => { fetchUnread(); navigate(notifPath); }} className="relative btn-secondary px-3 py-2" aria-label="Notifications">
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6"><path d="M12 3a5 5 0 0 0-5 5v2.5l-1.5 2.5h13L17 10.5V8a5 5 0 0 0-5-5Z"/><path d="M9 17a3 3 0 0 0 6 0"/></svg>
            {unread > 0 && <span className="absolute -top-1 -right-1 min-w-[18px] h-[18px] px-1 rounded-full bg-rose-500 text-white text-[10px] leading-[18px] text-center">{unread > 99 ? "99+" : unread}</span>}
          </button>
          <div className="hidden md:block text-right">
            <div className="text-sm text-white leading-tight">{user?.name}</div>
            <div className="text-[11px] text-zinc-500 uppercase tracking-wider">{user?.role}</div>
          </div>
          <button onClick={onLogout} className="btn-secondary px-3 py-2 text-xs">Logout</button>
        </div>
      </div>

      <div className="lg:hidden border-t border-line px-3 py-2 flex gap-1 overflow-x-auto">
        {user?.role === "owner" ? (
          <>
            <NavLink to="/owner" end className={navLink}>Owner Dashboard</NavLink>
          </>
        ) : user?.role === "admin" ? (
          <>
            <NavLink to="/admin" end className={navLink}>Dashboard</NavLink>
            <NavLink to="/admin/clients" className={navLink}>Clients</NavLink>
            <NavLink to="/admin/signals" className={navLink}>Signals</NavLink>
            <NavLink to="/admin/journal-settings" className={navLink}>Settings</NavLink>
          </>
        ) : (
          <>
            <NavLink to="/client" end className={navLink}>Dashboard</NavLink>
            <NavLink to="/client/journal" className={navLink}>Journal</NavLink>
            <NavLink to="/client/live-signals" className={navLink}>Live Signals</NavLink>
            <NavLink to="/client/notifications" className={navLink}>Alerts</NavLink>
          </>
        )}
      </div>
    </div>
  );
}