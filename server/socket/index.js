import { Server } from "socket.io";
import jwt from "jsonwebtoken";

export function initSocket(httpServer) {
  const io = new Server(httpServer, {
    cors: {
      origin: process.env.CLIENT_URL || "http://localhost:5173",
      methods: ["GET", "POST", "PUT", "PATCH", "DELETE"],
      credentials: true,
    },
  });

  // Optional auth: if token provided, join user-specific room.
  io.use((socket, next) => {
    try {
      const token =
        socket.handshake.auth?.token ||
        (socket.handshake.headers?.authorization || "").replace("Bearer ", "");
      if (!token) return next(); // allow anonymous connection (public ticker/bias)
      const decoded = jwt.verify(token, process.env.JWT_SECRET || "dev_secret_change_me");
      socket.user = { id: decoded.id, role: decoded.role, name: decoded.name };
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
      // console.log("Socket connected:", socket.user.id, socket.user.role);
    }

    socket.on("disconnect", () => {
      // cleanup handled by socket.io
    });
  });

  return io;
}