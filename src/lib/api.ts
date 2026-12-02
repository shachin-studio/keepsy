import { invoke } from "@tauri-apps/api/core";
import { listen, type UnlistenFn } from "@tauri-apps/api/event";

export interface HeightOption {
  height: number;
  size: number | null;
}

export interface VideoInfo {
  kind: "video";
  id: string;
  title: string;
  uploader?: string | null;
  site?: string | null;
  webpageUrl?: string | null;
  thumbnail?: string | null;
  duration?: number | null;
  isLive: boolean;
  heights: HeightOption[];
  audioSize?: number | null;
  hasVideo: boolean;
}

export interface PlaylistInfo {
  kind: "playlist";
  id: string;
  title: string;
  uploader?: string | null;
  site?: string | null;
  webpageUrl?: string | null;
  thumbnail?: string | null;
  count: number;
}

export type MediaInfo = VideoInfo | PlaylistInfo;

export interface DownloadRequest {
  id: string;
  url: string;
  mode: "video" | "audio";
  height: number | null;
  audioFormat: "mp3" | "m4a" | null;
  outDir: string;
  playlist: boolean;
  headers?: Record<string, string> | null;
  title?: string | null;
}

/** A video the "Keepsy for Chrome" extension sent to the app. */
export interface ExternalRequest {
  pageUrl?: string;
  pageTitle?: string;
  /** The iframe the video plays in, when it isn't the page itself */
  frameUrl?: string;
  mediaUrl?: string;
  mediaType?: "hls" | "dash" | "file";
  /** The user picked this exact video, so try it before the page */
  preferMedia?: boolean;
  headers?: Record<string, string>;
}

export type JobStatus =
  | "queued"
  | "starting"
  | "downloading"
  | "finishing"
  | "processing"
  | "done"
  | "error"
  | "cancelled";

export interface ProgressEvent {
  id: string;
  status: Exclude<JobStatus, "queued">;
  stage?: string;
  percent?: number;
  downloaded?: number;
  total?: number;
  speed?: number;
  eta?: number;
  item?: number;
  items?: number;
  file?: string;
  message?: string;
}

export const api = {
  fetchInfo: (url: string, headers?: Record<string, string> | null) =>
    invoke<MediaInfo>("fetch_info", { url, headers: headers ?? null }),
  takePendingExternal: () => invoke<ExternalRequest | null>("take_pending_external"),
  onExternal: (cb: (r: ExternalRequest) => void): Promise<UnlistenFn> =>
    listen<ExternalRequest>("keepsy://external", (e) => cb(e.payload)),
  startDownload: (req: DownloadRequest) => invoke<void>("start_download", { req }),
  cancelDownload: (id: string) => invoke<void>("cancel_download", { id }),
  engineVersion: () => invoke<string>("engine_version"),
  updateEngine: () => invoke<string>("update_engine"),
  pathExists: (path: string) => invoke<boolean>("path_exists", { path }),
  onProgress: (cb: (e: ProgressEvent) => void): Promise<UnlistenFn> =>
    listen<ProgressEvent>("keepsy://progress", (e) => cb(e.payload)),
};

export function errorText(e: unknown): string {
  if (typeof e === "string") return e;
  if (e instanceof Error) return e.message;
  return "Something went wrong.";
}
