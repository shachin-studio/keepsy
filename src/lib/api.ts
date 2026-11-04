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
  fetchInfo: (url: string) => invoke<MediaInfo>("fetch_info", { url }),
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
