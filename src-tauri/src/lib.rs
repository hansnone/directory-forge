pub mod commands;
pub mod db;
pub mod domain;

use db::repository::Repository;
use std::sync::Arc;
use tauri::Manager;

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    tauri::Builder::default()
        .plugin(tauri_plugin_shell::init())
        .setup(|app| {
            let app_handle = app.handle().clone();
            tauri::async_runtime::block_on(async move {
                let data_dir = match app_handle.path().app_data_dir() {
                    Ok(dir) => dir,
                    Err(e) => {
                        tauri_plugin_dialog::DialogExt::dialog(&app_handle)
                            .message(format!("Error obteniendo el directorio de datos: {}", e))
                            .title("Error Crítico")
                            .blocking_show();
                        std::process::exit(1);
                    }
                };

                if let Err(e) = std::fs::create_dir_all(&data_dir) {
                    tauri_plugin_dialog::DialogExt::dialog(&app_handle)
                        .message(format!("Error creando el directorio de datos: {}", e))
                        .title("Error Crítico")
                        .blocking_show();
                    std::process::exit(1);
                }

                let db_path = format!(
                    "sqlite://{}?mode=rwc",
                    data_dir.join("directory_forge.sqlite").to_string_lossy()
                );
                let pool = match db::schema::init_db(&db_path).await {
                    Ok(p) => p,
                    Err(e) => {
                        tauri_plugin_dialog::DialogExt::dialog(&app_handle)
                            .message(format!("Fallo al inicializar la base de datos:\n{}", e))
                            .title("Error de Base de Datos")
                            .blocking_show();
                        std::process::exit(1);
                    }
                };

                let repo = Arc::new(Repository::new(pool));
                app_handle.manage(repo);
            });
            Ok(())
        })
        .plugin(tauri_plugin_dialog::init())
        .plugin(tauri_plugin_opener::init())
        .plugin(tauri_plugin_fs::init())
        .invoke_handler(tauri::generate_handler![
            commands::project_commands::update_app_settings,
            commands::project_commands::get_app_settings,
            commands::reorganize_commands::plan_reorganization,
            commands::reorganize_commands::execute_reorganization,
            commands::project_commands::move_files_batch,
            commands::project_commands::delete_files_batch,
            commands::project_commands::get_dashboard_stats,
            commands::project_commands::create_project_structure,
            commands::project_commands::suggest_acronyms,
            commands::project_commands::generate_name,
            commands::project_commands::audit_directory,
            commands::project_commands::execute_batch_rename,
            commands::project_commands::get_categories,
            commands::project_commands::get_subcategories,
            commands::project_commands::get_used_acronyms,
            commands::project_commands::get_recent_projects,
            commands::project_commands::get_operations_log,
            commands::project_commands::list_templates,
            commands::project_commands::save_custom_template,
            commands::project_commands::delete_custom_template,
            commands::project_commands::open_path,
            commands::project_commands::list_directory,
            commands::project_commands::rename_single_file,
            commands::project_commands::search_projects,
            commands::project_commands::get_project_status,
            commands::project_commands::create_today_session,
            commands::project_commands::duplicate_skeleton,
            commands::project_commands::get_app_stats,
            commands::project_commands::revert_operation,
            commands::project_commands::revert_batch_operation,
            commands::stats_commands::get_workspace_stats,
            commands::project_commands::export_history_csv,
        ])
        .run(tauri::generate_context!())
        .expect("error while running tauri application");
}
