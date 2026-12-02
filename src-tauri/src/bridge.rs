//! Browser bridge: lets the "Keepsy for Chrome" extension hand videos to Keepsy.
//!
//! How it works
//! 1. On every start, Keepsy registers itself as a Chrome/Edge/Brave "native messaging host"
//!    (a small JSON manifest + one registry key per browser, all under HKCU, no admin needed).
//! 2. When the extension sends a message, the browser starts `Keepsy.exe chrome-extension://<id>/`.
//!    In that mode Keepsy does not open a window: it reads the message from stdin, answers on
//!    stdout, and relaunches itself with `--keepsy-add <hex json>`.
//! 3. The single-instance plugin forwards that to the running Keepsy window (or a new one starts),
//!    which shows the download card for the video.

use std::io::{Read, Write};
use std::path::PathBuf;
use std::process::Command;

use serde_json::{json, Value};

pub const HOST_NAME: &str = "studio.shachin.keepsy";
pub const ADD_FLAG: &str = "--keepsy-add";

/// Extension IDs allowed to talk to Keepsy. The first is the development/unpacked build
/// (fixed by the `key` in extension/manifest.json). Store IDs get added once published.
pub const ALLOWED_EXTENSION_IDS: &[&str] = &["galdgmlanleebajgnokdhamgcpihcjjc"];

#[cfg(windows)]
use std::os::windows::process::CommandExt;

// ---------------------------------------------------------------- tiny hex codec

pub fn hex_encode(s: &str) -> String {
    s.bytes().map(|b| format!("{b:02x}")).collect()
}

pub fn hex_decode(s: &str) -> Option<String> {
    if s.len() % 2 != 0 {
        return None;
    }
    let bytes: Option<Vec<u8>> = (0..s.len())
        .step_by(2)
        .map(|i| u8::from_str_radix(&s[i..i + 2], 16).ok())
        .collect();
    String::from_utf8(bytes?).ok()
}

/// Finds `--keepsy-add <hex>` in an argument list and returns the decoded request.
pub fn request_from_args(args: &[String]) -> Option<Value> {
    let i = args.iter().position(|a| a == ADD_FLAG)?;
    let raw = hex_decode(args.get(i + 1)?)?;
    serde_json::from_str::<Value>(&raw).ok()
}

// ---------------------------------------------------------------- host mode

/// If the browser started us as a native messaging host, serve it and return true.
pub fn maybe_run_native_host() -> bool {
    let args: Vec<String> = std::env::args().collect();
    let Some(origin) = args.iter().skip(1).find(|a| a.starts_with("chrome-extension://")) else {
        return false;
    };
    let allowed = ALLOWED_EXTENSION_IDS
        .iter()
        .any(|id| origin.trim_end_matches('/') == format!("chrome-extension://{id}"));
    if !allowed {
        return true; // not our extension: say nothing, exit
    }

    let mut stdin = std::io::stdin().lock();
    let mut stdout = std::io::stdout().lock();
    loop {
        let mut len = [0u8; 4];
        if stdin.read_exact(&mut len).is_err() {
            break;
        }
        let n = u32::from_le_bytes(len) as usize;
        if n == 0 || n > 8 * 1024 * 1024 {
            break;
        }
        let mut buf = vec![0u8; n];
        if stdin.read_exact(&mut buf).is_err() {
            break;
        }
        let reply = match serde_json::from_slice::<Value>(&buf) {
            Ok(msg) => handle_message(&msg),
            Err(_) => json!({ "ok": false, "error": "Bad message" }),
        };
        let out = reply.to_string().into_bytes();
        if stdout.write_all(&(out.len() as u32).to_le_bytes()).is_err()
            || stdout.write_all(&out).is_err()
            || stdout.flush().is_err()
        {
            break;
        }
    }
    true
}

fn handle_message(msg: &Value) -> Value {
    let version = env!("CARGO_PKG_VERSION");
    match msg.get("type").and_then(|t| t.as_str()) {
        Some("ping") => json!({ "ok": true, "app": "Keepsy", "version": version }),
        Some("download") => {
            let Some(payload) = msg.get("payload") else {
                return json!({ "ok": false, "error": "Nothing to download" });
            };
            match launch_with_request(payload) {
                Ok(()) => json!({ "ok": true, "version": version }),
                Err(e) => json!({ "ok": false, "error": e }),
            }
        }
        _ => json!({ "ok": false, "error": "Unknown message" }),
    }
}

fn launch_with_request(payload: &Value) -> Result<(), String> {
    let exe = std::env::current_exe().map_err(|e| e.to_string())?;
    let arg = hex_encode(&payload.to_string());
    let spawn = |flags: u32| {
        let mut cmd = Command::new(&exe);
        cmd.arg(ADD_FLAG).arg(&arg);
        #[cfg(windows)]
        cmd.creation_flags(flags);
        #[cfg(not(windows))]
        let _ = flags;
        cmd.spawn()
    };
    // Browsers run native hosts inside a job that is closed when the host exits.
    // Break away from it so a freshly started Keepsy window survives.
    const CREATE_BREAKAWAY_FROM_JOB: u32 = 0x0100_0000;
    const DETACHED_PROCESS: u32 = 0x0000_0008;
    spawn(CREATE_BREAKAWAY_FROM_JOB | DETACHED_PROCESS)
        .or_else(|_| spawn(DETACHED_PROCESS))
        .map(|_| ())
        .map_err(|e| format!("Couldn't open Keepsy: {e}"))
}

// ---------------------------------------------------------------- registration

/// Registry keys (under HKCU) where Chromium browsers look for native hosts.
const BROWSER_KEYS: &[&str] = &[
    r"Software\Google\Chrome\NativeMessagingHosts",
    r"Software\Microsoft\Edge\NativeMessagingHosts",
    r"Software\BraveSoftware\Brave-Browser\NativeMessagingHosts",
    r"Software\Chromium\NativeMessagingHosts",
];

/// Writes the host manifest and registry keys. Safe to run on every start.
#[cfg(windows)]
pub fn register(data_dir: PathBuf) -> Result<(), String> {
    use winreg::enums::HKEY_CURRENT_USER;
    use winreg::RegKey;

    let exe = std::env::current_exe().map_err(|e| e.to_string())?;
    std::fs::create_dir_all(&data_dir).map_err(|e| e.to_string())?;
    let manifest_path = data_dir.join("native-host.json");
    let manifest = json!({
        "name": HOST_NAME,
        "description": "Keepsy, by Shachin Studio",
        "path": exe,
        "type": "stdio",
        "allowed_origins": ALLOWED_EXTENSION_IDS
            .iter()
            .map(|id| format!("chrome-extension://{id}/"))
            .collect::<Vec<_>>(),
    });
    let text = serde_json::to_string_pretty(&manifest).map_err(|e| e.to_string())?;
    if std::fs::read_to_string(&manifest_path).ok().as_deref() != Some(text.as_str()) {
        std::fs::write(&manifest_path, &text).map_err(|e| e.to_string())?;
    }

    let hkcu = RegKey::predef(HKEY_CURRENT_USER);
    for base in BROWSER_KEYS {
        if let Ok((key, _)) = hkcu.create_subkey(format!(r"{base}\{HOST_NAME}")) {
            let _ = key.set_value("", &manifest_path.to_string_lossy().to_string());
        }
    }
    Ok(())
}

#[cfg(not(windows))]
pub fn register(_data_dir: PathBuf) -> Result<(), String> {
    Ok(())
}
