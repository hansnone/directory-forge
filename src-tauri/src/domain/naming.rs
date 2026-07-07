use chrono::Local;
use regex::Regex;
use unicode_normalization::UnicodeNormalization;

pub static DEFAULT_VALID_TYPES: &[&str] =
    &["RAW", "PRJ", "CLIP", "AUD", "KOK", "TXT", "MIN", "EXP"];

pub fn build_pattern_regex(valid_types: &[String], custom_pattern: Option<&str>) -> Regex {
    let types_joined = valid_types.join("|");
    
    let pattern_str = if let Some(pattern) = custom_pattern {
        pattern.replace("{valid_types}", &types_joined)
    } else {
        format!(
            r"^(?P<fecha>\d{{8}})_(?P<proyecto>[A-Z0-9]{{1,5}})_(?P<desc>[a-z0-9]+(?:_[a-z0-9]+)*)_(?P<tipo>{})(?:_v(?P<version>\d{{2}}|FINAL))?\.(?P<ext>[a-z0-9]+(?:\.[a-z0-9]+)*)$",
            types_joined
        )
    };
    
    Regex::new(&pattern_str).unwrap_or_else(|_| {
        // Fallback to default if custom regex is invalid
        let fallback = format!(
            r"^(?P<fecha>\d{{8}})_(?P<proyecto>[A-Z0-9]{{1,5}})_(?P<desc>[a-z0-9]+(?:_[a-z0-9]+)*)_(?P<tipo>{})(?:_v(?P<version>\d{{2}}|FINAL))?\.(?P<ext>[a-z0-9]+(?:\.[a-z0-9]+)*)$",
            types_joined
        );
        Regex::new(&fallback).unwrap()
    })
}

pub fn remove_accents(text: &str) -> String {
    text.nfkd()
        .filter(|c| !('\u{0300}'..='\u{036F}').contains(c))
        .collect::<String>()
}

pub fn to_snake_case(text: &str) -> String {
    let text = remove_accents(text).to_lowercase();
    let re = Regex::new(r"[^a-z0-9]+").unwrap();
    let replaced = re.replace_all(&text, "_").into_owned();
    replaced.trim_matches('_').to_string()
}

pub fn generate_name(
    project: &str,
    description: &str,
    tipo: &str,
    ext: &str,
    version: Option<&str>,
    date: Option<&str>,
    valid_types: &[String],
) -> Result<String, String> {
    let tipo_upper = tipo.to_uppercase();
    if !valid_types.contains(&tipo_upper) {
        return Err(format!("Tipo no válido: {}", tipo));
    }
    if project.trim().is_empty() {
        return Err("El proyecto es obligatorio.".into());
    }
    if description.trim().is_empty() {
        return Err("La descripción es obligatoria.".into());
    }
    if ext.trim().is_empty() {
        return Err("La extensión es obligatoria.".into());
    }

    let date_str = date
        .map(|d| d.to_string())
        .unwrap_or_else(|| Local::now().format("%Y%m%d").to_string());

    let desc = to_snake_case(description);

    let project_clean_full: String = remove_accents(project)
        .to_uppercase()
        .chars()
        .filter(|c| c.is_ascii_alphanumeric())
        .collect();

    let project_clean = project_clean_full.chars().take(5).collect::<String>();

    if project_clean.is_empty() {
        return Err("El proyecto no contiene caracteres válidos.".into());
    }
    if desc.is_empty() {
        return Err("La descripción no contiene caracteres válidos.".into());
    }

    let mut ext_clean = ext.trim().to_lowercase();
    if ext_clean.starts_with('.') {
        ext_clean = ext_clean[1..].to_string();
    }

    let ext_re = Regex::new(r"^[a-z0-9]+(\.[a-z0-9]+)*$").unwrap();
    if !ext_re.is_match(&ext_clean) {
        return Err("Extensión inválida (solo letras/números y puntos internos).".into());
    }

    let mut parts = vec![date_str, project_clean, desc, tipo_upper];

    if let Some(v) = version {
        let v_trim = v.trim();
        if !v_trim.is_empty() {
            if v_trim.to_uppercase() == "FINAL" {
                parts.push("vFINAL".into());
            } else {
                match v_trim.parse::<u32>() {
                    Ok(num) if (1..=99).contains(&num) => {
                        parts.push(format!("v{:02}", num));
                    }
                    _ => {
                        return Err("La versión debe ser un entero entre 1 y 99, o 'FINAL'.".into())
                    }
                }
            }
        }
    }

    Ok(format!("{}.{}", parts.join("_"), ext_clean))
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn test_to_snake_case() {
        assert_eq!(to_snake_case("Hola Mundo!! 123"), "hola_mundo_123");
        assert_eq!(to_snake_case("áéíóú_ÁÉÍÓÚ"), "aeiou_aeiou");
    }

    #[test]
    fn test_generate_name_valid() {
        let valid_types = vec!["CLIP".to_string()];
        let name = generate_name(
            "PRJ1",
            "mi video clip",
            "CLIP",
            "mp4",
            Some("1"),
            Some("20231024"),
            &valid_types,
        )
        .unwrap();
        assert_eq!(name, "20231024_PRJ1_mi_video_clip_CLIP_v01.mp4");
    }

    #[test]
    fn test_generate_name_invalid_type() {
        let valid_types = vec!["CLIP".to_string()];
        let err =
            generate_name("PRJ", "desc", "INVALID", "txt", None, None, &valid_types).unwrap_err();
        assert!(err.contains("Tipo no válido"));
    }
}
