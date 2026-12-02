// Prevents additional console window on Windows in release, DO NOT REMOVE!!
#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]

fn main() {
    // Started by Chrome/Edge as the extension's bridge? Serve it without opening a window.
    if keepsy_lib::bridge::maybe_run_native_host() {
        return;
    }
    keepsy_lib::run()
}
