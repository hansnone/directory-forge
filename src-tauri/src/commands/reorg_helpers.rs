use crate::domain::audit;
use std::fs;
use std::path::{Path, PathBuf};

pub fn get_all_projects(
    workspace_root: &Path,
    valid_types: &[String],
    custom_pattern: Option<&str>,
) -> Vec<(String, String, PathBuf)> {
    let mut projects = Vec::new();
    if let Ok(cats) = fs::read_dir(workspace_root) {
        for cat in cats.flatten().filter(|e| e.path().is_dir()) {
            if let Ok(subcats) = fs::read_dir(cat.path()) {
                for subcat in subcats.flatten().filter(|e| e.path().is_dir()) {
                    if let Ok(projs) = fs::read_dir(subcat.path()) {
                        for proj in projs.flatten().filter(|e| e.path().is_dir()) {
                            let name = proj.file_name().to_string_lossy().to_string();
                            let acronym = audit::validate_name(&name, valid_types, custom_pattern)
                                .and_then(|c| c.get("proyecto").cloned())
                                .unwrap_or_default();
                            projects.push((name, acronym, proj.path()));
                        }
                    }
                }
            }
        }
    }
    projects
}

pub fn fuzzy_match_project(
    item_name: &str,
    item_acronym: Option<&str>,
    projects: &[(String, String, PathBuf)],
) -> Option<PathBuf> {
    use strsim::jaro_winkler;

    let clean_item = item_name.to_lowercase().replace("_", " ").replace("-", " ");

    let mut best_score = 0.0;
    let mut best_match = None;

    for (p_name, p_acronym, p_path) in projects {
        // 1. Exact match by acronym
        if let Some(ac) = item_acronym {
            if !ac.is_empty() && ac == p_acronym {
                return Some(p_path.clone());
            }
        }

        // 2. Fuzzy match by full name
        let clean_p = p_name.to_lowercase().replace("_", " ").replace("-", " ");
        let score = jaro_winkler(&clean_item, &clean_p);

        if score > best_score && score > 0.85 {
            best_score = score;
            best_match = Some(p_path.clone());
        }
    }

    best_match
}
