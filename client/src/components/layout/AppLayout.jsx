import { Outlet } from "react-router-dom";
import MarketTicker from "./MarketTicker";
import TopNavbar from "./TopNavbar";

export default function AppLayout() {
  return (
    <div className="min-h-screen bg-bg text-text">
      <MarketTicker />
      <TopNavbar />
      <main className="px-4 sm:px-6 py-5 sm:py-6 max-w-[1600px] mx-auto">
        <Outlet />
      </main>
    </div>
  );
}
