use tauri::{
    menu::{Menu, MenuItem},
    tray::{MouseButton, MouseButtonState, TrayIconBuilder, TrayIconEvent},
    AppHandle, Manager,
};

fn dispatch_media_key(app: &AppHandle, action: &str) {
    if let Some(window) = app.get_webview_window("main") {
        let script = format!(
            "window.dispatchEvent(new CustomEvent('ntlt:media-key', {{ detail: '{}' }}))",
            action
        );
        let _ = window.eval(&script);
    }
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    tauri::Builder::default()
        .setup(|app| {
            let show_item = MenuItem::with_id(app, "show", "Show / Hide Window", true, None::<&str>)?;
            let play_item = MenuItem::with_id(app, "playpause", "Play / Pause", true, None::<&str>)?;
            let next_item = MenuItem::with_id(app, "next", "Next Track", true, None::<&str>)?;
            let prev_item = MenuItem::with_id(app, "prev", "Previous Track", true, None::<&str>)?;
            let reload_item = MenuItem::with_id(app, "reload", "Check for Latest Update", true, None::<&str>)?;
            let quit_item = MenuItem::with_id(app, "quit", "Quit", true, None::<&str>)?;
            let tray_menu = Menu::with_items(
                app,
                &[&show_item, &play_item, &next_item, &prev_item, &reload_item, &quit_item],
            )?;

            if let Some(icon) = app.default_window_icon().cloned() {
                let _ = TrayIconBuilder::new()
                    .icon(icon)
                    .menu(&tray_menu)
                    .on_menu_event(|app, event| match event.id.as_ref() {
                        "quit" => app.exit(0),
                        "show" => {
                            if let Some(window) = app.get_webview_window("main") {
                                if window.is_visible().unwrap_or(true) {
                                    let _ = window.hide();
                                } else {
                                    let _ = window.show();
                                    let _ = window.set_focus();
                                }
                            }
                        }
                        "playpause" => dispatch_media_key(app, "playpause"),
                        "next" => dispatch_media_key(app, "next"),
                        "prev" => dispatch_media_key(app, "prev"),
                        "reload" => {
                            if let Some(window) = app.get_webview_window("main") {
                                let _ = window.eval("window.location.reload()");
                            }
                        }
                        _ => {}
                    })
                    .on_tray_icon_event(|tray, event| {
                        if let TrayIconEvent::Click {
                            button: MouseButton::Left,
                            button_state: MouseButtonState::Up,
                            ..
                        } = event
                        {
                            let app = tray.app_handle();
                            if let Some(window) = app.get_webview_window("main") {
                                let _ = window.show();
                                let _ = window.set_focus();
                            }
                        }
                    })
                    .build(app);
            }

            #[cfg(desktop)]
            {
                use tauri_plugin_global_shortcut::{
                    Code, GlobalShortcutExt, Modifiers, Shortcut, ShortcutState,
                };

                let _ = app.handle().plugin(
                    tauri_plugin_global_shortcut::Builder::new()
                        .with_handler(|app, shortcut, event| {
                            if event.state() == ShortcutState::Pressed {
                                if shortcut.matches(None::<Modifiers>, Code::MediaPlayPause) {
                                    dispatch_media_key(app, "playpause");
                                } else if shortcut.matches(None::<Modifiers>, Code::MediaTrackNext) {
                                    dispatch_media_key(app, "next");
                                } else if shortcut.matches(None::<Modifiers>, Code::MediaTrackPrevious) {
                                    dispatch_media_key(app, "prev");
                                }
                            }
                        })
                        .build(),
                );

                let _ = app
                    .global_shortcut()
                    .register(Shortcut::new(None, Code::MediaPlayPause));
                let _ = app
                    .global_shortcut()
                    .register(Shortcut::new(None, Code::MediaTrackNext));
                let _ = app
                    .global_shortcut()
                    .register(Shortcut::new(None, Code::MediaTrackPrevious));
            }

            Ok(())
        })
        .run(tauri::generate_context!())
        .expect("error while running tauri application");
}
