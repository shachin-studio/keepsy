import type { JobStatus } from "./lib/api";

export type View = "home" | "library" | "settings";
export type Theme = "system" | "dark" | "light";
export type Mode = "video" | "audio";
export type AudioFormat = "mp3" | "m4a";
/** "best" or a max height like 1080 */
export type Quality = "best" | number;

export interface Settings {
  theme: Theme;
  outDir: string;
  mode: Mode;
  quality: Quality;
  audioFormat: AudioFormat;
  maxConcurrent: number;
  watchClipboard: boolean;
  notify: boolean;
  autoUpdateEngine: boolean;
  lastEngineCheck: number;
}

export const defaultSettings: Settings = {
  theme: "system",
  outDir: "",
  mode: "video",
  quality: "best",
  audioFormat: "mp3",
  maxConcurrent: 2,
  watchClipboard: true,
  notify: true,
  autoUpdateEngine: true,
  lastEngineCheck: 0,
};

export interface Job {
  id: string;
  url: string;
  title: string;
  thumbnail?: string | null;
  uploader?: string | null;
  site?: string | null;
  duration?: number | null;
  mode: Mode;
  height: number | null;
  audioFormat: AudioFormat | null;
  playlist: boolean;
  count?: number;
  outDir: string;
  status: JobStatus;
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
  createdAt: number;
  finishedAt?: number;
  /** For videos found by the browser extension on sites yt-dlp doesn't know */
  headers?: Record<string, string> | null;
  titleOverride?: string | null;
  fromBrowser?: boolean;
}

/** What a preview needs to start a download, beyond the user's choices. */
export interface SourceContext {
  url: string;
  headers?: Record<string, string> | null;
  titleOverride?: string | null;
  fromBrowser?: boolean;
}

export const ACTIVE: JobStatus[] = ["starting", "downloading", "finishing", "processing"];
export const isActive = (j: Job) => ACTIVE.includes(j.status);
