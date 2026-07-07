use serde::{Deserialize, Serialize};

#[derive(Debug, Serialize, Deserialize, Clone)]
pub struct AppSettings {
    pub valid_types: Vec<String>,
    pub type_descriptions: std::collections::HashMap<String, String>,
    pub theme: String,
    pub workspace_roots: Vec<String>,
    pub active_workspace: Option<String>,
    pub post_creation_script: Option<String>,
    pub custom_pattern_regex: Option<String>,
}

impl Default for AppSettings {
    fn default() -> Self {
        let default_types: Vec<String> = vec![
            "RAW".into(),
            "PRJ".into(),
            "CLIP".into(),
            "AUD".into(),
            "KOK".into(),
            "TXT".into(),
            "MIN".into(),
            "EXP".into(),
        ];

        let mut default_descs = std::collections::HashMap::new();
        default_descs.insert("RAW".into(), "Material Bruto".into());
        default_descs.insert("PRJ".into(), "Proyecto / Plantilla".into());
        default_descs.insert("CLIP".into(), "Clip renderizado".into());
        default_descs.insert("AUD".into(), "Audio / SFX".into());
        default_descs.insert("KOK".into(), "Composición gráfica".into());
        default_descs.insert("TXT".into(), "Documento de texto".into());
        default_descs.insert("MIN".into(), "Miniatura / Imagen".into());
        default_descs.insert("EXP".into(), "Exportación final".into());

        Self {
            valid_types: default_types,
            type_descriptions: default_descs,
            theme: "system".into(),
            workspace_roots: vec![],
            active_workspace: None,
            post_creation_script: None,
            custom_pattern_regex: None,
        }
    }
}
