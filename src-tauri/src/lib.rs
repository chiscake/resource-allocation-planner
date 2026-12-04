use std::fs;
use std::path::PathBuf;
use tauri::{AppHandle, Manager};

fn appsettings_path(app: &AppHandle) -> Result<PathBuf, String> {
    let dir = app
        .path()
        .app_config_dir()
        .map_err(|e| format!("app_config_dir: {e}"))?;
    Ok(dir.join("appsettings.json"))
}

#[tauri::command]
fn read_runtime_appsettings(app: AppHandle) -> Result<Option<String>, String> {
    let path = appsettings_path(&app)?;
    if !path.exists() {
        return Ok(None);
    }
    fs::read_to_string(&path).map(Some).map_err(|e| e.to_string())
}

#[tauri::command]
fn write_runtime_appsettings(app: AppHandle, contents: String) -> Result<(), String> {
    let path = appsettings_path(&app)?;
    if let Some(parent) = path.parent() {
        fs::create_dir_all(parent).map_err(|e| e.to_string())?;
    }
    fs::write(&path, contents).map_err(|e| e.to_string())
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    tauri::Builder::default()
        .plugin(tauri_plugin_opener::init())
        .invoke_handler(tauri::generate_handler![
            read_runtime_appsettings,
            write_runtime_appsettings
        ])
        .run(tauri::generate_context!())
        .expect("error while running tauri application");
}
