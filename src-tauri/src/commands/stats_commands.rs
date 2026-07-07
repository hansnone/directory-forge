use crate::db::repository::Repository;
use crate::domain::audit;
use crate::domain::security::is_path_in_workspace;
use serde::Serialize;
use std::path::Path;
use tauri::State;
use walkdir::WalkDir;

#[derive(Serialize)]
pub struct WorkspaceStats {
    pub total_projects: usize,
    pub invalid_files_count: usize,
    pub total_size_bytes: u64,
}

#[tauri::command]
pub async fn get_workspace_stats(
    workspace_root: String,
    repo: State<'_, std::sync::Arc<Repository>>,
) -> Result<WorkspaceStats, String> {
    if !is_path_in_workspace(&workspace_root, &repo).await {
        return Err("Ruta fuera del workspace permitido.".to_string());
    }

    let settings = repo.load_app_settings().await.map_err(|e| e.to_string())?;
    let valid_types = &settings.valid_types;
    let custom_regex = settings.custom_pattern_regex.clone();
    let root = Path::new(&workspace_root);

    if !root.exists() || !root.is_dir() {
        return Err("El workspace configurado no es válido.".into());
    }

    let mut total_projects = 0;
    let mut invalid_files_count = 0;
    let mut total_size_bytes = 0;

    // Fast non-blocking task for WalkDir so we don't block Tauri async runtime
    let root_path = root.to_path_buf();
    let valid_types_clone = valid_types.clone();

    let stats = tokio::task::spawn_blocking(move || {
        let custom_pattern = custom_regex.as_deref();
        // Only go up to depth 3 to find projects (Root -> Cat -> Subcat -> Proj)
        // Projects are depth 3. Files inside projects are depth > 3.
        for entry in WalkDir::new(&root_path).into_iter().filter_map(|e| e.ok()) {
            let depth = entry.depth();

            if entry.file_type().is_dir() && depth == 3 {
                let name = entry.file_name().to_string_lossy().to_string();
                if audit::validate_name(&name, &valid_types_clone, custom_pattern).is_some() {
                    total_projects += 1;
                }
            } else if entry.file_type().is_file() {
                if let Ok(metadata) = entry.metadata() {
                    total_size_bytes += metadata.len();
                }

                // Only count invalid files inside projects (depth > 3)
                if depth > 3 {
                    let name = entry.file_name().to_string_lossy().to_string();
                    // Ignore hidden files like .DS_Store
                    if !name.starts_with('.')
                        && audit::validate_name(&name, &valid_types_clone, custom_pattern).is_none()
                    {
                        invalid_files_count += 1;
                    }
                }
            }
        }
        WorkspaceStats {
            total_projects,
            invalid_files_count,
            total_size_bytes,
        }
    })
    .await
    .map_err(|e| e.to_string())?;

    Ok(stats)
}
