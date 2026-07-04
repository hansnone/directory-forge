use sqlx::SqlitePool;
use anyhow::Result;

pub struct Repository {
    pool: SqlitePool,
}

impl Repository {
    pub fn new(pool: SqlitePool) -> Self {
        Self { pool }
    }

    pub async fn log_operation(&self, batch_id: &str, action: &str, path_before: Option<&str>, path_after: Option<&str>, detail: Option<&str>) -> Result<()> {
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

    pub async fn get_operations_log(&self, limit: i64) -> Result<Vec<(i64, String, String, Option<String>, Option<String>, Option<String>, String)>> {
        let rows: Vec<(i64, String, String, Option<String>, Option<String>, Option<String>, String)> =
            sqlx::query_as(
                "SELECT id, batch_id, action, path_before, path_after, detail, created_at \
                 FROM operations_log ORDER BY created_at DESC LIMIT ?"
            )
            .bind(limit)
            .fetch_all(&self.pool)
            .await?;
        Ok(rows)
    }

    pub async fn add_recent_project(&self, project_path: &str, category: Option<&str>, subcategory: Option<&str>) -> Result<()> {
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

    pub async fn get_recent_projects(&self, limit: i64) -> Result<Vec<(i64, String, Option<String>, Option<String>, String)>> {
        let rows: Vec<(i64, String, Option<String>, Option<String>, String)> =
            sqlx::query_as(
                "SELECT id, project_path, category, subcategory, last_opened_at \
                 FROM recent_projects ORDER BY last_opened_at DESC LIMIT ?"
            )
            .bind(limit)
            .fetch_all(&self.pool)
            .await?;
        Ok(rows)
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
        let row: Option<(String,)> = sqlx::query_as(
            "SELECT acronym FROM project_acronyms WHERE project_path = ?"
        )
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
