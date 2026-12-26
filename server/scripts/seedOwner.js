/**
 * Create or promote the platform Owner (super admin) account.
 * Usage: npm run seed:owner
 *
 * Required/optional env:
 *   OWNER_NAME     (default: "Owner")
 *   OWNER_EMAIL    (default: "owner@tradingindna.com")
 *   OWNER_PASSWORD (default: "Owner@123" - CHANGE for production)
 *   MONGO_URI
 *
 * NOTE: Owner has no public signup. This script is the only intended way
 * to provision the owner account.
 */
import dotenv from "dotenv";
import bcrypt from "bcryptjs";
import mongoose from "mongoose";
import User from "../models/User.js";

dotenv.config();

const name = process.env.OWNER_NAME || "Owner";
const email = (process.env.OWNER_EMAIL || "owner@tradingindna.com").toLowerCase().trim();
const password = process.env.OWNER_PASSWORD || "Owner@123";

async function main() {
  if (!process.env.OWNER_EMAIL || !process.env.OWNER_PASSWORD) {
    console.warn("[seed:owner] OWNER_EMAIL / OWNER_PASSWORD not set in env. Using default credentials - CHANGE THESE for production.");
  }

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
        role: "owner",
        isActive: true,
      },
      $setOnInsert: {
        tradingProfile: {},
        assignedAdminId: null,
        acquisitionSource: null,
        referralClicks: 0,
        commissionRates: { referralPercent: 0, organicPercent: 0 },
        analystProfile: { bio: "", tradingStyle: "", sebiRegNo: "" },
      },
    },
    { new: true, upsert: true, runValidators: true }
  );

  console.log("Owner ready:");
  console.log("  Email:", user.email);
  console.log("  Password:", password);
  console.log("  Role:", user.role);
  console.log("  ID:", user._id.toString());
  console.log("IMPORTANT: Change OWNER_PASSWORD in .env for production use.");

  await mongoose.disconnect();
}

main().catch(async (err) => {
  console.error("Owner seed failed:", err.message);
  await mongoose.disconnect().catch(() => {});
  process.exit(1);
});
