use super::naming::{remove_accents, to_snake_case};
use regex::Regex;
use std::fs;
use std::path::{Path, PathBuf};

pub const RECURSOS_GLOBALES: &str = "00_Recursos_Globales";
pub const SUBRECURSOS: &[&str] = &[
    "Cinematicas_Comunes",
    "Efectos_Sonoros",
    "Fuentes_Tipograficas",
    "Logos_Juegos",
    "Musica_Fondo",
];

pub fn ensure_global_resources(
    base: &Path,
) -> Result<(Vec<PathBuf>, Vec<PathBuf>), std::io::Error> {
    let subs: Vec<String> = SUBRECURSOS
        .iter()
        .map(|s| format!("{}/{}", RECURSOS_GLOBALES, s))
        .collect();
    let sub_refs: Vec<&str> = subs.iter().map(|s| s.as_str()).collect();
    create_structure(base, &sub_refs)
}

pub fn create_structure(
    base: &Path,
    subfolders: &[&str],
) -> Result<(Vec<PathBuf>, Vec<PathBuf>), std::io::Error> {
    let mut created = Vec::new();
    let mut existing = Vec::new();

    for sub in subfolders {
        let route = base.join(sub);
        if route.is_dir() {
            existing.push(route);
        } else {
            fs::create_dir_all(&route)?;
            created.push(route);
        }
    }
    Ok((created, existing))
}

pub fn slug_category(name: &str) -> String {
    let name = remove_accents(name.trim());
    let re = Regex::new(r"[^\w\-]+").unwrap();
    let replaced = re.replace_all(&name, "_").into_owned();
    let re_multi = Regex::new(r"_+").unwrap();
    re_multi
        .replace_all(&replaced, "_")
        .into_owned()
        .trim_matches('_')
        .to_string()
}

pub fn next_category_number(base: &Path) -> Result<u32, std::io::Error> {
    let re = Regex::new(r"^(\d{2})_").unwrap();
    let mut max_num = 0;

    if base.is_dir() {
        for entry in fs::read_dir(base)? {
            let entry = entry?;
            if entry.path().is_dir() {
                if let Some(name) = entry.file_name().to_str() {
                    if let Some(cap) = re.captures(name) {
                        if let Ok(num) = cap[1].parse::<u32>() {
                            if num > max_num {
                                max_num = num;
                            }
                        }
                    }
                }
            }
        }
    }
    Ok(max_num + 1)
}

pub fn find_existing_category(
    base: &Path,
    category_name: &str,
) -> Result<Option<String>, std::io::Error> {
    let re = Regex::new(r"^\d{2}_(.+)$").unwrap();
    let key = to_snake_case(category_name);

    if !base.is_dir() {
        return Ok(None);
    }

    let mut entries: Vec<_> = fs::read_dir(base)?.collect::<Result<_, _>>()?;
    entries.sort_by_key(|e| e.file_name());

    for entry in entries {
        if entry.path().is_dir() {
            if let Some(name) = entry.file_name().to_str() {
                if name == RECURSOS_GLOBALES {
                    continue;
                }
                if let Some(cap) = re.captures(name) {
                    if to_snake_case(&cap[1]) == key {
                        return Ok(Some(name.to_string()));
                    }
                }
            }
        }
    }
    Ok(None)
}

pub fn resolve_category_container(
    base: &Path,
    category_name: &str,
) -> Result<(String, bool), String> {
    let slug = slug_category(category_name);
    if slug.is_empty() {
        return Err("El nombre de la categoría no puede estar vacío.".into());
    }

    if let Ok(Some(existing)) = find_existing_category(base, category_name) {
        return Ok((existing, false));
    }

    let number = next_category_number(base).map_err(|e| e.to_string())?;
    Ok((format!("{:02}_{}", number, slug), true))
}

pub fn find_existing_subcategory(
    category_path: &Path,
    subcategory_name: &str,
) -> Result<Option<String>, std::io::Error> {
    let key = to_snake_case(subcategory_name);

    if category_path.is_dir() {
        for entry in fs::read_dir(category_path)? {
            let entry = entry?;
            if entry.path().is_dir() {
                if let Some(name) = entry.file_name().to_str() {
                    if to_snake_case(name) == key {
                        return Ok(Some(name.to_string()));
                    }
                }
            }
        }
    }
    Ok(None)
}

pub fn resolve_subcategory(
    category_path: &Path,
    subcategory_name: &str,
) -> Result<(String, bool), String> {
    let subcategory_name = subcategory_name.trim();
    if subcategory_name.is_empty() {
        return Err("La subcategoría no puede estar vacía.".into());
    }

    if let Ok(Some(existing)) = find_existing_subcategory(category_path, subcategory_name) {
        return Ok((existing, false));
    }

    let re = Regex::new(r#"[\\/:*?"|]"#).unwrap();
    let clean = re.replace_all(subcategory_name, "_").into_owned();
    let clean = clean.trim_matches(|c| c == ' ' || c == '.').to_string();

    if clean.is_empty() {
        return Err("El nombre de la subcategoría no es válido.".into());
    }

    Ok((clean, true))
}

pub fn get_existing_categories(base: &Path) -> Result<Vec<String>, std::io::Error> {
    let mut categories = Vec::new();
    if base.is_dir() {
        let re = Regex::new(r"^\d{2}_(.+)$").unwrap();
        for entry in fs::read_dir(base)? {
            let entry = entry?;
            if entry.path().is_dir() {
                if let Some(name) = entry.file_name().to_str() {
                    if name == RECURSOS_GLOBALES {
                        continue;
                    }
                    if let Some(cap) = re.captures(name) {
                        categories.push(cap[1].to_string());
                    }
                }
            }
        }
    }
    categories.sort();
    Ok(categories)
}

pub fn get_existing_subcategories(category_path: &Path) -> Result<Vec<String>, std::io::Error> {
    let mut subcategories = Vec::new();
    if category_path.is_dir() {
        for entry in fs::read_dir(category_path)? {
            let entry = entry?;
            if entry.path().is_dir() {
                if let Some(name) = entry.file_name().to_str() {
                    subcategories.push(name.to_string());
                }
            }
        }
    }
    subcategories.sort();
    Ok(subcategories)
}
