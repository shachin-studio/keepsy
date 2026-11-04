import { useMemo, useState } from "react";
import { FolderOpen, Library, Play, Search, Trash2, X, Music } from "lucide-react";
import type { Job } from "../types";
import { fileName, formatDuration, qualityLabel, timeAgo } from "../lib/format";
import { Button, IconButton, Thumb } from "../components/ui";

interface Props {
  history: Job[];
  onOpen: (j: Job) => void;
  onReveal: (j: Job) => void;
  onRemove: (id: string) => void;
  onClear: () => void;
  onGoHome: () => void;
}

export function LibraryView({ history, onOpen, onReveal, onRemove, onClear, onGoHome }: Props) {
  const [q, setQ] = useState("");
  const [filter, setFilter] = useState<"all" | "video" | "audio">("all");
  const [confirmClear, setConfirmClear] = useState(false);

  const items = useMemo(() => {
    const s = q.trim().toLowerCase();
    return history.filter(
      (j) =>
        (filter === "all" || j.mode === filter) &&
        (!s || j.title.toLowerCase().includes(s) || (j.uploader ?? "").toLowerCase().includes(s)),
    );
  }, [history, q, filter]);

  return (
    <div className="h-full overflow-y-auto">
      <div className="mx-auto max-w-[960px] px-8 pt-8 pb-12">
        <div className="flex items-end justify-between gap-4">
          <div>
            <h1 className="font-display text-[26px] font-semibold tracking-tight">Library</h1>
            <p className="text-[13.5px] text-fg-2 mt-1">
              {history.length} {history.length === 1 ? "download" : "downloads"} saved on this PC
            </p>
          </div>
          {history.length > 0 &&
            (confirmClear ? (
              <div className="flex items-center gap-2">
                <span className="text-[12.5px] text-fg-2">Clear the list? Files stay on your PC.</span>
                <Button size="sm" variant="danger" onClick={() => { onClear(); setConfirmClear(false); }}>
                  Clear list
                </Button>
                <Button size="sm" variant="ghost" onClick={() => setConfirmClear(false)}>
                  Keep
                </Button>
              </div>
            ) : (
              <Button size="sm" variant="ghost" onClick={() => setConfirmClear(true)}>
                <Trash2 size={14} />
                Clear list
              </Button>
            ))}
        </div>

        {history.length > 0 && (
          <div className="mt-6 flex items-center gap-3">
            <div className="relative flex-1">
              <Search size={16} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-fg-3" />
              <input
                value={q}
                onChange={(e) => setQ(e.target.value)}
                placeholder="Search your downloads"
                className="w-full h-10 rounded-xl border border-line bg-panel pl-10 pr-9 text-[13.5px] outline-none focus:border-brand text-fg placeholder:text-fg-3"
              />
              {q && (
                <IconButton label="Clear search" onClick={() => setQ("")} className="absolute right-1 top-1">
                  <X size={14} />
                </IconButton>
              )}
            </div>
            <div className="inline-flex p-1 rounded-xl bg-panel border border-line">
              {(["all", "video", "audio"] as const).map((f) => (
                <button
                  key={f}
                  onClick={() => setFilter(f)}
                  className={`h-8 px-3 rounded-lg text-[12.5px] font-medium capitalize transition-all ${
                    filter === f ? "bg-raised text-fg" : "text-fg-3 hover:text-fg-2"
                  }`}
                >
                  {f}
                </button>
              ))}
            </div>
          </div>
        )}

        {history.length === 0 ? (
          <div className="fade-up mt-24 flex flex-col items-center text-center">
            <div className="h-16 w-16 rounded-3xl bg-brand-soft grid place-items-center text-brand">
              <Library size={28} />
            </div>
            <h2 className="mt-5 text-[18px] font-semibold">Your library starts here</h2>
            <p className="mt-1.5 text-[13.5px] text-fg-2 max-w-sm">Everything you download shows up in this list, so you can find and play it again.</p>
            <Button variant="primary" className="mt-6" onClick={onGoHome}>
              Download something
            </Button>
          </div>
        ) : items.length === 0 ? (
          <p className="mt-16 text-center text-[13.5px] text-fg-3">No downloads match “{q}”.</p>
        ) : (
          <div className="mt-5 grid grid-cols-[repeat(auto-fill,minmax(220px,1fr))] gap-4">
            {items.map((j) => (
              <div key={j.id} className="fade-up group rounded-2xl border border-line bg-panel overflow-hidden hover:border-line-strong transition-colors">
                <button className="block w-full text-left" onClick={() => (j.playlist ? onReveal(j) : onOpen(j))} title={j.playlist ? "Show folder" : "Play"}>
                  <Thumb src={j.thumbnail} className="aspect-video w-full">
                    <span className="absolute inset-0 grid place-items-center bg-black/0 group-hover:bg-black/35 transition-colors">
                      <span className="h-11 w-11 rounded-full bg-white/95 text-black grid place-items-center opacity-0 scale-90 group-hover:opacity-100 group-hover:scale-100 transition-all">
                        {j.playlist ? <FolderOpen size={18} /> : <Play size={18} className="ml-0.5" />}
                      </span>
                    </span>
                    <span className="absolute left-2 top-2 rounded-md bg-black/70 px-1.5 py-0.5 text-[10.5px] font-semibold text-white flex items-center gap-1">
                      {j.mode === "audio" ? <><Music size={10} />{(j.audioFormat ?? "mp3").toUpperCase()}</> : j.height ? qualityLabel(j.height) : "Best"}
                    </span>
                    {j.duration ? (
                      <span className="absolute bottom-2 right-2 rounded-md bg-black/75 px-1.5 py-0.5 text-[11px] text-white">{formatDuration(j.duration)}</span>
                    ) : null}
                  </Thumb>
                </button>
                <div className="p-3">
                  <p className="text-[13.5px] font-medium leading-snug line-clamp-2 min-h-[2.6em]" title={j.title}>
                    {j.title}
                  </p>
                  <div className="mt-2 flex items-center justify-between gap-2">
                    <span className="truncate text-[12px] text-fg-3" title={fileName(j.file)}>
                      {j.uploader ? `${j.uploader} · ` : ""}
                      {timeAgo(j.finishedAt ?? j.createdAt)}
                    </span>
                    <div className="flex shrink-0 opacity-0 group-hover:opacity-100 transition-opacity">
                      <IconButton label="Show in folder" onClick={() => onReveal(j)}>
                        <FolderOpen size={15} />
                      </IconButton>
                      <IconButton label="Remove from library" onClick={() => onRemove(j.id)}>
                        <X size={15} />
                      </IconButton>
                    </div>
                  </div>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
