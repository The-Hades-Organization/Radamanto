//! Hands a drawing over to the plotter.

use crate::http::Fail;
use std::path::Path;
use std::process::{Command, Stdio};

pub struct Plotter {
    command: String,
}

impl Plotter {
    pub fn new(command: String) -> Self {
        Plotter { command }
    }

    /// Runs the configured command once per copy, with the title and the file of the job filled in.
    pub fn plot(&self, title: &str, file: &Path, copies: i64) -> Result<(), Fail> {
        let line = self.command.replace("{file}", &file.display().to_string()).replace("{title}", title);
        for _ in 0..copies {
            let status = Command::new("sh").arg("-c").arg(&line).stdin(Stdio::null()).status()?;
            if !status.success() {
                return Err(Fail(502, "the plotter refused the job"));
            }
        }
        Ok(())
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn reports_how_the_command_ended() {
        let file = Path::new("Cargo.toml");
        assert_eq!(Plotter::new("test -n \"{title}\" -a -f {file}".into()).plot("Bench plan", file, 2), Ok(()));
        assert!(Plotter::new("false".into()).plot("Bench plan", file, 1).is_err());
    }
}
