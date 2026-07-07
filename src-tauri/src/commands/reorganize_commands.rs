use crate::db::repository::Repository;
use crate::domain::audit;
use crate::domain::security::is_path_in_workspace;
use serde::{Deserialize, Serialize};
use std::fs;
use std::path::Path;
use tauri::State;

#[derive(Serialize, Deserialize, Clone)]
pub struct ReorgAction {
    pub file_name: String,
    pub original_path: String,
    pub target_path: String,
    pub status: String, // "ready", "needs_review", "conflict"
    pub reason: String, // Why it was proposed this way
}

#[derive(Serialize, Deserialize, Clone)]
pub struct ReorgPlan {
    pub source_path: String,
    pub actions: Vec<ReorgAction>,
}

#[derive(Serialize, Deserialize)]
pub struct ReorgResult {
    pub successful: usize,
    pub failed: Vec<String>,
}

#[tauri::command]
pub async fn plan_reorganization(
    source_path: String,
    workspace_root: String,
    repo: State<'_, std::sync::Arc<Repository>>,
) -> Result<ReorgPlan, String> {
    if !is_path_in_workspace(&source_path, &repo).await
        || !is_path_in_workspace(&workspace_root, &repo).await
    {
        return Err("Ruta no permitida (fuera del workspace).".to_string());
    }

    let source = Path::new(&source_path);
    if !source.is_dir() {
        return Err("La ruta origen no es un directorio válido.".to_string());
    }

    let settings = repo.load_app_settings().await.map_err(|e| e.to_string())?;
    let valid_types = &settings.valid_types;
    let custom_pattern = settings.custom_pattern_regex.as_deref();
    let mut actions = Vec::new();
    let entries = fs::read_dir(source).map_err(|e| e.to_string())?;

    let all_projects =
        crate::commands::reorg_helpers::get_all_projects(Path::new(&workspace_root), valid_types, custom_pattern);

    for entry in entries.flatten() {
        let file_name = entry.file_name().to_string_lossy().to_string();
        let original_path = entry.path().to_string_lossy().to_string();

        let is_valid = audit::validate_name(&file_name, valid_types, custom_pattern);

        // 1. Get Acronym if valid name (could be file or folder)
        let acronym = is_valid
            .as_ref()
            .and_then(|caps| caps.get("proyecto").map(|m| m.as_str()));

        // 2. Or get proposed acronym if invalid name
        let mut proposed_acronym = None;
        let mut new_name = file_name.clone();
        let mut confidence = "none".to_string();

        if is_valid.is_none() {
            let (proposed, conf) = audit::propose_correction(&file_name, valid_types);
            if let (Some(n), Some(c)) = (proposed, conf) {
                if c == "alta" || c == "media" {
                    new_name = n.clone();
                    confidence = c.clone();
                    let temp_caps = audit::validate_name(&n, valid_types, custom_pattern);
                    if let Some(caps) = temp_caps {
                        if let Some(ac) = caps.get("proyecto") {
                            proposed_acronym = Some(ac.as_str().to_string());
                        }
                    }
                }
            }
        }

        let ac_to_use = acronym.or(proposed_acronym.as_deref());

        // 3. Fuzzy Match against projects
        let target_project_path = crate::commands::reorg_helpers::fuzzy_match_project(
            &file_name,
            ac_to_use,
            &all_projects,
        );

        if let Some(target) = target_project_path {
            let final_target = target.join(&new_name).to_string_lossy().to_string();

            // Check if already exists in target
            let exists = Path::new(&final_target).exists();
            let mut final_status = "ready".to_string();
            let mut reason = if is_valid.is_some() {
                "Destino encontrado en el workspace actual.".to_string()
            } else {
                format!(
                    "Nombre corregido y proyecto encontrado (Confianza: {}).",
                    confidence
                )
            };

            if exists {
                final_status = "conflict".to_string();
                reason.push_str(
                    " [CONFLICTO: Ya existe un archivo/carpeta con este nombre en el destino]",
                );
            } else if is_valid.is_none() && confidence != "alta" {
                final_status = "needs_review".to_string();
            }

            actions.push(ReorgAction {
                file_name: new_name,
                original_path,
                target_path: final_target,
                status: final_status,
                reason,
            });
        } else {
            actions.push(ReorgAction {
                file_name: new_name,
                original_path,
                target_path: "".to_string(),
                status: "needs_review".to_string(),
                reason: "No se encontró un proyecto destino adecuado en el workspace.".to_string(),
            });
        }
    }

    Ok(ReorgPlan {
        source_path,
        actions,
    })
}

#[tauri::command]
pub async fn execute_reorganization(
    plan: ReorgPlan,
    repo: State<'_, std::sync::Arc<Repository>>,
) -> Result<ReorgResult, String> {
    let mut successful = 0;
    let mut failed = Vec::new();
    let batch_id = chrono::Local::now().format("%Y%m%d%H%M%S").to_string();

    for action in plan.actions {
        if action.status != "ready" {
            failed.push(action.original_path);
            continue;
        }

        if !is_path_in_workspace(&action.original_path, &repo).await
            || !is_path_in_workspace(&action.target_path, &repo).await
        {
            failed.push(action.original_path);
            continue;
        }

        let from = Path::new(&action.original_path);
        let to = Path::new(&action.target_path);

        if !from.exists() || to.exists() {
            failed.push(action.original_path);
            continue;
        }

        if let Some(parent) = to.parent() {
            if !parent.exists() {
                let _ = fs::create_dir_all(parent);
            }
        }

        if fs::rename(&from, &to).is_ok() {
            successful += 1;
            let _ = repo
                .log_operation(
                    &batch_id,
                    "reorganize_move",
                    Some(&action.original_path),
                    Some(&action.target_path),
                    None,
                )
                .await;
        } else {
            // Fallback for cross-device link or folders
            if from.is_dir() {
                let mut options = fs_extra::dir::CopyOptions::new();
                options.copy_inside = true;
                if fs_extra::dir::copy(&from, &to, &options).is_ok() {
                    let _ = fs::remove_dir_all(&from);
                    successful += 1;
                    let _ = repo
                        .log_operation(
                            &batch_id,
                            "reorganize_move_dir",
                            Some(&action.original_path),
                            Some(&action.target_path),
                            None,
                        )
                        .await;
                    continue;
                }
            } else {
                if fs::copy(&from, &to).is_ok() {
                    let _ = fs::remove_file(&from);
                    successful += 1;
                    let _ = repo
                        .log_operation(
                            &batch_id,
                            "reorganize_move_file",
                            Some(&action.original_path),
                            Some(&action.target_path),
                            None,
                        )
                        .await;
                    continue;
                }
            }
            failed.push(action.original_path);
        }
    }

    Ok(ReorgResult { successful, failed })
}
