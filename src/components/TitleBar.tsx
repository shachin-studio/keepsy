import { useEffect, useState } from "react";
import { getCurrentWindow } from "@tauri-apps/api/window";
import { Minus, Square, X, Copy } from "lucide-react";
import { LogoMark } from "./Logo";

export function TitleBar() {
  const win = getCurrentWindow();
  const [maximized, setMaximized] = useState(false);

  useEffect(() => {
    let off: (() => void) | undefined;
    win.isMaximized().then(setMaximized).catch(() => {});
    win
      .onResized(() => win.isMaximized().then(setMaximized).catch(() => {}))
      .then((u) => (off = u))
      .catch(() => {});
    return () => off?.();
  }, []);

  const btn =
    "h-full w-12 grid place-items-center text-fg-2 hover:bg-line-strong/60 hover:text-fg transition-colors";

  return (
    <div data-tauri-drag-region className="h-10 shrink-0 flex items-center justify-between pl-4 select-none">
      <div data-tauri-drag-region className="flex items-center gap-2.5 pointer-events-none">
        <LogoMark size={18} />
        <span className="text-[13px] font-semibold tracking-tight text-fg">Keepsy</span>
      </div>
      <div className="flex h-full">
        <button className={btn} aria-label="Minimize" onClick={() => win.minimize()}>
          <Minus size={15} strokeWidth={1.6} />
        </button>
        <button className={btn} aria-label={maximized ? "Restore" : "Maximize"} onClick={() => win.toggleMaximize()}>
          {maximized ? <Copy size={12} strokeWidth={1.6} className="-scale-x-100" /> : <Square size={12} strokeWidth={1.6} />}
        </button>
        <button
          className="h-full w-12 grid place-items-center text-fg-2 hover:bg-[#e81123] hover:text-white transition-colors"
          aria-label="Close"
          onClick={() => win.close()}
        >
          <X size={16} strokeWidth={1.6} />
        </button>
      </div>
    </div>
  );
}
