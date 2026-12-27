//! The routes. Everything but the board and the login needs a session.

use crate::http::{Fail, Request, Response};
use crate::plotter::Plotter;
use crate::store::{Role, Store, User};
use crate::text::{line, Form, Slug};
use std::fs;
use std::path::PathBuf;

const NOT_FOUND: Fail = Fail(404, "not found");

pub struct App {
    pub store: Store,
    pub plotter: Plotter,
    pub templates: PathBuf,
}

fn number(text: &str) -> Result<u64, Fail> {
    text.parse().map_err(|_| NOT_FOUND)
}

fn need(user: &User, role: Role) -> Result<(), Fail> {
    if user.role < role {
        return Err(Fail(403, "not allowed"));
    }
    Ok(())
}

impl App {
    pub fn handle(&self, request: &Request) -> Result<Response, Fail> {
        let path: Vec<&str> = request.path.trim_start_matches('/').split('/').collect();
        let route = (request.method.as_str(), path.as_slice());
        match route {
            ("GET", ["board"]) => return Ok(Response::html(self.store.board())),
            ("POST", ["login"]) => {
                let form = Form::parse(&request.body)?;
                let token = self.store.login(form.get("name")?, form.get("key")?)?;
                return Ok(Response::text(format!("{token}\n")));
            }
            _ => {}
        }

        let token = request.headers.get("authorization").and_then(|value| value.strip_prefix("Bearer "));
        let user = &self.store.user(token.unwrap_or(""))?;
        match route {
            ("POST", ["logout"]) => self.store.logout(user),
            ("GET", ["me"]) => return Ok(Response::text(self.store.account(user)?)),
            ("POST", ["transfers"]) => {
                let form = Form::parse(&request.body)?;
                self.store.transfer(user, &Slug::parse(form.get("to")?)?, form.number("amount")?)?;
            }
            ("POST", ["vouchers", "redeem"]) => {
                let form = Form::parse(&request.body)?;
                self.store.redeem(user, &Slug::parse(form.get("code")?)?)?;
            }
            ("POST", ["vouchers"]) => {
                need(user, Role::Manager)?;
                let form = Form::parse(&request.body)?;
                self.store.add_voucher(Slug::parse(form.get("code")?)?, form.number_in("amount", 1, 100_000)?)?;
            }
            ("GET", ["templates", name]) => return self.template(&Slug::parse(name)?),
            ("POST", ["drawings"]) => {
                let id = self.store.add_drawing(user, &request.body)?;
                return Ok(Response::text(format!("{id}\n")));
            }
            ("GET", ["drawings", id]) => return Ok(Response::text(self.store.drawing(user, number(id)?)?)),
            ("DELETE", ["drawings", id]) => self.store.delete_drawing(user, number(id)?)?,
            ("GET", ["jobs"]) => return Ok(Response::text(self.store.jobs(user))),
            ("POST", ["jobs"]) => {
                let form = Form::parse(&request.body)?;
                let title = line(form.get("title")?, 80)?;
                let copies = form.number_in("copies", 1, 20)?;
                let id = self.store.submit(user, number(form.get("drawing")?)?, title, copies)?;
                return Ok(Response::text(format!("{id}\n")));
            }
            ("GET", ["jobs", id]) => return Ok(Response::text(self.store.job(user, number(id)?)?.describe(number(id)?))),
            ("GET", ["jobs", id, "drawing"]) => {
                return Ok(Response::text(self.store.job_drawing(user, number(id)?)?));
            }
            ("DELETE", ["jobs", id]) => self.store.cancel(user, number(id)?)?,
            ("POST", ["jobs", id, "plot"]) => {
                need(user, Role::Operator)?;
                self.plot(number(id)?)?;
            }
            _ => return Err(NOT_FOUND),
        }
        Ok(Response::text("ok\n"))
    }

    fn template(&self, name: &Slug) -> Result<Response, Fail> {
        let file = self.templates.join(format!("{name}.plt"));
        fs::read(file).map(Response::text).map_err(|_| NOT_FOUND)
    }

    fn plot(&self, id: u64) -> Result<(), Fail> {
        let job = self.store.start(id)?;
        let result = self.plotter.plot(&job.title, &self.store.drawing_file(job.drawing), job.copies);
        self.store.finish(id, result.is_ok())?;
        result
    }
}
