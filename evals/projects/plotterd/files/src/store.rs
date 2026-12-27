//! Members, credit, drawings and jobs. All of it lives in memory but the drawings and the journal.

use crate::http::Fail;
use crate::page;
use crate::text::Slug;
use crate::token::{same_key, Tokens};
use std::collections::{BTreeMap, HashMap};
use std::fs::{self, File, OpenOptions, Permissions};
use std::io::{self, Write};
use std::os::unix::fs::PermissionsExt;
use std::path::{Path, PathBuf};
use std::sync::{Mutex, MutexGuard};
use std::time::{Duration, Instant};

const PRICE: i64 = 150;
const MAX_DRAWINGS: usize = 20;
const MAX_QUEUED: usize = 20;
const SESSION: Duration = Duration::from_secs(8 * 60 * 60);
const NOT_FOUND: Fail = Fail(404, "not found");

#[derive(Clone, Copy, Debug, PartialEq, PartialOrd)]
pub enum Role {
    Member,
    Operator,
    Manager,
}

/// Who is behind a request.
pub struct User {
    pub name: Slug,
    pub role: Role,
}

struct Member {
    role: Role,
    key: String,
    credit: i64,
}

struct Voucher {
    amount: i64,
    used: bool,
}

#[derive(Clone, Copy, Debug, PartialEq)]
pub enum Status {
    Queued,
    Plotting,
    Done,
}

#[derive(Clone)]
pub struct Job {
    pub owner: Slug,
    pub drawing: u64,
    pub title: String,
    pub copies: i64,
    pub status: Status,
}

impl Job {
    pub fn describe(&self, id: u64) -> String {
        format!("{id}\t{}\t{:?}\t{}\t{}\n", self.owner, self.status, self.copies, self.title)
    }
}

struct State {
    members: BTreeMap<Slug, Member>,
    sessions: HashMap<String, (Slug, Instant)>,
    tokens: Tokens,
    vouchers: HashMap<Slug, Voucher>,
    drawings: BTreeMap<u64, Slug>,
    jobs: BTreeMap<u64, Job>,
    last_id: u64,
}

impl State {
    fn member(&mut self, name: &Slug) -> Result<&mut Member, Fail> {
        self.members.get_mut(name).ok_or(Fail(404, "no such member"))
    }

    fn next_id(&mut self) -> u64 {
        self.last_id += 1;
        self.last_id
    }
}

pub struct Store {
    state: Mutex<State>,
    journal: File,
    drawings: PathBuf,
}

fn read_members(file: &Path) -> io::Result<BTreeMap<Slug, Member>> {
    let bad = |what: &str| io::Error::new(io::ErrorKind::InvalidData, format!("{}: {what}", file.display()));
    if fs::metadata(file)?.permissions().mode() & 0o077 != 0 {
        return Err(bad("must be readable by its owner only (chmod 600)"));
    }
    let mut members = BTreeMap::new();
    for line in fs::read_to_string(file)?.lines().filter(|line| !line.starts_with('#') && !line.trim().is_empty()) {
        let fields: Vec<&str> = line.split_whitespace().collect();
        let [name, role, credit, key] = fields[..] else { return Err(bad("expected: name role credit key")) };
        let role = match role {
            "member" => Role::Member,
            "operator" => Role::Operator,
            "manager" => Role::Manager,
            _ => return Err(bad("unknown role")),
        };
        if key.len() < 24 {
            return Err(bad("an access key needs 24 characters or more"));
        }
        let credit = i64::from(credit.parse::<u32>().map_err(|_| bad("bad credit"))?);
        let member = Member { role, key: key.to_string(), credit };
        if members.insert(Slug::parse(name).map_err(|_| bad("bad name"))?, member).is_some() {
            return Err(bad("a name is there twice"));
        }
    }
    Ok(members)
}

impl Store {
    pub fn open(data: &Path, members: &Path) -> io::Result<Store> {
        let members = read_members(members)?;
        let drawings = data.join("drawings");
        fs::create_dir_all(data)?;
        fs::set_permissions(data, Permissions::from_mode(0o700))?;
        // Drawings belong to the queue, which starts empty.
        if drawings.exists() {
            fs::remove_dir_all(&drawings)?;
        }
        fs::create_dir(&drawings)?;
        let journal = OpenOptions::new().create(true).append(true).open(data.join("journal.log"))?;
        let state = State {
            members,
            sessions: HashMap::new(),
            tokens: Tokens::new(),
            vouchers: HashMap::new(),
            drawings: BTreeMap::new(),
            jobs: BTreeMap::new(),
            last_id: 0,
        };
        Ok(Store { state: Mutex::new(state), journal, drawings })
    }

    fn state(&self) -> MutexGuard<'_, State> {
        self.state.lock().unwrap()
    }

    /// Adds a line to the journal, which the treasurer checks against the till.
    fn record(&self, line: String) -> io::Result<()> {
        (&self.journal).write_all(format!("{line}\n").as_bytes())?;
        self.journal.sync_data()
    }

    pub fn login(&self, name: &str, key: &str) -> Result<String, Fail> {
        let refused = || Fail(401, "wrong name or key");
        let name = Slug::parse(name).map_err(|_| refused())?;
        let mut state = self.state();
        if !state.members.get(&name).is_some_and(|member| same_key(&member.key, key)) {
            return Err(refused());
        }
        state.sessions.retain(|_, (owner, _)| *owner != name);
        let token = state.tokens.issue();
        state.sessions.insert(token.clone(), (name, Instant::now() + SESSION));
        Ok(token)
    }

    pub fn logout(&self, user: &User) {
        self.state().sessions.retain(|_, (owner, _)| *owner != user.name);
    }

    pub fn user(&self, token: &str) -> Result<User, Fail> {
        let mut state = self.state();
        let name = match state.sessions.get(token) {
            Some((name, expires)) if *expires > Instant::now() => name.clone(),
            _ => return Err(Fail(401, "log in first")),
        };
        let role = state.member(&name)?.role;
        Ok(User { name, role })
    }

    pub fn account(&self, user: &User) -> Result<String, Fail> {
        let mut state = self.state();
        let member = state.member(&user.name)?;
        Ok(format!("{}\t{:?}\t{}\n", user.name, member.role, member.credit))
    }

    /// Moves credit from the user to another member.
    pub fn transfer(&self, user: &User, to: &Slug, amount: i64) -> Result<(), Fail> {
        let mut state = self.state();
        if *to == user.name {
            return Err(Fail(400, "that is your own account"));
        }
        let credit = state.member(&user.name)?.credit;
        if amount > credit {
            return Err(Fail(402, "not enough credit"));
        }
        let too_large = Fail(400, "amount too large");
        let (Some(left), Some(raised)) = (credit.checked_sub(amount), state.member(to)?.credit.checked_add(amount)) else {
            return Err(too_large);
        };
        self.record(format!("transfer {} {to} {amount}", user.name))?;
        state.member(&user.name)?.credit = left;
        state.member(to)?.credit = raised;
        Ok(())
    }

    pub fn add_voucher(&self, code: Slug, amount: i64) -> Result<(), Fail> {
        if code.as_str().len() < 16 {
            return Err(Fail(400, "a voucher code needs 16 characters or more"));
        }
        let mut state = self.state();
        if state.vouchers.contains_key(&code) {
            return Err(Fail(409, "that code exists"));
        }
        state.vouchers.insert(code, Voucher { amount, used: false });
        Ok(())
    }

    fn voucher_amount(&self, code: &Slug) -> Result<i64, Fail> {
        match self.state().vouchers.get(code) {
            Some(voucher) if !voucher.used => Ok(voucher.amount),
            _ => Err(Fail(404, "no such voucher")),
        }
    }

    /// Turns a voucher into credit.
    pub fn redeem(&self, user: &User, code: &Slug) -> Result<(), Fail> {
        let amount = self.voucher_amount(code)?;
        self.record(format!("voucher {} {code} {amount}", user.name))?;
        let mut state = self.state();
        state.member(&user.name)?.credit += amount;
        if let Some(voucher) = state.vouchers.get_mut(code) {
            voucher.used = true;
        }
        Ok(())
    }

    pub fn drawing_file(&self, id: u64) -> PathBuf {
        self.drawings.join(format!("{id}.plt"))
    }

    pub fn add_drawing(&self, user: &User, content: &[u8]) -> Result<u64, Fail> {
        if !content.starts_with(b"IN;") || !content.is_ascii() {
            return Err(Fail(400, "not an HPGL drawing"));
        }
        let mut state = self.state();
        if state.drawings.values().filter(|owner| **owner == user.name).count() >= MAX_DRAWINGS {
            return Err(Fail(409, "too many drawings, delete one first"));
        }
        let id = state.next_id();
        fs::write(self.drawing_file(id), content)?;
        state.drawings.insert(id, user.name.clone());
        Ok(id)
    }

    pub fn drawing(&self, user: &User, id: u64) -> Result<Vec<u8>, Fail> {
        match self.state().drawings.get(&id) {
            Some(owner) if *owner == user.name || user.role >= Role::Operator => {}
            _ => return Err(NOT_FOUND),
        }
        fs::read(self.drawing_file(id)).map_err(|_| NOT_FOUND)
    }

    pub fn delete_drawing(&self, user: &User, id: u64) -> Result<(), Fail> {
        let mut state = self.state();
        if state.drawings.get(&id) != Some(&user.name) {
            return Err(NOT_FOUND);
        }
        if state.jobs.values().any(|job| job.drawing == id && job.status != Status::Done) {
            return Err(Fail(409, "a job still needs this drawing"));
        }
        fs::remove_file(self.drawing_file(id))?;
        state.drawings.remove(&id);
        Ok(())
    }

    /// Queues a job and takes its price from the credit of the user.
    pub fn submit(&self, user: &User, drawing: u64, title: String, copies: i64) -> Result<u64, Fail> {
        let mut state = self.state();
        if !state.drawings.contains_key(&drawing) {
            return Err(Fail(404, "no such drawing"));
        }
        if state.jobs.values().filter(|job| job.owner == user.name && job.status == Status::Queued).count() >= MAX_QUEUED {
            return Err(Fail(409, "too many jobs in the queue"));
        }
        let member = state.member(&user.name)?;
        if member.credit < copies * PRICE {
            return Err(Fail(402, "not enough credit"));
        }
        member.credit -= copies * PRICE;
        let id = state.next_id();
        state.jobs.insert(id, Job { owner: user.name.clone(), drawing, title, copies, status: Status::Queued });
        Ok(id)
    }

    pub fn jobs(&self, user: &User) -> String {
        let state = self.state();
        let visible = state.jobs.iter().filter(|(_, job)| job.owner == user.name || user.role >= Role::Operator);
        visible.map(|(id, job)| job.describe(*id)).collect()
    }

    pub fn job(&self, user: &User, id: u64) -> Result<Job, Fail> {
        match self.state().jobs.get(&id) {
            Some(job) if job.owner == user.name || user.role >= Role::Operator => Ok(job.clone()),
            _ => Err(NOT_FOUND),
        }
    }

    /// The drawing as it will be plotted for a job.
    pub fn job_drawing(&self, user: &User, id: u64) -> Result<Vec<u8>, Fail> {
        let job = self.job(user, id)?;
        fs::read(self.drawing_file(job.drawing)).map_err(|_| NOT_FOUND)
    }

    /// Takes a job out of the queue and gives its price back to its owner.
    pub fn cancel(&self, user: &User, id: u64) -> Result<(), Fail> {
        let mut state = self.state();
        let job = match state.jobs.get(&id) {
            Some(job) if job.owner == user.name || user.role >= Role::Operator => job.clone(),
            _ => return Err(NOT_FOUND),
        };
        if job.status != Status::Queued {
            return Err(Fail(409, "the job is not in the queue any more"));
        }
        state.member(&job.owner)?.credit += job.copies * PRICE;
        state.jobs.remove(&id);
        Ok(())
    }

    /// Marks a queued job as being plotted.
    pub fn start(&self, id: u64) -> Result<Job, Fail> {
        let mut state = self.state();
        let job = state.jobs.get_mut(&id).ok_or(NOT_FOUND)?;
        if job.status != Status::Queued {
            return Err(Fail(409, "the job is not in the queue any more"));
        }
        job.status = Status::Plotting;
        Ok(job.clone())
    }

    /// Closes a job that was plotted, or puts it back in the queue.
    pub fn finish(&self, id: u64, plotted: bool) -> Result<(), Fail> {
        let mut state = self.state();
        let job = state.jobs.get_mut(&id).ok_or(NOT_FOUND)?;
        job.status = if plotted { Status::Done } else { Status::Queued };
        if plotted {
            self.record(format!("plot {} {id} {}", job.owner, job.copies * PRICE))?;
        }
        Ok(())
    }

    pub fn board(&self) -> String {
        let state = self.state();
        let queued = state.jobs.iter().filter(|(_, job)| job.status != Status::Done);
        let rows: String = queued.map(|(id, job)| page::row(*id, &job.owner, &job.title)).collect();
        page::board(&rows)
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    const KEY: &str = "0123456789abcdef01234567";

    fn store(test: &str) -> Store {
        let folder = std::env::temp_dir().join(format!("plotterd-{}-{test}", std::process::id()));
        fs::create_dir_all(&folder).unwrap();
        let members = folder.join("members.txt");
        fs::write(&members, format!("ana member 1000 {KEY}\nbo member 0 {KEY}\notto operator 0 {KEY}\n")).unwrap();
        fs::set_permissions(&members, Permissions::from_mode(0o600)).unwrap();
        Store::open(&folder.join("data"), &members).unwrap()
    }

    fn user(store: &Store, name: &str) -> User {
        store.user(&store.login(name, KEY).unwrap()).unwrap()
    }

    fn credit(store: &Store, name: &str) -> i64 {
        store.state().member(&Slug::parse(name).unwrap()).unwrap().credit
    }

    #[test]
    fn a_job_is_paid_plotted_and_closed() {
        let store = store("job");
        let ana = user(&store, "ana");
        let drawing = store.add_drawing(&ana, b"IN;PU;").unwrap();
        let id = store.submit(&ana, drawing, "Bench plan".into(), 2).unwrap();
        assert_eq!(credit(&store, "ana"), 700);
        assert!(store.board().contains("Bench plan"));
        store.start(id).unwrap();
        store.finish(id, true).unwrap();
        assert_eq!(store.job(&ana, id).unwrap().status, Status::Done);
        let journal = fs::read_to_string(store.drawings.with_file_name("journal.log")).unwrap();
        assert!(journal.ends_with(&format!("plot ana {id} 300\n")));
        assert!(store.cancel(&ana, id).is_err());
    }

    #[test]
    fn a_cancelled_job_is_refunded() {
        let store = store("cancel");
        let ana = user(&store, "ana");
        let drawing = store.add_drawing(&ana, b"IN;PU;").unwrap();
        let id = store.submit(&ana, drawing, "Bench plan".into(), 1).unwrap();
        assert!(store.job(&user(&store, "bo"), id).is_err());
        store.cancel(&ana, id).unwrap();
        assert_eq!(credit(&store, "ana"), 1000);
        store.delete_drawing(&ana, drawing).unwrap();
    }

    #[test]
    fn credit_moves_between_members() {
        let store = store("credit");
        let (ana, bo) = (user(&store, "ana"), user(&store, "bo"));
        store.transfer(&ana, &bo.name, 300).unwrap();
        assert!(store.transfer(&bo, &ana.name, 301).is_err());
        let code = Slug::parse("spring-0123456789").unwrap();
        store.add_voucher(code.clone(), 500).unwrap();
        store.redeem(&bo, &code).unwrap();
        assert!(store.redeem(&bo, &code).is_err());
        assert_eq!((credit(&store, "ana"), credit(&store, "bo")), (700, 800));
    }

    #[test]
    fn a_wrong_key_is_refused() {
        assert!(store("login").login("ana", "wrong").is_err());
    }
}
