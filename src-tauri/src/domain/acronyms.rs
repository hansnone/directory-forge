use super::naming::remove_accents;
use regex::Regex;
use std::collections::HashSet;

const STOPWORDS: &[&str] = &[
    "de", "del", "la", "el", "los", "las", "en", "y", "a", "al", "un", "una",
];

pub fn generate_acronym_suggestions(
    text: &str,
    length: usize,
    existing: Option<HashSet<String>>,
) -> Vec<String> {
    let mut existing_set = HashSet::new();
    if let Some(ext) = existing {
        for e in ext {
            existing_set.insert(e.to_uppercase());
        }
    }

    let norm_text = remove_accents(text).to_lowercase();
    let re = Regex::new(r"[^a-z0-9]+").unwrap();

    let words: Vec<&str> = re.split(&norm_text).filter(|w| !w.is_empty()).collect();
    let mut sig_words: Vec<&str> = words
        .iter()
        .filter(|w| !STOPWORDS.contains(w))
        .copied()
        .collect();

    if sig_words.is_empty() {
        sig_words = words;
    }
    if sig_words.is_empty() {
        return vec![];
    }

    let mut candidates = Vec::new();

    if sig_words.len() == 1 {
        let w = sig_words[0];
        let cand1 = w.chars().take(length).collect::<String>().to_uppercase();
        candidates.push(cand1.clone());

        let cons: String = w.chars().filter(|c| !"aeiou".contains(*c)).collect();
        let cand2 = cons.chars().take(length).collect::<String>().to_uppercase();
        if cand2 != cand1 && cand2.len() >= 3 {
            candidates.push(cand2);
        }
    } else {
        let n = sig_words.len();
        let first_letters: String = sig_words
            .iter()
            .map(|w| w.chars().next().unwrap_or_default())
            .collect();
        candidates.push(
            first_letters
                .chars()
                .take(length)
                .collect::<String>()
                .to_uppercase(),
        );

        if n <= length {
            let prefix_len = length - (n - 1);
            let mut cand2 = String::new();
            cand2.push_str(&sig_words[0].chars().take(prefix_len).collect::<String>());
            for w in &sig_words[1..] {
                if let Some(c) = w.chars().next() {
                    cand2.push(c);
                }
            }
            candidates.push(cand2.to_uppercase());
        }

        let base_len = length / n;
        let rem = length % n;
        let mut cand3 = String::new();
        for (i, w) in sig_words.iter().enumerate() {
            let take = base_len + if i < rem { 1 } else { 0 };
            cand3.push_str(&w.chars().take(take).collect::<String>());
        }
        candidates.push(cand3.to_uppercase());
    }

    let mut seen = HashSet::new();
    let mut filtered = Vec::new();

    for c in candidates {
        if c.len() >= 2 && c.len() <= length && !seen.contains(&c) {
            seen.insert(c.clone());
            filtered.push(c);
        }
    }

    let mut finales = Vec::new();
    for c in filtered {
        let mut res = c.clone();
        let mut counter = 2;
        while existing_set.contains(&res) {
            let suffix = counter.to_string();
            if suffix.len() < length {
                res = format!("{}{}", &c[0..length - suffix.len()], suffix);
            } else {
                res = suffix.clone();
            }
            counter += 1;
        }
        finales.push(res.clone());
        existing_set.insert(res.clone());
    }

    finales.into_iter().take(4).collect()
}
