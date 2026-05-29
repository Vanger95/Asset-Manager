import { useState } from "react";
import {
  User,
  Bell,
  Shield,
  Palette,
  ChevronRight,
  CheckCircle2,
  Loader2,
  Moon,
  Sun,
} from "lucide-react";
import { useAuth } from "../context/AuthContext";
import { cn } from "../lib/utils";

type Theme = "dark" | "light" | "system";

function SettingRow({
  label,
  description,
  children,
}: {
  label: string;
  description?: string;
  children?: React.ReactNode;
}) {
  return (
    <div className="flex items-center justify-between py-4 border-b border-gray-800/60 last:border-0">
      <div className="flex-1 min-w-0 pr-4">
        <p className="text-sm font-medium text-gray-200">{label}</p>
        {description && (
          <p className="text-xs text-gray-500 mt-0.5">{description}</p>
        )}
      </div>
      {children}
    </div>
  );
}

function Toggle({
  checked,
  onChange,
}: {
  checked: boolean;
  onChange: (v: boolean) => void;
}) {
  return (
    <button
      role="switch"
      aria-checked={checked}
      onClick={() => onChange(!checked)}
      className={cn(
        "relative inline-flex h-5 w-9 items-center rounded-full transition-colors duration-200 focus:outline-none focus:ring-2 focus:ring-brand-500 focus:ring-offset-2 focus:ring-offset-gray-950",
        checked ? "bg-brand-600" : "bg-gray-700"
      )}
    >
      <span
        className={cn(
          "inline-block h-3.5 w-3.5 rounded-full bg-white shadow transition-transform duration-200",
          checked ? "translate-x-4" : "translate-x-1"
        )}
      />
    </button>
  );
}

export default function Settings() {
  const { user } = useAuth();

  const [name, setName]       = useState(user?.name ?? "");
  const [email, setEmail]     = useState(user?.email ?? "");
  const [saving, setSaving]   = useState(false);
  const [saved, setSaved]     = useState(false);

  const [theme, setTheme]     = useState<Theme>("dark");
  const [notifs, setNotifs]   = useState(true);
  const [indexNotif, setIndexNotif] = useState(true);
  const [chatHistory, setChatHistory] = useState(true);
  const [topK, setTopK]       = useState(5);

  async function saveProfile() {
    setSaving(true);
    await new Promise((r) => setTimeout(r, 700));
    setSaving(false);
    setSaved(true);
    setTimeout(() => setSaved(false), 2500);
  }

  return (
    <div className="max-w-2xl">
      <div className="page-header">
        <h2 className="page-title">Settings</h2>
        <p className="page-subtitle">Manage your profile and preferences</p>
      </div>

      {/* Profile */}
      <section className="card p-5 mb-5">
        <div className="flex items-center gap-3 mb-5 pb-5 border-b border-gray-800/60">
          <User className="w-4 h-4 text-brand-400" />
          <h3 className="text-sm font-semibold text-gray-200">Profile</h3>
        </div>

        <div className="flex items-center gap-4 mb-6">
          <div className="w-14 h-14 rounded-2xl bg-gradient-to-br from-brand-500 to-brand-700 flex items-center justify-center text-xl font-bold text-white shadow-lg shadow-brand-900/30">
            {name.charAt(0).toUpperCase()}
          </div>
          <div>
            <p className="text-sm font-semibold text-gray-200">{name}</p>
            <p className="text-xs text-gray-500 mt-0.5">{email}</p>
          </div>
        </div>

        <div className="space-y-4">
          <div>
            <label className="label">Full name</label>
            <input
              type="text"
              value={name}
              onChange={(e) => setName(e.target.value)}
              className="input"
              placeholder="Your name"
            />
          </div>
          <div>
            <label className="label">Email address</label>
            <input
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              className="input"
              placeholder="you@example.com"
            />
          </div>
        </div>

        <div className="flex items-center justify-end mt-5">
          <button onClick={saveProfile} disabled={saving || saved} className="btn-primary">
            {saving ? (
              <><Loader2 className="w-4 h-4 animate-spin" /> Saving…</>
            ) : saved ? (
              <><CheckCircle2 className="w-4 h-4" /> Saved</>
            ) : (
              "Save changes"
            )}
          </button>
        </div>
      </section>

      {/* Appearance */}
      <section className="card p-5 mb-5">
        <div className="flex items-center gap-3 mb-5 pb-5 border-b border-gray-800/60">
          <Palette className="w-4 h-4 text-violet-400" />
          <h3 className="text-sm font-semibold text-gray-200">Appearance</h3>
        </div>
        <div>
          <p className="label mb-3">Theme</p>
          <div className="grid grid-cols-3 gap-3">
            {(["dark", "light", "system"] as Theme[]).map((t) => (
              <button
                key={t}
                onClick={() => setTheme(t)}
                className={cn(
                  "flex flex-col items-center gap-2 p-3 rounded-lg border text-xs font-medium capitalize transition-all",
                  theme === t
                    ? "border-brand-500 bg-brand-600/10 text-brand-400"
                    : "border-gray-700 text-gray-500 hover:border-gray-600 hover:text-gray-300"
                )}
              >
                {t === "dark"   ? <Moon className="w-4 h-4" /> :
                 t === "light"  ? <Sun  className="w-4 h-4" /> :
                 <div className="w-4 h-4 rounded-full bg-gradient-to-br from-gray-100 to-gray-800" />}
                {t}
              </button>
            ))}
          </div>
        </div>
      </section>

      {/* Notifications */}
      <section className="card p-5 mb-5">
        <div className="flex items-center gap-3 mb-5 pb-5 border-b border-gray-800/60">
          <Bell className="w-4 h-4 text-amber-400" />
          <h3 className="text-sm font-semibold text-gray-200">Notifications</h3>
        </div>
        <SettingRow
          label="Enable notifications"
          description="Show in-app status alerts"
        >
          <Toggle checked={notifs} onChange={setNotifs} />
        </SettingRow>
        <SettingRow
          label="Index completion alerts"
          description="Notify when a document finishes indexing"
        >
          <Toggle checked={indexNotif} onChange={setIndexNotif} />
        </SettingRow>
      </section>

      {/* AI preferences */}
      <section className="card p-5 mb-5">
        <div className="flex items-center gap-3 mb-5 pb-5 border-b border-gray-800/60">
          <Shield className="w-4 h-4 text-emerald-400" />
          <h3 className="text-sm font-semibold text-gray-200">AI Preferences</h3>
        </div>
        <SettingRow
          label="Save chat history"
          description="Store query history locally for Analytics"
        >
          <Toggle checked={chatHistory} onChange={setChatHistory} />
        </SettingRow>
        <SettingRow
          label={`Sources per answer (${topK})`}
          description="Number of document chunks retrieved per query"
        >
          <div className="flex items-center gap-3">
            <input
              type="range"
              min={1}
              max={15}
              value={topK}
              onChange={(e) => setTopK(Number(e.target.value))}
              className="w-24 accent-brand-500"
            />
            <span className="text-sm text-gray-400 w-4 text-center tabular-nums">{topK}</span>
          </div>
        </SettingRow>
      </section>

      {/* Danger zone */}
      <section className="card p-5 border-red-600/20">
        <div className="flex items-center gap-3 mb-5 pb-5 border-b border-gray-800/60">
          <Shield className="w-4 h-4 text-red-400" />
          <h3 className="text-sm font-semibold text-red-400">Danger Zone</h3>
        </div>
        <SettingRow
          label="Clear chat history"
          description="Permanently delete all stored query history"
        >
          <button
            onClick={() => {
              localStorage.removeItem("chat_history");
            }}
            className="btn-danger text-xs py-1.5 px-3"
          >
            Clear
          </button>
        </SettingRow>
      </section>
    </div>
  );
}
