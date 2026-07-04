use regex::Regex;
use once_cell::sync::Lazy;
use unicode_normalization::UnicodeNormalization;
use chrono::Local;

pub static VALID_TYPES: &[&str] = &["RAW", "PRJ", "CLIP", "AUD", "KOK", "TXT", "MIN", "EXP"];

pub static PATTERN_REGEX: Lazy<Regex> = Lazy::new(|| {
    Regex::new(r"^(?P<fecha>\d{8})_(?P<proyecto>[A-Z0-9]{1,5})_(?P<desc>[a-z0-9]+(?:_[a-z0-9]+)*)_(?P<tipo>RAW|PRJ|CLIP|AUD|KOK|TXT|MIN|EXP)(?:_v(?P<version>\d{2}|FINAL))?\.(?P<ext>[a-z0-9]+(?:\.[a-z0-9]+)*)$").unwrap()
});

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
) -> Result<String, String> {
    let tipo_upper = tipo.to_uppercase();
    if !VALID_TYPES.contains(&tipo_upper.as_str()) {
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

    let date_str = date.map(|d| d.to_string()).unwrap_or_else(|| {
        Local::now().format("%Y%m%d").to_string()
    });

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
                    _ => return Err("La versión debe ser un entero entre 1 y 99, o 'FINAL'.".into()),
                }
            }
        }
    }

    Ok(format!("{}.{}", parts.join("_"), ext_clean))
}
