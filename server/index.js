import http from "http";
import dotenv from "dotenv";
import app from "./app.js";
import connectDB from "./config/db.js";
import { initSocket } from "./socket/index.js";
import { startTickerBroadcast } from "./services/marketTicker.service.js";

dotenv.config();

const PORT = process.env.PORT || 5000;

async function start() {
  try {
    await connectDB();

    const server = http.createServer(app);
    const io = initSocket(server);
    app.set("io", io);

    // Start live/mock ticker broadcast (Socket.IO)
    startTickerBroadcast(io, Number(process.env.TICKER_INTERVAL_MS) || 10000);

    server.listen(PORT, () => {
      console.log(`Server running on http://localhost:${PORT}`);
    });
  } catch (err) {
    console.error("Failed to start server:", err);
    process.exit(1);
  }
}

start();