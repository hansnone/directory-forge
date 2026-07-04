pub mod domain;
pub mod db;
pub mod commands;

use std::sync::Arc;
use db::repository::Repository;
use tauri::Manager;

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    tauri::Builder::default()
        .setup(|app| {
            tauri::async_runtime::block_on(async move {
                let db_path = "sqlite://directory_forge.sqlite?mode=rwc";
                let pool = db::schema::init_db(db_path).await.expect("Failed to initialize database");
                let repo = Arc::new(Repository::new(pool));
                app.manage(repo);
            });
            Ok(())
        })
        .plugin(tauri_plugin_dialog::init())
        .plugin(tauri_plugin_opener::init())
        .invoke_handler(tauri::generate_handler![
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
        ])
        .run(tauri::generate_context!())
        .expect("error while running tauri application");
}
