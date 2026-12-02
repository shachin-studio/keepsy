import { CircleAlert, CircleCheck, FolderOpen, Play, RotateCw, X, Music } from "lucide-react";
import { fileName, formatBytes, formatEta, formatSpeed, qualityLabel } from "../lib/format";
import type { Job } from "../types";
import { isActive } from "../types";
import { IconButton, ProgressBar, Thumb } from "./ui";

interface Props {
  job: Job;
  onCancel: () => void;
  onRetry: () => void;
  onRemove: () => void;
  onOpen: () => void;
  onReveal: () => void;
}

function statusLine(j: Job): string {
  const items = j.items && j.items > 1 ? `Video ${j.item ?? 1} of ${j.items} · ` : "";
  switch (j.status) {
    case "queued":
      return "Waiting in queue";
    case "starting":
      return "Getting ready…";
    case "downloading": {
      const what = j.mode === "video" && j.stage === "audio" ? "Audio " : "";
      // yt-dlp's own estimate is far off for streams; size left ÷ current speed is reliable.
      const eta =
        j.total && j.downloaded != null && j.speed && j.speed > 0 ? Math.max(0, (j.total - j.downloaded) / j.speed) : j.eta;
      const parts = [
        j.percent != null ? `${what}${Math.floor(j.percent)}%` : `${what}Downloading`,
        j.total ? `${formatBytes(j.downloaded)} of ${formatBytes(j.total)}` : "",
        formatSpeed(j.speed),
        formatEta(eta),
      ].filter(Boolean);
      return items + parts.join(" · ");
    }
    case "finishing":
    case "processing":
      return items + (j.mode === "audio" ? "Converting audio…" : "Putting video and sound together…");
    case "done":
      return j.playlist ? "Playlist saved" : fileName(j.file) || "Saved";
    case "cancelled":
      return "Cancelled";
    case "error":
      return j.message || "Download failed";
  }
}

export function JobCard({ job, onCancel, onRetry, onRemove, onOpen, onReveal }: Props) {
  const active = isActive(job);
  const tag = job.mode === "audio" ? (job.audioFormat ?? "mp3").toUpperCase() : job.height ? qualityLabel(job.height) : "Best";

  return (
    <div className="fade-up group flex items-center gap-4 rounded-2xl border border-line bg-panel p-3 pr-4 hover:border-line-strong transition-colors">
      <Thumb src={job.thumbnail} className="w-[112px] aspect-video rounded-xl shrink-0">
        {job.mode === "audio" && (
          <span className="absolute left-1.5 bottom-1.5 h-5 w-5 rounded-md bg-black/70 grid place-items-center text-white">
            <Music size={11} />
          </span>
        )}
      </Thumb>

      <div className="min-w-0 flex-1">
        <div className="flex items-center gap-2">
          <p className="truncate text-[14px] font-medium text-fg">{job.title}</p>
          <span className="shrink-0 rounded-md border border-line px-1.5 py-px text-[10.5px] font-semibold text-fg-3">{tag}</span>
        </div>
        <p
          className={`mt-1 truncate text-[12.5px] ${
            job.status === "error" ? "text-bad" : job.status === "done" ? "text-ok" : "text-fg-3"
          }`}
          title={statusLine(job)}
        >
          {job.status === "done" && <CircleCheck size={13} className="inline -mt-0.5 mr-1" />}
          {job.status === "error" && <CircleAlert size={13} className="inline -mt-0.5 mr-1" />}
          {statusLine(job)}
        </p>
        {(active || job.status === "queued") && (
          <div className="mt-2.5">
            <ProgressBar
              percent={job.percent}
              indeterminate={job.status === "starting" || job.status === "processing" || job.status === "finishing" || job.status === "queued"}
            />
          </div>
        )}
      </div>

      <div className="flex items-center gap-1 shrink-0">
        {job.status === "done" && (
          <>
            {!job.playlist && (
              <IconButton label="Play" onClick={onOpen}>
                <Play size={16} />
              </IconButton>
            )}
            <IconButton label="Show in folder" onClick={onReveal}>
              <FolderOpen size={16} />
            </IconButton>
          </>
        )}
        {(job.status === "error" || job.status === "cancelled") && (
          <IconButton label="Try again" onClick={onRetry}>
            <RotateCw size={16} />
          </IconButton>
        )}
        {active || job.status === "queued" ? (
          <IconButton label="Cancel" onClick={onCancel}>
            <X size={16} />
          </IconButton>
        ) : (
          <IconButton label="Remove from list" onClick={onRemove} className="opacity-0 group-hover:opacity-100">
            <X size={16} />
          </IconButton>
        )}
      </div>
    </div>
  );
}
