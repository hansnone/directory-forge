use crate::db::repository::Repository;
use std::path::{Component, Path};

/// Checks if a path is fundamentally safe from directory traversal (no ".." components).
pub fn is_safe_path(p: &str) -> bool {
    let path = Path::new(p);
    for component in path.components() {
        if component == Component::ParentDir {
            return false;
        }
    }
    true
}

/// Checks if a path is safe AND resides within one of the active workspaces.
pub async fn is_path_in_workspace(p: &str, repo: &std::sync::Arc<Repository>) -> bool {
    if !is_safe_path(p) {
        return false;
    }

    // Retrieve workspace roots
    if let Ok(settings) = repo.load_app_settings().await {
        let path = Path::new(p);

        // If workspace list is empty, we allow anything for now to not break the app
        // before the user adds their first workspace.
        if settings.workspace_roots.is_empty() {
            return true;
        }

        for root_str in settings.workspace_roots {
            let root = Path::new(&root_str);
            if path.starts_with(root) {
                return true;
            }
        }
    }

    false
}
