use crate::db::repository::Repository;
use crate::domain::security::{is_path_in_workspace, is_safe_path};
use crate::domain::{acronyms, audit, naming, structure};
use serde::{Deserialize, Serialize};
use std::fs;
use std::path::Path;
use tauri::State;

/// Basic heuristic to prevent accidental path traversal.
/// This is not a real sandbox, but rather a simple safeguard against malformed inputs,
/// as the application fundamentally relies on native file dialogs and has full FS access.

#[derive(Serialize)]
pub struct AuditResult {
    pub file_name: String,
    pub path: String,
    pub is_valid: bool,
    pub proposed_name: Option<String>,
    pub confidence: Option<String>,
}

#[tauri::command]
pub async fn create_project_structure(
    base_path: String,
    category_name: String,
    subcategory_name: String,
    project_name: String,
    acronym: Option<String>,
    subfolders: Option<Vec<String>>,
    repo: tauri::State<'_, std::sync::Arc<Repository>>,
) -> Result<Vec<String>, String> {
    if !is_path_in_workspace(&base_path, &repo).await
        || !is_safe_path(&category_name)
        || !is_safe_path(&subcategory_name)
        || !is_safe_path(&project_name)
    {
        return Err("Ruta no permitida (path traversal o fuera del workspace).".to_string());
    }
    let base = Path::new(&base_path);
    let _ = structure::ensure_global_resources(base);

    // Validar acrónimo antes de hacer nada (^[A-Z0-9]{1,5}$, igual que Python)
    if let Some(ref acr) = acronym {
        let re = regex::Regex::new(r"^[A-Z0-9]{1,5}$").unwrap();
        if !re.is_match(acr) {
            return Err(format!(
                "Acrónimo inválido: '{}'. Debe contener solo letras mayúsculas y números, entre 1 y 5 caracteres.",
                acr
            ));
        }
    }

    // 1. resolve category
    let (cat, _) = structure::resolve_category_container(base, &category_name)?;
    let cat_path = base.join(&cat);

    // 2. resolve subcategory
    let (subcat, _) = structure::resolve_subcategory(&cat_path, &subcategory_name)?;
    let subcat_path = cat_path.join(&subcat);

    // 3. saneo del nombre del proyecto: solo quitar caracteres prohibidos en Windows,
    //    preservando mayúsculas, guiones y el formato original (igual que Python v4.1)
    let forbidden = regex::Regex::new(r#"[\\/:*?"<>|]"#).unwrap();
    let proj_slug = forbidden.replace_all(project_name.trim(), "_");
    let proj_slug = proj_slug.trim_matches(|c| c == ' ' || c == '.').to_string();
    if proj_slug.is_empty() {
        return Err("El nombre del proyecto no es válido.".to_string());
    }
    let proj_path = subcat_path.join(&proj_slug);

    let subfolder_refs: Vec<&str>;
    let custom_subs: Vec<String>;
    let default_subfolders: Vec<&str>;

    let subfolders_to_create: &[&str] = if let Some(ref custom) = subfolders {
        custom_subs = custom.clone();
        subfolder_refs = custom_subs.iter().map(|s| s.as_str()).collect();
        &subfolder_refs
    } else {
        default_subfolders = vec![
            "01_Material_Bruto",
            "02_Proyecto_Edicion",
            "03_Clips",
            "04_Exportaciones",
        ];
        subfolder_refs = default_subfolders.clone();
        &subfolder_refs
    };

    let (created, _) =
        structure::create_structure(&proj_path, subfolders_to_create).map_err(|e| e.to_string())?;

    let _ = repo
        .log_operation(
            "create_batch",
            "create_structure",
            None,
            Some(&proj_path.to_string_lossy()),
            Some(&format!("Created {} folders", created.len())),
        )
        .await;

    let _ = repo
        .add_recent_project(&proj_path.to_string_lossy(), Some(&cat), Some(&subcat))
        .await;

    if let Some(acr) = acronym {
        let _ = repo
            .assign_acronym(&proj_path.to_string_lossy(), &acr)
            .await;
    }

    // Execute post-creation hook
    if let Ok(settings) = repo.load_app_settings().await {
        if let Some(script) = settings.post_creation_script {
            if !script.trim().is_empty() {
                // Determine shell based on OS
                #[cfg(target_os = "windows")]
                let shell = "cmd";
                #[cfg(target_os = "windows")]
                let flag = "/C";

                #[cfg(not(target_os = "windows"))]
                let shell = "sh";
                #[cfg(not(target_os = "windows"))]
                let flag = "-c";

                let _ = std::process::Command::new(shell)
                    .arg(flag)
                    .arg(&script)
                    .env("PROJECT_PATH", proj_path.to_string_lossy().to_string())
                    .env("PROJECT_NAME", proj_slug)
                    .spawn();
            }
        }
    }

    Ok(created
        .into_iter()
        .map(|p| p.to_string_lossy().to_string())
        .collect())
}

#[tauri::command]
pub async fn suggest_acronyms(
    text: String,
    length: u8,
    existing: Vec<String>,
) -> Result<Vec<String>, String> {
    let existing_set = existing.into_iter().collect();
    let suggestions =
        acronyms::generate_acronym_suggestions(&text, length as usize, Some(existing_set));
    Ok(suggestions)
}

#[tauri::command]
pub async fn generate_name(
    project: String,
    description: String,
    tipo: String,
    ext: String,
    version: Option<String>,
    date: Option<String>,
    repo: tauri::State<'_, std::sync::Arc<Repository>>,
) -> Result<String, String> {
    let settings = repo.load_app_settings().await.map_err(|e| e.to_string())?;
    naming::generate_name(
        &project,
        &description,
        &tipo,
        &ext,
        version.as_deref(),
        date.as_deref(),
        &settings.valid_types,
    )
}

#[tauri::command]
pub async fn audit_directory(
    path: String,
    repo: tauri::State<'_, std::sync::Arc<Repository>>,
) -> Result<Vec<AuditResult>, String> {
    if !is_path_in_workspace(&path, &repo).await {
        return Err("Ruta no permitida (fuera de workspace).".to_string());
    }
    let dir = Path::new(&path);
    if !dir.is_dir() {
        return Err("Path is not a directory".to_string());
    }

    let settings = repo.load_app_settings().await.map_err(|e| e.to_string())?;
    let valid_types = &settings.valid_types;
    let custom_pattern = settings.custom_pattern_regex.as_deref();

    let mut results = Vec::new();
    let entries = fs::read_dir(dir).map_err(|e| e.to_string())?;

    for entry in entries.flatten() {
        if let Ok(file_type) = entry.file_type() {
            if file_type.is_file() {
                let file_name = entry.file_name().to_string_lossy().to_string();
                let is_valid = audit::validate_name(&file_name, valid_types, custom_pattern).is_some();
                let (proposed_name, confidence) = if !is_valid {
                    audit::propose_correction(&file_name, valid_types)
                } else {
                    (None, None)
                };

                results.push(AuditResult {
                    file_name,
                    path: entry.path().to_string_lossy().to_string(),
                    is_valid,
                    proposed_name,
                    confidence,
                });
            }
        }
    }

    Ok(results)
}

#[derive(Serialize)]
pub struct BatchRenameResult {
    pub successful: usize,
    pub failed: Vec<String>,
}

#[tauri::command]
pub async fn execute_batch_rename(
    renames: Vec<(String, String)>,
    repo: State<'_, std::sync::Arc<Repository>>,
) -> Result<BatchRenameResult, String> {
    let mut successful = 0;
    let mut failed = Vec::new();
    let batch_id = chrono::Local::now().format("%Y%m%d%H%M%S").to_string();

    for (old_path_str, new_name) in &renames {
        if !is_path_in_workspace(old_path_str, &repo).await || !is_safe_path(new_name) {
            failed.push(old_path_str.clone());
            continue;
        }
        let old = Path::new(&old_path_str);
        if old.exists() {
            if let Some(parent) = old.parent() {
                let new_path = parent.join(&new_name);
                if !new_path.exists() {
                    if fs::rename(&old, &new_path).is_ok() {
                        successful += 1;
                        let _ = repo
                            .log_operation(
                                &batch_id,
                                "rename",
                                Some(old_path_str),
                                Some(&new_path.to_string_lossy()),
                                None,
                            )
                            .await;
                    } else {
                        failed.push(old_path_str.clone());
                    }
                } else {
                    failed.push(old_path_str.clone());
                }
            } else {
                failed.push(old_path_str.clone());
            }
        } else {
            failed.push(old_path_str.clone());
        }
    }
    Ok(BatchRenameResult { successful, failed })
}

#[tauri::command]
pub async fn get_categories(
    base_path: String,
    repo: tauri::State<'_, std::sync::Arc<Repository>>,
) -> Result<Vec<String>, String> {
    if !is_path_in_workspace(&base_path, &repo).await {
        return Err("Ruta no permitida (path traversal o fuera de workspace).".to_string());
    }
    let base = Path::new(&base_path);
    structure::get_existing_categories(base).map_err(|e| e.to_string())
}

#[tauri::command]
pub async fn get_subcategories(
    base_path: String,
    category_name: String,
    repo: tauri::State<'_, std::sync::Arc<Repository>>,
) -> Result<Vec<String>, String> {
    if !is_path_in_workspace(&base_path, &repo).await || !is_safe_path(&category_name) {
        return Err("Ruta no permitida.".to_string());
    }
    let base = Path::new(&base_path);
    if let Ok((cat, _)) = structure::resolve_category_container(base, &category_name) {
        let cat_path = base.join(&cat);
        return structure::get_existing_subcategories(&cat_path).map_err(|e| e.to_string());
    }
    Ok(vec![])
}

/// Escanea recursivamente la categoría y devuelve los acrónimos ya asignados.
/// Replica la lógica de `recopilar_acronimos_existentes` de Python v4.1.
#[tauri::command]
pub async fn get_used_acronyms(
    base_path: String,
    category_name: String,
    repo: tauri::State<'_, std::sync::Arc<Repository>>,
) -> Result<Vec<String>, String> {
    if !is_path_in_workspace(&base_path, &repo).await || !is_safe_path(&category_name) {
        return Err("Ruta no permitida.".to_string());
    }
    use crate::domain::audit::validate_name;
    let base = Path::new(&base_path);
    let (cat, _) = structure::resolve_category_container(base, &category_name).map_err(|e| e)?;
    let cat_path = base.join(&cat);

    let settings = repo.load_app_settings().await.map_err(|e| e.to_string())?;
    let valid_types = &settings.valid_types;
    let custom_pattern = settings.custom_pattern_regex.as_deref();

    let mut acronyms_found = std::collections::HashSet::new();

    fn walk(
        dir: &Path,
        found: &mut std::collections::HashSet<String>,
        depth: u32,
        valid_types: &[String],
        custom_pattern: Option<&str>,
    ) {
        if depth > 10 {
            return;
        }
        if let Ok(entries) = fs::read_dir(dir) {
            for entry in entries.flatten() {
                if let Ok(file_type) = entry.file_type() {
                    if file_type.is_symlink() {
                        continue;
                    }
                    let path = entry.path();
                    if file_type.is_dir() {
                        walk(&path, found, depth + 1, valid_types, custom_pattern);
                    } else if let Some(name) = path.file_name().and_then(|n| n.to_str()) {
                        if let Some(caps) = validate_name(name, valid_types, custom_pattern) {
                            if let Some(acr) = caps.get("proyecto") {
                                found.insert(acr.clone());
                            }
                        }
                    }
                }
            }
        }
    }

    walk(&cat_path, &mut acronyms_found, 0, valid_types, custom_pattern);
    let mut result: Vec<String> = acronyms_found.into_iter().collect();
    result.sort();
    Ok(result)
}

// --- App Settings ---

#[tauri::command]
pub async fn get_app_settings(
    repo: State<'_, std::sync::Arc<Repository>>,
) -> Result<crate::domain::settings::AppSettings, String> {
    repo.load_app_settings().await.map_err(|e| e.to_string())
}

#[tauri::command]
pub async fn update_app_settings(
    settings: crate::domain::settings::AppSettings,
    repo: State<'_, std::sync::Arc<Repository>>,
) -> Result<(), String> {
    repo.save_app_settings(&settings)
        .await
        .map_err(|e| e.to_string())
}

// ── Bloque A: Comandos de creación y estructura ─────────────────────────────────

#[derive(Serialize)]
pub struct RecentProject {
    pub id: i64,
    pub project_path: String,
    pub category: Option<String>,
    pub subcategory: Option<String>,
    pub last_opened_at: String,
}

#[derive(Serialize)]
pub struct OperationLog {
    pub id: i64,
    pub batch_id: String,
    pub action: String,
    pub path_before: Option<String>,
    pub path_after: Option<String>,
    pub detail: Option<String>,
    pub created_at: String,
    pub reverted: bool,
}

#[derive(Serialize)]
pub struct Template {
    pub id: i64,
    pub name: String,
    pub folders: Vec<String>,
}

#[tauri::command]
pub async fn get_recent_projects(
    limit: Option<i64>,
    repo: State<'_, std::sync::Arc<Repository>>,
) -> Result<Vec<RecentProject>, String> {
    let rows = repo
        .get_recent_projects(limit.unwrap_or(10))
        .await
        .map_err(|e| e.to_string())?;
    Ok(rows
        .into_iter()
        .map(
            |(id, project_path, category, subcategory, last_opened_at)| RecentProject {
                id,
                project_path,
                category,
                subcategory,
                last_opened_at,
            },
        )
        .collect())
}

#[tauri::command]
pub async fn get_operations_log(
    limit: Option<i64>,
    repo: State<'_, std::sync::Arc<Repository>>,
) -> Result<Vec<OperationLog>, String> {
    let rows = repo
        .get_operations_log(limit.unwrap_or(100))
        .await
        .map_err(|e| e.to_string())?;
    Ok(rows
        .into_iter()
        .map(
            |(id, batch_id, action, path_before, path_after, detail, created_at, reverted)| {
                OperationLog {
                    id,
                    batch_id,
                    action,
                    path_before,
                    path_after,
                    detail,
                    created_at,
                    reverted: reverted == 1,
                }
            },
        )
        .collect())
}

#[derive(Serialize)]
pub struct AppStats {
    pub indexed_projects: i64,
}

#[tauri::command]
pub async fn get_app_stats(
    repo: State<'_, std::sync::Arc<Repository>>,
) -> Result<AppStats, String> {
    let count = repo.get_project_count().await.unwrap_or(0);
    Ok(AppStats {
        indexed_projects: count,
    })
}

fn is_dir_empty_or_only_empty_dirs(path: &Path) -> bool {
    if !path.is_dir() {
        return false;
    }
    
    if let Ok(entries) = fs::read_dir(path) {
        for entry in entries.flatten() {
            let p = entry.path();
            if p.is_file() {
                // If it's a file but it's just a .DS_Store, we could ignore it, but let's be strict for safety.
                // Wait, users on Mac will have .DS_Store generated automatically. Let's ignore it.
                if let Some(name) = p.file_name() {
                    if name != ".DS_Store" {
                        return false;
                    }
                } else {
                    return false;
                }
            } else if p.is_dir() {
                if !is_dir_empty_or_only_empty_dirs(&p) {
                    return false;
                }
            }
        }
    } else {
        return false;
    }
    
    true
}

#[tauri::command]
pub async fn revert_operation(
    id: i64,
    repo: State<'_, std::sync::Arc<Repository>>,
) -> Result<(), String> {
    let op = repo
        .get_operation(id)
        .await
        .map_err(|e| e.to_string())?
        .ok_or("Operación no encontrada")?;

    if op.3 == 1 {
        return Err("Esta operación ya fue revertida.".to_string());
    }

    if op.0 == "rename" {
        if let (Some(before), Some(after)) = (op.1, op.2) {
            if !is_path_in_workspace(&before, &repo).await
                || !is_path_in_workspace(&after, &repo).await
            {
                return Err("Ruta no permitida en base de datos (fuera de workspace).".to_string());
            }
            let path_before = Path::new(&before);
            let path_after = Path::new(&after);

            if path_after.exists() && !path_before.exists() {
                fs::rename(&path_after, &path_before).map_err(|e| e.to_string())?;
                repo.mark_operation_reverted(id)
                    .await
                    .map_err(|e| e.to_string())?;
            } else {
                return Err("No se puede revertir: el archivo ya no existe en su ubicación nueva o la ruta original está ocupada.".to_string());
            }
        }
    } else if op.0 == "create_structure" {
        if let Some(after) = op.2 {
            if !is_path_in_workspace(&after, &repo).await {
                return Err("Ruta no permitida en base de datos (fuera de workspace).".to_string());
            }
            let path_after = Path::new(&after);
            
            if path_after.exists() && path_after.is_dir() {
                // Try to remove the directory. fs::remove_dir_all would be dangerous.
                // We should only remove if it's empty, or contains only empty subdirectories.
                // We'll use a custom function to check if it's safe to delete.
                if is_dir_empty_or_only_empty_dirs(path_after) {
                    fs::remove_dir_all(path_after).map_err(|e| format!("Error al eliminar el directorio: {}", e))?;
                    repo.mark_operation_reverted(id)
                        .await
                        .map_err(|e| e.to_string())?;
                } else {
                    return Err("No se puede revertir: el directorio ya contiene archivos u otras carpetas no vacías.".to_string());
                }
            } else {
                return Err("No se puede revertir: el directorio base ya no existe.".to_string());
            }
        }
    } else {
        return Err(
            "Solo se pueden revertir operaciones de renombrado de archivos o creación de estructuras por ahora.".to_string(),
        );
    }

    Ok(())
}

#[derive(Serialize)]
pub struct BatchRevertResult {
    pub successful: usize,
    pub failed: Vec<String>,
}

#[tauri::command]
pub async fn revert_batch_operation(
    batch_id: String,
    repo: State<'_, std::sync::Arc<Repository>>,
) -> Result<BatchRevertResult, String> {
    let ops = repo
        .get_operations_by_batch(&batch_id)
        .await
        .map_err(|e| e.to_string())?;
    let mut successful = 0;
    let mut failed = Vec::new();

    for (id, action, before, after, reverted) in ops {
        if reverted == 1 || action != "rename" {
            continue;
        }
        if let (Some(b), Some(a)) = (before, after) {
            if !is_path_in_workspace(&b, &repo).await || !is_path_in_workspace(&a, &repo).await {
                failed.push(a.clone());
                continue;
            }
            let path_before = Path::new(&b);
            let path_after = Path::new(&a);
            if path_after.exists() && !path_before.exists() {
                if fs::rename(&path_after, &path_before).is_ok() {
                    let _ = repo.mark_operation_reverted(id).await;
                    successful += 1;
                } else {
                    failed.push(a.clone());
                }
            } else {
                failed.push(a.clone());
            }
        }
    }

    Ok(BatchRevertResult { successful, failed })
}

#[tauri::command]
pub async fn list_templates(
    repo: State<'_, std::sync::Arc<Repository>>,
) -> Result<Vec<Template>, String> {
    let mut templates = vec![
        Template {
            id: -1,
            name: "Pipeline Estándar (8 fases)".to_string(),
            folders: vec![
                "01_Material_Bruto".to_string(),
                "02_Proyecto_Edicion".to_string(),
                "03_Clips_Extraidos".to_string(),
                "04_Audio_Aislado".to_string(),
                "05_Metadata".to_string(),
                "06_Miniaturas".to_string(),
                "07_Exportaciones/Largos".to_string(),
                "07_Exportaciones/Shorts".to_string(),
            ],
        },
        Template {
            id: -2,
            name: "Pipeline Narrativo (6 fases)".to_string(),
            folders: vec![
                "01_Bruto".to_string(),
                "02_Edicion".to_string(),
                "03_VFX".to_string(),
                "04_Color".to_string(),
                "05_Mezcla".to_string(),
                "06_Master".to_string(),
            ],
        },
        Template {
            id: -3,
            name: "Sin plantilla (vacío)".to_string(),
            folders: vec![],
        },
    ];
    let rows = repo.list_templates().await.map_err(|e| e.to_string())?;
    for (id, name, folder_structure) in rows {
        let folders: Vec<String> = serde_json::from_str(&folder_structure).unwrap_or_default();
        templates.push(Template { id, name, folders });
    }
    Ok(templates)
}

#[tauri::command]
pub async fn save_custom_template(
    name: String,
    folders: Vec<String>,
    repo: State<'_, std::sync::Arc<Repository>>,
) -> Result<i64, String> {
    if name.trim().is_empty() {
        return Err("El nombre de la plantilla no puede estar vacío.".to_string());
    }
    if folders.is_empty() {
        return Err("La plantilla debe tener al menos una carpeta.".to_string());
    }
    let folder_structure = serde_json::to_string(&folders).map_err(|e| e.to_string())?;
    repo.save_template(&name, &folder_structure)
        .await
        .map_err(|e| e.to_string())
}

#[tauri::command]
pub async fn delete_custom_template(
    id: i64,
    repo: State<'_, std::sync::Arc<Repository>>,
) -> Result<(), String> {
    repo.delete_template(id).await.map_err(|e| e.to_string())
}

#[tauri::command]
pub async fn open_path(
    path: String,
    app: tauri::AppHandle,
    repo: tauri::State<'_, std::sync::Arc<Repository>>,
) -> Result<(), String> {
    if !is_path_in_workspace(&path, &repo).await {
        return Err("Ruta no permitida.".to_string());
    }
    use tauri_plugin_opener::OpenerExt;
    app.opener()
        .open_path(&path, None::<&str>)
        .map_err(|e| e.to_string())
}

// ── Bloque C: Explorador y herramientas avanzadas ─────────────────────────

#[derive(Serialize)]
pub struct DirItem {
    pub name: String,
    pub path: String,
    pub modified_at: Option<String>,
}

#[derive(Serialize)]
pub struct FileItem {
    pub name: String,
    pub path: String,
    pub size: u64,
    pub modified_at: Option<String>,
    pub is_valid: bool,
    pub proposed_name: Option<String>,
    pub confidence: Option<String>,
}

#[derive(Serialize)]
pub struct DirectoryListing {
    pub dirs: Vec<DirItem>,
    pub files: Vec<FileItem>,
    pub current_path: String,
}

#[tauri::command]
pub async fn list_directory(
    path: String,
    repo: tauri::State<'_, std::sync::Arc<Repository>>,
) -> Result<DirectoryListing, String> {
    if !is_path_in_workspace(&path, &repo).await {
        return Err("Ruta no permitida (fuera de workspace).".to_string());
    }
    let dir = Path::new(&path);
    if !dir.is_dir() {
        return Err("No es un directorio válido.".to_string());
    }
    let settings = repo.load_app_settings().await.map_err(|e| e.to_string())?;
    let valid_types = &settings.valid_types;
    let custom_pattern = settings.custom_pattern_regex.as_deref();

    let mut dirs = Vec::new();
    let mut files = Vec::new();
    let entries = fs::read_dir(dir).map_err(|e| e.to_string())?;
    for entry in entries.flatten() {
        let ft = entry.file_type().map_err(|e| e.to_string())?;
        let name = entry.file_name().to_string_lossy().to_string();
        let entry_path = entry.path().to_string_lossy().to_string();

        let metadata = fs::metadata(&entry.path()).ok();
        let modified_at = metadata
            .as_ref()
            .and_then(|m| m.modified().ok())
            .map(|time| {
                let datetime: chrono::DateTime<chrono::Local> = time.into();
                datetime.format("%Y-%m-%d %H:%M").to_string()
            });

        if ft.is_dir() {
            dirs.push(DirItem {
                name,
                path: entry_path,
                modified_at,
            });
        } else {
            let size = metadata.map(|m| m.len()).unwrap_or(0);
            let is_valid = audit::validate_name(&name, valid_types, custom_pattern).is_some();
            let (proposed_name, confidence) = if !is_valid {
                audit::propose_correction(&name, valid_types)
            } else {
                (None, None)
            };
            files.push(FileItem {
                name,
                path: entry_path,
                size,
                modified_at,
                is_valid,
                proposed_name,
                confidence,
            });
        }
    }
    dirs.sort_by(|a, b| a.name.cmp(&b.name));
    files.sort_by(|a, b| a.name.cmp(&b.name));
    Ok(DirectoryListing {
        dirs,
        files,
        current_path: path,
    })
}

#[tauri::command]
pub async fn rename_single_file(
    old_path: String,
    new_name: String,
    repo: State<'_, std::sync::Arc<Repository>>,
) -> Result<String, String> {
    if !is_path_in_workspace(&old_path, &repo).await {
        return Err("Ruta no permitida.".to_string());
    }
    let old = Path::new(&old_path);
    if !old.exists() {
        return Err("El archivo no existe.".to_string());
    }
    if new_name.trim().is_empty() {
        return Err("El nuevo nombre no puede estar vacío.".to_string());
    }
    let parent = old
        .parent()
        .ok_or("No se pudo determinar la carpeta padre.")?;
    let new_path = parent.join(&new_name);
    if new_path.exists() {
        return Err(format!(
            "Ya existe un archivo con el nombre \"{}\".",
            new_name
        ));
    }
    fs::rename(&old, &new_path).map_err(|e| e.to_string())?;
    let batch_id = chrono::Local::now().format("%Y%m%d%H%M%S").to_string();
    let _ = repo
        .log_operation(
            &batch_id,
            "rename",
            Some(&old_path),
            Some(&new_path.to_string_lossy()),
            None,
        )
        .await;
    Ok(new_path.to_string_lossy().to_string())
}

#[derive(Deserialize)]
pub struct MoveOperation {
    pub source: String,
    pub target_dir: String,
}

#[tauri::command]
pub async fn move_files_batch(
    operations: Vec<MoveOperation>,
    repo: State<'_, std::sync::Arc<Repository>>,
) -> Result<BatchRevertResult, String> {
    let mut successful = 0;
    let mut failed = Vec::new();
    let batch_id = chrono::Local::now().format("%Y%m%d%H%M%S").to_string();

    for op in operations {
        if !is_path_in_workspace(&op.source, &repo).await
            || !is_path_in_workspace(&op.target_dir, &repo).await
        {
            failed.push(op.source);
            continue;
        }
        let source_path = Path::new(&op.source);
        let target_dir = Path::new(&op.target_dir);

        if !source_path.exists() {
            failed.push(op.source);
            continue;
        }

        if !target_dir.exists() {
            let _ = fs::create_dir_all(target_dir);
        }

        let file_name = source_path.file_name().unwrap_or_default();
        let target_path = target_dir.join(file_name);

        if target_path.exists() {
            failed.push(op.source);
            continue;
        }

        if fs::rename(source_path, &target_path).is_ok() {
            successful += 1;
            let _ = repo
                .log_operation(
                    &batch_id,
                    "move",
                    Some(&op.source),
                    Some(&target_path.to_string_lossy()),
                    None,
                )
                .await;
        } else {
            failed.push(op.source);
        }
    }

    Ok(BatchRevertResult { successful, failed })
}

#[tauri::command]
pub async fn delete_files_batch(
    paths: Vec<String>,
    repo: State<'_, std::sync::Arc<Repository>>,
) -> Result<BatchRevertResult, String> {
    let mut successful = 0;
    let mut failed = Vec::new();
    let batch_id = chrono::Local::now().format("%Y%m%d%H%M%S").to_string();

    for path in paths {
        if !is_path_in_workspace(&path, &repo).await {
            failed.push(path);
            continue;
        }
        let p = Path::new(&path);

        if !p.exists() {
            failed.push(path.clone());
            continue;
        }

        let res = if p.is_dir() {
            fs::remove_dir_all(p)
        } else {
            fs::remove_file(p)
        };

        if res.is_ok() {
            successful += 1;
            let _ = repo
                .log_operation(&batch_id, "delete", Some(&path), None, None)
                .await;
        } else {
            failed.push(path);
        }
    }

    Ok(BatchRevertResult { successful, failed })
}

#[derive(Serialize, Clone)]
pub struct SearchResult {
    pub category: String,
    pub subcategory: String,
    pub project: String,
    pub path: String,
}

#[tauri::command]
pub async fn search_projects(
    base_path: String,
    query: String,
    repo: tauri::State<'_, std::sync::Arc<Repository>>,
) -> Result<Vec<SearchResult>, String> {
    if !is_path_in_workspace(&base_path, &repo).await {
        return Err("Ruta no permitida.".to_string());
    }
    let base = Path::new(&base_path);
    if !base.is_dir() {
        return Err("La ruta base no es válida.".to_string());
    }

    let query_slug = naming::to_snake_case(&query);
    let mut results = Vec::new();

    let settings = repo.load_app_settings().await.map_err(|e| e.to_string())?;
    let valid_types = &settings.valid_types;
    let custom_pattern = settings.custom_pattern_regex.as_deref();

    if let Ok(cats) = fs::read_dir(base) {
        for cat_entry in cats.flatten().filter(|e| e.path().is_dir()) {
            let cat_name = cat_entry.file_name().to_string_lossy().to_string();
            if let Ok(subcats) = fs::read_dir(cat_entry.path()) {
                for subcat_entry in subcats.flatten().filter(|e| e.path().is_dir()) {
                    let subcat_name = subcat_entry.file_name().to_string_lossy().to_string();
                    if let Ok(projs) = fs::read_dir(subcat_entry.path()) {
                        for proj_entry in projs.flatten().filter(|e| e.path().is_dir()) {
                            let proj_name = proj_entry.file_name().to_string_lossy().to_string();
                            let proj_name_slug = naming::to_snake_case(&proj_name);

                            let match_name = proj_name_slug.contains(&query_slug);
                            let match_acr = audit::validate_name(&proj_name, valid_types, custom_pattern)
                                .and_then(|c| c.get("proyecto").map(|m| m.to_lowercase()))
                                .map(|acr| acr.contains(&query_slug))
                                .unwrap_or(false);

                            if match_name || match_acr {
                                results.push(SearchResult {
                                    category: cat_name.clone(),
                                    subcategory: subcat_name.clone(),
                                    project: proj_name,
                                    path: proj_entry.path().to_string_lossy().to_string(),
                                });
                            }
                        }
                    }
                }
            }
        }
    }
    results.truncate(100);
    Ok(results)
}

#[derive(Serialize)]
pub struct FolderCount {
    pub name: String,
    pub count: usize,
}

#[derive(Serialize)]
pub struct ProjectStatus {
    pub name: String,
    pub path: String,
    pub subfolders: Vec<FolderCount>,
    pub has_raw: bool,
    pub has_exp: bool,
    pub needs_attention: bool,
}

#[tauri::command]
pub async fn get_project_status(
    base_path: String,
    repo: tauri::State<'_, std::sync::Arc<Repository>>,
) -> Result<Vec<ProjectStatus>, String> {
    if !is_path_in_workspace(&base_path, &repo).await {
        return Err("Ruta no permitida.".to_string());
    }
    let base = Path::new(&base_path);
    if !base.is_dir() {
        return Err("Ruta base inválida.".to_string());
    }

    let mut statuses = Vec::new();

    fn count_files_in(dir: &Path) -> usize {
        fs::read_dir(dir)
            .map(|e| e.flatten().filter(|e| e.path().is_file()).count())
            .unwrap_or(0)
    }

    if let Ok(cats) = fs::read_dir(base) {
        for cat_entry in cats.flatten().filter(|e| e.path().is_dir()) {
            if let Ok(subcats) = fs::read_dir(cat_entry.path()) {
                for subcat_entry in subcats.flatten().filter(|e| e.path().is_dir()) {
                    if let Ok(projs) = fs::read_dir(subcat_entry.path()) {
                        for proj_entry in projs.flatten().filter(|e| e.path().is_dir()) {
                            let proj_path = proj_entry.path();
                            let proj_name = proj_entry.file_name().to_string_lossy().to_string();

                            let subs: Vec<_> = fs::read_dir(&proj_path)
                                .map(|e| e.flatten().filter(|e| e.path().is_dir()).collect())
                                .unwrap_or_default();

                            let subfolders: Vec<FolderCount> = subs
                                .iter()
                                .map(|e| FolderCount {
                                    name: e.file_name().to_string_lossy().to_string(),
                                    count: count_files_in(&e.path()),
                                })
                                .collect();

                            let has_raw = subfolders.iter().any(|s| {
                                s.name.to_lowercase().contains("bruto")
                                    || s.name.to_lowercase().contains("raw")
                            });
                            let has_exp = subfolders.iter().any(|s| {
                                s.name.to_lowercase().contains("exportac")
                                    || s.name.to_lowercase().contains("entregable")
                            });
                            let needs_attention = has_raw && !has_exp;

                            statuses.push(ProjectStatus {
                                name: proj_name,
                                path: proj_path.to_string_lossy().to_string(),
                                subfolders,
                                has_raw,
                                has_exp,
                                needs_attention,
                            });
                        }
                    }
                }
            }
        }
    }

    statuses.sort_by(|a, b| {
        b.needs_attention
            .cmp(&a.needs_attention)
            .then(a.name.cmp(&b.name))
    });
    Ok(statuses)
}

#[tauri::command]
pub async fn create_today_session(
    project_path: String,
    repo: tauri::State<'_, std::sync::Arc<Repository>>,
) -> Result<String, String> {
    if !is_path_in_workspace(&project_path, &repo).await {
        return Err("Ruta no permitida.".to_string());
    }
    let proj = Path::new(&project_path);
    if !proj.is_dir() {
        return Err("La ruta del proyecto no es válida.".to_string());
    }

    let raw_dir = fs::read_dir(proj)
        .map_err(|e| e.to_string())?
        .flatten()
        .find(|e| {
            let n = e.file_name().to_string_lossy().to_uppercase();
            n.contains("MATERIAL_BRUTO") || n.contains("RAW") || n.contains("BRUTO")
        })
        .map(|e| e.path());

    if let Some(dir) = raw_dir {
        let today = chrono::Local::now().format("%Y-%m-%d").to_string();
        let session_path = dir.join(&today);
        fs::create_dir_all(&session_path).map_err(|e| e.to_string())?;
        Ok(session_path.to_string_lossy().to_string())
    } else {
        Err("No se encontró ninguna carpeta de material bruto en este proyecto.".to_string())
    }
}

#[tauri::command]
pub async fn duplicate_skeleton(
    source_path: String,
    dest_path: String,
    repo: tauri::State<'_, std::sync::Arc<Repository>>,
) -> Result<usize, String> {
    if !is_path_in_workspace(&source_path, &repo).await
        || !is_path_in_workspace(&dest_path, &repo).await
    {
        return Err("Ruta no permitida.".to_string());
    }
    let src = Path::new(&source_path);
    let dst = Path::new(&dest_path);
    if !src.is_dir() {
        return Err("La carpeta origen no existe.".to_string());
    }

    let mut count = 0;
    fn copy_tree(src: &Path, dst: &Path, count: &mut usize) -> std::io::Result<()> {
        if !dst.exists() {
            fs::create_dir_all(dst)?;
            *count += 1;
        }
        for entry in fs::read_dir(src)?.flatten() {
            if entry.path().is_dir() {
                let sub_dst = dst.join(entry.file_name());
                copy_tree(&entry.path(), &sub_dst, count)?;
            }
        }
        Ok(())
    }
    copy_tree(src, dst, &mut count).map_err(|e| e.to_string())?;
    Ok(count)
}

#[derive(Serialize)]
pub struct ProjectInfo {
    pub id: i64,
    pub path: String,
    pub category: Option<String>,
    pub subcategory: Option<String>,
    pub last_opened_at: String,
}

#[derive(Serialize)]
pub struct OperationInfo {
    pub id: i64,
    pub batch_id: String,
    pub action: String,
    pub path_before: Option<String>,
    pub path_after: Option<String>,
    pub detail: Option<String>,
    pub created_at: String,
    pub reverted: bool,
}

#[derive(Serialize)]
pub struct DashboardStats {
    pub total_projects: i64,
    pub recent_projects: Vec<ProjectInfo>,
    pub recent_operations: Vec<OperationInfo>,
}

#[tauri::command]
pub async fn get_dashboard_stats(
    repo: State<'_, std::sync::Arc<Repository>>,
) -> Result<DashboardStats, String> {
    let total_projects = repo.get_project_count().await.unwrap_or(0);

    let db_projects = repo.get_recent_projects(5).await.unwrap_or_default();
    let recent_projects = db_projects
        .into_iter()
        .map(|(id, path, cat, sub, time)| ProjectInfo {
            id,
            path,
            category: cat,
            subcategory: sub,
            last_opened_at: time,
        })
        .collect();

    let db_ops = repo.get_operations_log(5).await.unwrap_or_default();
    let recent_operations = db_ops
        .into_iter()
        .map(
            |(id, batch_id, action, p_before, p_after, detail, time, reverted)| OperationInfo {
                id,
                batch_id,
                action,
                path_before: p_before,
                path_after: p_after,
                detail,
                created_at: time,
                reverted: reverted == 1,
            },
        )
        .collect();

    Ok(DashboardStats {
        total_projects,
        recent_projects,
        recent_operations,
    })
}

#[tauri::command]
pub async fn export_history_csv(
    target_path: String,
    repo: State<'_, std::sync::Arc<Repository>>,
) -> Result<(), String> {
    let limit = 10000; // Export up to 10,000 logs
    let db_ops = repo
        .get_operations_log(limit)
        .await
        .map_err(|e| e.to_string())?;

    let mut wtr = csv::Writer::from_path(&target_path).map_err(|e| e.to_string())?;

    wtr.write_record(&[
        "ID",
        "Batch ID",
        "Acción",
        "Ruta Original",
        "Ruta Destino",
        "Detalles",
        "Fecha",
        "Revertido",
    ])
    .map_err(|e| e.to_string())?;

    for op in db_ops {
        let (id, batch_id, action, p_before, p_after, detail, time, reverted) = op;
        wtr.write_record(&[
            id.to_string(),
            batch_id,
            action,
            p_before.unwrap_or_default(),
            p_after.unwrap_or_default(),
            detail.unwrap_or_default(),
            time,
            if reverted == 1 {
                "Sí".to_string()
            } else {
                "No".to_string()
            },
        ])
        .map_err(|e| e.to_string())?;
    }

    wtr.flush().map_err(|e| e.to_string())?;
    Ok(())
}
