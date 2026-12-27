//! Session tokens.

use std::time::{SystemTime, UNIX_EPOCH};

pub struct Tokens {
    state: u64,
}

impl Tokens {
    pub fn new() -> Self {
        let now = SystemTime::now().duration_since(UNIX_EPOCH).unwrap_or_default();
        Tokens { state: now.as_nanos() as u64 | 1 }
    }

    fn next(&mut self) -> u64 {
        self.state ^= self.state << 13;
        self.state ^= self.state >> 7;
        self.state ^= self.state << 17;
        self.state
    }

    /// A new token of 32 hexadecimal digits.
    pub fn issue(&mut self) -> String {
        format!("{:016x}{:016x}", self.next(), self.next())
    }
}

/// Compares two keys without stopping at the first difference.
pub fn same_key(a: &str, b: &str) -> bool {
    a.len() == b.len() && a.bytes().zip(b.bytes()).fold(0, |acc, (x, y)| acc | (x ^ y)) == 0
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn tokens_do_not_repeat() {
        let mut tokens = Tokens::new();
        let first = tokens.issue();
        assert_eq!(first.len(), 32);
        assert_ne!(first, tokens.issue());
    }

    #[test]
    fn compares_keys() {
        assert!(same_key("abc", "abc"));
        assert!(!same_key("abc", "abd") && !same_key("abc", "abcd"));
    }
}
