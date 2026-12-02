import { useState, type ReactNode } from "react";
import { Folder, LoaderCircle, Monitor, Moon, RefreshCw, Sun, Heart, ExternalLink, Puzzle } from "lucide-react";
import type { Settings, Theme, Quality } from "../types";
import { Button, Segmented, Switch } from "../components/ui";
import { LogoMark } from "../components/Logo";

interface Props {
  settings: Settings;
  setSettings: (u: (s: Settings) => Settings) => void;
  onPickFolder: () => Promise<string | null>;
  engineVersion: string;
  onUpdateEngine: () => Promise<string>;
  onCheckAppUpdate: () => Promise<string>;
  openLink: (url: string) => void;
}

function Row({ title, desc, children }: { title: string; desc?: string; children: ReactNode }) {
  return (
    <div className="flex items-center gap-6 px-5 py-4">
      <div className="min-w-0 flex-1">
        <div className="text-[14px] font-medium text-fg">{title}</div>
        {desc && <div className="text-[12.5px] text-fg-3 mt-0.5">{desc}</div>}
      </div>
      <div className="shrink-0">{children}</div>
    </div>
  );
}

function Card({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="mt-7">
      <h2 className="mb-2.5 px-1 text-[12px] font-semibold uppercase tracking-wider text-fg-3">{title}</h2>
      <div className="rounded-2xl border border-line bg-panel divide-y divide-line">{children}</div>
    </section>
  );
}

const QUALITIES: { v: Quality; l: string }[] = [
  { v: "best", l: "Best available" },
  { v: 2160, l: "4K (2160p)" },
  { v: 1440, l: "2K (1440p)" },
  { v: 1080, l: "Full HD (1080p)" },
  { v: 720, l: "HD (720p)" },
  { v: 480, l: "480p" },
  { v: 360, l: "360p" },
];

export function SettingsView({ settings, setSettings, onPickFolder, engineVersion, onUpdateEngine, onCheckAppUpdate, openLink }: Props) {
  const set = <K extends keyof Settings>(k: K, v: Settings[K]) => setSettings((s) => ({ ...s, [k]: v }));
  const [engineBusy, setEngineBusy] = useState(false);
  const [engineMsg, setEngineMsg] = useState<string | null>(null);
  const [appBusy, setAppBusy] = useState(false);
  const [appMsg, setAppMsg] = useState<string | null>(null);

  return (
    <div className="h-full overflow-y-auto">
      <div className="mx-auto max-w-[760px] px-8 pt-8 pb-14">
        <h1 className="font-display text-[26px] font-semibold tracking-tight">Settings</h1>

        <Card title="Downloads">
          <Row title="Save to" desc={settings.outDir || "Not set"}>
            <Button
              size="sm"
              onClick={async () => {
                const d = await onPickFolder();
                if (d) set("outDir", d);
              }}
            >
              <Folder size={14} />
              Change
            </Button>
          </Row>
          <Row title="Default type" desc="What the download card starts with">
            <Segmented
              value={settings.mode}
              onChange={(v) => set("mode", v)}
              options={[
                { value: "video", label: "Video" },
                { value: "audio", label: "Audio" },
              ]}
            />
          </Row>
          <Row title="Default video quality" desc="Keepsy picks the closest one a video has">
            <select
              value={String(settings.quality)}
              onChange={(e) => set("quality", e.target.value === "best" ? "best" : Number(e.target.value))}
              className="h-9 rounded-lg border border-line bg-raised px-3 text-[13px] text-fg outline-none focus:border-brand"
            >
              {QUALITIES.map((q) => (
                <option key={String(q.v)} value={String(q.v)}>
                  {q.l}
                </option>
              ))}
            </select>
          </Row>
          <Row title="Default audio format">
            <Segmented
              value={settings.audioFormat}
              onChange={(v) => set("audioFormat", v)}
              options={[
                { value: "mp3", label: "MP3" },
                { value: "m4a", label: "M4A" },
              ]}
            />
          </Row>
          <Row title="Downloads at the same time" desc="More can be faster, but uses more bandwidth">
            <div className="flex items-center gap-1">
              {[1, 2, 3, 4, 5].map((n) => (
                <button
                  key={n}
                  onClick={() => set("maxConcurrent", n)}
                  className={`h-8 w-8 rounded-lg text-[13px] font-medium transition-all ${
                    settings.maxConcurrent === n ? "brand-gradient text-white" : "bg-raised text-fg-2 hover:text-fg"
                  }`}
                >
                  {n}
                </button>
              ))}
            </div>
          </Row>
        </Card>

        <Card title="Behavior">
          <Row title="Notice copied links" desc="When you copy a video link, Keepsy offers to use it">
            <Switch label="Notice copied links" checked={settings.watchClipboard} onChange={(v) => set("watchClipboard", v)} />
          </Row>
          <Row title="Notify when a download finishes">
            <Switch label="Notifications" checked={settings.notify} onChange={(v) => set("notify", v)} />
          </Row>
        </Card>

        <Card title="Browser extension">
          <Row
            title="Keepsy for Chrome and Edge"
            desc="Adds a Download button to videos playing in your browser and sends them here. Works on most sites, except YouTube."
          >
            <Button size="sm" onClick={() => openLink("https://shachin-studio.github.io/keepsy/#extension")}>
              <Puzzle size={14} />
              Get the extension
            </Button>
          </Row>
        </Card>

        <Card title="Appearance">
          <Row title="Theme">
            <Segmented<Theme>
              value={settings.theme}
              onChange={(v) => set("theme", v)}
              options={[
                { value: "system", label: "System", icon: <Monitor size={14} /> },
                { value: "dark", label: "Dark", icon: <Moon size={14} /> },
                { value: "light", label: "Light", icon: <Sun size={14} /> },
              ]}
            />
          </Row>
        </Card>

        <Card title="Updates">
          <Row
            title="Download engine"
            desc={engineMsg ?? `yt-dlp ${engineVersion || "…"} · sites change often, so keep this fresh`}
          >
            <Button
              size="sm"
              disabled={engineBusy}
              onClick={async () => {
                setEngineBusy(true);
                setEngineMsg("Checking for a newer engine…");
                try {
                  const v = await onUpdateEngine();
                  setEngineMsg(`Engine is up to date · yt-dlp ${v}`);
                } catch (e) {
                  setEngineMsg(String(e));
                } finally {
                  setEngineBusy(false);
                }
              }}
            >
              {engineBusy ? <LoaderCircle size={14} className="animate-spin" /> : <RefreshCw size={14} />}
              Update engine
            </Button>
          </Row>
          <Row title="Update the engine every week" desc="Keeps downloads working when sites change">
            <Switch label="Auto update engine" checked={settings.autoUpdateEngine} onChange={(v) => set("autoUpdateEngine", v)} />
          </Row>
          <Row title="Keepsy app" desc={appMsg ?? `Version ${__APP_VERSION__}`}>
            <Button
              size="sm"
              disabled={appBusy}
              onClick={async () => {
                setAppBusy(true);
                try {
                  setAppMsg(await onCheckAppUpdate());
                } catch (e) {
                  setAppMsg(String(e));
                } finally {
                  setAppBusy(false);
                }
              }}
            >
              {appBusy ? <LoaderCircle size={14} className="animate-spin" /> : <RefreshCw size={14} />}
              Check for updates
            </Button>
          </Row>
        </Card>

        <section className="mt-10 rounded-2xl border border-line bg-panel p-5 flex items-center gap-4">
          <LogoMark size={44} />
          <div className="min-w-0 flex-1">
            <div className="text-[15px] font-semibold">Keepsy {__APP_VERSION__}</div>
            <div className="text-[12.5px] text-fg-3 mt-0.5 flex items-center gap-1">
              Made with <Heart size={12} className="text-brand-2" /> by Shachin Studio
            </div>
          </div>
          <Button size="sm" variant="ghost" onClick={() => openLink("https://shachin-studio.github.io/keepsy/")}>
            Website <ExternalLink size={13} />
          </Button>
          <Button size="sm" variant="ghost" onClick={() => openLink("https://github.com/shachin-studio/keepsy")}>
            Source code <ExternalLink size={13} />
          </Button>
        </section>
        <p className="mt-4 px-1 text-[12px] leading-relaxed text-fg-3">
          Download only videos you have the right to keep, and respect creators and each site's terms. Keepsy can't download DRM-protected content such as Netflix or Prime Video. Powered by yt-dlp, FFmpeg and QuickJS.
        </p>
      </div>
    </div>
  );
}
