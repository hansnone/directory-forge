use std::path::Path;
use regex::Regex;
use chrono::Local;
use std::collections::HashMap;

use super::naming::{VALID_TYPES, PATTERN_REGEX, to_snake_case, generate_name};

pub fn validate_name(name: &str) -> Option<HashMap<String, String>> {
    if let Some(caps) = PATTERN_REGEX.captures(name) {
        let mut map = HashMap::new();
        for name in PATTERN_REGEX.capture_names().flatten() {
            if let Some(m) = caps.name(name) {
                map.insert(name.to_string(), m.as_str().to_string());
            }
        }
        return Some(map);
    }
    None
}

pub fn propose_correction(name: &str) -> (Option<String>, Option<String>) {
    let path = Path::new(name);
    let base = path.file_stem().and_then(|s| s.to_str()).unwrap_or("");
    let ext = path.extension().and_then(|s| s.to_str()).unwrap_or("").to_lowercase();
    
    if ext.is_empty() {
        return (None, None);
    }

    let mut found_type = None;
    for t in VALID_TYPES {
        let pattern = format!(r"(?i)(^|[_\W]){}([_\W]||$)", t);
        if let Ok(re) = Regex::new(&pattern) {
            if re.is_match(base) {
                found_type = Some(t.to_string());
                break;
            }
        }
    }

    let re_date = Regex::new(r"(20\d{6})").unwrap();
    let date_str = re_date.captures(base)
        .map(|c| c[1].to_string())
        .unwrap_or_else(|| Local::now().format("%Y%m%d").to_string());

    let re_ver = Regex::new(r"(?i)v(\d{1,2}|final)").unwrap();
    let mut version = None;
    let mut version_match_str = None;
    if let Some(c) = re_ver.captures(base) {
        let v = &c[1];
        version_match_str = Some(c[0].to_string());
        if v.to_uppercase() == "FINAL" {
            version = Some("FINAL".to_string());
        } else if let Ok(v_int) = v.parse::<u32>() {
            if (1..=99).contains(&v_int) {
                version = Some(v_int.to_string());
            }
        }
    }

    let re_tokens = Regex::new(r"[^A-Za-z0-9]+").unwrap();
    let tokens: Vec<&str> = re_tokens.split(base).collect();
    
    let mut project = None;
    for tok in tokens {
        let is_upper = tok.chars().all(|c| !c.is_alphabetic() || c.is_uppercase());
        let has_alpha = tok.chars().any(|c| c.is_alphabetic());
        if is_upper && has_alpha && tok.len() >= 1 && tok.len() <= 5 {
            if !VALID_TYPES.contains(&tok) && !tok.starts_with('V') {
                project = Some(tok.to_string());
                break;
            }
        }
    }

    let mut clean = base.to_string();
    let removes: Vec<String> = vec![
        re_date.captures(base).map(|c| c[1].to_string()),
        project.clone(),
        found_type.clone(),
        version_match_str,
    ].into_iter().flatten().collect();

    for r in removes {
        // Simple string replacement for cleanup
        clean = clean.replace(&r, " ");
    }
    
    let mut desc = to_snake_case(&clean);
    if desc.is_empty() {
        desc = "sin_descripcion".to_string();
    }

    if found_type.is_none() {
        return (None, Some("baja".to_string()));
    }

    let is_alta = found_type.is_some() && re_date.is_match(base) && project.is_some();
    let confianza = if is_alta { "alta" } else { "media" };

    let proj = project.unwrap_or_else(|| "XXX".to_string());
    
    let tipo = found_type.unwrap();
    let proposed = generate_name(
        &proj, 
        &desc, 
        &tipo, 
        &ext, 
        version.as_deref(), 
        Some(&date_str)
    );

    match proposed {
        Ok(p) => (Some(p), Some(confianza.to_string())),
        Err(_) => (None, None),
    }
}
