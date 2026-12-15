//! LUMIR — Phase 2: kết nối USB thật (ADB) + truyền hình ảnh màn hình (screenrecord H.264 → WebCodecs).
//! Game Key Mapping: lưu JSON riêng nhiều profile (keymap.rs), chạm đa điểm qua touch_pointer (+ nhả ngón an toàn).
//! Điều khiển: phím điều hướng + chạm/vuốt/cuộn bằng chuột (evdev thời gian thực), tự xoay theo máy; chưa có bàn phím; LAN: bước 1 = kết nối bằng `adb connect IP:cổng` (chưa có ghép nối bằng mã).

mod adb;
mod commands;
mod ctl;
mod device;
mod h264;
mod input;
mod keymap;
mod scvideo;
mod stream;

use std::sync::Arc;

use tauri::{LogicalSize, Manager};
use tauri_plugin_updater::UpdaterExt;

#[derive(Default)]
struct PendingUpdate(std::sync::Mutex<Option<tauri_plugin_updater::Update>>);

#[derive(serde::Serialize)]
struct UpdateInfo {
    available: bool,
    current_version: String,
    version: Option<String>,
    body: Option<String>,
}

#[tauri::command]
async fn check_for_update(app: tauri::AppHandle, state: tauri::State<'_, PendingUpdate>) -> Result<UpdateInfo, String> {
    let update = app
        .updater_builder()
        .build()
        .map_err(|e| e.to_string())?
        .check()
        .await
        .map_err(|e| e.to_string())?;

    let current_version = app.package_info().version.to_string();
    match update {
        Some(update) => {
            let info = UpdateInfo {
                available: true,
                current_version: current_version.clone(),
                version: Some(update.version.clone()),
                body: update.body.clone(),
            };
            *state.0.lock().map_err(|_| "Không thể đọc trạng thái cập nhật")? = Some(update);
            Ok(info)
        }
        None => {
            *state.0.lock().map_err(|_| "Không thể đọc trạng thái cập nhật")? = None;
            Ok(UpdateInfo {
                available: false,
                current_version,
                version: None,
                body: None,
            })
        }
    }
}

#[tauri::command]
async fn install_pending_update(state: tauri::State<'_, PendingUpdate>) -> Result<(), String> {
    let update = state
        .0
        .lock()
        .map_err(|_| "Không thể đọc trạng thái cập nhật")?
        .clone()
        .ok_or_else(|| "Không có bản cập nhật đang chờ")?;

    update
        .download_and_install(|_, _| {}, || {})
        .await
        .map_err(|e| e.to_string())
}

/// Kích thước mặc định theo thiết kế là 1024x720; màn hình nhỏ (vd. 1366x768) thì thu lại cho vừa,
/// nhưng không nhỏ hơn mức tối thiểu 800x560 của giao diện.
fn fit_to_monitor(app: &tauri::App) {
    let Some(win) = app.get_webview_window("main") else { return };
    let Ok(Some(mon)) = win.current_monitor() else { return };
    let size = mon.size().to_logical::<f64>(mon.scale_factor());
    let w = 900f64.min(size.width - 48.0).max(900.0);
    let h = 560f64.min(size.height - 96.0).max(560.0);
    let _ = win.set_size(LogicalSize::new(w, h));
    let _ = win.center();
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    tauri::Builder::default()
        .plugin(tauri_plugin_updater::Builder::new().build())
        .setup(|app| {
            fit_to_monitor(app);

            let resource_dir = app.path().resource_dir().ok();
            let state = Arc::new(device::AppState::new(adb::Adb::locate(resource_dir.as_deref())));
            app.manage(state.clone());
            app.manage(PendingUpdate::default());
            app.manage(Arc::new(stream::Streams::default()));
            app.manage(Arc::new(input::Inputs::default()));
            // Game Key Mapping: một file JSON riêng trong thư mục dữ liệu của app (%APPDATA%\\com.lumir.desktop trên Windows).
            let data_dir = app.path().app_data_dir().unwrap_or_else(|_| std::env::temp_dir().join("lumir"));
            let export_dir = app.path().download_dir().unwrap_or_else(|_| data_dir.join("exports"));
            app.manage(Arc::new(keymap::KeymapStore::new(data_dir, export_dir)));
            commands::spawn_poller(app.handle().clone(), state);
            Ok(())
        })
        .invoke_handler(tauri::generate_handler![
            commands::adb_status,
            commands::list_devices,
            commands::connect_device,
            commands::connect_lan,
            commands::discover_lan,
            commands::disconnect_device,
            commands::restart_adb,
            commands::open_phone_window,
            commands::phone_context,
            commands::send_key,
            commands::input_key,
            commands::input_text,
            commands::input_copy,
            commands::touch_pointer,
            commands::touch_release_all,
            commands::foreground_app,
            keymap::keymap_load,
            keymap::keymap_save,
            keymap::keymap_export,
            commands::touch_event,
            commands::touch_scroll,
            commands::fit_phone_window,
            commands::start_stream,
            commands::stop_stream,
            commands::set_always_on_top,
            commands::set_fullscreen,
            commands::focus_main_window,
            commands::ping,
            check_for_update,
            install_pending_update,
        ])
        .run(tauri::generate_context!())
        .expect("không thể khởi chạy ứng dụng LUMIR");
}