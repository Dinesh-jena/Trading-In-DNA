import { Server } from "socket.io";
import jwt from "jsonwebtoken";
import User from "../models/User.js";

/**
 * Force-disconnect all active sockets for a user and notify clients to logout.
 * Used when Owner disables an admin/account.
 */
export async function forceLogoutUser(io, userId, reason = "You are not authorized") {
  if (!io || !userId) return;
  const room = `user:${String(userId)}`;
  io.to(room).emit("force_logout", { reason });
  // Also disconnect sockets so they cannot linger in rooms.
  const sockets = await io.in(room).fetchSockets();
  for (const s of sockets) {
    try {
      s.emit("force_logout", { reason });
      s.disconnect(true);
    } catch {
      // ignore individual socket disconnect errors
    }
  }
}

export function initSocket(httpServer) {
  const io = new Server(httpServer, {
    cors: {
      origin: process.env.CLIENT_URL || "http://localhost:5173",
      methods: ["GET", "POST", "PUT", "PATCH", "DELETE"],
      credentials: true,
    },
  });

  // Optional auth: if token provided, verify + live-check user, then join rooms.
  io.use(async (socket, next) => {
    try {
      const token =
        socket.handshake.auth?.token ||
        (socket.handshake.headers?.authorization || "").replace("Bearer ", "");
      if (!token) return next(); // allow anonymous connection (public ticker/bias)

      const decoded = jwt.verify(token, process.env.JWT_SECRET || "dev_secret_change_me");
      const user = await User.findById(decoded.id).select("role isActive name assignedAdminId");
      if (!user || !user.isActive) {
        // Do not join user rooms; client will be unauthenticated.
        return next();
      }

      socket.user = {
        id: String(user._id),
        role: user.role,
        name: user.name,
        assignedAdminId: user.assignedAdminId ? String(user.assignedAdminId) : null,
      };
      next();
    } catch (_err) {
      // don't block connection; just no user room
      next();
    }
  });

  io.on("connection", (socket) => {
    if (socket.user?.id) {
      socket.join(`user:${socket.user.id}`);
      socket.join(`role:${socket.user.role}`);

      // Clients receive live signals/bias updates from their assigned admin only.
      if (socket.user.role === "client" && socket.user.assignedAdminId) {
        socket.join(`admin_room_${socket.user.assignedAdminId}`);
      }
      // Admins can join their own room too (useful for debugging / future features).
      if (socket.user.role === "admin") {
        socket.join(`admin_room_${socket.user.id}`);
      }

      // Allow client to refresh room membership after selecting an analyst.
      socket.on("sync_admin_room", async () => {
        try {
          if (socket.user?.role !== "client") return;
          const fresh = await User.findById(socket.user.id).select("assignedAdminId isActive role");
          if (!fresh || !fresh.isActive) return;
          const nextRoom = fresh.assignedAdminId ? `admin_room_${String(fresh.assignedAdminId)}` : null;
          // Leave stale admin rooms (except none) then join current.
          for (const room of socket.rooms) {
            if (room.startsWith("admin_room_") && room !== nextRoom) socket.leave(room);
          }
          if (nextRoom) socket.join(nextRoom);
          socket.user.assignedAdminId = fresh.assignedAdminId ? String(fresh.assignedAdminId) : null;
        } catch {
          // ignore
        }
      });
    }

    socket.on("disconnect", () => {
      // cleanup handled by socket.io
    });
  });

  return io;
}