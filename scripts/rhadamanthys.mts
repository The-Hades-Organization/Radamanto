// Downloads and checks the skills indexed in skills.json, always at the pinned commit.
// What comes from the network and what is in the cache are untrusted: nothing there runs, and `fetch` accepts a folder
// only if its git tree hash, computed from the files on disk, is the one in skills.json.
import { spawn, type ChildProcess } from "node:child_process";
import { createHash, verify } from "node:crypto";
import { existsSync, lstatSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, readlinkSync, realpathSync, renameSync, rmSync, statSync, writeFileSync } from "node:fs";
import { homedir } from "node:os";
import { basename, join, resolve, sep } from "node:path";
import { compare, open, parse, sarif, type Finding, type Findings } from "./findings.mts";

// The last release; commits of `main` after it keep the number. `check.mts` compares it with CHANGELOG.md and the READMEs.
export const version = "1.1.0";

type Source = { commit: string; license: string };
type Entry = { source: string; root: string; tree: string; skill: string; entry?: string };
export type Index = { sources: Record<string, Source>; skills: Record<string, Entry> };
type Skill = Required<Entry> & { id: string; commit: string; dir: string };

const env = process.env;
const pt = (env.LC_ALL || env.LC_MESSAGES || env.LANG || "").startsWith("pt");
// m("english", "português"): picks the message for the locale.
const m = (english: string, portuguese: string) => (pt ? portuguese : english);
const indexFile = join(import.meta.dirname, "..", "skills.json");

// Up to 1.0.0 the project was called Radamanto. COMPATIBILITY.md keeps the old names working, and the new ones win:
// scripts/radamanto loads this same program, which then calls itself by that name.
const me = basename(process.argv[1] ?? "") === "radamanto" ? "radamanto" : "rhadamanthys";
// The value of the first of the two variables that is set, with its name for the messages.
const setting = (name: string) => [`RHADAMANTHYS_${name}`, `RADAMANTO_${name}`].map((key) => ({ key, value: env[key] })).find(({ value }) => value);
// The folder to write in, and the ones to read, in order. Who only has the old folder goes on with it, so that nothing
// is moved and nothing that reads it stops working.
const folders = (base: string) => {
  const [current, old] = ["rhadamanthys", "radamanto"].map((name) => resolve(base, name));
  if (!existsSync(old)) return [current];
  return existsSync(current) ? [current, old] : [old];
};
const cacheSetting = setting("CACHE");
const caches = cacheSetting ? [resolve(cacheSetting.value!)] : folders(env.XDG_CACHE_HOME || join(homedir(), ".cache"));
const cache = caches[0];
// Where the cycle keeps its runs: one folder per project, one per run inside it (see SKILL.md). `runs` lists them.
const stateRoots = folders(env.XDG_STATE_HOME || join(homedir(), ".local", "state"));

// A run folder is named <YYYY-MM-DD-HHMM>, with an optional -<label> after it (as in 2026-12-27-0118-v2); newest first,
// so an interrupted run is at the top.
const runName = /^\d{4}-\d{2}-\d{2}-\d{4}(-.+)?$/s;
export const runFolders = (names: string[]): string[] => names.filter((name) => runName.test(name)).sort().reverse();
let seconds = 120; // RHADAMANTHYS_TIMEOUT changes it, in main()
const reason = (error: unknown) => (error instanceof Error ? error.message : String(error));

// Shows control and invisible characters as \u{…}: they could hide text from the reader or drive the terminal.
// U+2800, a blank braille cell, is the one that no Unicode property covers.
const hidden = /(?!\t|\r?\n)[\p{Cc}\p{Cf}\p{Zl}\p{Zp}\p{Default_Ignorable_Code_Point}\u2800]/gu;
export const visible = (text: string) => text.replace(hidden, (c) => `\\u{${c.codePointAt(0)!.toString(16)}}`);

// The same in JSON, with the escapes that JSON has: one \uXXXX for each UTF-16 unit.
const visibleJson = (value: unknown) => JSON.stringify(value, null, 2)
  .replace(hidden, (c) => Array.from({ length: c.length }, (_, i) => `\\u${c.charCodeAt(i).toString(16).padStart(4, "0")}`).join(""));

// One line of output: like visible(), but tab and newline are escaped too, so a folder name cannot forge a line.
const oneLine = (text: string) => visible(text).replace(/[\t\n\r]/g, (c) => `\\u{${c.codePointAt(0)!.toString(16)}}`);

// ---- Index

const hash = /^[0-9a-f]{40}$/;
const inside = (path: unknown) => typeof path === "string" && /^[\w.][\w./-]*$/.test(path) && !path.split("/").includes("..");

// Says what is wrong with a skill's entry in the index, or returns undefined.
export function problem(index: Index, id: string): string | undefined {
  const s = index.skills[id];
  if (!/^[\w-]+$/.test(id)) return "id";
  if (!/^\w[\w.-]*\/\w[\w.-]*$/.test(s.source)) return "source";
  if (!hash.test(index.sources[s.source]?.commit)) return "commit";
  if (!inside(s.root) || s.root.startsWith(".")) return "root";
  if (!inside(s.skill)) return "skill";
  if (s.entry !== undefined && !inside(s.entry)) return "entry";
  if (!hash.test(s.tree)) return "tree";
}

function readIndex(): Index {
  try {
    return JSON.parse(readFileSync(indexFile, "utf8"));
  } catch (error) {
    throw new Error(`skills.json: ${reason(error)}`);
  }
}

function load(index: Index, id: string): Skill {
  if (!Object.hasOwn(index.skills, id)) {
    throw new Error(m(`unknown skill: ${id} (see: ${me} list)`, `skill desconhecida: ${id} (veja: ${me} list)`));
  }
  const s = index.skills[id], wrong = problem(index, id);
  // `tree` exists to fill in that field, so it cannot require it.
  if (wrong && wrong !== "tree") throw new Error(`skills.json: ${id}: ${m("invalid", "inválido")}: ${wrong}`);
  const { commit } = index.sources[s.source];
  const copies = caches.map((folder) => join(folder, `${id}@${commit.slice(0, 12)}`));
  return { entry: "SKILL.md", ...s, id, commit, dir: copies.find(existsSync) ?? copies[0] };
}

// ---- Processes and temporary folders, all gone when this process ends

const running = new Set<ChildProcess>();
const temporary = new Set<string>();

function kill(child: ChildProcess) {
  try { process.kill(-child.pid!, "SIGKILL"); } catch { /* already ended */ }
}

function cleanUp() {
  for (const child of running) kill(child);
  for (const dir of temporary) rmSync(dir, { recursive: true, force: true, maxRetries: 5 });
}

function temporaryFolder(): string {
  mkdirSync(cache, { recursive: true });
  const dir = mkdtempSync(join(cache, ".tmp."));
  temporary.add(dir);
  return dir;
}

// Git sees no GIT_* of the caller (GIT_DIR would point it at the user's repository) and no configuration file of the
// user or the system, because hooks, filters and fsmonitor are commands. It never asks for a credential.
const clean = Object.fromEntries(Object.entries(env).filter(([name]) => !name.startsWith("GIT_")));
const gitEnv: NodeJS.ProcessEnv = {
  ...clean, GIT_CONFIG_GLOBAL: "/dev/null", GIT_CONFIG_NOSYSTEM: "1",
  GIT_TERMINAL_PROMPT: "0", GIT_ASKPASS: "", GIT_ALLOW_PROTOCOL: "https",
};

class GitError extends Error {
  code: number | null;
  constructor(message: string, code: number | null) { super(message); this.code = code; }
}

// Runs in its own process group, so that ending it also ends the programs git calls. It starts at the root because the
// current folder may be a hostile or broken repository, and git reads the configuration of the one it starts in.
function git(args: string[], extra: NodeJS.ProcessEnv = gitEnv): Promise<string> {
  return new Promise((done, fail) => {
    const child = spawn("git", args, { cwd: "/", env: extra, detached: true, stdio: ["ignore", "pipe", "pipe"] });
    const out: Buffer[] = [], err: Buffer[] = [];
    let late = false;
    running.add(child);
    const timer = setTimeout(() => { late = true; kill(child); }, seconds * 1000);
    const end = () => { clearTimeout(timer); running.delete(child); };
    child.stdout.on("data", (data) => out.push(data));
    child.stderr.on("data", (data) => err.push(data));
    child.on("error", (error: NodeJS.ErrnoException) => {
      end();
      fail(error.code === "ENOENT" ? new Error(m("missing command 'git'", "falta o comando 'git'")) : error);
    });
    child.on("close", (code) => {
      end();
      if (code === 0) done(Buffer.concat(out).toString());
      else fail(new GitError(late ? m(`no answer in ${seconds}s`, `sem resposta em ${seconds}s`) : Buffer.concat(err).toString().trim() || `git: ${code}`, code));
    });
  });
}

// The proxy and the certificate file, for every address or for one, are the settings of the user that a download may need.
let network: Promise<NodeJS.ProcessEnv> | undefined;
const networkEnv = () => (network ??= (async () => {
  const found: string[][] = [];
  for (const scope of ["--system", "--global"]) {
    const out = await git(["config", scope, "--includes", "-z", "--get-regexp", "^http\\.(.*\\.)?(proxy|sslcainfo)$"], clean).catch((error) => {
      // 1 is "no such setting", the common case.
      if (error.code !== 1) console.error(`${me}: ${m("going on without the proxy settings of git", "seguindo sem as configurações de proxy do git")}: ${visible(reason(error))}`);
      return "";
    });
    for (const row of out.split("\0")) if (row.includes("\n")) found.push([row.slice(0, row.indexOf("\n")), row.slice(row.indexOf("\n") + 1)]);
  }
  const result: NodeJS.ProcessEnv = { ...gitEnv, GIT_CONFIG_COUNT: String(found.length) };
  found.forEach(([key, value], i) => { result[`GIT_CONFIG_KEY_${i}`] = key; result[`GIT_CONFIG_VALUE_${i}`] = value; });
  return result;
})());

// ---- The skill's folder

const object = (type: string, body: Buffer) => createHash("sha1").update(`${type} ${body.length}\0`).update(body).digest();

// In bytes: as text, a name that is not UTF-8 turns into another name, which may exist and be harmless.
const realPath = (path: string | Buffer) => realpathSync.native(path, { encoding: "buffer" });

// The hash git gives to a folder, from what is on disk: a file that is new, missing, renamed, changed or with another
// mode changes the result. An empty folder also does, since git has none; a submodule arrives as one. Names are bytes.
export function treeHash(dir: string | Buffer, top = realPath(dir)): Buffer {
  const rows = readdirSync(dir, { encoding: "buffer" }).map((name) => {
    const path = Buffer.concat([Buffer.from(dir), Buffer.from(sep), name]), stat = lstatSync(path);
    const refuse = (why: string) => new Error(`${JSON.stringify(path.toString())}: ${why}`);
    let mode: string, content: Buffer;
    if (stat.isDirectory()) [mode, content] = ["40000", treeHash(path, top)];
    else if (stat.isFile()) [mode, content] = [stat.mode & 0o100 ? "100755" : "100644", object("blob", readFileSync(path))];
    else if (stat.isSymbolicLink()) {
      const slash = Buffer.from(sep), prefix = Buffer.concat([top, slash]);
      let target = Buffer.alloc(0);
      try { target = Buffer.concat([realPath(path), slash]); } catch { /* broken link */ }
      if (!target.subarray(0, prefix.length).equals(prefix)) throw refuse(m("link to outside the skill", "link para fora da skill"));
      [mode, content] = ["120000", object("blob", readlinkSync(path, { encoding: "buffer" }))];
    } else throw refuse(m("not a file, folder or link", "não é arquivo, pasta nem link"));
    return { order: stat.isDirectory() ? Buffer.concat([name, Buffer.from("/")]) : name, row: [Buffer.from(`${mode} `), name, Buffer.from([0]), content] };
  });
  return object("tree", Buffer.concat(rows.sort((a, b) => Buffer.compare(a.order, b.order)).flatMap(({ row }) => row)));
}

// Fetches the refs into a new repository in a temporary folder. The first ref becomes FETCH_HEAD.
async function repository(source: string, refs: string[], failed: string): Promise<string> {
  const dir = temporaryFolder(), network = await networkEnv();
  await git(["init", "-q", dir]);
  // Upstream attributes could rewrite the files on checkout.
  mkdirSync(join(dir, ".git", "info"), { recursive: true });
  writeFileSync(join(dir, ".git", "info", "attributes"), "* !eol !ident !working-tree-encoding\n");
  await git(["-C", dir, "remote", "add", "origin", `https://github.com/${source}.git`]);
  await git(["-C", dir, "fetch", "-q", "--depth", "1", "--filter=blob:none", "origin", ...refs], network)
    .catch((error) => { throw new Error(`${failed}: ${reason(error)}`); });
  return dir;
}

async function download(s: Skill): Promise<string> {
  const failed = `${s.id}: ${m("could not download", "não baixou")} ${s.source}@${s.commit}`;
  const dir = await repository(s.source, [s.commit], failed);
  await git(["-C", dir, "sparse-checkout", "set", "--no-cone", `/${s.root}/`, "/LICENSE*"]);
  await git(["-C", dir, "checkout", "-q", "--detach", s.commit], await networkEnv())
    .catch((error) => { throw new Error(`${s.id}: ${m("checkout failed", "checkout falhou")}: ${reason(error)}`); });
  if (!existsSync(join(dir, s.root, s.skill, s.entry))) {
    throw new Error(`${s.id}: ${m(`no ${s.entry} in`, `${s.entry} não existe em`)} ${s.source}@${s.commit}`);
  }
  return dir;
}

const folderHash = (dir: string, s: Skill) => {
  try {
    return treeHash(join(dir, s.root)).toString("hex");
  } catch (error) {
    throw new Error(`${s.id}: ${reason(error)}`);
  }
};

// ---- Commands

async function fetchOne(index: Index, id: string): Promise<string> {
  const s = load(index, id);
  if (!hash.test(s.tree)) throw new Error(`skills.json: ${id}: ${m("invalid", "inválido")}: tree`);
  if (!existsSync(s.dir)) {
    const dir = await download(s), got = folderHash(dir, s);
    if (got !== s.tree) throw new Error(`${id}: ${m("the download does not match the tree in skills.json", "o download não confere com o tree do skills.json")}: ${got}`);
    rmSync(join(dir, ".git"), { recursive: true });
    try {
      renameSync(dir, s.dir);
      temporary.delete(dir);
    } catch (error) {
      // Another run may have finished first; then its copy is the one that counts.
      if (!existsSync(s.dir)) throw new Error(`${id}: ${m("could not write to", "não gravou em")} ${s.dir}: ${reason(error)}`);
    }
  }
  let same = false, why = "";
  try { same = folderHash(s.dir, s) === s.tree; } catch (error) { why = ` (${reason(error)})`; }
  if (!same) throw new Error(`${id}: ${m("the cache was modified; check it and delete", "o cache foi alterado; confira e apague")} ${s.dir}${why}`);
  const plugin = realpathSync(join(s.dir, s.root)), base = realpathSync(join(plugin, s.skill));
  return `${id}\n  read:     ${realpathSync(join(base, s.entry))}\n  baseDir:  ${base}\n  plugin:   ${plugin}`;
}

async function treeOne(index: Index, id: string): Promise<string> {
  const s = load(index, id), dir = await download(s), got = folderHash(dir, s);
  const expected = (await git(["-C", dir, "rev-parse", `${s.commit}:${s.root}`])).trim();
  if (got !== expected) throw new Error(`${id}: ${m("the folder cannot be reproduced on disk (a submodule?)", "a pasta não se reproduz no disco (um submódulo?)")}`);
  return `${got}  ${id}`;
}

// Fetches the upstream HEAD and compares only the skill's folder. Skills of the same source share the download.
const heads = new Map<string, Promise<string>>();
async function outdatedOne(index: Index, id: string): Promise<string> {
  const s = load(index, id);
  if (!heads.has(s.source)) heads.set(s.source, repository(s.source, ["HEAD"], `${m("could not query", "não consultou")} ${s.source}`));
  const dir = await heads.get(s.source)!.catch((error) => { throw new Error(`${id}: ${reason(error)}`); });
  const now = (await git(["-C", dir, "rev-parse", "FETCH_HEAD"])).trim();
  const tree = await git(["-C", dir, "rev-parse", "-q", "--verify", `${now}:${s.root}`]).catch(() => "");
  if (tree.trim() === s.tree) return m("up to date", "em dia").padEnd(14) + id;
  return `${m("outdated", "desatualizada").padEnd(14)}${id}  ${s.source}@${now}`;
}

async function diff(index: Index, id: string): Promise<string> {
  const s = load(index, id);
  const dir = await repository(s.source, ["HEAD", s.commit], `${id}: ${m("could not query", "não consultou")} ${s.source}`);
  return git(["-C", dir, "--no-pager", "diff", s.commit, "FETCH_HEAD", "--", s.root], await networkEnv());
}

function list(index: Index) {
  for (const [id, s] of Object.entries(index.skills)) {
    const { commit = "", license = "" } = index.sources[s.source] ?? {};
    console.log(`${id.padEnd(32)} ${s.source.padEnd(34)} ${commit.slice(0, 12).padEnd(13)} ${license}`);
  }
}

// The key ClawSec publishes at advisories/feed-signing-public.pem, commit 8f2c44cf7cb172172144e9bea25f226d5c492f78.
const clawsec = "-----BEGIN PUBLIC KEY-----\nMCowBQYDK2VwAyEAS7nijfMcUoOBCj4yOXJX+GYGv2pFl2Yaha1P4v5Cm6A=\n-----END PUBLIC KEY-----\n";

// Reads the feed only if its signature verifies. The query is a runtime's name, for the list, or an advisory's id, for all of it.
export function advisories(feed: Buffer, signature: string, query: string, key = clawsec): { updated: string; text: string } {
  if (!verify(null, feed, key, Buffer.from(signature, "base64"))) throw new Error(m("the feed's signature is not valid", "a assinatura do feed não confere"));
  const { updated, advisories: all }: { updated: string; advisories: { id: string; severity: string; title: string; platforms?: string[] }[] } = JSON.parse(feed.toString());
  const one = all.find(({ id }) => id === query);
  if (one) return { updated, text: visibleJson(one) };
  return { updated, text: all.filter((a) => a.platforms?.includes(query)).map((a) => [a.id, a.severity, a.title].map((field) => oneLine(String(field))).join("\t")).join("\n") };
}

async function queryAdvisories(query: string) {
  const get = async (name: string, limit: number) => {
    try {
      const answer = await fetch(`https://clawsec.prompt.security/advisories/${name}`, { signal: AbortSignal.timeout(seconds * 1000) });
      if (!answer.ok) throw new Error(`HTTP ${answer.status}`);
      const parts: Uint8Array[] = [];
      let size = 0;
      for await (const part of answer.body ?? []) {
        if ((size += part.length) > limit) throw new Error(m(`larger than ${limit} bytes`, `maior que ${limit} bytes`));
        parts.push(part);
      }
      return Buffer.concat(parts);
    } catch (error) {
      throw new Error(`${name}: ${reason((error as Error).cause ?? error)}`);
    }
  };
  const [feed, signature] = await Promise.all([get("feed.json", 32 * 1024 * 1024), get("feed.json.sig", 4096)]);
  return advisories(feed, signature.toString(), query);
}

// Lists the projects under the state directory, or the run folders of one project (newest first), to resume a run.
// The folder names can come from the analyzed repository (SKILL.md), so each goes through oneLine(). A missing
// directory is "no runs"; that note goes to stderr so the stdout of `runs` is only ever a list of paths.
function listRuns(project?: string): void {
  const read = (dir: string) => {
    let entries;
    try {
      entries = readdirSync(dir, { withFileTypes: true });
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code === "ENOENT") return [];
      throw new Error(`${dir}: ${reason(error)}`);
    }
    return entries
      .filter((entry) => {
        if (entry.isDirectory()) return true;
        // A symlink to a directory counts; follow it to tell, so the newest-first list is not missing one.
        if (!entry.isSymbolicLink()) return false;
        try {
          return statSync(join(dir, entry.name)).isDirectory();
        } catch {
          return false;
        }
      })
      .map((entry) => entry.name);
  };
  const show = (lines: string[], empty: string) => {
    if (lines.length) console.log(lines.map(oneLine).join("\n"));
    else console.error(`${me}: ${oneLine(empty)}`);
  };
  const roots = stateRoots.join(m(" or ", " ou "));
  if (project === undefined) {
    show([...new Set(stateRoots.flatMap(read))].sort(), m(`no runs yet under ${roots}`, `nenhuma execução ainda em ${roots}`));
    return;
  }
  if (project.includes("/") || project.includes(sep) || project === "." || project === "..") {
    throw new Error(m(`a project is one folder name, not a path: ${project}`, `um projeto é o nome de uma pasta, não um caminho: ${project}`));
  }
  // Runs with the same name in both folders are two runs, unless one folder is a link to the other.
  // A folder that cannot be read stays in the list, so that read() says so instead of hiding its runs.
  const dirs = stateRoots.map((root) => join(root, project));
  const real = (dir: string) => { try { return realpathSync(dir); } catch { return dir; } };
  const found = dirs.filter((dir, i) => dirs.findIndex((other) => real(other) === real(dir)) === i)
    .flatMap((dir) => runFolders(read(dir)).map((name) => ({ name, path: join(dir, name) })));
  // The sort is stable: with equal names, the new folder comes first.
  show(
    found.sort((a, b) => (a.name < b.name ? 1 : a.name > b.name ? -1 : 0)).map(({ path }) => path),
    m(`no runs for ${project} under ${roots}`, `nenhuma execução de ${project} em ${roots}`),
  );
}

// The findings.json of a run: the argument is the run folder or the file.
function findingsAt(path: string): Findings {
  try {
    return parse(readFileSync(statSync(path).isDirectory() ? join(path, "findings.json") : path, "utf8"));
  } catch (error) {
    throw new Error(`${path}: ${reason(error)}`);
  }
}

function printSarif(path: string) {
  const all = findingsAt(path), ids = (test: (finding: Finding) => boolean) => all.findings.filter((f) => open(f) && test(f)).map(({ id }) => id).join(", ");
  const noPlace = ids((f) => !f.locations.length), noSeverity = ids((f) => !f.severity);
  if (noPlace) console.error(`${me}: ${m("without a location, GitHub does not show them", "sem localização, o GitHub não mostra")}: ${noPlace}`);
  if (noSeverity) console.error(`${me}: ${m("without a severity, they go out as medium", "sem severidade, saem como medium")}: ${noSeverity}`);
  const closed = all.findings.filter((f) => /^fixed *\(/.test(f.state) && !open(f)).map(({ id }) => id).join(", ");
  if (closed) console.error(`${me}: ${m("left out as fixed, whatever the note says", "de fora por estarem corrigidos, apesar da nota")}: ${closed}`);
  console.log(visibleJson(sarif(all, version)));
}

function printComparison(before: string, after: string) {
  const last = findingsAt(before), current = findingsAt(after);
  const used = new Set<string>();
  if (JSON.stringify(last) !== JSON.stringify(current)) for (const { id, previous } of current.findings) {
    if (previous && used.has(previous)) console.error(`${me}: ${id}: ${m(`another finding already has previous ${previous}`, `outro achado já tem previous ${previous}`)}`);
    if (previous) used.add(previous);
    if (previous && !last.findings.some((old) => old.id === previous)) console.error(`${me}: ${id}: ${m(`the other run has no ${previous}`, `a outra execução não tem ${previous}`)}`);
  }
  const changes = compare(last, current), guesses = changes.filter(({ guess }) => guess).map(({ before: old, after: now }) => `${now!.id} = ${old!.id}`).join(", ");
  if (guesses) console.error(`${me}: ${m("paired by title or line; check each one and fill in previous", "ligados pelo título ou pela linha; confira cada um e preencha previous")}: ${guesses}`);
  for (const { what, before: old, after: now } of changes) {
    console.log([what, old?.id ?? "-", now?.id ?? "-", old?.state ?? "-", now?.state ?? "-", (now ?? old)!.title].map(oneLine).join("\t"));
  }
}

export const help = () => m(`usage: ${me} <command>
  list              list the skills, their source, pinned commit and license
  fetch <id>...     download at the pinned commit and print the paths (--all for all)
  outdated          tell which ones changed upstream
  diff <id>         show what changed since the pinned commit
  tree <id>...      print the hash for the "tree" field of skills.json (--all for all)
  advisories <x>    list the ClawSec advisories for a runtime, or show one by its id
  runs [project]    list past run folders, newest first, to resume a run
  sarif <run>       print the open findings of a run as SARIF
  compare <a> <b>   compare the findings of two runs
  --version         print the version of Rhadamanthys`, `uso: ${me} <comando>
  list              lista as skills, a origem, o commit fixado e a licença
  fetch <id>...     baixa no commit fixado e mostra os caminhos (--all para todas)
  outdated          diz quais mudaram no upstream
  diff <id>         mostra o que mudou desde o commit fixado
  tree <id>...      mostra o hash para o campo "tree" do skills.json (--all para todas)
  advisories <x>    lista os avisos da ClawSec para um runtime, ou mostra um pelo id
  runs [projeto]    lista as pastas de execução, da mais recente, para retomar uma
  sarif <execução>  mostra os achados abertos de uma execução em SARIF
  compare <a> <b>   compara os achados de duas execuções
  --version         mostra a versão da Rhadamanthys`);

const complain = (error: unknown) => {
  console.error(`${me}: ${visible(reason(error))}`);
  process.exitCode = 1;
};

// Runs the function for each id in parallel; fails if any of them fails.
const each = (ids: string[], run: (id: string) => Promise<string>) =>
  Promise.all(ids.map((id) => run(id).then((text) => console.log(text), complain)));

export async function main([command = "help", ...args]: string[]) {
  process.on("exit", cleanUp);
  for (const [signal, code] of [["SIGHUP", 129], ["SIGINT", 130], ["SIGQUIT", 131], ["SIGTERM", 143]] as const) process.on(signal, () => process.exit(code));
  process.stdout.on("error", (error: NodeJS.ErrnoException) => {
    // EPIPE: the reader left, as in `rhadamanthys list | head -1`.
    if (error.code !== "EPIPE") complain(error);
    process.exit();
  });

  const usage = (text: string) => new Error(`${m("usage", "uso")}: ${me} ${text}`);
  try {
    if (["help", "--help", "-h"].includes(command)) return console.log(help());
    if (command === "--version") return console.log(`${me} ${version}`);
    if (command === "runs") {
      // Resumption does not depend on the index or the network, so handle it before reading either.
      if (args.length > 1) throw usage("runs [project]");
      listRuns(args[0]);
      return;
    }
    if (command === "sarif") {
      if (args.length !== 1) throw usage("sarif <run folder>");
      return printSarif(args[0]);
    }
    if (command === "compare") {
      if (args.length !== 2) throw usage("compare <run folder> <run folder>");
      return printComparison(args[0], args[1]);
    }
    const timeout = setting("TIMEOUT");
    if (timeout) {
      seconds = Number(timeout.value);
      // Above this limit, setTimeout fires at once.
      if (!Number.isInteger(seconds) || seconds < 1 || seconds > 2_147_483) throw new Error(`${timeout.key}: ${m("must be a whole number of seconds, from 1 to 2147483", "precisa ser um número inteiro de segundos, de 1 a 2147483")}`);
    }
    const index = readIndex(), all = Object.keys(index.skills).sort();
    switch (command) {
      case "list": return list(index);
      case "fetch": case "tree":
        if (!args.length) throw usage(`${command} <id>... | --all`);
        await each(args[0] === "--all" ? all : args, (id) => (command === "fetch" ? fetchOne : treeOne)(index, id));
        return;
      case "outdated": await each(all, (id) => outdatedOne(index, id)); return;
      case "diff":
        if (args.length !== 1) throw usage("diff <id>");
        process.stdout.write(visible(await diff(index, args[0])));
        return;
      case "advisories": {
        if (args.length !== 1) throw usage("advisories <runtime | id>");
        const { updated, text } = await queryAdvisories(args[0]);
        // An old feed still has a valid signature: only the date gives it away.
        console.error(visible(`${me}: ${m("feed updated on", "feed atualizado em")} ${updated}`));
        if (text) console.log(visible(text));
        return;
      }
    }
    console.error(help());
    process.exitCode = 64;
  } catch (error) {
    complain(error);
  }
}
