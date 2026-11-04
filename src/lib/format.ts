export function formatBytes(n?: number | null): string {
  if (n == null || !isFinite(n) || n <= 0) return "";
  const units = ["B", "KB", "MB", "GB", "TB"];
  let i = 0;
  while (n >= 1024 && i < units.length - 1) {
    n /= 1024;
    i++;
  }
  return `${n >= 100 || i === 0 ? Math.round(n) : n.toFixed(1)} ${units[i]}`;
}

export function formatSpeed(n?: number | null): string {
  const b = formatBytes(n);
  return b ? `${b}/s` : "";
}

export function formatDuration(sec?: number | null): string {
  if (sec == null || !isFinite(sec) || sec <= 0) return "";
  const s = Math.round(sec);
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const r = s % 60;
  const pad = (x: number) => String(x).padStart(2, "0");
  return h > 0 ? `${h}:${pad(m)}:${pad(r)}` : `${m}:${pad(r)}`;
}

export function formatEta(sec?: number | null): string {
  if (sec == null || !isFinite(sec) || sec < 0) return "";
  if (sec < 60) return `${Math.round(sec)}s left`;
  if (sec < 3600) return `${Math.round(sec / 60)} min left`;
  return `${(sec / 3600).toFixed(1)} h left`;
}

export function qualityLabel(h: number): string {
  if (h >= 4320) return "8K";
  if (h >= 2160) return "4K";
  if (h >= 1440) return "2K";
  return `${h}p`;
}

export function qualityHint(h: number): string {
  if (h >= 2160) return "Ultra HD";
  if (h >= 1440) return "Quad HD";
  if (h >= 1080) return "Full HD";
  if (h >= 720) return "HD";
  return "SD";
}

export function timeAgo(ts: number): string {
  const d = (Date.now() - ts) / 1000;
  if (d < 60) return "Just now";
  if (d < 3600) return `${Math.floor(d / 60)} min ago`;
  if (d < 86400) return `${Math.floor(d / 3600)} h ago`;
  if (d < 86400 * 7) return `${Math.floor(d / 86400)} d ago`;
  return new Date(ts).toLocaleDateString();
}

const URL_RE = /^https?:\/\/[^\s]+\.[^\s]+/i;
export function looksLikeUrl(s: string): boolean {
  return URL_RE.test(s.trim());
}

export function uid(): string {
  return Math.random().toString(36).slice(2) + Date.now().toString(36);
}

export function fileName(path?: string | null): string {
  if (!path) return "";
  return path.split(/[\\/]/).pop() ?? path;
}
