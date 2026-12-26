/**
 * Create or promote the default admin account.
 * Usage: npm run seed:admin
 * Optional env: ADMIN_NAME, ADMIN_EMAIL, ADMIN_PASSWORD
 */
import dotenv from "dotenv";
import bcrypt from "bcryptjs";
import mongoose from "mongoose";
import User from "../models/User.js";

dotenv.config();

const name = process.env.ADMIN_NAME || "Admin";
const email = (process.env.ADMIN_EMAIL || "admin@tradingindna.com").toLowerCase().trim();
const password = process.env.ADMIN_PASSWORD || "Admin@123";

async function main() {
  const uri = process.env.MONGO_URI || "mongodb://127.0.0.1:27017/trading_in_dna";
  await mongoose.connect(uri);

  const hashed = await bcrypt.hash(password, 10);
  const user = await User.findOneAndUpdate(
    { email },
    {
      $set: {
        name,
        email,
        password: hashed,
        role: "admin",
        isActive: true,
      },
      $setOnInsert: { tradingProfile: {} },
    },
    { new: true, upsert: true, runValidators: true }
  );

  console.log("Admin ready:");
  console.log("  Email:", user.email);
  console.log("  Password:", password);
  console.log("  Role:", user.role);
  console.log("Change ADMIN_PASSWORD in .env for production use.");

  await mongoose.disconnect();
}

main().catch(async (err) => {
  console.error("Admin seed failed:", err.message);
  await mongoose.disconnect().catch(() => {});
  process.exit(1);
});
