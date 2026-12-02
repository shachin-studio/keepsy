import { useEffect, useRef, useState } from "react";
import { ArrowRight, ClipboardPaste, Link2, CircleAlert, LoaderCircle } from "lucide-react";
import type { ExternalRequest, MediaInfo } from "../lib/api";
import { looksLikeUrl } from "../lib/format";
import type { Job, Settings, SourceContext } from "../types";
import { isActive } from "../types";
import { PreviewCard, PreviewSkeleton, type DownloadChoice } from "../components/PreviewCard";
import { JobCard } from "../components/JobCard";
import { Button } from "../components/ui";

interface Props {
  settings: Settings;
  jobs: Job[];
  clipboardUrl: string | null;
  onDismissClipboard: () => void;
  fetchInfo: (url: string, headers?: Record<string, string> | null) => Promise<MediaInfo>;
  onPickFolder: () => Promise<string | null>;
  onDownload: (ctx: SourceContext, info: MediaInfo, c: DownloadChoice) => void;
  /** A video sent by the browser extension; `n` changes for every new request. */
  external?: { req: ExternalRequest; n: number } | null;
  onCancel: (id: string) => void;
  onRetry: (id: string) => void;
  onRemove: (id: string) => void;
  onClearFinished: () => void;
  onOpen: (j: Job) => void;
  onReveal: (j: Job) => void;
  readClipboard: () => Promise<string>;
}

const SITES = ["YouTube", "Facebook", "Instagram", "TikTok", "X", "Vimeo", "Reddit", "SoundCloud"];

export function HomeView(p: Props) {
  const [url, setUrl] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [info, setInfo] = useState<MediaInfo | null>(null);
  const [infoUrl, setInfoUrl] = useState("");
  const [ctx, setCtx] = useState<SourceContext | null>(null);
  const [fromBrowser, setFromBrowser] = useState(false);
  const [dragging, setDragging] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);
  const reqRef = useRef(0);

  useEffect(() => {
    inputRef.current?.focus();
  }, []);

  // A video sent from the browser extension: try the page first (best quality, real title),
  // then fall back to the video file the extension saw on the page.
  useEffect(() => {
    if (!p.external) return;
    const r = p.external.req;
    const page = r.pageUrl && looksLikeUrl(r.pageUrl) ? r.pageUrl : null;
    const media = r.mediaUrl && looksLikeUrl(r.mediaUrl) ? r.mediaUrl : null;
    const first = page ?? media;
    if (!first) return;
    setUrl(first);
    setError(null);
    setInfo(null);
    setLoading(true);
    setFromBrowser(true);
    const req = ++reqRef.current;
    (async () => {
      const attempts: SourceContext[] = [];
      const mediaAttempt: SourceContext | null = media
        ? { url: media, headers: r.headers ?? null, titleOverride: r.pageTitle ?? null, fromBrowser: true }
        : null;
      if (mediaAttempt && r.preferMedia) attempts.push(mediaAttempt);
      if (page) attempts.push({ url: page, fromBrowser: true });
      if (r.frameUrl && looksLikeUrl(r.frameUrl) && r.frameUrl !== page) attempts.push({ url: r.frameUrl, fromBrowser: true });
      if (mediaAttempt && !r.preferMedia) attempts.push(mediaAttempt);
      let lastErr = "";
      for (const a of attempts) {
        try {
          const i = await p.fetchInfo(a.url, a.headers);
          if (req !== reqRef.current) return;
          // A direct file has no real title; use the page's.
          const generic = i.site === "Generic" || i.site === "HTML5MediaEmbed" || !i.title;
          const title = generic && r.pageTitle ? r.pageTitle : i.title;
          setInfo({ ...i, title });
          setInfoUrl(a.url);
          setCtx({ ...a, titleOverride: generic && r.pageTitle ? r.pageTitle : null });
          setLoading(false);
          return;
        } catch (e) {
          lastErr = String(e);
        }
      }
      if (req !== reqRef.current) return;
      setError(lastErr || "Couldn't find a video to download on that page.");
      setLoading(false);
    })();
  }, [p.external]);

  async function analyze(raw?: string) {
    const u = (raw ?? url).trim();
    if (!u) {
      setError("Paste a video link first.");
      inputRef.current?.focus();
      return;
    }
    if (!looksLikeUrl(u)) {
      setError("That doesn't look like a link. It should start with https://");
      return;
    }
    setUrl(u);
    setError(null);
    setInfo(null);
    setLoading(true);
    setFromBrowser(false);
    const req = ++reqRef.current;
    try {
      const i = await p.fetchInfo(u);
      if (req !== reqRef.current) return;
      setInfo(i);
      setInfoUrl(u);
      setCtx({ url: u });
    } catch (e) {
      if (req !== reqRef.current) return;
      setError(String(e));
    } finally {
      if (req === reqRef.current) setLoading(false);
    }
  }

  async function paste() {
    try {
      const t = (await p.readClipboard()).trim();
      if (t) {
        setUrl(t);
        if (looksLikeUrl(t)) analyze(t);
      }
    } catch {
      setError("Couldn't read the clipboard.");
    }
  }

  const activeJobs = p.jobs.filter((j) => isActive(j) || j.status === "queued");
  const finishedJobs = p.jobs.filter((j) => !isActive(j) && j.status !== "queued");
  const empty = !info && !loading && p.jobs.length === 0;

  return (
    <div
      className="relative h-full overflow-y-auto"
      onDragOver={(e) => {
        e.preventDefault();
        setDragging(true);
      }}
      onDragLeave={() => setDragging(false)}
      onDrop={(e) => {
        e.preventDefault();
        setDragging(false);
        const t = e.dataTransfer.getData("text/uri-list") || e.dataTransfer.getData("text/plain");
        const first = t.split(/\s+/).find(looksLikeUrl);
        if (first) analyze(first);
      }}
    >
      <div className="glow w-[520px] h-[320px] -top-40 left-1/2 -translate-x-1/2 brand-gradient" />

      <div className={`relative mx-auto max-w-[860px] px-8 ${empty ? "pt-[11vh]" : "pt-8"} pb-12 transition-all`}>
        {empty && (
          <div className="fade-up text-center mb-8">
            <h1 className="font-display text-[40px] leading-tight font-semibold tracking-tight text-fg">
              Keep the videos <span className="brand-text">you love</span>
            </h1>
            <p className="mt-3 text-[15px] text-fg-2">Paste a link from YouTube, Facebook, Instagram, TikTok and 1000+ sites.</p>
          </div>
        )}

        <form
          onSubmit={(e) => {
            e.preventDefault();
            analyze();
          }}
          className={`relative flex items-center gap-2 rounded-2xl border bg-panel p-2 pl-4 transition-all ${
            dragging ? "border-brand ring-4 ring-brand/20" : error ? "border-bad/60" : "border-line-strong focus-within:border-brand focus-within:ring-4 focus-within:ring-brand/15"
          }`}
        >
          <Link2 size={19} className="text-fg-3 shrink-0" />
          <input
            ref={inputRef}
            value={url}
            onChange={(e) => {
              setUrl(e.target.value);
              if (error) setError(null);
            }}
            onPaste={(e) => {
              const t = e.clipboardData.getData("text").trim();
              if (looksLikeUrl(t)) {
                e.preventDefault();
                analyze(t);
              }
            }}
            placeholder="https://www.youtube.com/watch?v=…"
            spellCheck={false}
            className="flex-1 min-w-0 h-11 bg-transparent outline-none text-[15px] text-fg placeholder:text-fg-3"
          />
          {!url && (
            <Button type="button" variant="ghost" onClick={paste}>
              <ClipboardPaste size={16} />
              Paste
            </Button>
          )}
          <Button type="submit" variant="primary" disabled={loading} className="min-w-[116px]">
            {loading ? <LoaderCircle size={17} className="animate-spin" /> : <ArrowRight size={17} strokeWidth={2.2} />}
            {loading ? "Checking" : "Continue"}
          </Button>
        </form>

        {error && (
          <p className="fade-up mt-3 flex items-center gap-2 text-[13px] text-bad">
            <CircleAlert size={15} />
            {error}
          </p>
        )}

        {p.clipboardUrl && p.clipboardUrl !== url && p.clipboardUrl !== infoUrl && !loading && (
          <div className="fade-up mt-3 flex items-center gap-3 rounded-xl border border-brand/30 bg-brand-soft px-3.5 py-2">
            <ClipboardPaste size={15} className="text-brand shrink-0" />
            <span className="text-[13px] text-fg-2 shrink-0">Link copied</span>
            <span className="truncate text-[13px] text-fg">{p.clipboardUrl}</span>
            <div className="ml-auto flex gap-1 shrink-0">
              <Button
                size="sm"
                variant="secondary"
                onClick={() => {
                  const u = p.clipboardUrl!;
                  p.onDismissClipboard();
                  analyze(u);
                }}
              >
                Use it
              </Button>
              <Button size="sm" variant="ghost" onClick={p.onDismissClipboard}>
                Dismiss
              </Button>
            </div>
          </div>
        )}

        {empty && (
          <div className="fade-up mt-8 flex flex-wrap justify-center gap-2">
            {SITES.map((s) => (
              <span key={s} className="rounded-full border border-line bg-panel/60 px-3 py-1 text-[12px] text-fg-3">
                {s}
              </span>
            ))}
            <span className="rounded-full px-3 py-1 text-[12px] text-fg-3">and many more</span>
          </div>
        )}

        <div className="mt-6">
          {fromBrowser && (loading || info) && (
            <p className="fade-up mb-3 flex items-center gap-2 text-[12.5px] text-fg-3">
              <span className="h-1.5 w-1.5 rounded-full bg-brand" />
              Sent from your browser
            </p>
          )}
          {loading && <PreviewSkeleton />}
          {info && !loading && (
            <PreviewCard
              key={infoUrl}
              info={info}
              settings={p.settings}
              onPickFolder={p.onPickFolder}
              onClose={() => setInfo(null)}
              onDownload={(c) => {
                p.onDownload(ctx ?? { url: infoUrl }, info, c);
                setInfo(null);
                setUrl("");
                inputRef.current?.focus();
              }}
            />
          )}
        </div>

        {activeJobs.length > 0 && (
          <section className="mt-8">
            <h3 className="mb-3 text-[13px] font-semibold text-fg-2">Downloading · {activeJobs.length}</h3>
            <div className="flex flex-col gap-2">
              {activeJobs.map((j) => (
                <JobCard
                  key={j.id}
                  job={j}
                  onCancel={() => p.onCancel(j.id)}
                  onRetry={() => p.onRetry(j.id)}
                  onRemove={() => p.onRemove(j.id)}
                  onOpen={() => p.onOpen(j)}
                  onReveal={() => p.onReveal(j)}
                />
              ))}
            </div>
          </section>
        )}

        {finishedJobs.length > 0 && (
          <section className="mt-8">
            <div className="mb-3 flex items-center justify-between">
              <h3 className="text-[13px] font-semibold text-fg-2">Recent</h3>
              <Button size="sm" variant="ghost" onClick={p.onClearFinished}>
                Clear
              </Button>
            </div>
            <div className="flex flex-col gap-2">
              {finishedJobs.map((j) => (
                <JobCard
                  key={j.id}
                  job={j}
                  onCancel={() => p.onCancel(j.id)}
                  onRetry={() => p.onRetry(j.id)}
                  onRemove={() => p.onRemove(j.id)}
                  onOpen={() => p.onOpen(j)}
                  onReveal={() => p.onReveal(j)}
                />
              ))}
            </div>
          </section>
        )}
      </div>
    </div>
  );
}
