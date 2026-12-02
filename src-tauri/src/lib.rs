//! Keepsy backend.
//!
//! The UI talks to three helper programs that ship inside the installer:
//! - `yt-dlp.exe`  the download engine (a copy lives in the user's app data so it can self-update)
//! - `ffmpeg.exe`  merges video + audio and converts to MP3/M4A
//! - `qjs.exe`     a tiny JavaScript runtime yt-dlp needs for YouTube

pub mod bridge;

use std::collections::{HashMap, HashSet};
use std::io::{BufRead, BufReader, Read};
use std::path::{Path, PathBuf};
use std::process::{Command, Stdio};
use std::sync::{Arc, Mutex};

use serde::{Deserialize, Serialize};
use serde_json::{json, Value};
use tauri::{AppHandle, Emitter, Manager, State};

#[cfg(windows)]
use std::os::windows::process::CommandExt;

#[cfg(windows)]
const CREATE_NO_WINDOW: u32 = 0x0800_0000;

const PROGRESS_EVENT: &str = "keepsy://progress";

// ---------------------------------------------------------------- engine paths

#[derive(Clone)]
struct Engine {
    ytdlp: PathBuf,
    bin_dir: PathBuf,
    qjs: PathBuf,
}

#[derive(Default)]
struct AppState {
    /// download id -> process id
    jobs: Mutex<HashMap<String, u32>>,
    cancelled: Mutex<HashSet<String>>,
    /// Prepared engine, cached after the first successful check.
    engine: Mutex<Option<Engine>>,
    /// A video the browser extension sent before the window was ready.
    pending_external: Mutex<Option<Value>>,
}

const EXTERNAL_EVENT: &str = "keepsy://external";

/// Extra HTTP headers (Referer, User-Agent…) the extension saw for a video on an unknown site.
fn add_headers(cmd: &mut Command, headers: &Option<HashMap<String, String>>) {
    let Some(h) = headers else { return };
    for (k, v) in h {
        let k = k.trim();
        let v = v.trim();
        let safe = !k.is_empty()
            && k.chars().all(|c| c.is_ascii_alphanumeric() || c == '-')
            && !v.contains(['\r', '\n']);
        if safe {
            cmd.arg("--add-header").arg(format!("{k}:{v}"));
        }
    }
}

fn bundled_bin_dir(app: &AppHandle) -> Result<PathBuf, String> {
    let dir = app
        .path()
        .resource_dir()
        .map_err(|e| format!("Couldn't find Keepsy's files: {e}"))?
        .join("bin");
    Ok(dir)
}

/// Returns the engine, making sure the updatable copy of yt-dlp exists and is
/// at least as new as the bundled one.
fn engine(app: &AppHandle, state: &AppState) -> Result<Engine, String> {
    let mut cached = state.engine.lock().unwrap();
    if let Some(e) = cached.as_ref() {
        return Ok(e.clone());
    }
    let bin_dir = bundled_bin_dir(app)?;
    let bundled = bin_dir.join("yt-dlp.exe");
    if !bundled.exists() {
        return Err("Keepsy's download engine is missing. Reinstall Keepsy.".into());
    }
    let engine_dir = app
        .path()
        .app_local_data_dir()
        .map_err(|e| e.to_string())?
        .join("engine");
    std::fs::create_dir_all(&engine_dir).map_err(|e| e.to_string())?;
    let local = engine_dir.join("yt-dlp.exe");

    let needs_copy = if !local.exists() {
        true
    } else {
        // Version strings are dates (2026.10.26), so string compare works.
        match (exe_version(&local), exe_version(&bundled)) {
            (Some(l), Some(b)) => l < b,
            (None, _) => true,
            _ => false,
        }
    };
    if needs_copy {
        std::fs::copy(&bundled, &local).map_err(|e| format!("Couldn't prepare the engine: {e}"))?;
    }

    let e = Engine {
        ytdlp: local,
        qjs: bin_dir.join("qjs.exe"),
        bin_dir,
    };
    *cached = Some(e.clone());
    Ok(e)
}

fn base_command(program: &Path) -> Command {
    let mut cmd = Command::new(program);
    cmd.env("PYTHONIOENCODING", "utf-8").env("PYTHONUTF8", "1");
    #[cfg(windows)]
    cmd.creation_flags(CREATE_NO_WINDOW);
    cmd
}

fn exe_version(path: &Path) -> Option<String> {
    let out = base_command(path).arg("--version").output().ok()?;
    let v = String::from_utf8_lossy(&out.stdout).trim().to_string();
    if v.is_empty() { None } else { Some(v) }
}

fn ytdlp_command(e: &Engine) -> Command {
    let mut cmd = base_command(&e.ytdlp);
    cmd.arg("--ignore-config")
        .arg("--no-warnings")
        .arg("--encoding")
        .arg("utf-8")
        .arg("--ffmpeg-location")
        .arg(&e.bin_dir);
    if e.qjs.exists() {
        cmd.arg("--js-runtimes").arg(format!("quickjs:{}", e.qjs.display()));
    }
    cmd
}

/// Turns yt-dlp's stderr into one short, human message.
fn friendly_error(stderr: &str) -> String {
    let line = stderr
        .lines()
        .rev()
        .find(|l| l.contains("ERROR:"))
        .or_else(|| stderr.lines().rev().find(|l| !l.trim().is_empty()))
        .unwrap_or("Something went wrong.")
        .to_string();
    let msg = line
        .split("ERROR:")
        .last()
        .unwrap_or(&line)
        .trim()
        .trim_start_matches(|c: char| c == '[')
        .to_string();
    // Strip "[youtube] abc123: " style prefixes
    let msg = match msg.find("] ") {
        Some(i) if i < 40 => msg[i + 2..].to_string(),
        _ => msg,
    };
    let msg = match msg.find(": ") {
        Some(i) if i < 20 && !msg[..i].contains(' ') => msg[i + 2..].to_string(),
        _ => msg,
    };
    let lower = msg.to_lowercase();
    if lower.contains("unsupported url") {
        "This link isn't supported. Check that it opens a video page.".into()
    } else if lower.contains("private video") {
        "This video is private.".into()
    } else if lower.contains("sign in to confirm your age") || lower.contains("age-restricted") {
        "This video is age-restricted and needs a signed-in account.".into()
    } else if lower.contains("drm") {
        "This video is DRM-protected, so it can't be downloaded.".into()
    } else if lower.contains("getaddrinfo") || lower.contains("unable to download webpage") && lower.contains("errno") {
        "Couldn't reach the site. Check your internet connection.".into()
    } else if lower.contains("video unavailable") || lower.contains("not available") {
        "This video isn't available.".into()
    } else {
        msg
    }
}

// ---------------------------------------------------------------- info

fn num(v: &Value) -> Option<f64> {
    v.as_f64()
}

fn best_thumbnail(v: &Value) -> Option<String> {
    if let Some(t) = v.get("thumbnail").and_then(|t| t.as_str()) {
        return Some(t.to_string());
    }
    v.get("thumbnails")
        .and_then(|t| t.as_array())
        .and_then(|a| a.iter().rev().find_map(|t| t.get("url").and_then(|u| u.as_str())))
        .map(String::from)
}

fn summarize(v: &Value) -> Value {
    let is_playlist = v.get("_type").and_then(|t| t.as_str()) == Some("playlist");
    if is_playlist {
        let entries = v.get("entries").and_then(|e| e.as_array());
        let count = v
            .get("playlist_count")
            .and_then(|c| c.as_u64())
            .or_else(|| entries.map(|e| e.len() as u64))
            .unwrap_or(0);
        let thumb = best_thumbnail(v).or_else(|| {
            entries.and_then(|e| e.first()).and_then(best_thumbnail)
        });
        return json!({
            "kind": "playlist",
            "id": v.get("id"),
            "title": v.get("title"),
            "uploader": v.get("uploader").or(v.get("channel")),
            "site": v.get("extractor_key"),
            "webpageUrl": v.get("webpage_url"),
            "thumbnail": thumb,
            "count": count,
        });
    }

    let duration = v.get("duration").and_then(num);
    let formats = v.get("formats").and_then(|f| f.as_array()).cloned().unwrap_or_default();

    let size_of = |f: &Value| -> Option<f64> {
        f.get("filesize")
            .and_then(num)
            .or_else(|| f.get("filesize_approx").and_then(num))
            .or_else(|| match (f.get("tbr").and_then(num), duration) {
                (Some(tbr), Some(d)) => Some(tbr * 125.0 * d),
                _ => None,
            })
    };
    // Known to have / lack a stream: "none" means definitely absent. Direct files from
    // unknown sites often report no codec at all; treat those as "probably has it".
    let has = |f: &Value, key: &str| {
        f.get(key)
            .and_then(|c| c.as_str())
            .map(|c| c != "none")
            .unwrap_or(false)
    };
    let lacks = |f: &Value, key: &str| f.get(key).and_then(|c| c.as_str()) == Some("none");
    let maybe_video = |f: &Value| !lacks(f, "vcodec");

    let mut audio_size: Option<f64> = None;
    for f in &formats {
        if has(f, "acodec") && lacks(f, "vcodec") {
            if let Some(s) = size_of(f) {
                audio_size = Some(audio_size.map_or(s, |a: f64| a.max(s)));
            }
        }
    }

    let mut by_height: HashMap<u64, f64> = HashMap::new();
    for f in &formats {
        if !maybe_video(f) {
            continue;
        }
        let Some(h) = f.get("height").and_then(|h| h.as_u64()) else { continue };
        if h < 100 {
            continue;
        }
        let mut s = size_of(f).unwrap_or(0.0);
        if lacks(f, "acodec") {
            s += audio_size.unwrap_or(0.0);
        }
        let e = by_height.entry(h).or_insert(0.0);
        if s > *e {
            *e = s;
        }
    }
    let mut heights: Vec<(u64, f64)> = by_height.into_iter().collect();
    heights.sort_by(|a, b| b.0.cmp(&a.0));
    let heights: Vec<Value> = heights
        .into_iter()
        .map(|(h, s)| json!({ "height": h, "size": if s > 0.0 { Some(s) } else { None } }))
        .collect();

    json!({
        "kind": "video",
        "id": v.get("id"),
        "title": v.get("title"),
        "uploader": v.get("uploader").or(v.get("channel")).or(v.get("creator")),
        "site": v.get("extractor_key"),
        "webpageUrl": v.get("webpage_url").or(v.get("original_url")),
        "thumbnail": best_thumbnail(v),
        "duration": duration,
        "isLive": v.get("is_live").and_then(|l| l.as_bool()).unwrap_or(false),
        "heights": heights,
        "audioSize": audio_size,
        "hasVideo": formats.iter().any(|f| maybe_video(f)) || formats.is_empty(),
    })
}

#[tauri::command]
async fn fetch_info(
    app: AppHandle,
    state: State<'_, AppState>,
    url: String,
    headers: Option<HashMap<String, String>>,
) -> Result<Value, String> {
    let e = engine(&app, &state)?;
    tauri::async_runtime::spawn_blocking(move || {
        let mut cmd = ytdlp_command(&e);
        add_headers(&mut cmd, &headers);
        let out = cmd
            .args(["-J", "--no-playlist", "--flat-playlist", "--"])
            .arg(&url)
            .stdin(Stdio::null())
            .output()
            .map_err(|err| format!("Couldn't start the engine: {err}"))?;
        if !out.status.success() || out.stdout.is_empty() {
            return Err(friendly_error(&String::from_utf8_lossy(&out.stderr)));
        }
        let v: Value = serde_json::from_slice(&out.stdout)
            .map_err(|_| "The site sent an answer Keepsy didn't understand.".to_string())?;
        Ok(summarize(&v))
    })
    .await
    .map_err(|e| e.to_string())?
}

// ---------------------------------------------------------------- download

#[derive(Deserialize)]
#[serde(rename_all = "camelCase")]
struct DownloadRequest {
    id: String,
    url: String,
    /// "video" or "audio"
    mode: String,
    /// max height for video; None = best
    height: Option<u32>,
    /// "mp3" or "m4a" for audio
    audio_format: Option<String>,
    out_dir: String,
    playlist: bool,
    /// Extra HTTP headers for videos found by the browser extension
    headers: Option<HashMap<String, String>>,
    /// File name to use instead of the site's title (for direct video links)
    title: Option<String>,
}

/// Makes a page title safe to use inside a yt-dlp output template.
fn template_safe_title(t: &str) -> String {
    let cleaned: String = t
        .chars()
        .map(|c| if r#"<>:"/\|?*"#.contains(c) || c.is_control() { ' ' } else { c })
        .collect::<String>()
        .split_whitespace()
        .collect::<Vec<_>>()
        .join(" ");
    let cut: String = cleaned.chars().take(120).collect();
    cut.trim_end_matches(['.', ' ']).replace('%', "%%")
}

#[derive(Serialize, Clone, Default)]
#[serde(rename_all = "camelCase")]
struct Progress {
    id: String,
    status: String,
    #[serde(skip_serializing_if = "Option::is_none")]
    stage: Option<String>,
    #[serde(skip_serializing_if = "Option::is_none")]
    percent: Option<f64>,
    #[serde(skip_serializing_if = "Option::is_none")]
    downloaded: Option<f64>,
    #[serde(skip_serializing_if = "Option::is_none")]
    total: Option<f64>,
    #[serde(skip_serializing_if = "Option::is_none")]
    speed: Option<f64>,
    #[serde(skip_serializing_if = "Option::is_none")]
    eta: Option<f64>,
    #[serde(skip_serializing_if = "Option::is_none")]
    item: Option<u32>,
    #[serde(skip_serializing_if = "Option::is_none")]
    items: Option<u32>,
    #[serde(skip_serializing_if = "Option::is_none")]
    file: Option<String>,
    #[serde(skip_serializing_if = "Option::is_none")]
    message: Option<String>,
}

fn parse_num(s: &str) -> Option<f64> {
    s.trim().parse::<f64>().ok().filter(|n| n.is_finite())
}

fn handle_line(app: &AppHandle, id: &str, line: &str, last_file: &Arc<Mutex<Option<String>>>) {
    let line = line.trim();
    if let Some(rest) = line.strip_prefix("KEEPSY_DL|") {
        let p: Vec<&str> = rest.split('|').collect();
        if p.len() < 9 {
            return;
        }
        let downloaded = parse_num(p[1]);
        let total = parse_num(p[2]).or_else(|| parse_num(p[3]));
        let percent = match (downloaded, total) {
            (Some(d), Some(t)) if t > 0.0 => Some((d / t * 100.0).min(100.0)),
            _ => None,
        };
        let stage = if p[8].trim() == "none" { "audio" } else { "video" };
        let _ = app.emit(
            PROGRESS_EVENT,
            Progress {
                id: id.into(),
                status: if p[0] == "finished" { "finishing".into() } else { "downloading".into() },
                stage: Some(stage.into()),
                percent,
                downloaded,
                total,
                speed: parse_num(p[4]),
                eta: parse_num(p[5]),
                item: parse_num(p[6]).map(|n| n as u32),
                items: parse_num(p[7]).map(|n| n as u32),
                ..Default::default()
            },
        );
    } else if let Some(rest) = line.strip_prefix("KEEPSY_PP|") {
        let p: Vec<&str> = rest.split('|').collect();
        if p.first() == Some(&"started") {
            let _ = app.emit(
                PROGRESS_EVENT,
                Progress {
                    id: id.into(),
                    status: "processing".into(),
                    stage: p.get(1).map(|s| s.to_string()),
                    ..Default::default()
                },
            );
        }
    } else if let Some(rest) = line.strip_prefix("KEEPSY_FILE|") {
        *last_file.lock().unwrap() = Some(rest.to_string());
    }
}

#[tauri::command]
async fn start_download(app: AppHandle, state: State<'_, AppState>, req: DownloadRequest) -> Result<(), String> {
    let e = engine(&app, &state)?;
    std::fs::create_dir_all(&req.out_dir).map_err(|err| format!("Couldn't use that folder: {err}"))?;

    let mut cmd = ytdlp_command(&e);
    cmd.args(["--newline", "--progress", "--no-simulate", "--windows-filenames", "--no-mtime", "--embed-metadata"])
        // Streams (HLS/DASH) come in many small pieces: fetch 8 at once, like a download
        // manager's multiple connections. Measured ~7x faster than one at a time; 16 was
        // slower because servers start limiting.
        .args(["--concurrent-fragments", "8", "--retries", "10", "--fragment-retries", "10"])
        .args(["--progress-template",
            "download:KEEPSY_DL|%(progress.status)s|%(progress.downloaded_bytes)s|%(progress.total_bytes)s|%(progress.total_bytes_estimate)s|%(progress.speed)s|%(progress.eta)s|%(info.playlist_index)s|%(info.n_entries)s|%(info.vcodec)s"])
        .args(["--progress-template", "postprocess:KEEPSY_PP|%(progress.status)s|%(progress.postprocessor)s"])
        .args(["--print", "after_move:KEEPSY_FILE|%(filepath)s"])
        .arg("-P")
        .arg(&req.out_dir);

    let custom = req.title.as_deref().map(template_safe_title).filter(|t| !t.is_empty());
    let name = match &custom {
        // The id keeps two videos from the same page from overwriting each other.
        Some(t) => format!("{t} [%(id).40B].%(ext)s"),
        None => "%(title).150B [%(id)s].%(ext)s".to_string(),
    };
    add_headers(&mut cmd, &req.headers);
    if req.playlist {
        cmd.arg("--yes-playlist")
            .arg("-o")
            .arg(format!("%(playlist_title,playlist_id|Playlist).100B/%(playlist_index)03d - {name}"));
    } else {
        cmd.arg("--no-playlist").arg("-o").arg(&name);
    }

    if req.mode == "audio" {
        let fmt = req.audio_format.clone().unwrap_or_else(|| "mp3".into());
        cmd.args(["-f", "ba/b", "-x", "--audio-format", &fmt, "--audio-quality", "0", "--embed-thumbnail"]);
    } else {
        let sort = match req.height {
            Some(h) => format!("res:{h},vcodec:h264,acodec:aac"),
            None => "res,vcodec:h264,acodec:aac".to_string(),
        };
        cmd.args(["-f", "bv*+ba/b", "-S", &sort, "--merge-output-format", "mp4"]);
    }
    cmd.arg("--").arg(&req.url);
    cmd.stdin(Stdio::null()).stdout(Stdio::piped()).stderr(Stdio::piped());

    let mut child = cmd.spawn().map_err(|err| format!("Couldn't start the engine: {err}"))?;
    let id = req.id.clone();
    state.jobs.lock().unwrap().insert(id.clone(), child.id());

    let _ = app.emit(PROGRESS_EVENT, Progress { id: id.clone(), status: "starting".into(), ..Default::default() });

    let stdout = child.stdout.take().unwrap();
    let stderr = child.stderr.take().unwrap();
    let last_file: Arc<Mutex<Option<String>>> = Arc::new(Mutex::new(None));

    let (a1, id1, f1) = (app.clone(), id.clone(), last_file.clone());
    let out_thread = std::thread::spawn(move || {
        for line in BufReader::new(stdout).lines().map_while(Result::ok) {
            handle_line(&a1, &id1, &line, &f1);
        }
    });
    let (a2, id2, f2) = (app.clone(), id.clone(), last_file.clone());
    let err_thread = std::thread::spawn(move || {
        let mut collected = String::new();
        let mut reader = BufReader::new(stderr);
        let mut buf = String::new();
        loop {
            buf.clear();
            match reader.read_line(&mut buf) {
                Ok(0) | Err(_) => break,
                Ok(_) => {
                    if buf.starts_with("KEEPSY_") {
                        handle_line(&a2, &id2, &buf, &f2);
                    } else {
                        collected.push_str(&buf);
                    }
                }
            }
        }
        let mut rest = String::new();
        let _ = reader.read_to_string(&mut rest);
        collected + &rest
    });

    std::thread::spawn(move || {
        let status = child.wait();
        let _ = out_thread.join();
        let stderr_text = err_thread.join().unwrap_or_default();
        let state = app.state::<AppState>();
        state.jobs.lock().unwrap().remove(&id);
        let was_cancelled = state.cancelled.lock().unwrap().remove(&id);

        let file = last_file.lock().unwrap().clone();
        let progress = if was_cancelled {
            Progress { id, status: "cancelled".into(), ..Default::default() }
        } else if status.map(|s| s.success()).unwrap_or(false) {
            Progress { id, status: "done".into(), percent: Some(100.0), file, ..Default::default() }
        } else {
            Progress { id, status: "error".into(), message: Some(friendly_error(&stderr_text)), file, ..Default::default() }
        };
        let _ = app.emit(PROGRESS_EVENT, progress);
    });

    Ok(())
}

fn kill_tree(pid: u32) {
    let mut cmd = Command::new("taskkill");
    cmd.args(["/T", "/F", "/PID", &pid.to_string()]);
    #[cfg(windows)]
    cmd.creation_flags(CREATE_NO_WINDOW);
    let _ = cmd.output();
}

#[tauri::command]
fn cancel_download(state: State<'_, AppState>, id: String) -> Result<(), String> {
    let pid = state.jobs.lock().unwrap().get(&id).copied();
    if let Some(pid) = pid {
        state.cancelled.lock().unwrap().insert(id);
        kill_tree(pid);
    }
    Ok(())
}

// ---------------------------------------------------------------- engine maintenance

#[tauri::command]
async fn engine_version(app: AppHandle, state: State<'_, AppState>) -> Result<String, String> {
    let e = engine(&app, &state)?;
    tauri::async_runtime::spawn_blocking(move || exe_version(&e.ytdlp).ok_or_else(|| "Unknown".to_string()))
        .await
        .map_err(|e| e.to_string())?
}

#[tauri::command]
async fn update_engine(app: AppHandle, state: State<'_, AppState>) -> Result<String, String> {
    let e = engine(&app, &state)?;
    tauri::async_runtime::spawn_blocking(move || {
        let out = base_command(&e.ytdlp)
            .args(["-U"])
            .stdin(Stdio::null())
            .output()
            .map_err(|err| err.to_string())?;
        let text = String::from_utf8_lossy(&out.stdout).to_string() + &String::from_utf8_lossy(&out.stderr);
        if !out.status.success() && !text.to_lowercase().contains("up to date") {
            return Err(friendly_error(&text));
        }
        exe_version(&e.ytdlp).ok_or_else(|| "Unknown".to_string())
    })
    .await
    .map_err(|e| e.to_string())?
}

#[tauri::command]
fn path_exists(path: String) -> bool {
    Path::new(&path).exists()
}

/// Returns (once) a video the extension sent while Keepsy was starting.
#[tauri::command]
fn take_pending_external(state: State<'_, AppState>) -> Option<Value> {
    state.pending_external.lock().unwrap().take()
}

fn show_main_window(app: &AppHandle) {
    if let Some(w) = app.get_webview_window("main") {
        let _ = w.unminimize();
        let _ = w.show();
        let _ = w.set_focus();
    }
}

// ---------------------------------------------------------------- app

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    tauri::Builder::default()
        .plugin(tauri_plugin_single_instance::init(|app, args, _cwd| {
            if let Some(req) = bridge::request_from_args(&args) {
                let _ = app.emit(EXTERNAL_EVENT, req);
            }
            show_main_window(app);
        }))
        .plugin(tauri_plugin_opener::init())
        .plugin(tauri_plugin_dialog::init())
        .plugin(tauri_plugin_notification::init())
        .plugin(tauri_plugin_clipboard_manager::init())
        .plugin(tauri_plugin_process::init())
        .plugin(tauri_plugin_updater::Builder::new().build())
        .manage(AppState::default())
        .setup(|app| {
            // Started by the extension with a video? Keep it for the UI.
            let args: Vec<String> = std::env::args().collect();
            if let Some(req) = bridge::request_from_args(&args) {
                *app.state::<AppState>().pending_external.lock().unwrap() = Some(req);
            }
            // Prepare the engine copy and the browser bridge in the background.
            let handle = app.handle().clone();
            std::thread::spawn(move || {
                // Bridge first: it's instant, and the extension may be waiting for it.
                if let Ok(dir) = handle.path().app_local_data_dir() {
                    let _ = bridge::register(dir);
                }
                let state = handle.state::<AppState>();
                let _ = engine(&handle, &state);
            });
            Ok(())
        })
        .invoke_handler(tauri::generate_handler![
            fetch_info,
            start_download,
            cancel_download,
            engine_version,
            update_engine,
            path_exists,
            take_pending_external
        ])
        .run(tauri::generate_context!())
        .expect("error while running Keepsy");
}
