import { Download, Library, Settings, Sparkles } from "lucide-react";
import type { View } from "../types";

interface Props {
  view: View;
  onView: (v: View) => void;
  activeCount: number;
  update?: { version: string; onInstall: () => void; installing: boolean } | null;
}

const items: { id: View; label: string; icon: typeof Download }[] = [
  { id: "home", label: "Download", icon: Download },
  { id: "library", label: "Library", icon: Library },
  { id: "settings", label: "Settings", icon: Settings },
];

export function Sidebar({ view, onView, activeCount, update }: Props) {
  return (
    <aside className="w-[212px] shrink-0 flex flex-col px-3 pb-4 pt-2">
      <nav className="flex flex-col gap-1">
        {items.map(({ id, label, icon: Icon }) => {
          const on = view === id;
          return (
            <button
              key={id}
              onClick={() => onView(id)}
              className={`group relative flex items-center gap-3 h-10 px-3 rounded-xl text-[14px] transition-all ${
                on ? "bg-raised text-fg font-medium" : "text-fg-2 hover:text-fg hover:bg-raised/60"
              }`}
            >
              {on && <span className="absolute left-0 top-2.5 bottom-2.5 w-[3px] rounded-full brand-gradient" />}
              <Icon size={18} strokeWidth={on ? 2 : 1.7} className={on ? "text-brand" : ""} />
              <span>{label}</span>
              {id === "home" && activeCount > 0 && (
                <span className="ml-auto min-w-5 h-5 px-1.5 rounded-full brand-gradient text-white text-[11px] font-semibold grid place-items-center">
                  {activeCount}
                </span>
              )}
            </button>
          );
        })}
      </nav>

      <div className="mt-auto flex flex-col gap-3">
        {update && (
          <button
            onClick={update.onInstall}
            disabled={update.installing}
            className="fade-up text-left rounded-2xl p-3.5 bg-brand-soft border border-brand/30 hover:border-brand/60 transition-colors"
          >
            <div className="flex items-center gap-2 text-[13px] font-semibold text-fg">
              <Sparkles size={15} className="text-brand" />
              {update.installing ? "Updating…" : "Update available"}
            </div>
            <div className="text-[12px] text-fg-2 mt-1">
              {update.installing ? "Keepsy will restart" : `Install version ${update.version}`}
            </div>
          </button>
        )}
        <div className="px-3 text-[11px] leading-relaxed text-fg-3">
          <div>
            by <span className="text-fg-2 font-medium">Shachin Studio</span>
          </div>
          <div>v{__APP_VERSION__}</div>
        </div>
      </div>
    </aside>
  );
}
