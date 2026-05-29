import { Menu, Bell, Search } from "lucide-react";
import { useLocation } from "react-router-dom";

const PAGE_TITLES: Record<string, string> = {
  "/dashboard":  "Dashboard",
  "/upload":     "Documents",
  "/chat":       "AI Chat",
  "/analytics":  "Analytics",
  "/settings":   "Settings",
};

export default function TopBar({ onMenuClick }: { onMenuClick: () => void }) {
  const { pathname } = useLocation();
  const title = PAGE_TITLES[pathname] ?? "DocAssist";

  return (
    <header className="h-16 border-b border-gray-800/60 flex items-center justify-between px-6 shrink-0 bg-gray-950/80 backdrop-blur-md z-10">
      <div className="flex items-center gap-4">
        <button
          onClick={onMenuClick}
          className="md:hidden btn-ghost p-1.5"
          aria-label="Open sidebar"
        >
          <Menu className="w-5 h-5" />
        </button>
        <h1 className="text-base font-semibold text-gray-100">{title}</h1>
      </div>

      <div className="flex items-center gap-2">
        <button className="btn-ghost p-2 rounded-lg hidden sm:flex" aria-label="Search">
          <Search className="w-4 h-4" />
        </button>
        <button className="btn-ghost p-2 rounded-lg relative" aria-label="Notifications">
          <Bell className="w-4 h-4" />
          <span className="absolute top-1.5 right-1.5 w-1.5 h-1.5 rounded-full bg-brand-500" />
        </button>
      </div>
    </header>
  );
}
