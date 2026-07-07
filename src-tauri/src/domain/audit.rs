use chrono::Local;
use regex::Regex;
use std::collections::HashMap;
use std::path::Path;

use super::naming::{build_pattern_regex, generate_name, to_snake_case};

pub fn validate_name(name: &str, valid_types: &[String], custom_pattern: Option<&str>) -> Option<HashMap<String, String>> {
    let pattern_regex = build_pattern_regex(valid_types, custom_pattern);
    if let Some(caps) = pattern_regex.captures(name) {
        let mut map = HashMap::new();
        for name in pattern_regex.capture_names().flatten() {
            if let Some(m) = caps.name(name) {
                map.insert(name.to_string(), m.as_str().to_string());
            }
        }
        return Some(map);
    }
    None
}

pub fn propose_correction(name: &str, valid_types: &[String]) -> (Option<String>, Option<String>) {
    let path = Path::new(name);
    let base = path.file_stem().and_then(|s| s.to_str()).unwrap_or("");
    let ext = path
        .extension()
        .and_then(|s| s.to_str())
        .unwrap_or("")
        .to_lowercase();

    if ext.is_empty() {
        return (None, None);
    }

    let mut found_type = None;
    for t in valid_types {
        let pattern = format!(r"(?i)(^|[_\W]){}([_\W]||$)", t);
        if let Ok(re) = Regex::new(&pattern) {
            if re.is_match(base) {
                found_type = Some(t.to_string());
                break;
            }
        }
    }

    let re_date = Regex::new(r"(20\d{6})").unwrap();
    let date_str = re_date
        .captures(base)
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
            if !valid_types.iter().any(|v| v == tok) && !tok.starts_with('V') {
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
    ]
    .into_iter()
    .flatten()
    .collect();

    for r in removes {
        // Simple string replacement for cleanup
        clean = clean.replacen(&r, " ", 1);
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
        Some(&date_str),
        valid_types,
    );

    match proposed {
        Ok(p) => (Some(p), Some(confianza.to_string())),
        Err(_) => (None, None),
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn test_validate_name_valid() {
        let valid_types = vec!["RAW".to_string()];
        let result = validate_name("20231024_PROJ_description_RAW_v01.pdf", &valid_types, None);
        assert!(result.is_some());
    }

    #[test]
    fn test_validate_name_invalid() {
        let valid_types = vec!["RAW".to_string()];
        let result = validate_name("my_bad_file_name.pdf", &valid_types, None);
        assert!(result.is_none());
    }

    #[test]
    fn test_propose_correction_high_confidence() {
        let valid_types = vec!["RAW".to_string()];
        // High confidence: has DATE, PROJECT, and TYPE
        let (proposed, conf) = propose_correction("20231024_PROJ_some_desc_RAW.pdf", &valid_types);
        assert_eq!(proposed.unwrap(), "20231024_PROJ_some_desc_RAW.pdf");
        assert_eq!(conf.unwrap(), "alta");
    }

    #[test]
    fn test_propose_correction_low_confidence() {
        let valid_types = vec!["RAW".to_string()];
        // Low confidence: missing TYPE
        let (proposed, conf) = propose_correction("random_file.pdf", &valid_types);
        assert!(proposed.is_none());
        assert_eq!(conf.unwrap(), "baja");
    }
}
