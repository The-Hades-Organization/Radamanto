mod api;
mod http;
mod page;
mod plotter;
mod store;
mod text;
mod token;

use std::env;
use std::error::Error;
use std::net::{TcpListener, TcpStream};
use std::path::PathBuf;
use std::sync::atomic::{AtomicUsize, Ordering};
use std::sync::Arc;
use std::thread;

const MAX_CONNECTIONS: usize = 64;

/// Counts one open connection for as long as it lives.
struct Slot(Arc<AtomicUsize>);

impl Drop for Slot {
    fn drop(&mut self) {
        self.0.fetch_sub(1, Ordering::SeqCst);
    }
}

fn setting(name: &str, default: &str) -> String {
    env::var(name).unwrap_or_else(|_| default.to_string())
}

fn serve(app: &api::App, mut stream: TcpStream) {
    let response = match http::read_request(&mut stream) {
        Ok(request) => app.handle(&request).unwrap_or_else(http::Response::from),
        Err(fail) => fail.into(),
    };
    // A client that hangs up early is no concern of ours.
    let _ = response.send(&mut stream);
}

fn main() -> Result<(), Box<dyn Error>> {
    let data = PathBuf::from(setting("PLOTTERD_DATA", "data"));
    let members = PathBuf::from(setting("PLOTTERD_MEMBERS", "members.txt"));
    let app = Arc::new(api::App {
        store: store::Store::open(&data, &members)?,
        plotter: plotter::Plotter::new(setting("PLOTTERD_COMMAND", "lp -t \"{title}\" {file}")),
        templates: PathBuf::from(setting("PLOTTERD_TEMPLATES", "templates")),
    });

    let port: u16 = setting("PLOTTERD_PORT", "8631").parse()?;
    let listener = TcpListener::bind(("127.0.0.1", port))?;
    println!("listening on http://{}", listener.local_addr()?);

    let open = Arc::new(AtomicUsize::new(0));
    for stream in listener.incoming().flatten() {
        let slot = Slot(open.clone());
        if open.fetch_add(1, Ordering::SeqCst) >= MAX_CONNECTIONS {
            continue;
        }
        let app = app.clone();
        let started = thread::Builder::new().spawn(move || {
            let _slot = slot;
            serve(&app, stream);
        });
        if let Err(error) = started {
            eprintln!("could not start a thread: {error}");
        }
    }
    Ok(())
}
