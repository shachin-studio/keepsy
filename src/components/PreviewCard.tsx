import { useMemo, useState } from "react";
import { Download, Film, Folder, ListVideo, Music, X } from "lucide-react";
import type { MediaInfo } from "../lib/api";
import { formatBytes, formatDuration, qualityHint, qualityLabel } from "../lib/format";
import type { AudioFormat, Mode, Quality, Settings } from "../types";
import { Button, IconButton, Segmented, Thumb } from "./ui";

export interface DownloadChoice {
  mode: Mode;
  height: number | null;
  audioFormat: AudioFormat;
  playlist: boolean;
  outDir: string;
}

interface Props {
  info: MediaInfo;
  settings: Settings;
  onPickFolder: () => Promise<string | null>;
  onDownload: (c: DownloadChoice) => void;
  onClose: () => void;
}

const PLAYLIST_QUALITIES = [2160, 1440, 1080, 720, 480, 360];

export function PreviewCard({ info, settings, onPickFolder, onDownload, onClose }: Props) {
  const isPlaylist = info.kind === "playlist";
  const heights = useMemo(() => {
    if (info.kind === "playlist") return PLAYLIST_QUALITIES.map((h) => ({ height: h, size: null as number | null }));
    // keep the common steps only, newest first
    const seen = new Set<string>();
    return info.heights.filter((h) => {
      const k = qualityLabel(h.height);
      if (seen.has(k)) return false;
      seen.add(k);
      return true;
    });
  }, [info]);

  const audioOnly = info.kind === "video" && (!info.hasVideo || heights.length === 0);
  const [mode, setMode] = useState<Mode>(audioOnly ? "audio" : settings.mode);
  const initialQ: Quality =
    settings.quality === "best" ? "best" : heights.find((h) => h.height <= (settings.quality as number))?.height ?? "best";
  const [quality, setQuality] = useState<Quality>(initialQ);
  const [audioFormat, setAudioFormat] = useState<AudioFormat>(settings.audioFormat);
  const [outDir, setOutDir] = useState(settings.outDir);

  const bestSize = heights[0]?.size ?? null;
  const selectedSize =
    mode === "audio"
      ? info.kind === "video"
        ? info.audioSize ?? null
        : null
      : quality === "best"
        ? bestSize
        : heights.find((h) => h.height === quality)?.size ?? null;

  const chip = (on: boolean) =>
    `relative text-left rounded-xl border px-3.5 py-2.5 transition-all ${
      on ? "border-brand bg-brand-soft" : "border-line bg-bg hover:border-line-strong"
    }`;

  return (
    <div className="fade-up relative rounded-3xl border border-line bg-panel p-5">
      <IconButton label="Close" onClick={onClose} className="absolute right-3 top-3">
        <X size={16} />
      </IconButton>

      <div className="flex gap-5">
        <Thumb src={info.thumbnail} className="w-[240px] aspect-video rounded-2xl shrink-0">
          {info.kind === "video" && info.duration ? (
            <span className="absolute bottom-2 right-2 rounded-md bg-black/75 px-1.5 py-0.5 text-[11.5px] font-medium text-white">
              {formatDuration(info.duration)}
            </span>
          ) : null}
          {isPlaylist && (
            <span className="absolute inset-y-0 right-0 w-[38%] bg-black/70 backdrop-blur-sm grid place-items-center text-white">
              <span className="flex flex-col items-center gap-1">
                <ListVideo size={20} />
                <span className="text-[13px] font-semibold">{info.count}</span>
              </span>
            </span>
          )}
        </Thumb>

        <div className="min-w-0 flex-1 pr-8 pt-1">
          <div className="flex items-center gap-2 text-[12px] text-fg-3 font-medium uppercase tracking-wider">
            {info.site && <span>{info.site.replace(/Tab$/, "")}</span>}
            {isPlaylist && <span className="rounded-md bg-brand-soft text-brand px-1.5 py-0.5 normal-case tracking-normal">Playlist · {info.count} videos</span>}
            {info.kind === "video" && info.isLive && <span className="rounded-md bg-bad/15 text-bad px-1.5 py-0.5 normal-case tracking-normal">Live</span>}
          </div>
          <h2 className="selectable mt-1.5 text-[18px] leading-snug font-semibold text-fg line-clamp-2 font-display">{info.title || "Untitled"}</h2>
          {info.uploader && <p className="mt-1 text-[13.5px] text-fg-2 truncate">{info.uploader}</p>}

          <div className="mt-4">
            <Segmented<Mode>
              value={mode}
              onChange={setMode}
              options={[
                ...(audioOnly ? [] : [{ value: "video" as Mode, label: "Video", icon: <Film size={15} /> }]),
                { value: "audio", label: "Audio only", icon: <Music size={15} /> },
              ]}
            />
          </div>
        </div>
      </div>

      <div className="mt-5">
        {mode === "video" ? (
          <div className="grid grid-cols-[repeat(auto-fit,minmax(92px,1fr))] gap-2">
            <button className={chip(quality === "best")} onClick={() => setQuality("best")}>
              <div className="text-[14px] font-semibold text-fg">Best</div>
              <div className="text-[11.5px] text-fg-3 mt-0.5">
                {heights[0] ? qualityLabel(heights[0].height) : "Highest"}
                {bestSize ? ` · ${formatBytes(bestSize)}` : ""}
              </div>
            </button>
            {heights.map((h) => (
              <button key={h.height} className={chip(quality === h.height)} onClick={() => setQuality(h.height)}>
                <div className="text-[14px] font-semibold text-fg">{qualityLabel(h.height)}</div>
                <div className="text-[11.5px] text-fg-3 mt-0.5">
                  {h.size ? formatBytes(h.size) : qualityHint(h.height)}
                </div>
              </button>
            ))}
          </div>
        ) : (
          <div className="grid grid-cols-2 gap-2 max-w-md">
            {(
              [
                { v: "mp3", t: "MP3", d: "Plays everywhere" },
                { v: "m4a", t: "M4A", d: "Higher quality, smaller" },
              ] as const
            ).map((o) => (
              <button key={o.v} className={chip(audioFormat === o.v)} onClick={() => setAudioFormat(o.v)}>
                <div className="text-[14px] font-semibold text-fg">{o.t}</div>
                <div className="text-[11.5px] text-fg-3 mt-0.5">{o.d}</div>
              </button>
            ))}
          </div>
        )}
      </div>

      <div className="mt-5 flex items-center gap-3 border-t border-line pt-4">
        <button
          onClick={async () => {
            const d = await onPickFolder();
            if (d) setOutDir(d);
          }}
          className="min-w-0 flex items-center gap-2.5 rounded-xl px-3 h-10 text-[13px] text-fg-2 hover:bg-raised hover:text-fg transition-colors"
          title="Change folder"
        >
          <Folder size={16} className="shrink-0" />
          <span className="truncate max-w-[360px]">{outDir || "Choose a folder"}</span>
        </button>
        <div className="ml-auto flex items-center gap-3">
          {selectedSize ? <span className="text-[12.5px] text-fg-3">≈ {formatBytes(selectedSize)}</span> : null}
          <Button
            variant="primary"
            size="lg"
            onClick={() =>
              onDownload({
                mode,
                height: mode === "video" && quality !== "best" ? (quality as number) : null,
                audioFormat,
                playlist: isPlaylist,
                outDir,
              })
            }
          >
            <Download size={18} strokeWidth={2.2} />
            {isPlaylist ? `Download ${info.count}` : "Download"}
          </Button>
        </div>
      </div>
    </div>
  );
}

export function PreviewSkeleton() {
  return (
    <div className="fade-up rounded-3xl border border-line bg-panel p-5">
      <div className="flex gap-5">
        <div className="w-[240px] aspect-video rounded-2xl shimmer" />
        <div className="flex-1 pt-2 space-y-3">
          <div className="h-3 w-20 rounded shimmer" />
          <div className="h-5 w-4/5 rounded shimmer" />
          <div className="h-4 w-1/3 rounded shimmer" />
          <div className="h-9 w-48 rounded-xl shimmer mt-4" />
        </div>
      </div>
      <div className="mt-5 grid grid-cols-5 gap-2">
        {Array.from({ length: 5 }).map((_, i) => (
          <div key={i} className="h-14 rounded-xl shimmer" />
        ))}
      </div>
    </div>
  );
}
