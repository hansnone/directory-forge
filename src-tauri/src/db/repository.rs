use anyhow::Result;
use sqlx::SqlitePool;

pub struct Repository {
    pool: SqlitePool,
}

impl Repository {
    pub fn new(pool: SqlitePool) -> Self {
        Self { pool }
    }

    // --- Settings Operations ---
    pub async fn get_setting(&self, key: &str) -> Result<Option<String>> {
        let row: Option<(String,)> = sqlx::query_as("SELECT value FROM app_settings WHERE key = ?")
            .bind(key)
            .fetch_optional(&self.pool)
            .await?;
        Ok(row.map(|r| r.0))
    }

    pub async fn set_setting(&self, key: &str, value: &str) -> Result<()> {
        sqlx::query(
            "INSERT INTO app_settings (key, value, updated_at) 
             VALUES (?, ?, CURRENT_TIMESTAMP) 
             ON CONFLICT(key) DO UPDATE SET value = excluded.value, updated_at = CURRENT_TIMESTAMP",
        )
        .bind(key)
        .bind(value)
        .execute(&self.pool)
        .await?;
        Ok(())
    }

    pub async fn get_all_settings(&self) -> Result<std::collections::HashMap<String, String>> {
        let rows: Vec<(String, String)> = sqlx::query_as("SELECT key, value FROM app_settings")
            .fetch_all(&self.pool)
            .await?;
        Ok(rows.into_iter().collect())
    }

    pub async fn load_app_settings(&self) -> Result<crate::domain::settings::AppSettings> {
        use crate::domain::settings::AppSettings;
        let map = self.get_all_settings().await?;

        let mut settings = AppSettings::default();
        if let Some(val) = map.get("naming.valid_types") {
            if let Ok(types) = serde_json::from_str(val) {
                settings.valid_types = types;
            }
        }
        if let Some(val) = map.get("naming.type_descriptions") {
            if let Ok(descs) = serde_json::from_str(val) {
                settings.type_descriptions = descs;
            }
        }
        if let Some(val) = map.get("ui.theme") {
            settings.theme = val.clone();
        }
        if let Some(val) = map.get("workspace.roots") {
            if let Ok(roots) = serde_json::from_str(val) {
                settings.workspace_roots = roots;
            }
        }
        if let Some(val) = map.get("workspace.active") {
            settings.active_workspace = Some(val.clone());
        }
        if let Some(val) = map.get("workspace.post_creation_script") {
            if !val.is_empty() {
                settings.post_creation_script = Some(val.clone());
            }
        }
        if let Some(val) = map.get("naming.custom_pattern_regex") {
            if !val.is_empty() {
                settings.custom_pattern_regex = Some(val.clone());
            }
        }

        Ok(settings)
    }

    pub async fn save_app_settings(
        &self,
        settings: &crate::domain::settings::AppSettings,
    ) -> Result<()> {
        let valid_types_json = serde_json::to_string(&settings.valid_types)?;
        self.set_setting("naming.valid_types", &valid_types_json)
            .await?;

        let descs_json = serde_json::to_string(&settings.type_descriptions)?;
        self.set_setting("naming.type_descriptions", &descs_json)
            .await?;

        self.set_setting("ui.theme", &settings.theme).await?;

        let roots_json = serde_json::to_string(&settings.workspace_roots)?;
        self.set_setting("workspace.roots", &roots_json).await?;

        if let Some(active) = &settings.active_workspace {
            self.set_setting("workspace.active", active).await?;
        } else {
            self.set_setting("workspace.active", "").await?;
        }

        if let Some(script) = &settings.post_creation_script {
            self.set_setting("workspace.post_creation_script", script).await?;
        } else {
            self.set_setting("workspace.post_creation_script", "").await?;
        }

        if let Some(pattern) = &settings.custom_pattern_regex {
            self.set_setting("naming.custom_pattern_regex", pattern).await?;
        } else {
            self.set_setting("naming.custom_pattern_regex", "").await?;
        }

        Ok(())
    }

    pub async fn log_operation(
        &self,
        batch_id: &str,
        action: &str,
        path_before: Option<&str>,
        path_after: Option<&str>,
        detail: Option<&str>,
    ) -> Result<()> {
        sqlx::query(
            "INSERT INTO operations_log (batch_id, action, path_before, path_after, detail) VALUES (?, ?, ?, ?, ?)"
        )
        .bind(batch_id)
        .bind(action)
        .bind(path_before)
        .bind(path_after)
        .bind(detail)
        .execute(&self.pool)
        .await?;
        Ok(())
    }

    pub async fn get_operations_log(
        &self,
        limit: i64,
    ) -> Result<
        Vec<(
            i64,
            String,
            String,
            Option<String>,
            Option<String>,
            Option<String>,
            String,
            i64,
        )>,
    > {
        let rows: Vec<(
            i64,
            String,
            String,
            Option<String>,
            Option<String>,
            Option<String>,
            String,
            i64,
        )> = sqlx::query_as(
            "SELECT id, batch_id, action, path_before, path_after, detail, created_at, reverted \
                 FROM operations_log ORDER BY created_at DESC LIMIT ?",
        )
        .bind(limit)
        .fetch_all(&self.pool)
        .await?;
        Ok(rows)
    }

    pub async fn get_operation(
        &self,
        id: i64,
    ) -> Result<Option<(String, Option<String>, Option<String>, i64)>> {
        let row: Option<(String, Option<String>, Option<String>, i64)> = sqlx::query_as(
            "SELECT action, path_before, path_after, reverted FROM operations_log WHERE id = ?",
        )
        .bind(id)
        .fetch_optional(&self.pool)
        .await?;
        Ok(row)
    }

    pub async fn get_operations_by_batch(
        &self,
        batch_id: &str,
    ) -> Result<Vec<(i64, String, Option<String>, Option<String>, i64)>> {
        let rows: Vec<(i64, String, Option<String>, Option<String>, i64)> = sqlx::query_as(
            "SELECT id, action, path_before, path_after, reverted FROM operations_log WHERE batch_id = ? ORDER BY id DESC"
        )
        .bind(batch_id)
        .fetch_all(&self.pool)
        .await?;
        Ok(rows)
    }

    pub async fn mark_operation_reverted(&self, id: i64) -> Result<()> {
        sqlx::query("UPDATE operations_log SET reverted = 1 WHERE id = ?")
            .bind(id)
            .execute(&self.pool)
            .await?;
        Ok(())
    }

    pub async fn add_recent_project(
        &self,
        project_path: &str,
        category: Option<&str>,
        subcategory: Option<&str>,
    ) -> Result<()> {
        sqlx::query(
            "INSERT INTO recent_projects (project_path, category, subcategory) 
             VALUES (?, ?, ?) 
             ON CONFLICT(project_path) DO UPDATE SET last_opened_at = CURRENT_TIMESTAMP, category = excluded.category, subcategory = excluded.subcategory"
        )
        .bind(project_path)
        .bind(category)
        .bind(subcategory)
        .execute(&self.pool)
        .await?;
        Ok(())
    }

    pub async fn get_recent_projects(
        &self,
        limit: i64,
    ) -> Result<Vec<(i64, String, Option<String>, Option<String>, String)>> {
        let rows: Vec<(i64, String, Option<String>, Option<String>, String)> = sqlx::query_as(
            "SELECT id, project_path, category, subcategory, last_opened_at \
                 FROM recent_projects ORDER BY last_opened_at DESC LIMIT ?",
        )
        .bind(limit)
        .fetch_all(&self.pool)
        .await?;
        Ok(rows)
    }

    pub async fn get_project_count(&self) -> Result<i64> {
        let count: (i64,) = sqlx::query_as("SELECT COUNT(*) FROM recent_projects")
            .fetch_one(&self.pool)
            .await?;
        Ok(count.0)
    }

    pub async fn assign_acronym(&self, project_path: &str, acronym: &str) -> Result<()> {
        sqlx::query(
            "INSERT INTO project_acronyms (project_path, acronym) VALUES (?, ?) 
             ON CONFLICT(project_path) DO UPDATE SET acronym = excluded.acronym, assigned_at = CURRENT_TIMESTAMP"
        )
        .bind(project_path)
        .bind(acronym)
        .execute(&self.pool)
        .await?;
        Ok(())
    }

    pub async fn get_acronym(&self, project_path: &str) -> Result<Option<String>> {
        let row: Option<(String,)> =
            sqlx::query_as("SELECT acronym FROM project_acronyms WHERE project_path = ?")
                .bind(project_path)
                .fetch_optional(&self.pool)
                .await?;
        Ok(row.map(|r| r.0))
    }

    // ── custom_templates CRUD ────────────────────────────────────────────────

    pub async fn list_templates(&self) -> Result<Vec<(i64, String, String)>> {
        let rows: Vec<(i64, String, String)> =
            sqlx::query_as("SELECT id, name, folder_structure FROM custom_templates ORDER BY name")
                .fetch_all(&self.pool)
                .await?;
        Ok(rows)
    }

    pub async fn save_template(&self, name: &str, folder_structure: &str) -> Result<i64> {
        let row: (i64,) = sqlx::query_as(
            "INSERT INTO custom_templates (name, folder_structure) VALUES (?, ?)
             ON CONFLICT(name) DO UPDATE SET folder_structure = excluded.folder_structure, updated_at = CURRENT_TIMESTAMP
             RETURNING id"
        )
        .bind(name)
        .bind(folder_structure)
        .fetch_one(&self.pool)
        .await?;
        Ok(row.0)
    }

    pub async fn delete_template(&self, id: i64) -> Result<()> {
        sqlx::query("DELETE FROM custom_templates WHERE id = ?")
            .bind(id)
            .execute(&self.pool)
            .await?;
        Ok(())
    }
}
