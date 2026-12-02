import { useCallback, useEffect, useRef, useState } from "react";
import { getCurrentWindow } from "@tauri-apps/api/window";
import { downloadDir } from "@tauri-apps/api/path";
import { open as openDialog } from "@tauri-apps/plugin-dialog";
import { openPath, openUrl, revealItemInDir } from "@tauri-apps/plugin-opener";
import { readText } from "@tauri-apps/plugin-clipboard-manager";
import { isPermissionGranted, requestPermission, sendNotification } from "@tauri-apps/plugin-notification";
import { check, type Update } from "@tauri-apps/plugin-updater";
import { relaunch } from "@tauri-apps/plugin-process";

import { api, errorText, type ExternalRequest, type MediaInfo, type ProgressEvent } from "./lib/api";
import { looksLikeUrl, uid } from "./lib/format";
import { usePersistent, usePersistentList } from "./lib/storage";
import { defaultSettings, isActive, type Job, type Settings, type SourceContext, type View } from "./types";
import { TitleBar } from "./components/TitleBar";
import { Sidebar } from "./components/Sidebar";
import { HomeView } from "./views/HomeView";
import { LibraryView } from "./views/LibraryView";
import { SettingsView } from "./views/SettingsView";
import type { DownloadChoice } from "./components/PreviewCard";

const WEEK = 7 * 24 * 3600 * 1000;

export default function App() {
  const [view, setView] = useState<View>("home");
  const [settings, setSettings] = usePersistent<Settings>("keepsy.settings", defaultSettings);
  const [history, setHistory] = usePersistentList<Job>("keepsy.history", 1000);
  const [jobs, setJobs] = useState<Job[]>([]);
  const [clipboardUrl, setClipboardUrl] = useState<string | null>(null);
  const [engineVersion, setEngineVersion] = useState("");
  const [update, setUpdate] = useState<Update | null>(null);
  const [installing, setInstalling] = useState(false);
  const [external, setExternal] = useState<{ req: ExternalRequest; n: number } | null>(null);
  const lastClip = useRef<string>("");
  const jobsRef = useRef(jobs);
  jobsRef.current = jobs;
  const settingsRef = useRef(settings);
  settingsRef.current = settings;

  // ---------- theme
  useEffect(() => {
    const mq = window.matchMedia("(prefers-color-scheme: dark)");
    const apply = () => {
      const t = settings.theme === "system" ? (mq.matches ? "dark" : "light") : settings.theme;
      document.documentElement.dataset.theme = t;
    };
    apply();
    mq.addEventListener("change", apply);
    return () => mq.removeEventListener("change", apply);
  }, [settings.theme]);

  // ---------- startup
  useEffect(() => {
    getCurrentWindow().show().catch(() => {});
    if (!settings.outDir) {
      downloadDir()
        .then((d) => setSettings((s) => (s.outDir ? s : { ...s, outDir: d.replace(/[\\/]$/, "") + "\\Keepsy" })))
        .catch(() => {});
    }
    api.engineVersion().then(setEngineVersion).catch(() => {});

    // Weekly engine refresh, quietly in the background.
    if (settings.autoUpdateEngine && Date.now() - settings.lastEngineCheck > WEEK) {
      api
        .updateEngine()
        .then((v) => {
          setEngineVersion(v);
          setSettings((s) => ({ ...s, lastEngineCheck: Date.now() }));
        })
        .catch(() => {});
    }

    // App update check (silent).
    if (!import.meta.env.DEV) {
      check()
        .then((u) => u && setUpdate(u))
        .catch(() => {});
    }
  }, []);

  // ---------- videos sent by the browser extension
  useEffect(() => {
    const take = (req: ExternalRequest) => {
      setView("home");
      setExternal({ req, n: Date.now() });
    };
    api
      .takePendingExternal()
      .then((r) => r && take(r))
      .catch(() => {});
    const off = api.onExternal(take);
    return () => {
      off.then((u) => u());
    };
  }, []);

  // ---------- clipboard watch
  useEffect(() => {
    if (!settings.watchClipboard) {
      setClipboardUrl(null);
      return;
    }
    const peek = async () => {
      try {
        const t = (await readText())?.trim() ?? "";
        if (t && t !== lastClip.current && looksLikeUrl(t) && t.length < 2000) {
          lastClip.current = t;
          setClipboardUrl(t);
        }
      } catch {
        /* clipboard empty or not text */
      }
    };
    peek();
    window.addEventListener("focus", peek);
    return () => window.removeEventListener("focus", peek);
  }, [settings.watchClipboard]);

  // ---------- progress events
  const notify = useCallback(async (title: string, body: string) => {
    if (!settingsRef.current.notify || document.hasFocus()) return;
    try {
      let ok = await isPermissionGranted();
      if (!ok) ok = (await requestPermission()) === "granted";
      if (ok) sendNotification({ title, body });
    } catch {
      /* ignore */
    }
  }, []);

  useEffect(() => {
    const off = api.onProgress((e: ProgressEvent) => {
      setJobs((list) =>
        list.map((j) => {
          if (j.id !== e.id) return j;
          const next: Job = {
            ...j,
            status: e.status,
            stage: e.stage ?? j.stage,
            percent: e.percent ?? (e.status === "downloading" ? j.percent : e.status === "done" ? 100 : j.percent),
            downloaded: e.downloaded ?? j.downloaded,
            total: e.total ?? j.total,
            speed: e.speed,
            eta: e.eta,
            item: e.item ?? j.item,
            items: e.items ?? j.items,
            file: e.file ?? j.file,
            message: e.message,
          };
          if (e.status === "done") {
            next.finishedAt = Date.now();
            setHistory((h) => [next, ...h.filter((x) => x.id !== next.id)]);
            notify("Download finished", next.title);
          } else if (e.status === "error") {
            notify("Download failed", next.title);
          }
          return next;
        }),
      );
    });
    return () => {
      off.then((u) => u());
    };
  }, [notify, setHistory]);

  // ---------- queue scheduler
  useEffect(() => {
    const active = jobs.filter(isActive).length;
    const free = settings.maxConcurrent - active;
    if (free <= 0) return;
    const next = jobs.filter((j) => j.status === "queued").slice(0, free);
    if (next.length === 0) return;
    setJobs((list) => list.map((j) => (next.some((n) => n.id === j.id) ? { ...j, status: "starting", message: undefined } : j)));
    for (const j of next) {
      api
        .startDownload({
          id: j.id,
          url: j.url,
          mode: j.mode,
          height: j.height,
          audioFormat: j.mode === "audio" ? j.audioFormat : null,
          outDir: j.outDir,
          playlist: j.playlist,
          headers: j.headers ?? null,
          title: j.titleOverride ?? null,
        })
        .catch((err) =>
          setJobs((list) => list.map((x) => (x.id === j.id ? { ...x, status: "error", message: errorText(err) } : x))),
        );
    }
  }, [jobs, settings.maxConcurrent]);

  // ---------- actions
  const pickFolder = useCallback(async () => {
    const d = await openDialog({ directory: true, multiple: false, defaultPath: settingsRef.current.outDir || undefined });
    return typeof d === "string" ? d : null;
  }, []);

  const addDownload = (ctx: SourceContext, info: MediaInfo, c: DownloadChoice) => {
    const job: Job = {
      id: uid(),
      // Direct video links need their headers, so keep exactly the URL that was checked.
      url: ctx.headers ? ctx.url : info.webpageUrl || ctx.url,
      headers: ctx.headers ?? null,
      titleOverride: ctx.titleOverride ?? null,
      fromBrowser: ctx.fromBrowser,
      title: info.title || "Untitled",
      thumbnail: info.thumbnail,
      uploader: info.uploader,
      site: info.site,
      duration: info.kind === "video" ? info.duration : null,
      mode: c.mode,
      height: c.height,
      audioFormat: c.mode === "audio" ? c.audioFormat : null,
      playlist: c.playlist,
      count: info.kind === "playlist" ? info.count : undefined,
      outDir: c.outDir || settings.outDir,
      status: "queued",
      createdAt: Date.now(),
    };
    setJobs((l) => [job, ...l]);
  };

  const cancel = (id: string) => {
    const j = jobsRef.current.find((x) => x.id === id);
    if (j?.status === "queued") {
      setJobs((l) => l.map((x) => (x.id === id ? { ...x, status: "cancelled" } : x)));
    } else {
      api.cancelDownload(id).catch(() => {});
    }
  };
  const retry = (id: string) =>
    setJobs((l) => l.map((x) => (x.id === id ? { ...x, status: "queued", percent: 0, message: undefined, item: undefined, items: undefined } : x)));
  const removeJob = (id: string) => setJobs((l) => l.filter((x) => x.id !== id));
  const clearFinished = () => setJobs((l) => l.filter((x) => isActive(x) || x.status === "queued"));

  const openFile = async (j: Job) => {
    if (j.file && (await api.pathExists(j.file))) {
      openPath(j.file).catch(() => {});
    } else {
      openPath(j.outDir).catch(() => {});
    }
  };
  const reveal = async (j: Job) => {
    if (j.file && (await api.pathExists(j.file))) {
      revealItemInDir(j.file).catch(() => {});
    } else {
      openPath(j.outDir).catch(() => {});
    }
  };

  const installUpdate = async () => {
    if (!update) return;
    setInstalling(true);
    try {
      await update.downloadAndInstall();
      await relaunch();
    } catch {
      setInstalling(false);
    }
  };

  const checkAppUpdate = async () => {
    const u = await check();
    if (u) {
      setUpdate(u);
      return `Version ${u.version} is ready to install`;
    }
    return `You're on the latest version (${__APP_VERSION__})`;
  };

  const activeCount = jobs.filter((j) => isActive(j) || j.status === "queued").length;

  return (
    <div className="h-full flex flex-col bg-bg text-fg">
      <TitleBar />
      <div className="flex-1 min-h-0 flex">
        <Sidebar
          view={view}
          onView={setView}
          activeCount={activeCount}
          update={update ? { version: update.version, onInstall: installUpdate, installing } : null}
        />
        <main className="flex-1 min-w-0 rounded-tl-3xl border-l border-t border-line bg-panel/40 overflow-hidden">
          {view === "home" && (
            <HomeView
              settings={settings}
              jobs={jobs}
              clipboardUrl={clipboardUrl}
              onDismissClipboard={() => setClipboardUrl(null)}
              fetchInfo={api.fetchInfo}
              onPickFolder={pickFolder}
              onDownload={addDownload}
              external={external}
              onCancel={cancel}
              onRetry={retry}
              onRemove={removeJob}
              onClearFinished={clearFinished}
              onOpen={openFile}
              onReveal={reveal}
              readClipboard={async () => (await readText()) ?? ""}
            />
          )}
          {view === "library" && (
            <LibraryView
              history={history}
              onOpen={openFile}
              onReveal={reveal}
              onRemove={(id) => setHistory((h) => h.filter((x) => x.id !== id))}
              onClear={() => setHistory([])}
              onGoHome={() => setView("home")}
            />
          )}
          {view === "settings" && (
            <SettingsView
              settings={settings}
              setSettings={setSettings}
              onPickFolder={pickFolder}
              engineVersion={engineVersion}
              onUpdateEngine={async () => {
                const v = await api.updateEngine();
                setEngineVersion(v);
                setSettings((s) => ({ ...s, lastEngineCheck: Date.now() }));
                return v;
              }}
              onCheckAppUpdate={checkAppUpdate}
              openLink={(u) => openUrl(u).catch(() => {})}
            />
          )}
        </main>
      </div>
    </div>
  );
}
