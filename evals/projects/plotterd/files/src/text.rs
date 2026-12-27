//! Reading values that come from outside.

use crate::http::Fail;
use std::collections::HashMap;
use std::fmt;

/// A short name: lower case letters, digits and dashes.
#[derive(Clone, Debug, PartialEq, Eq, PartialOrd, Ord, Hash)]
pub struct Slug(String);

impl Slug {
    pub fn parse(text: &str) -> Result<Slug, Fail> {
        let fits = |b: u8| b.is_ascii_lowercase() || b.is_ascii_digit() || b == b'-';
        if text.is_empty() || text.len() > 40 || !text.bytes().all(fits) {
            return Err(Fail(400, "bad name"));
        }
        Ok(Slug(text.to_string()))
    }

    pub fn as_str(&self) -> &str {
        &self.0
    }
}

impl fmt::Display for Slug {
    fn fmt(&self, f: &mut fmt::Formatter) -> fmt::Result {
        f.write_str(&self.0)
    }
}

/// One line of free text of at most `max` characters.
pub fn line(text: &str, max: usize) -> Result<String, Fail> {
    let text = text.trim();
    if text.is_empty() || text.chars().count() > max || text.chars().any(char::is_control) {
        return Err(Fail(400, "text is empty, too long or has control characters"));
    }
    Ok(text.to_string())
}

fn decode(text: &str) -> Option<String> {
    let mut bytes = text.bytes();
    let mut out = Vec::with_capacity(text.len());
    while let Some(byte) = bytes.next() {
        out.push(match byte {
            b'+' => b' ',
            b'%' => {
                let high = char::from(bytes.next()?).to_digit(16)?;
                let low = char::from(bytes.next()?).to_digit(16)?;
                (high * 16 + low) as u8
            }
            other => other,
        });
    }
    String::from_utf8(out).ok()
}

/// The fields of a form body (`application/x-www-form-urlencoded`).
pub struct Form(HashMap<String, String>);

impl Form {
    pub fn parse(body: &[u8]) -> Result<Form, Fail> {
        let bad = Fail(400, "malformed form");
        let Ok(text) = std::str::from_utf8(body) else { return Err(bad) };
        let mut fields = HashMap::new();
        for pair in text.split('&').filter(|pair| !pair.is_empty()) {
            let (name, value) = pair.split_once('=').unwrap_or((pair, ""));
            let (Some(name), Some(value)) = (decode(name), decode(value)) else { return Err(bad) };
            fields.insert(name, value);
        }
        Ok(Form(fields))
    }

    pub fn get(&self, name: &str) -> Result<&str, Fail> {
        self.0.get(name).map(String::as_str).ok_or(Fail(400, "a field is missing"))
    }

    pub fn number(&self, name: &str) -> Result<i64, Fail> {
        self.get(name)?.parse().map_err(|_| Fail(400, "a field is not a number"))
    }

    pub fn number_in(&self, name: &str, low: i64, high: i64) -> Result<i64, Fail> {
        match self.number(name)? {
            value if (low..=high).contains(&value) => Ok(value),
            _ => Err(Fail(400, "a number is out of range")),
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn reads_a_form() {
        let form = Form::parse(b"title=Bench+plan%2C+v2&sheets=3").unwrap();
        assert_eq!(form.get("title"), Ok("Bench plan, v2"));
        assert_eq!(form.number_in("sheets", 1, 50), Ok(3));
        assert!(form.number_in("sheets", 1, 2).is_err());
        assert!(form.get("copies").is_err());
    }
}
