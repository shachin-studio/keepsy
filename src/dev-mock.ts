// Development-only: lets the UI run in a normal browser (npm run dev, open /?mock)
// so it can be previewed and screenshotted without the Tauri backend.
import { mockIPC, mockWindows } from "@tauri-apps/api/mocks";
import { emit } from "@tauri-apps/api/event";

function art(seed: number, hues: [number, number]): string {
  const c = document.createElement("canvas");
  c.width = 640;
  c.height = 360;
  const g = c.getContext("2d")!;
  const grd = g.createLinearGradient(0, 0, 640, 360);
  grd.addColorStop(0, `hsl(${hues[0]} 70% 55%)`);
  grd.addColorStop(1, `hsl(${hues[1]} 75% 25%)`);
  g.fillStyle = grd;
  g.fillRect(0, 0, 640, 360);
  g.fillStyle = `hsl(${hues[0] + 30} 90% 80% / 0.9)`;
  g.beginPath();
  g.arc(470 - seed * 40, 120, 56, 0, Math.PI * 2);
  g.fill();
  for (let i = 0; i < 3; i++) {
    g.fillStyle = `hsl(${hues[1]} 60% ${12 + i * 7}% / 0.95)`;
    g.beginPath();
    g.moveTo(0, 360);
    for (let x = 0; x <= 640; x += 40) {
      g.lineTo(x, 230 + i * 35 + Math.sin(x / (70 + i * 25) + seed + i) * (30 - i * 6));
    }
    g.lineTo(640, 360);
    g.fill();
  }
  return c.toDataURL("image/jpeg", 0.85);
}

export function installDevMock() {
  mockWindows("main");
  const t1 = art(1, [28, 280]);
  const t2 = art(2, [190, 250]);
  const t3 = art(3, [330, 260]);

  const now = Date.now();
  try {
    if (!localStorage.getItem("keepsy.history")) {
      localStorage.setItem(
        "keepsy.history",
        JSON.stringify([
          { id: "h1", url: "", title: "Golden hour over the hills: a 4K drone flight", thumbnail: t1, uploader: "Sky Stories", mode: "video", height: 2160, audioFormat: null, playlist: false, outDir: "C:\\Users\\you\\Downloads\\Keepsy", status: "done", duration: 512, createdAt: now - 3600e3, finishedAt: now - 3600e3, file: "C:\\x.mp4" },
          { id: "h2", url: "", title: "Lo-fi beats to study and relax to", thumbnail: t3, uploader: "Night Owl Radio", mode: "audio", height: null, audioFormat: "mp3", playlist: false, outDir: "C:\\Users\\you\\Downloads\\Keepsy", status: "done", duration: 3540, createdAt: now - 86400e3, finishedAt: now - 86400e3, file: "C:\\x.mp3" },
          { id: "h3", url: "", title: "Ocean waves, calm blue water for 1 hour", thumbnail: t2, uploader: "Calm Planet", mode: "video", height: 1080, audioFormat: null, playlist: false, outDir: "C:\\Users\\you\\Downloads\\Keepsy", status: "done", duration: 3600, createdAt: now - 3 * 86400e3, finishedAt: now - 3 * 86400e3, file: "C:\\x.mp4" },
        ]),
      );
    }
  } catch {
    /* ignore */
  }

  mockIPC((cmd, args: any) => {
    switch (cmd) {
      case "plugin:path|resolve_directory":
        return "C:\\Users\\you\\Downloads";
      case "plugin:clipboard-manager|read_text":
        return "https://www.youtube.com/watch?v=k33psy4Kdemo";
      case "plugin:window|is_maximized":
        return false;
      case "engine_version":
        return "2026.10.26";
      case "update_engine":
        return new Promise((r) => setTimeout(() => r("2026.10.26"), 900));
      case "path_exists":
        return true;
      case "fetch_info":
        return new Promise((r) =>
          setTimeout(
            () =>
              r({
                kind: "video",
                id: "abc",
                title: "Golden hour over the hills: a 4K drone flight",
                uploader: "Sky Stories",
                site: "Youtube",
                webpageUrl: args.url,
                thumbnail: t1,
                duration: 512,
                isLive: false,
                hasVideo: true,
                audioSize: 8.2e6,
                heights: [
                  { height: 2160, size: 612e6 },
                  { height: 1440, size: 298e6 },
                  { height: 1080, size: 141e6 },
                  { height: 720, size: 74e6 },
                  { height: 480, size: 38e6 },
                  { height: 360, size: 22e6 },
                ],
              }),
            900,
          ),
        );
      case "start_download": {
        const id = args.req.id;
        let pct = 0;
        const total = 141e6;
        const tick = setInterval(() => {
          pct += 3 + Math.random() * 4;
          if (pct >= 100) {
            clearInterval(tick);
            emit("keepsy://progress", { id, status: "processing" });
            setTimeout(() => emit("keepsy://progress", { id, status: "done", file: "C:\\Users\\you\\Downloads\\Keepsy\\video.mp4" }), 1500);
            return;
          }
          emit("keepsy://progress", { id, status: "downloading", stage: "video", percent: pct, downloaded: (total * pct) / 100, total, speed: 8.4e6, eta: ((100 - pct) / 100) * total / 8.4e6 });
        }, 500);
        return null;
      }
      default:
        return null;
    }
  }, { shouldMockEvents: true });
}
