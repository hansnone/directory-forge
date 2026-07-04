use std::path::Path;
use std::fs;
use tauri::State;
use serde::Serialize;
use crate::domain::{naming, structure, acronyms, audit};
use crate::db::repository::Repository;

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
    repo: State<'_, std::sync::Arc<Repository>>
) -> Result<Vec<String>, String> {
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
        default_subfolders = vec!["01_Material_Bruto", "02_Proyecto_Edicion", "03_Clips", "04_Exportaciones"];
        subfolder_refs = default_subfolders.clone();
        &subfolder_refs
    };

    let (created, _) = structure::create_structure(&proj_path, subfolders_to_create)
        .map_err(|e| e.to_string())?;
        
    let _ = repo.log_operation(
        "create_batch", 
        "create_structure", 
        None, 
        Some(&proj_path.to_string_lossy()), 
        Some(&format!("Created {} folders", created.len()))
    ).await;
    
    let _ = repo.add_recent_project(&proj_path.to_string_lossy(), Some(&cat), Some(&subcat)).await;
    
    if let Some(acr) = acronym {
        let _ = repo.assign_acronym(&proj_path.to_string_lossy(), &acr).await;
    }

    Ok(created.into_iter().map(|p| p.to_string_lossy().to_string()).collect())
}

#[tauri::command]
pub async fn suggest_acronyms(
    text: String,
    length: u8,
    existing: Vec<String>
) -> Result<Vec<String>, String> {
    let existing_set = existing.into_iter().collect();
    let suggestions = acronyms::generate_acronym_suggestions(&text, length as usize, Some(existing_set));
    Ok(suggestions)
}

#[tauri::command]
pub async fn generate_name(
    project: String,
    description: String,
    tipo: String,
    ext: String,
    version: Option<String>,
    date: Option<String>
) -> Result<String, String> {
    naming::generate_name(&project, &description, &tipo, &ext, version.as_deref(), date.as_deref())
}

#[tauri::command]
pub async fn audit_directory(path: String) -> Result<Vec<AuditResult>, String> {
    let dir = Path::new(&path);
    if !dir.is_dir() {
        return Err("Path is not a directory".to_string());
    }

    let mut results = Vec::new();
    let entries = fs::read_dir(dir).map_err(|e| e.to_string())?;

    for entry in entries.flatten() {
        if let Ok(file_type) = entry.file_type() {
            if file_type.is_file() {
                let file_name = entry.file_name().to_string_lossy().to_string();
                let is_valid = audit::validate_name(&file_name).is_some();
                let (proposed_name, confidence) = if !is_valid {
                    audit::propose_correction(&file_name)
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

#[tauri::command]
pub async fn execute_batch_rename(
    renames: Vec<(String, String)>,
    repo: State<'_, std::sync::Arc<Repository>>
) -> Result<usize, String> {
    let mut count = 0;
    let batch_id = chrono::Local::now().format("%Y%m%d%H%M%S").to_string();

    for (old_path_str, new_name) in renames {
        let old = Path::new(&old_path_str);
        if old.exists() {
            if let Some(parent) = old.parent() {
                let new_path = parent.join(&new_name);
                if !new_path.exists() {
                    if fs::rename(&old, &new_path).is_ok() {
                        count += 1;
                        let _ = repo.log_operation(
                            &batch_id,
                            "rename",
                            Some(&old_path_str),
                            Some(&new_path.to_string_lossy()),
                            None
                        ).await;
                    }
                }
            }
        }
    }
    Ok(count)
}

#[tauri::command]
pub async fn get_categories(base_path: String) -> Result<Vec<String>, String> {
    let base = Path::new(&base_path);
    structure::get_existing_categories(base).map_err(|e| e.to_string())
}

#[tauri::command]
pub async fn get_subcategories(base_path: String, category_name: String) -> Result<Vec<String>, String> {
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
pub async fn get_used_acronyms(base_path: String, category_name: String) -> Result<Vec<String>, String> {
    use crate::domain::audit::validate_name;
    let base = Path::new(&base_path);
    let (cat, _) = structure::resolve_category_container(base, &category_name)
        .map_err(|e| e)?;
    let cat_path = base.join(&cat);

    let mut acronyms_found = std::collections::HashSet::new();

    fn walk(dir: &Path, found: &mut std::collections::HashSet<String>) {
        if let Ok(entries) = fs::read_dir(dir) {
            for entry in entries.flatten() {
                let path = entry.path();
                if path.is_dir() {
                    walk(&path, found);
                } else if let Some(name) = path.file_name().and_then(|n| n.to_str()) {
                    if let Some(caps) = validate_name(name) {
                        if let Some(acr) = caps.get("proyecto") {
                            found.insert(acr.clone());
                        }
                    }
                }
            }
        }
    }

    walk(&cat_path, &mut acronyms_found);
    let mut result: Vec<String> = acronyms_found.into_iter().collect();
    result.sort();
    Ok(result)
}

// ── Bloque B: Lectura de DB y utilidades ─────────────────────────────────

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
    repo: State<'_, std::sync::Arc<Repository>>
) -> Result<Vec<RecentProject>, String> {
    let rows = repo.get_recent_projects(limit.unwrap_or(10)).await
        .map_err(|e| e.to_string())?;
    Ok(rows.into_iter().map(|(id, project_path, category, subcategory, last_opened_at)| {
        RecentProject { id, project_path, category, subcategory, last_opened_at }
    }).collect())
}

#[tauri::command]
pub async fn get_operations_log(
    limit: Option<i64>,
    repo: State<'_, std::sync::Arc<Repository>>
) -> Result<Vec<OperationLog>, String> {
    let rows = repo.get_operations_log(limit.unwrap_or(100)).await
        .map_err(|e| e.to_string())?;
    Ok(rows.into_iter().map(|(id, batch_id, action, path_before, path_after, detail, created_at)| {
        OperationLog { id, batch_id, action, path_before, path_after, detail, created_at }
    }).collect())
}

#[tauri::command]
pub async fn list_templates(
    repo: State<'_, std::sync::Arc<Repository>>
) -> Result<Vec<Template>, String> {
    let mut templates = vec![
        Template { id: -1, name: "Pipeline Estándar (8 fases)".to_string(), folders: vec!["01_Material_Bruto".to_string(), "02_Proyecto_Edicion".to_string(), "03_Clips_Extraidos".to_string(), "04_Audio_Aislado".to_string(), "05_Metadata".to_string(), "06_Miniaturas".to_string(), "07_Exportaciones/Largos".to_string(), "07_Exportaciones/Shorts".to_string()] },
        Template { id: -2, name: "Pipeline Narrativo (6 fases)".to_string(), folders: vec!["01_Bruto".to_string(), "02_Edicion".to_string(), "03_VFX".to_string(), "04_Color".to_string(), "05_Mezcla".to_string(), "06_Master".to_string()] },
        Template { id: -3, name: "Sin plantilla (vacío)".to_string(), folders: vec![] },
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
    repo: State<'_, std::sync::Arc<Repository>>
) -> Result<i64, String> {
    if name.trim().is_empty() {
        return Err("El nombre de la plantilla no puede estar vacío.".to_string());
    }
    if folders.is_empty() {
        return Err("La plantilla debe tener al menos una carpeta.".to_string());
    }
    let folder_structure = serde_json::to_string(&folders).map_err(|e| e.to_string())?;
    repo.save_template(&name, &folder_structure).await.map_err(|e| e.to_string())
}

#[tauri::command]
pub async fn delete_custom_template(
    id: i64,
    repo: State<'_, std::sync::Arc<Repository>>
) -> Result<(), String> {
    repo.delete_template(id).await.map_err(|e| e.to_string())
}

#[tauri::command]
pub async fn open_path(path: String, app: tauri::AppHandle) -> Result<(), String> {
    use tauri_plugin_opener::OpenerExt;
    app.opener().open_path(&path, None::<&str>).map_err(|e| e.to_string())
}

// ── Bloque C: Explorador y herramientas avanzadas ─────────────────────────

#[derive(Serialize)]
pub struct DirItem { pub name: String, pub path: String }

#[derive(Serialize)]
pub struct FileItem {
    pub name: String,
    pub path: String,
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
pub async fn list_directory(path: String) -> Result<DirectoryListing, String> {
    let dir = Path::new(&path);
    if !dir.is_dir() {
        return Err("No es un directorio válido.".to_string());
    }
    let mut dirs = Vec::new();
    let mut files = Vec::new();
    let entries = fs::read_dir(dir).map_err(|e| e.to_string())?;
    for entry in entries.flatten() {
        let ft = entry.file_type().map_err(|e| e.to_string())?;
        let name = entry.file_name().to_string_lossy().to_string();
        let entry_path = entry.path().to_string_lossy().to_string();
        if ft.is_dir() {
            dirs.push(DirItem { name, path: entry_path });
        } else {
            let is_valid = audit::validate_name(&name).is_some();
            let (proposed_name, confidence) = if !is_valid {
                audit::propose_correction(&name)
            } else { (None, None) };
            files.push(FileItem { name, path: entry_path, is_valid, proposed_name, confidence });
        }
    }
    dirs.sort_by(|a, b| a.name.cmp(&b.name));
    files.sort_by(|a, b| a.name.cmp(&b.name));
    Ok(DirectoryListing { dirs, files, current_path: path })
}

#[tauri::command]
pub async fn rename_single_file(
    old_path: String,
    new_name: String,
    repo: State<'_, std::sync::Arc<Repository>>
) -> Result<String, String> {
    let old = Path::new(&old_path);
    if !old.exists() { return Err("El archivo no existe.".to_string()); }
    if new_name.trim().is_empty() { return Err("El nuevo nombre no puede estar vacío.".to_string()); }
    let parent = old.parent().ok_or("No se pudo determinar la carpeta padre.")?;
    let new_path = parent.join(&new_name);
    if new_path.exists() { return Err(format!("Ya existe un archivo con el nombre \"{}\".", new_name)); }
    fs::rename(&old, &new_path).map_err(|e| e.to_string())?;
    let batch_id = chrono::Local::now().format("%Y%m%d%H%M%S").to_string();
    let _ = repo.log_operation(&batch_id, "rename",
        Some(&old_path), Some(&new_path.to_string_lossy()), None).await;
    Ok(new_path.to_string_lossy().to_string())
}

#[derive(Serialize, Clone)]
pub struct SearchResult {
    pub category: String,
    pub subcategory: String,
    pub project: String,
    pub path: String,
}

#[tauri::command]
pub async fn search_projects(base_path: String, query: String) -> Result<Vec<SearchResult>, String> {
    let base = Path::new(&base_path);
    if !base.is_dir() { return Err("La ruta base no es válida.".to_string()); }
    
    let query_slug = naming::to_snake_case(&query);
    let mut results = Vec::new();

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
                            let match_acr = audit::validate_name(&proj_name)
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
pub struct FolderCount { pub name: String, pub count: usize }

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
pub async fn get_project_status(base_path: String) -> Result<Vec<ProjectStatus>, String> {
    let base = Path::new(&base_path);
    if !base.is_dir() { return Err("Ruta base inválida.".to_string()); }

    let mut statuses = Vec::new();

    fn count_files_in(dir: &Path) -> usize {
        fs::read_dir(dir).map(|e| e.flatten().filter(|e| e.path().is_file()).count()).unwrap_or(0)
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
                                
                            let subfolders: Vec<FolderCount> = subs.iter()
                                .map(|e| FolderCount {
                                    name: e.file_name().to_string_lossy().to_string(),
                                    count: count_files_in(&e.path()),
                                })
                                .collect();
                                
                            let has_raw = subfolders.iter().any(|s| s.name.to_lowercase().contains("bruto") || s.name.to_lowercase().contains("raw"));
                            let has_exp = subfolders.iter().any(|s| s.name.to_lowercase().contains("exportac") || s.name.to_lowercase().contains("entregable"));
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

    statuses.sort_by(|a, b| b.needs_attention.cmp(&a.needs_attention).then(a.name.cmp(&b.name)));
    Ok(statuses)
}

#[tauri::command]
pub async fn create_today_session(project_path: String) -> Result<String, String> {
    let proj = Path::new(&project_path);
    if !proj.is_dir() { return Err("La ruta del proyecto no es válida.".to_string()); }

    let raw_dir = fs::read_dir(proj).map_err(|e| e.to_string())?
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
pub async fn duplicate_skeleton(source_path: String, dest_path: String) -> Result<usize, String> {
    let src = Path::new(&source_path);
    let dst = Path::new(&dest_path);
    if !src.is_dir() { return Err("La carpeta origen no existe.".to_string()); }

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

