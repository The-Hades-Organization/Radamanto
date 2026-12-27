//! The board: the page that the screen on the workshop wall shows.

use crate::text::Slug;
use std::fmt;

/// The longest title that fits in a column of the screen.
const TITLE_WIDTH: usize = 24;

struct Cell<'a>(&'a str);

impl fmt::Display for Cell<'_> {
    fn fmt(&self, f: &mut fmt::Formatter) -> fmt::Result {
        for c in self.0.chars() {
            match c {
                '&' => f.write_str("&amp;")?,
                '<' => f.write_str("&lt;")?,
                '>' => f.write_str("&gt;")?,
                '"' => f.write_str("&quot;")?,
                '\'' => f.write_str("&#39;")?,
                _ => write!(f, "{c}")?,
            }
        }
        Ok(())
    }
}

fn shorten(title: &str) -> String {
    if title.len() <= TITLE_WIDTH {
        return title.to_string();
    }
    format!("{}...", &title[..TITLE_WIDTH])
}

pub fn row(id: u64, owner: &Slug, title: &str) -> String {
    let title = shorten(title);
    format!("<tr><td>{id}</td><td>{owner}</td><td>{}</td></tr>\n", Cell(&title))
}

pub fn board(rows: &str) -> String {
    format!(
        "<!DOCTYPE html>\n<html lang=\"en\"><head><meta charset=\"utf-8\"><meta http-equiv=\"refresh\" content=\"30\">\
         <title>Plotter queue</title></head>\n<body><h1>Plotter queue</h1>\n<table>\n\
         <tr><th>Job</th><th>Member</th><th>Title</th></tr>\n{rows}</table></body></html>\n"
    )
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn long_titles_are_shortened() {
        assert_eq!(shorten("Bench plan"), "Bench plan");
        assert_eq!(shorten("Bench plan with all the joints"), "Bench plan with all the ...");
    }
}
