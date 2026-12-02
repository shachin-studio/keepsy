<p align="center">
  <img src="public/logo.png" width="96" alt="Keepsy logo" />
</p>

<h1 align="center">Keepsy</h1>

<p align="center">
  Save videos and audio from YouTube, Facebook, Instagram, TikTok, X and 1000+ other sites.<br/>
  A free Windows app by <b>Shachin Studio</b>.
</p>

<p align="center">
  <a href="https://github.com/shachin-studio/keepsy/releases/latest/download/Keepsy-Setup.exe"><b>Download for Windows</b></a>
  ·
  <a href="https://shachin-studio.github.io/keepsy/">Website</a>
  ·
  <a href="https://github.com/shachin-studio/keepsy/releases">All releases</a>
</p>

<p align="center"><img src="docs/screenshot.png" width="860" alt="Keepsy app window" /></p>

---

## Features

- Paste a link and see the video's thumbnail, title, length and every quality with its file size
- Video up to 4K/8K as MP4, or audio only as MP3 or M4A
- Whole playlists in one click
- Several downloads at once, with live speed and time left
- Notices links you copy and offers to use them
- Library of everything you downloaded, with search
- Dark and light themes that follow Windows
- Updates itself, and keeps its download engine fresh every week
- **New in 2.0 — Keepsy for Chrome/Edge:** a Download button on videos playing in your browser, plus a list of every video file and stream (MP4, HLS, DASH) the page loads. Not available on YouTube.

## Browser extension

The extension lives in [`extension/`](extension). It finds videos in the page and hands them to the Keepsy app
through Chrome's [native messaging](https://developer.chrome.com/docs/extensions/develop/concepts/native-messaging);
the app does the actual download. Keepsy registers itself for Chrome, Edge, Brave and Chromium every time it starts
(per-user registry keys, removed again on uninstall).

To try it: install Keepsy 2.0+, open it once, then load `extension/` (or the unzipped `Keepsy-Extension.zip` from a release)
with **Load unpacked** on `chrome://extensions` in Developer mode.

Store builds get a different extension ID. Add it to `ALLOWED_EXTENSION_IDS` in `src-tauri/src/bridge.rs` before releasing.

## Install

1. Download **[Keepsy-Setup.exe](https://github.com/shachin-studio/keepsy/releases/latest/download/Keepsy-Setup.exe)**
2. Run it. No admin rights needed.
3. If Windows shows "Windows protected your PC", click **More info → Run anyway**. This appears because the installer isn't code-signed yet.

Works on Windows 10 and 11 (64-bit).

## Please use it fairly

Download only videos you have the right to keep, and respect creators and each site's terms.
Keepsy can't download DRM-protected content (Netflix, Prime Video, Disney+ and similar).

## Build it yourself

Requirements: Node.js 20+, Rust (stable, MSVC), Visual Studio C++ Build Tools.

```powershell
npm install
powershell -ExecutionPolicy Bypass -File scripts/fetch-binaries.ps1   # yt-dlp, FFmpeg, QuickJS
npm run tauri dev      # run in development
npm run tauri build    # make the installer (src-tauri/target/release/bundle/nsis)
```

### Releasing a new version

1. Bump the version in `package.json`, `src-tauri/tauri.conf.json` and `src-tauri/Cargo.toml`
2. Commit, then tag and push: `git tag v1.0.1 && git push origin v1.0.1`
3. GitHub Actions builds the installer, signs the update and publishes the release

The workflow (`.github/workflows/release.yml`) needs the repository secret `TAURI_SIGNING_PRIVATE_KEY`
(the contents of the updater private key) so it can sign updates.

The updater private key is never committed. Losing it means existing installs can't verify new updates.

## How it works

Keepsy is a [Tauri 2](https://tauri.app) app with a React UI. The download work is done by bundled tools:

| Tool | Job | License |
|---|---|---|
| [yt-dlp](https://github.com/yt-dlp/yt-dlp) | Finds and downloads the media | Unlicense |
| [FFmpeg](https://ffmpeg.org) (LGPL build) | Joins video and audio, converts to MP3/M4A | LGPL 2.1+ |
| [QuickJS-ng](https://github.com/quickjs-ng/quickjs) | JavaScript runtime yt-dlp needs for YouTube | MIT |

## License

MIT © Shachin Studio. Bundled tools keep their own licenses (see [LICENSE](LICENSE)).
