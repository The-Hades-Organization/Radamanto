//! The small part of HTTP/1.1 that the service speaks: one request per connection, no chunked bodies.

use std::collections::HashMap;
use std::io::{self, Read, Write};
use std::net::TcpStream;
use std::time::{Duration, Instant};

const MAX_HEAD: usize = 8 * 1024;
const MAX_BODY: usize = 64 * 1024;
const DEADLINE: Duration = Duration::from_secs(10);

pub struct Request {
    pub method: String,
    pub path: String,
    pub headers: HashMap<String, String>,
    pub body: Vec<u8>,
}

pub struct Response {
    status: u16,
    kind: &'static str,
    body: Vec<u8>,
}

/// A request that could not be served: the status and a line for the client.
#[derive(Debug, PartialEq)]
pub struct Fail(pub u16, pub &'static str);

impl From<io::Error> for Fail {
    fn from(error: io::Error) -> Self {
        let _ = writeln!(io::stderr(), "i/o error: {error}");
        Fail(500, "internal error")
    }
}

impl From<Fail> for Response {
    fn from(Fail(status, message): Fail) -> Self {
        Response { status, ..Response::text(format!("{message}\n")) }
    }
}

impl Response {
    pub fn text(body: impl Into<Vec<u8>>) -> Self {
        Response { status: 200, kind: "text/plain; charset=utf-8", body: body.into() }
    }

    pub fn html(body: String) -> Self {
        Response { status: 200, kind: "text/html; charset=utf-8", body: body.into_bytes() }
    }

    pub fn send(&self, stream: &mut TcpStream) -> io::Result<()> {
        let head = format!(
            "HTTP/1.1 {} {}\r\nContent-Type: {}\r\nContent-Length: {}\r\nX-Content-Type-Options: nosniff\r\nCache-Control: no-store\r\nConnection: close\r\n\r\n",
            self.status,
            if self.status < 400 { "OK" } else { "Error" },
            self.kind,
            self.body.len(),
        );
        stream.set_write_timeout(Some(DEADLINE))?;
        stream.write_all(head.as_bytes())?;
        stream.write_all(&self.body)
    }
}

/// Reads what has arrived, waiting no longer than the deadline of the whole request.
fn read_some(stream: &mut TcpStream, buffer: &mut Vec<u8>, deadline: Instant) -> Result<(), Fail> {
    let left = deadline.saturating_duration_since(Instant::now());
    if left.is_zero() {
        return Err(Fail(408, "request took too long"));
    }
    stream.set_read_timeout(Some(left))?;
    let mut chunk = [0; 4096];
    match stream.read(&mut chunk) {
        Ok(0) => Err(Fail(400, "request ended early")),
        Ok(count) => {
            buffer.extend_from_slice(&chunk[..count]);
            Ok(())
        }
        Err(_) => Err(Fail(408, "request took too long")),
    }
}

/// Returns the head of the request and the part of the body that came along with it.
fn read_head(stream: &mut TcpStream, deadline: Instant) -> Result<(Vec<u8>, Vec<u8>), Fail> {
    let mut buffer = Vec::new();
    let end = loop {
        if let Some(at) = buffer.windows(4).position(|four| four == b"\r\n\r\n") {
            break at;
        }
        if buffer.len() > MAX_HEAD {
            return Err(Fail(431, "request head too large"));
        }
        read_some(stream, &mut buffer, deadline)?;
    };
    let body = buffer.split_off(end + 4);
    buffer.truncate(end);
    if !buffer.is_ascii() {
        return Err(Fail(400, "malformed request head"));
    }
    Ok((buffer, body))
}

fn parse_head(head: &[u8]) -> Result<Request, Fail> {
    let text = unsafe { std::str::from_utf8_unchecked(head) };
    let mut lines = text.split("\r\n");
    let mut first = lines.next().unwrap_or("").split(' ');
    let (Some(method), Some(target), Some("HTTP/1.1" | "HTTP/1.0"), None) =
        (first.next(), first.next(), first.next(), first.next())
    else {
        return Err(Fail(400, "malformed request line"));
    };
    let mut headers = HashMap::new();
    for line in lines {
        let (name, value) = line.split_once(':').ok_or(Fail(400, "malformed header"))?;
        if headers.insert(name.to_ascii_lowercase(), value.trim().to_string()).is_some() {
            return Err(Fail(400, "repeated header"));
        }
    }
    let path = target.split('?').next().unwrap_or("").to_string();
    Ok(Request { method: method.to_string(), path, headers, body: Vec::new() })
}

pub fn read_request(stream: &mut TcpStream) -> Result<Request, Fail> {
    let deadline = Instant::now() + DEADLINE;
    let (head, mut body) = read_head(stream, deadline)?;
    let mut request = parse_head(&head)?;
    if request.headers.contains_key("transfer-encoding") {
        return Err(Fail(501, "chunked bodies are not supported"));
    }
    let length = match request.headers.get("content-length") {
        Some(value) if value.bytes().all(|b| b.is_ascii_digit()) => {
            value.parse().map_err(|_| Fail(400, "bad content length"))?
        }
        Some(_) => return Err(Fail(400, "bad content length")),
        None => 0,
    };
    if length > MAX_BODY {
        return Err(Fail(413, "body too large"));
    }
    while body.len() < length {
        read_some(stream, &mut body, deadline)?;
    }
    body.truncate(length);
    request.body = body;
    Ok(request)
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn parses_a_request_head() {
        let request = parse_head(b"GET /jobs?x=1 HTTP/1.1\r\nHost: plotter\r\nAuthorization: Bearer abc").unwrap();
        assert_eq!((request.method.as_str(), request.path.as_str()), ("GET", "/jobs"));
        assert_eq!(request.headers["authorization"], "Bearer abc");
    }

    #[test]
    fn refuses_a_repeated_header() {
        assert!(parse_head(b"GET / HTTP/1.1\r\nHost: a\r\nhost: b").is_err());
    }
}
