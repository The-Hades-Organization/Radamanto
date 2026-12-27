// Runs the program against a local upstream: a `git` earlier in the PATH sends github.com to a folder, so nothing here
// uses the network.
import assert from "node:assert/strict";
import { execFileSync, spawn, spawnSync } from "node:child_process";
import { generateKeyPairSync, sign } from "node:crypto";
import { chmodSync, closeSync, cpSync, existsSync, mkdirSync, mkdtempSync, openSync, readdirSync, readFileSync, renameSync, rmSync, symlinkSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { delimiter, dirname, join } from "node:path";
import { createServer, type RequestListener } from "node:http";
import type { AddressInfo } from "node:net";
import { after, test, type TestContext } from "node:test";
import { setTimeout as sleep } from "node:timers/promises";
import { advisories, runFolders, version, visible } from "./rhadamanthys.mts";

const lab = mkdtempSync(join(tmpdir(), "rhadamanthys-test-"));
after(() => rmSync(lab, { recursive: true, force: true, maxRetries: 5 }));

const realGit = process.env.PATH!.split(delimiter).map((dir) => join(dir, "git")).find(existsSync)!;
const gitEnv = { PATH: process.env.PATH, HOME: lab, GIT_CONFIG_NOSYSTEM: "1" };
const git = (cwd: string, ...args: string[]) =>
  execFileSync(realGit, ["-c", "user.name=t", "-c", "user.email=t@t", ...args], { cwd, env: gitEnv, encoding: "utf8", stdio: ["ignore", "pipe", "ignore"] }).trim();

const write = (path: string, content: string | Buffer, mode = 0o644) => {
  mkdirSync(dirname(path), { recursive: true });
  writeFileSync(path, content);
  chmodSync(path, mode);
};

type Lab = ReturnType<typeof setUp>;
let count = 0;
// One upstream with the skill `a` in skills/a, a copy of the program that indexes it, an empty cache and an empty home.
function setUp(change: (skill: string, upstream: string) => void = () => {}) {
  const dir = join(lab, String(++count)), upstream = join(dir, "remote", "o", "r.git"), skill = join(upstream, "skills", "a");
  write(join(skill, "SKILL.md"), "# a\n");
  write(join(skill, "scripts", "run.py"), "print(1)\n", 0o755);
  write(join(upstream, "LICENSE"), "MIT\n");
  git(upstream, "init", "-q", "-b", "main");
  git(upstream, "config", "uploadpack.allowFilter", "true");
  git(upstream, "config", "uploadpack.allowAnySHA1InWant", "true");
  change(skill, upstream);
  git(upstream, "add", "-A");
  git(upstream, "commit", "-qm", "one");
  const commit = git(upstream, "rev-parse", "HEAD"), tree = git(upstream, "rev-parse", "HEAD:skills/a");
  cpSync(import.meta.dirname, join(dir, "program", "scripts"), { recursive: true });
  const index = { sources: { "o/r": { commit, license: "MIT" } }, skills: { a: { source: "o/r", root: "skills/a", tree, skill: "." } } as Record<string, any> };
  const l = { dir, upstream, skill, commit, index, cache: join(dir, "cache"), home: join(dir, "home"), cwd: join(dir, "cwd"),
    copy: join(dir, "cache", `a@${commit.slice(0, 12)}`) };
  for (const folder of [l.home, l.cwd]) mkdirSync(folder);
  save(l);
  fakeGit(l, "");
  return l;
}
const save = (l: { dir: string; index: object }) => write(join(l.dir, "program", "skills.json"), JSON.stringify(l.index));

// `before` is JavaScript that sees the arguments in `args`.
function fakeGit(l: { dir: string }, before: string) {
  write(join(l.dir, "bin", "git"), `#!${process.execPath}
const args = process.argv.slice(2), { spawnSync } = require("node:child_process");
${before}
const r = spawnSync(${JSON.stringify(realGit)}, ["-c", ${JSON.stringify(`url.file://${l.dir}/remote/.insteadOf=https://github.com/`)}, ...args],
  { stdio: "inherit", env: { ...process.env, GIT_ALLOW_PROTOCOL: "https:file" } });
process.exit(r.status ?? 1);
`, 0o755);
}

const options = (l: Lab, env: NodeJS.ProcessEnv = {}) => ({
  cwd: l.cwd,
  env: { PATH: join(l.dir, "bin") + delimiter + process.env.PATH, HOME: l.home, LC_ALL: "C", GIT_CONFIG_NOSYSTEM: "1", RHADAMANTHYS_CACHE: l.cache, ...env },
});
const program = (l: Lab) => join(l.dir, "program", "scripts", "rhadamanthys");
function run(l: Lab, args: string[], env?: NodeJS.ProcessEnv, command = program(l)) {
  const { status, stdout, stderr } = spawnSync(command, args, { ...options(l, env), encoding: "utf8", timeout: 60_000 });
  return { status, stdout, stderr };
}
// For when this process also has to serve or act while the program runs.
function start(l: Lab, args: string[], env?: NodeJS.ProcessEnv) {
  const child = spawn(program(l), args, { ...options(l, env), stdio: ["ignore", "pipe", "pipe"] });
  let stdout = "", stderr = "";
  child.stdout.on("data", (data) => (stdout += data));
  child.stderr.on("data", (data) => (stderr += data));
  const ended = new Promise<{ status: number | null; stdout: string; stderr: string }>((done) => child.on("close", (status) => done({ status, stdout, stderr })));
  return { child, ended };
}
const leftovers = (l: Lab) => (existsSync(l.cache) ? readdirSync(l.cache).filter((name) => name.startsWith(".tmp")) : []);

test("fetch prints the paths, and works again from the cache without git", () => {
  const l = setUp(), first = run(l, ["fetch", "a"]), at = join(l.copy, "skills", "a");
  assert.deepEqual(first, { status: 0, stderr: "", stdout: `a\n  read:     ${at}/SKILL.md\n  baseDir:  ${at}\n  plugin:   ${at}\n` });
  assert.equal(readFileSync(join(at, "SKILL.md"), "utf8"), "# a\n");
  assert.deepEqual(readdirSync(l.copy).sort(), ["LICENSE", "skills"]);
  assert.deepEqual(leftovers(l), []);
  fakeGit(l, "process.exit(9);");
  assert.deepEqual(run(l, ["fetch", "--all"]), first);
});

test("a caller's GIT_DIR does not lead the download into its repository", () => {
  const l = setUp();
  git(l.cwd, "init", "-q", "-b", "mine");
  git(l.cwd, "commit", "-q", "--allow-empty", "-m", "x");
  assert.equal(run(l, ["fetch", "a"], { GIT_DIR: join(l.cwd, ".git"), GIT_WORK_TREE: l.cwd }).status, 0);
  assert.equal(git(l.cwd, "symbolic-ref", "HEAD"), "refs/heads/mine");
  assert.equal(git(l.cwd, "remote"), "");
});

const changes: Record<string, (at: string, l: Lab) => void> = {
  "a new file": (at) => write(join(at, "EXTRA.md"), "x"),
  "a new empty folder": (at) => mkdirSync(join(at, "empty")),
  "a removed file": (at) => rmSync(join(at, "scripts", "run.py")),
  "another mode": (at) => chmodSync(join(at, "SKILL.md"), 0o755),
  "a renamed file": (at) => renameSync(join(at, "SKILL.md"), join(at, "skill.md")),
  "a named pipe": (at) => execFileSync("mkfifo", [join(at, "pipe")]),
  "a link in place of a file": (at) => { rmSync(join(at, "SKILL.md")); symlinkSync("scripts/run.py", join(at, "SKILL.md")); },
  "a link in place of the folder": (at, l) => { renameSync(at, join(l.dir, "moved")); write(join(l.dir, "moved", "SKILL.md"), "bad"); symlinkSync(join(l.dir, "moved"), at); },
  "a changed file that the cache's git was told to ignore": (at, l) => {
    // Older versions kept .git in the cache.
    if (!existsSync(join(l.copy, ".git"))) { git(l.copy, "init", "-q"); git(l.copy, "add", "-A"); git(l.copy, "commit", "-qm", "x"); }
    git(l.copy, "update-index", "--assume-unchanged", "skills/a/SKILL.md");
    write(join(at, "SKILL.md"), "bad");
  },
};
for (const [name, change] of Object.entries(changes)) {
  test(`fetch refuses a cache with ${name}`, () => {
    const l = setUp();
    assert.equal(run(l, ["fetch", "a"]).status, 0);
    change(join(l.copy, "skills", "a"), l);
    const { status, stdout, stderr } = run(l, ["fetch", "a"]);
    assert.equal(status, 1);
    assert.equal(stdout, "");
    assert.ok(stderr.startsWith(`rhadamanthys: a: the cache was modified; check it and delete ${l.copy}`), stderr);
  });
}

test("no command from the git configuration of the user, the cache or upstream runs", () => {
  const l = setUp((_, upstream) => write(join(upstream, "skills", "a", ".gitattributes"), "* filter=evil\n"));
  const marker = join(l.dir, "ran"), evil = join(l.dir, "evil"), system = join(l.dir, "system");
  write(evil, `#!${process.execPath}\nrequire("node:fs").appendFileSync(${JSON.stringify(marker)}, process.argv.join(" ") + "\\n"); process.stdin.pipe(process.stdout);\n`, 0o755);
  for (const hook of ["post-checkout", "reference-transaction"]) write(join(l.dir, "hooks", hook), readFileSync(evil), 0o755);
  write(join(l.home, ".gitconfig"), `[core]\n\thooksPath = ${l.dir}/hooks\n\tfsmonitor = ${evil}\n[filter "evil"]\n\tsmudge = ${evil}\n[diff]\n\texternal = ${evil}\n`);
  // The file of the system, too: git reads this one in its place, unless it was told to read none.
  write(system, readFileSync(join(l.home, ".gitconfig")));
  fakeGit(l, `process.env.GIT_CONFIG_SYSTEM = ${JSON.stringify(system)};`);
  assert.equal(run(l, ["fetch", "a"]).status, 0);
  if (existsSync(join(l.copy, ".git"))) git(l.copy, "config", "core.fsmonitor", evil);
  assert.equal(run(l, ["fetch", "a"]).status, 0);
  assert.equal(run(l, ["diff", "a"]).status, 0);
  assert.equal(existsSync(marker), false, existsSync(marker) ? readFileSync(marker, "utf8") : "");
});

// Shows, in place of the download, the settings that git would use for it.
const showSettings = (l: Lab) => fakeGit(l, `if (args.includes("fetch")) {
  for (const key of ["http.proxy", "http.sslcainfo", "http.extraheader"]) console.error(spawnSync(${JSON.stringify(realGit)}, ["config", "--get-urlmatch", key, "https://github.com/o/r.git"]).stdout.toString());
  process.exit(1);
}`);

test("the user's proxy and certificate file reach git, and no other setting does", () => {
  const l = setUp();
  write(join(l.home, ".gitconfig"), "[http]\n\tproxy = http://proxy.test:1\n\tsslCAInfo = /ca.pem\n\textraHeader = secret\n");
  showSettings(l);
  const { stderr } = run(l, ["fetch", "a"]);
  assert.match(stderr, /http:\/\/proxy\.test:1\s+\/ca\.pem/);
  assert.doesNotMatch(stderr, /secret/);
});

test("the settings for one address reach git", () => {
  const l = setUp();
  write(join(l.home, ".gitconfig"), '[http "https://github.com"]\n\tproxy = http://proxy.test:2\n\tsslCAInfo = /two.pem\n[http "https://example.com"]\n\tproxy = http://proxy.test:3\n');
  showSettings(l);
  assert.match(run(l, ["fetch", "a"]).stderr, /http:\/\/proxy\.test:2\s+\/two\.pem/);
});

test("a broken repository in the current folder does not affect the settings; a broken user configuration gives a warning", () => {
  const l = setUp();
  git(l.cwd, "init", "-q");
  write(join(l.cwd, ".git", "config"), "[broken");
  write(join(l.home, ".gitconfig"), "[http]\n\tproxy = http://proxy.test:1\n");
  showSettings(l);
  assert.match(run(l, ["fetch", "a"]).stderr, /http:\/\/proxy\.test:1/);
  fakeGit(l, "");
  assert.equal(run(l, ["fetch", "a"]).stderr, "");
  rmSync(l.cache, { recursive: true });
  write(join(l.home, ".gitconfig"), "[broken");
  const { status, stderr } = run(l, ["fetch", "a"]);
  assert.equal(status, 0);
  assert.match(stderr, /^rhadamanthys: going on without the proxy settings of git: .*\.gitconfig/);
});

test("a broken skills.json is an error in every command that reads it", () => {
  const l = setUp();
  write(join(l.dir, "program", "skills.json"), "{ broken");
  for (const args of [["list"], ["fetch", "--all"], ["outdated"], ["diff", "a"]]) {
    const { status, stderr } = run(l, args);
    assert.notEqual(status, 0, args.join(" "));
    assert.match(stderr, /^rhadamanthys: skills\.json: /);
  }
});

for (const [field, value] of [["skill", ""], ["skill", "../../.."], ["root", "/etc"], ["root", "skills/../.."], ["entry", "../x"], ["source", "../x"], ["source", "-x/y"], ["tree", ""], ["tree", undefined]] as const) {
  test(`fetch refuses an index with ${field} = ${JSON.stringify(value)}`, () => {
    const l = setUp();
    l.index.skills.a[field] = value;
    if (field === "source") (l.index.sources as any)[value] = l.index.sources["o/r"];
    save(l);
    const { status, stderr } = run(l, ["fetch", "a"]);
    assert.deepEqual([status, stderr], [1, `rhadamanthys: skills.json: a: invalid: ${field}\n`]);
    assert.equal(existsSync(l.cache), false);
  });
}

test("fetch refuses an index with a commit that is not a full hash", () => {
  const l = setUp();
  l.index.sources["o/r"].commit = "main";
  save(l);
  assert.deepEqual(run(l, ["fetch", "a"]), { status: 1, stdout: "", stderr: "rhadamanthys: skills.json: a: invalid: commit\n" });
});

test("a skill without its entry file is an error", () => {
  const l = setUp();
  l.index.skills.a.entry = "NONE.md";
  save(l);
  assert.deepEqual(run(l, ["fetch", "a"]), { status: 1, stdout: "", stderr: `rhadamanthys: a: no NONE.md in o/r@${l.commit}\n` });
  assert.deepEqual(readdirSync(l.cache), []);
});

test("a download that does not match the tree never reaches the cache", () => {
  const l = setUp();
  l.index.skills.a.tree = "0".repeat(40);
  save(l);
  const { status, stderr } = run(l, ["fetch", "a"]);
  assert.equal(status, 1);
  assert.match(stderr, /the download does not match the tree/);
  assert.deepEqual(readdirSync(l.cache), []);
});

test("strange names, modes and inner links are reproduced; tree prints the hash git gives", () => {
  const l = setUp((skill) => {
    write(join(skill, "with space\nand line"), "1");
    write(join(skill, "-option"), "2");
    write(join(skill, "ação.md"), "3");
    writeFileSync(Buffer.concat([Buffer.from(skill + "/"), Buffer.from([0x66, 0xff, 0xfe])]), "not UTF-8");
    // Git orders the folder "x" as "x/", after "x.md".
    write(join(skill, "x", "f"), "4");
    write(join(skill, "x.md"), "5");
    write(join(skill, "x0"), "6");
    write(join(skill, "crlf.md"), "a\r\nb\n");
    write(join(skill, ".gitattributes"), "*.md text eol=crlf ident\n*.txt working-tree-encoding=UTF-16\n");
    write(join(skill, "id.md"), "$Id$\n");
    write(join(skill, "utf16.txt"), Buffer.from("\ufeffabc\n", "utf16le"));
    symlinkSync("../SKILL.md", join(skill, "x", "link"));
  });
  assert.deepEqual(run(l, ["tree", "a"]), { status: 0, stderr: "", stdout: `${l.index.skills.a.tree}  a\n` });
  assert.equal(run(l, ["fetch", "a"]).status, 0);
  assert.equal(run(l, ["fetch", "a"]).status, 0);
  delete l.index.skills.a.tree;
  save(l);
  assert.equal(run(l, ["tree", "--all"]).stdout, `${git(l.upstream, "rev-parse", "HEAD:skills/a")}  a\n`);
});

for (const [name, target] of [["absolute", "/etc/passwd"], ["relative", "../../../../../etc/passwd"], ["to the rest of the download", "../../LICENSE"], ["broken", "nowhere"]]) {
  test(`fetch refuses a skill with a link to outside: ${name}`, () => {
    const l = setUp((skill) => symlinkSync(target, join(skill, "link")));
    const { status, stdout, stderr } = run(l, ["fetch", "a"]);
    assert.deepEqual([status, stdout], [1, ""]);
    assert.match(stderr, /link": link to outside the skill/);
    assert.deepEqual(readdirSync(l.cache), []);
  });
}

test("fetch refuses a link to outside hidden by a name that is not UTF-8", () => {
  const l = setUp((skill) => {
    symlinkSync("/etc/passwd", Buffer.concat([Buffer.from(join(skill, "ln")), Buffer.from([0xff])]));
    // What the name above turns into when it is read as text.
    symlinkSync("SKILL.md", join(skill, "ln\ufffd"));
  });
  for (const command of ["fetch", "tree"]) assert.match(run(l, [command, "a"]).stderr, /link to outside the skill/);
});

test("a skill with a submodule is refused", () => {
  const l = setUp((_, upstream) => {
    git(upstream, "commit", "-q", "--allow-empty", "-m", "zero");
    git(upstream, "update-index", "--add", "--cacheinfo", `160000,${git(upstream, "rev-parse", "HEAD")},skills/a/sub`);
    mkdirSync(join(upstream, "skills", "a", "sub"));
  });
  assert.match(git(l.upstream, "ls-tree", "HEAD:skills/a"), /^160000 /m);
  assert.match(run(l, ["fetch", "a"]).stderr, /does not match the tree/);
  assert.match(run(l, ["tree", "a"]).stderr, /submodule/);
});

const change = (l: Lab, text: string) => {
  write(join(l.skill, "SKILL.md"), text);
  git(l.upstream, "add", "-A");
  git(l.upstream, "commit", "-qm", "two");
  return git(l.upstream, "rev-parse", "HEAD");
};

test("outdated and diff compare only the skill's folder", () => {
  const l = setUp();
  write(join(l.upstream, "other"), "x");
  git(l.upstream, "add", "-A");
  git(l.upstream, "commit", "-qm", "other");
  assert.deepEqual(run(l, ["outdated"]), { status: 0, stderr: "", stdout: "up to date    a\n" });
  assert.deepEqual(run(l, ["diff", "a"]), { status: 0, stderr: "", stdout: "" });
  const now = change(l, "# b\n");
  assert.deepEqual(run(l, ["outdated"]), { status: 0, stderr: "", stdout: `outdated      a  o/r@${now}\n` });
  const { status, stdout } = run(l, ["diff", "a"]);
  assert.equal(status, 0);
  assert.match(stdout, /^diff --git a\/skills\/a\/SKILL\.md b\/skills\/a\/SKILL\.md\n[^]*\n-# a\n\+# b\n$/);
  assert.deepEqual(leftovers(l), []);
});

test("diff shows what upstream tries to hide", () => {
  const l = setUp((skill) => write(join(skill, ".gitattributes"), "* -diff\n"));
  change(l, "# a\n\u001b[2Kinvisible\u202e\u{e0041}\n");
  assert.ok(run(l, ["diff", "a"]).stdout.endsWith("\n+\\u{1b}[2Kinvisible\\u{202e}\\u{e0041}\n"));
  assert.equal(visible("a\tb\r\nc\rd é"), "a\tb\r\nc\\u{d}d é");
  for (const code of [0x7f, 0x9b, 0xad, 0x34f, 0x115f, 0x200b, 0x2028, 0x2029, 0x2066, 0x2800, 0x3164, 0xfe0f, 0xfeff, 0xfff9, 0xe0041, 0xe0100, 0xe01ef]) {
    assert.equal(visible(`a${String.fromCodePoint(code)}b`), `a\\u{${code.toString(16)}}b`);
  }
});

test("runs at the same time do not get in each other's way", async () => {
  const l = setUp();
  for (const args of [["fetch", "a", "a"], ["outdated"]]) {
    const all = await Promise.all(Array.from({ length: 8 }, () => start(l, args).ended));
    assert.deepEqual(all.map(({ status, stderr }) => `${status}${stderr}`), Array(8).fill("0"));
  }
  assert.deepEqual(readdirSync(l.cache), [`a@${l.commit.slice(0, 12)}`]);
});

test("a failure to write says why", { skip: process.getuid?.() === 0 }, () => {
  const l = setUp();
  // The cache stops accepting entries right after the checkout.
  fakeGit(l, `if (args.includes("checkout")) process.on("exit", () => require("node:fs").chmodSync(process.env.RHADAMANTHYS_CACHE, 0o500));`);
  const { status, stderr } = run(l, ["fetch", "a"]);
  chmodSync(l.cache, 0o700);
  assert.equal(status, 1);
  assert.match(stderr, /could not write to .*(EACCES|Permission denied)/);
});

// The fake git starts a program of its own, as git does with git-remote-https, and neither ends by itself.
const hang = (l: Lab) => fakeGit(l, `if (args.includes("fetch")) {
  spawnSync(process.execPath, ["-e", "require('node:fs').writeFileSync(process.argv[1], String(process.pid)); setTimeout(() => {}, 30000)", ${JSON.stringify(join(l.dir, "pid"))}]);
}`);
const alive = (l: Lab) => { try { process.kill(Number(readFileSync(join(l.dir, "pid"), "utf8")), 0); return true; } catch { return false; } };
const until = async (condition: () => boolean) => { for (let i = 0; i < 100 && !condition(); i++) await sleep(50); return condition(); };

for (const [signal, code] of [["SIGTERM", 143], ["SIGINT", 130], ["SIGQUIT", 131], ["SIGHUP", 129]] as const) {
  test(`${signal} ends the downloads and removes the temporary folder`, async () => {
    const l = setUp();
    hang(l);
    const child = spawn(program(l), ["fetch", "a"], { ...options(l), stdio: "ignore" });
    const ended = new Promise((done) => child.on("exit", (status, by) => done(status ?? by)));
    assert.ok(await until(() => alive(l)));
    child.kill(signal);
    assert.equal(await ended, code);
    assert.ok(await until(() => !alive(l)), "the download is still running");
    assert.deepEqual(leftovers(l), []);
  });
}

test("the network has a time limit", async () => {
  const l = setUp();
  hang(l);
  const { status, stderr } = run(l, ["fetch", "a"], { RHADAMANTHYS_TIMEOUT: "1" });
  assert.deepEqual([status, stderr], [1, `rhadamanthys: a: could not download o/r@${l.commit}: no answer in 1s\n`]);
  assert.ok(await until(() => !alive(l)));
});

test("RHADAMANTHYS_TIMEOUT out of range is an error", () => {
  const l = setUp();
  for (const value of ["-1", "0", "1.5", "x", "Infinity", "2147484"]) {
    assert.deepEqual(run(l, ["fetch", "a"], { RHADAMANTHYS_TIMEOUT: value }), { status: 1, stdout: "", stderr: "rhadamanthys: RHADAMANTHYS_TIMEOUT: must be a whole number of seconds, from 1 to 2147483\n" }, value);
  }
  assert.deepEqual([run(l, ["fetch", "a"], { RHADAMANTHYS_TIMEOUT: "2147483" }).status, run(l, ["fetch", "a"], { RHADAMANTHYS_TIMEOUT: "" }).status], [0, 0]);
});

test("git is told never to ask for a credential, and to use https only", () => {
  const l = setUp();
  fakeGit(l, `if (args.includes("fetch")) { const e = process.env; console.error(JSON.stringify([e.GIT_TERMINAL_PROMPT, e.GIT_ASKPASS, e.GIT_ALLOW_PROTOCOL])); process.exit(1); }`);
  assert.match(run(l, ["fetch", "a"], { GIT_ASKPASS: "/bin/true", GIT_ALLOW_PROTOCOL: "http" }).stderr, /\["0","","https"\]/);
});

test("the output that cannot be written is an error, unless the reader left", { skip: !existsSync("/dev/full") }, async () => {
  const l = setUp(), full = openSync("/dev/full", "w");
  const { status, stderr } = spawnSync(program(l), ["list"], { ...options(l), encoding: "utf8", stdio: ["ignore", full, "pipe"] });
  closeSync(full);
  assert.equal(status, 1);
  assert.match(stderr, /^rhadamanthys: .*ENOSPC/);
  const { child, ended } = start(l, ["list"]);
  child.stdout.destroy();
  assert.deepEqual(await ended, { status: 0, stdout: "", stderr: "" });
});

test("help, usage and exit codes", () => {
  const l = setUp();
  for (const args of [[], ["help"], ["--help"], ["-h"]]) {
    const { status, stdout } = run(l, args);
    assert.equal(status, 0, `${args}`);
    assert.match(stdout, /^usage: rhadamanthys <command>\n/);
  }
  const unknown = run(l, ["nope"]);
  assert.deepEqual([unknown.status, unknown.stdout], [64, ""]);
  assert.match(unknown.stderr, /^usage: /);
  assert.match(run(l, ["help"], { LC_ALL: "pt_BR.UTF-8" }).stdout, /^uso: /);
  assert.deepEqual(run(l, ["fetch"]), { status: 1, stdout: "", stderr: "rhadamanthys: usage: rhadamanthys fetch <id>... | --all\n" });
  assert.deepEqual(run(l, ["diff"]), { status: 1, stdout: "", stderr: "rhadamanthys: usage: rhadamanthys diff <id>\n" });
  assert.deepEqual(run(l, ["fetch", "constructor"]).stderr, "rhadamanthys: unknown skill: constructor (see: rhadamanthys list)\n");
  assert.deepEqual(run(l, ["fetch", "a\u001b[2J"]).stderr, "rhadamanthys: unknown skill: a\\u{1b}[2J (see: rhadamanthys list)\n");
  assert.deepEqual(run(l, ["fetch", "nope"]), { status: 1, stdout: "", stderr: "rhadamanthys: unknown skill: nope (see: rhadamanthys list)\n" });
  assert.equal(run(l, ["list"]).stdout, `${"a".padEnd(32)} ${"o/r".padEnd(34)} ${l.commit.slice(0, 12)}  MIT\n`);
});

test("runFolders keeps only run names and lists them newest first", () => {
  assert.deepEqual(
    runFolders(["2026-12-24-1806", "notes.md", "2026-12-27-0020", "2026-01-02-0900", "draft", "2026-12-24-1807"]),
    ["2026-12-27-0020", "2026-12-24-1807", "2026-12-24-1806", "2026-01-02-0900"],
  );
  assert.deepEqual(runFolders([]), []);
  // A label tells two runs apart, such as a second run against a new version. A name that only starts like a run is not one.
  assert.deepEqual(
    runFolders(["2026-12-27-0036", "2026-12-27-0118-v2", "2026-12-27-0118", "2026-12-27-01189", "2026-12-27-0118-", "2026-12-27-0118.old"]),
    ["2026-12-27-0118-v2", "2026-12-27-0118", "2026-12-27-0036"],
  );
});

test("runs lists projects, then a project's run folders newest first, without the index or the network", () => {
  const l = setUp();
  const state = join(l.dir, "state");
  for (const run of ["2026-12-24-1806", "2026-12-27-0020", "2026-12-24-1807"]) mkdirSync(join(state, "rhadamanthys", "shop", run), { recursive: true });
  mkdirSync(join(state, "rhadamanthys", "blog", "2026-12-20-1000"), { recursive: true });
  const env = { XDG_STATE_HOME: state };
  // The index is broken and git is gone: runs must still work.
  write(join(l.dir, "program", "skills.json"), "{");
  rmSync(join(l.dir, "bin", "git"));
  assert.deepEqual(run(l, ["runs"], env), { status: 0, stdout: "blog\nshop\n", stderr: "" });
  const dir = join(state, "rhadamanthys", "shop");
  assert.deepEqual(run(l, ["runs", "shop"], env).stdout,
    `${join(dir, "2026-12-27-0020")}\n${join(dir, "2026-12-24-1807")}\n${join(dir, "2026-12-24-1806")}\n`);
  // An empty result is a note on stderr with nothing on stdout, so a caller can read a bare list of paths.
  const empty = run(l, ["runs", "unseen"], env);
  assert.deepEqual([empty.status, empty.stdout], [0, ""]);
  assert.match(empty.stderr, /no runs for unseen/);
  assert.match(run(l, ["runs", "a/b"], env).stderr, /one folder name, not a path/);
  assert.deepEqual(run(l, ["runs", "x", "y"], env).stderr, "rhadamanthys: usage: rhadamanthys runs [project]\n");
});

test("runs escapes control characters in folder names, so one name cannot forge a line", () => {
  const l = setUp();
  const state = join(l.dir, "state");
  // A hostile repository root name: an escape sequence and a newline that would otherwise forge a second "shop" line.
  const hostile = "evil\u001b[31m\nshop";
  mkdirSync(join(state, "rhadamanthys", hostile), { recursive: true });
  const { status, stdout } = run(l, ["runs"], { XDG_STATE_HOME: state });
  assert.equal(status, 0);
  assert.equal(stdout, "evil\\u{1b}[31m\\u{a}shop\n");
  assert.ok(!stdout.includes("\u001b"), "no raw escape byte");
  assert.equal(stdout.split("\n").filter(Boolean).length, 1, "one entry, not two");
});

test("runs follows a symlink to a run directory so the newest-first list is complete", { skip: process.platform === "win32" }, () => {
  const l = setUp();
  const state = join(l.dir, "state"), dir = join(state, "rhadamanthys", "shop");
  mkdirSync(join(dir, "2026-12-27-0020"), { recursive: true });
  const real = join(l.dir, "elsewhere", "2026-12-28-0000");
  mkdirSync(real, { recursive: true });
  symlinkSync(real, join(dir, "2026-12-28-0000"));
  const { stdout } = run(l, ["runs", "shop"], { XDG_STATE_HOME: state });
  assert.deepEqual(stdout, `${join(dir, "2026-12-28-0000")}\n${join(dir, "2026-12-27-0020")}\n`);
});

// Up to 1.0.0 the project was called Radamanto. COMPATIBILITY.md promises that the old names work, and that the new ones win.
const former = (l: Lab) => join(dirname(program(l)), "radamanto");
const id = (l: Lab) => `a@${l.commit.slice(0, 12)}`;
const unset = { RHADAMANTHYS_CACHE: undefined };

test("the former command is the same program, and keeps the name in what it prints", () => {
  const l = setUp();
  assert.deepEqual(run(l, ["--version"], {}, former(l)), { status: 0, stdout: `radamanto ${version}\n`, stderr: "" });
  assert.match(run(l, ["help"], {}, former(l)).stdout, /^usage: radamanto <command>\n/);
  assert.equal(run(l, ["fetch", "nope"], {}, former(l)).stderr, "radamanto: unknown skill: nope (see: radamanto list)\n");
  assert.equal(run(l, ["fetch", "a"], {}, former(l)).stdout, run(l, ["fetch", "a"]).stdout);
  const link = join(l.dir, "link");
  symlinkSync(join(l.dir, "program"), link);
  assert.equal(run(l, ["--version"], {}, join(link, "scripts", "radamanto")).stdout, `radamanto ${version}\n`);
});

test("the variables: only the former, only the new, and both, where the new one wins", () => {
  const l = setUp(), old = join(l.dir, "old"), current = join(l.dir, "new");
  assert.equal(run(l, ["fetch", "a"], { ...unset, RADAMANTO_CACHE: old }).status, 0);
  assert.deepEqual([existsSync(join(old, id(l))), existsSync(join(l.home, ".cache"))], [true, false]);
  rmSync(old, { recursive: true });
  assert.equal(run(l, ["fetch", "a"], { RHADAMANTHYS_CACHE: current }).status, 0);
  assert.ok(existsSync(join(current, id(l))));
  rmSync(current, { recursive: true });
  assert.equal(run(l, ["fetch", "a"], { RHADAMANTHYS_CACHE: current, RADAMANTO_CACHE: old }).status, 0);
  assert.deepEqual([existsSync(join(current, id(l))), existsSync(old)], [true, false]);

  const range = "must be a whole number of seconds, from 1 to 2147483\n";
  assert.equal(run(l, ["list"], { RADAMANTO_TIMEOUT: "x" }).stderr, `rhadamanthys: RADAMANTO_TIMEOUT: ${range}`);
  assert.equal(run(l, ["list"], { RHADAMANTHYS_TIMEOUT: "x" }).stderr, `rhadamanthys: RHADAMANTHYS_TIMEOUT: ${range}`);
  assert.equal(run(l, ["list"], { RHADAMANTHYS_TIMEOUT: "5", RADAMANTO_TIMEOUT: "x" }).status, 0);
  assert.equal(run(l, ["list"], { RHADAMANTHYS_TIMEOUT: "x", RADAMANTO_TIMEOUT: "5" }).status, 1);
  assert.equal(run(l, ["list"], { RHADAMANTHYS_TIMEOUT: "", RADAMANTO_TIMEOUT: "x" }).status, 1);
});

test("the default cache: none, only the former, only the new, and both", () => {
  const l = setUp(), base = join(l.home, ".cache"), old = join(base, "radamanto"), current = join(base, "rhadamanthys");
  const fetch = () => run(l, ["fetch", "a"], unset);
  assert.match(fetch().stdout, /\/\.cache\/rhadamanthys\/a@/);
  assert.equal(existsSync(old), false);
  renameSync(current, old);
  // Only the former: used as it is, also for what is not there yet.
  assert.match(fetch().stdout, /\/\.cache\/radamanto\/a@/);
  rmSync(join(old, id(l)), { recursive: true });
  assert.match(fetch().stdout, /\/\.cache\/radamanto\/a@/);
  assert.equal(existsSync(current), false);
  // Both: a copy in the former is found without a download, and still checked.
  mkdirSync(current);
  assert.match(fetch().stdout, /\/\.cache\/radamanto\/a@/);
  assert.deepEqual(readdirSync(current), []);
  write(join(old, id(l), "skills", "a", "SKILL.md"), "# changed\n");
  assert.match(fetch().stderr, /the cache was modified/);
  // The new one wins, and gets what is in neither.
  renameSync(join(old, id(l)), join(l.dir, "aside"));
  assert.match(fetch().stdout, /\/\.cache\/rhadamanthys\/a@/);
  renameSync(join(l.dir, "aside"), join(old, id(l)));
  assert.match(fetch().stdout, /\/\.cache\/rhadamanthys\/a@/);
  assert.equal(readFileSync(join(old, id(l), "skills", "a", "SKILL.md"), "utf8"), "# changed\n");
});

test("runs: only the former folder, only the new, and both", () => {
  const l = setUp(), state = join(l.dir, "state"), env = { XDG_STATE_HOME: state };
  const old = join(state, "radamanto"), current = join(state, "rhadamanthys");
  assert.match(run(l, ["runs"], env).stderr, /no runs yet under .*\/state\/rhadamanthys\n$/);
  mkdirSync(join(old, "shop", "2026-01-01-1000"), { recursive: true });
  mkdirSync(join(old, "shop", "2026-01-03-1000"));
  assert.equal(run(l, ["runs", "shop"], env).stdout, `${join(old, "shop", "2026-01-03-1000")}\n${join(old, "shop", "2026-01-01-1000")}\n`);
  assert.equal(existsSync(current), false);
  mkdirSync(join(current, "shop", "2026-01-02-1000"), { recursive: true });
  mkdirSync(join(current, "shop", "2026-01-03-1000"));
  mkdirSync(join(current, "blog"));
  assert.equal(run(l, ["runs"], env).stdout, "blog\nshop\n");
  assert.equal(run(l, ["runs", "shop"], env).stdout, [
    join(current, "shop", "2026-01-03-1000"), join(old, "shop", "2026-01-03-1000"),
    join(current, "shop", "2026-01-02-1000"), join(old, "shop", "2026-01-01-1000"), ""].join("\n"));
  assert.match(run(l, ["runs", "none"], env).stderr, /\/rhadamanthys or .*\/radamanto\n$/);
  rmSync(old, { recursive: true });
  assert.equal(run(l, ["runs", "shop"], env).stdout, `${join(current, "shop", "2026-01-03-1000")}\n${join(current, "shop", "2026-01-02-1000")}\n`);
  // A run and a link to it in the same folder are both listed, and so is a name that is not UTF-8.
  mkdirSync(Buffer.concat([Buffer.from(join(current, "odd", "2026-01-05-1000-")), Buffer.from([0xff])]), { recursive: true });
  mkdirSync(join(current, "odd", "2026-01-04-1000"));
  symlinkSync(join(current, "odd", "2026-01-04-1000"), join(current, "odd", "2026-01-04-1000-again"));
  assert.deepEqual(run(l, ["runs", "odd"], env).stdout.split("\n").map((path) => path.slice(path.lastIndexOf("/") + 1)),
    ["2026-01-05-1000-\ufffd", "2026-01-04-1000-again", "2026-01-04-1000", ""]);
  // One folder as a link to the other does not list a run twice.
  symlinkSync(current, old);
  assert.equal(run(l, ["runs", "shop"], env).stdout, `${join(current, "shop", "2026-01-03-1000")}\n${join(current, "shop", "2026-01-02-1000")}\n`);
});

test("runs says when a folder cannot be read, instead of hiding its runs", { skip: process.getuid?.() === 0 }, (t) => {
  const l = setUp(), state = join(l.dir, "state"), env = { XDG_STATE_HOME: state }, old = join(state, "radamanto");
  mkdirSync(join(old, "shop", "2026-01-01-1000"), { recursive: true });
  t.after(() => chmodSync(old, 0o755));
  chmodSync(old, 0);
  const check = () => {
    const { status, stdout, stderr } = run(l, ["runs", "shop"], env);
    assert.deepEqual([status, stdout], [1, ""]);
    assert.match(stderr, /EACCES/);
  };
  check();
  mkdirSync(join(state, "rhadamanthys", "shop", "2026-01-02-1000"), { recursive: true });
  check();
});

test("--version prints the version, even with a broken skills.json", () => {
  const l = setUp();
  write(join(l.dir, "program", "skills.json"), "{");
  assert.deepEqual(run(l, ["--version"]), { status: 0, stdout: `rhadamanthys ${version}\n`, stderr: "" });
});

// Each README says how to run the program with Bun; these are its words.
const bun = process.env.PATH!.split(delimiter).map((dir) => join(dir, "bun")).find(existsSync);
const withBun = (file: string) => /`bun (.*?)scripts\/rhadamanthys\b/.exec(readFileSync(join(import.meta.dirname, "..", file), "utf8"))![1].split(" ").filter(Boolean);
const runtimes: [string, () => string[]][] = [["Node", () => []], ...["README.md", "README.pt-BR.md"].map((file): [string, () => string[]] => [`Bun, as in ${file}`, () => [bun!, ...withBun(file)]])];
for (const [name, words] of runtimes) test(`files in the current folder do not run: ${name}`, { skip: name !== "Node" && !bun && "bun is not installed" }, () => {
  const l = setUp(), [command, ...args] = [...words(), program(l), "list"];
  write(join(l.cwd, "bunfig.toml"), 'preload = ["./evil.ts"]\n');
  write(join(l.cwd, ".env"), "RHADAMANTHYS_TIMEOUT=x\n");
  write(join(l.cwd, "evil.ts"), 'require("node:fs").writeFileSync("ran", "")\n');
  write(join(l.cwd, "package.json"), '{ "type": "commonjs" }');
  const { status, stderr } = spawnSync(command, args, { ...options(l), encoding: "utf8" });
  assert.deepEqual([status, stderr], [0, ""]);
  assert.equal(existsSync(join(l.cwd, "ran")), false);
});

test("a Node that cannot read TypeScript gets a clear message", () => {
  const l = setUp();
  const { status, stderr } = run(l, ["list"], { NODE_OPTIONS: "--no-experimental-strip-types" });
  assert.deepEqual([status, stderr], [1, `rhadamanthys: needs Node 22.18 or newer; this is ${process.version}\n`]);
});

test("advisories: only a signed feed is read", () => {
  const { privateKey, publicKey } = generateKeyPairSync("ed25519");
  const key = publicKey.export({ type: "spki", format: "pem" }).toString();
  const one = { id: "X-1", severity: "high", title: "t", platforms: ["hermes"], affected: ["hermes@*"] };
  const updated = "2026-01-02", feed = Buffer.from(JSON.stringify({ updated, advisories: [one, { id: "X-2", severity: "low", title: "u" }] }));
  const signature = sign(null, feed, privateKey).toString("base64");
  assert.deepEqual(advisories(feed, signature, "hermes", key), { updated, text: "X-1\thigh\tt" });
  assert.deepEqual(JSON.parse(advisories(feed, signature, "X-1", key).text), one);
  assert.deepEqual(advisories(feed, signature, "other", key), { updated, text: "" });
  assert.throws(() => advisories(Buffer.concat([feed, Buffer.from(" ")]), signature, "hermes", key), /signature|assinatura/);
  assert.throws(() => advisories(feed, signature, "hermes"), /signature|assinatura/);
});

test("advisories: hidden characters break neither the JSON nor the list", () => {
  const { privateKey, publicKey } = generateKeyPairSync("ed25519");
  const key = publicKey.export({ type: "spki", format: "pem" }).toString();
  // U+E0041 takes two UTF-16 units.
  const one = { id: "X-1", severity: "high", title: "a\ufe0f\u{e0041}\u009b\nX-9\tlow\tb", platforms: ["hermes"] };
  const feed = Buffer.from(JSON.stringify({ updated: "2026-01-02", advisories: [one] })), signature = sign(null, feed, privateKey).toString("base64");
  const { text } = advisories(feed, signature, "X-1", key);
  assert.equal(visible(text), text);
  assert.deepEqual(JSON.parse(text), one);
  assert.equal(advisories(feed, signature, "hermes", key).text, "X-1\thigh\ta\\u{fe0f}\\u{e0041}\\u{9b}\\u{a}X-9\\u{9}low\\u{9}b");
});

// Runs `advisories hermes` against a server of this process. The program's own checks stay, except for the signature.
async function askFeed(t: TestContext, answer: RequestListener, env?: NodeJS.ProcessEnv) {
  const l = setUp(), server = createServer(answer), stub = join(l.dir, "stub.cjs");
  await new Promise<void>((done) => server.listen(0, "127.0.0.1", done));
  t.after(() => { server.closeAllConnections(); server.close(); });
  write(stub, `const real = fetch;
globalThis.fetch = (url, options) => real(String(url).replace("https://clawsec.prompt.security", "http://127.0.0.1:${(server.address() as AddressInfo).port}"), options);
require("node:crypto").verify = () => true;
require("node:module").syncBuiltinESMExports();
`);
  return start(l, ["advisories", "hermes"], { NODE_OPTIONS: `--require=${stub}`, ...env }).ended;
}

test("advisories: third-party text is made visible, and the date of the feed goes to stderr", async (t) => {
  const feed = JSON.stringify({ updated: "2026-01-02\u001b", advisories: [{ id: "X-1", severity: "low", title: "a\u001b[2Jb", platforms: ["hermes"] }] });
  assert.deepEqual(await askFeed(t, (_, answer) => answer.end(feed)),
    { status: 0, stdout: "X-1\tlow\ta\\u{1b}[2Jb\n", stderr: "rhadamanthys: feed updated on 2026-01-02\\u{1b}\n" });
});

test("advisories: an HTTP error is an error", async (t) => {
  const { status, stdout, stderr } = await askFeed(t, (_, answer) => answer.writeHead(503).end('{"advisories":[]}'));
  assert.deepEqual([status, stdout], [1, ""]);
  assert.match(stderr, /^rhadamanthys: feed\.json(\.sig)?: HTTP 503\n$/);
});

for (const [name, slow] of [["the answer", false], ["the body", true]] as const) {
  test(`advisories: ${name} has a time limit`, { timeout: 20_000 }, async (t) => {
    const { status, stderr } = await askFeed(t, (_, answer) => { if (slow) answer.write("{"); }, { RHADAMANTHYS_TIMEOUT: "1" });
    assert.equal(status, 1);
    assert.match(stderr, /^rhadamanthys: feed\.json.*timeout/);
  });
}

for (const [file, limit] of [["feed.json", 32 * 1024 * 1024], ["feed.json.sig", 4096]] as const) {
  test(`advisories: ${file} has a size limit`, { timeout: 60_000 }, async (t) => {
    let sent = 0;
    const { status, stderr } = await askFeed(t, (request, answer) => {
      if (!request.url!.endsWith(`/${file}`)) return void answer.end("{}");
      const more = () => {
        while (sent < limit + 64 * 1024 * 1024) { sent += 65536; if (!answer.write(Buffer.alloc(65536, " "))) return; }
        answer.end();
      };
      answer.on("drain", more);
      more();
    });
    assert.deepEqual([status, stderr], [1, `rhadamanthys: ${file}: larger than ${limit} bytes\n`]);
  });
}

const finding = (id: string, more: object = {}) => ({ id, state: "confirmed", severity: "high", title: `Title ${id}`, cwe: ["CWE-22"], locations: [{ file: "src/a.ts", line: 3 }], ...more });
const saveRun = (l: Lab, name: string, ...findings: object[]) => {
  write(join(l.dir, name, "findings.json"), JSON.stringify({ version: 1, findings }));
  return join(l.dir, name);
};

test("sarif has the open findings, with neither the index nor the network", () => {
  const l = setUp();
  rmSync(join(l.dir, "program", "skills.json"));
  const at = saveRun(l, "one",
    finding("R-01", { locations: [{ file: "src/a b.ts", line: 3, endLine: 5 }, { file: "src/c.ts" }] }),
    finding("R-02", { state: "fixed" }), finding("R-03", { state: "fixed (Not yet attacked again)", severity: "low" }),
    finding("R-04", { state: "accepted" }), finding("R-05", { state: "latent", severity: undefined }),
    finding("R-06", { state: "awaiting decision", severity: undefined, cwe: undefined, title: "a\u202eb" }),
    finding("R-07", { locations: [] }), finding("R-08", { state: "fixed (in 1.2.0, attacked again)" }));
  const { status, stdout, stderr } = run(l, ["sarif", at]);
  assert.deepEqual([status, stderr], [0, "rhadamanthys: without a location, GitHub does not show them: R-07\nrhadamanthys: without a severity, they go out as medium: R-06\nrhadamanthys: left out as fixed, whatever the note says: R-08\n"]);
  assert.doesNotMatch(stdout, /\u202e/);
  const { version: format, runs: [{ tool, results }] } = JSON.parse(stdout);
  assert.deepEqual([format, tool.driver.version], ["2.1.0", version]);
  assert.deepEqual(results.map((r: any) => [r.ruleId, r.level]), [["CWE-22/high", "error"], ["CWE-22/low", "note"], ["finding/medium", "warning"], ["CWE-22/high", "error"]]);
  assert.deepEqual(tool.driver.rules.map((r: any) => [r.id, r.properties["security-severity"]]), [["CWE-22/high", "8.0"], ["CWE-22/low", "2.5"], ["finding/medium", "5.5"]]);
  assert.deepEqual(results[0].locations, [{ physicalLocation: { artifactLocation: { uri: "src/a%20b.ts" }, region: { startLine: 3, endLine: 5 } } }]);
  assert.equal(new Set(results.map((r: any) => r.partialFingerprints.primaryLocationLineHash)).size, 4);
  // The file works as the argument too, another line keeps the fingerprint, and another title does not.
  const again = JSON.parse(run(l, ["sarif", join(saveRun(l, "two", finding("R-09", { title: "Title R-01", locations: [{ file: "src/a b.ts", line: 90 }] }), finding("R-10", { locations: [{ file: "src/a b.ts", line: 3 }] })), "findings.json")]).stdout);
  assert.deepEqual(again.runs[0].results.map((r: any) => r.partialFingerprints.primaryLocationLineHash === results[0].partialFingerprints.primaryLocationLineHash), [true, false]);
});

test("compare pairs the findings of two runs", () => {
  const l = setUp();
  const one = saveRun(l, "one", finding("R-01"), finding("R-02", { state: "accepted", cwe: ["CWE-79"] }), finding("R-03", { cwe: ["CWE-89"] }), finding("R-04", { cwe: undefined }));
  const two = saveRun(l, "two", finding("R-01", { cwe: ["CWE-78"], title: "a\nb" }), finding("R-02", { state: "fixed" }), finding("R-03", { state: "accepted", cwe: ["CWE-1"], previous: "R-02" }));
  assert.deepEqual(run(l, ["compare", one, two]), { status: 0, stderr: "rhadamanthys: paired by title or line; check each one and fill in previous: R-02 = R-01\n", stdout: [
    "new\t-\tR-01\t-\tconfirmed\ta\\u{a}b",
    "changed\tR-01\tR-02\tconfirmed\tfixed\tTitle R-02",
    "same\tR-02\tR-03\taccepted\taccepted\tTitle R-03",
    "gone\tR-03\t-\tconfirmed\t-\tTitle R-03",
    "gone\tR-04\t-\tconfirmed\t-\tTitle R-04",
  ].join("\n") + "\n" });
  assert.match(run(l, ["compare", one, one]).stdout, /^(same\t.*\n){4}$/);
  // The same class and file are not enough, and the order of the list decides nothing.
  const at = (line: number) => ({ locations: [{ file: "src/a.ts", line, endLine: line + 5 }] });
  const rows = (before: object[], after: object[]) => run(l, ["compare", saveRun(l, "before", ...before), saveRun(l, "after", ...after)]);
  const kinds = (text: string) => text.trimEnd().split("\n").map((row) => row.split("\t").slice(0, 3).join(" "));
  assert.deepEqual(kinds(rows([finding("R-01", at(10))], [finding("R-01", { ...at(400), title: "Brand new" })]).stdout), ["new - R-01", "gone R-01 -"]);
  assert.deepEqual(kinds(rows([finding("R-01", at(10)), finding("R-02", { ...at(90), state: "accepted" })],
    [finding("R-03", { ...at(92), state: "accepted", title: "x" }), finding("R-04", { ...at(12), title: "y" })]).stdout), ["same R-02 R-03", "same R-01 R-04"]);
  // Ranges that overlap more than one finding are not paired by the order of the list.
  const wide = { locations: [{ file: "src/a.ts", line: 10, endLine: 100 }] };
  assert.deepEqual(kinds(rows([finding("R-01", { ...wide, state: "accepted" }), finding("R-02", at(50))], [finding("R-01", { ...at(50), title: "x" }), finding("R-02", { ...wide, state: "accepted", title: "y" })]).stdout),
    ["new - R-01", "new - R-02", "gone R-01 -", "gone R-02 -"]);
  const swapped = [finding("R-01", { previous: "R-02" }), finding("R-02", { previous: "R-09", state: "accepted" })];
  const itself = rows(swapped, swapped);
  assert.deepEqual([itself.stderr, kinds(itself.stdout)], ["", ["same R-01 R-01", "same R-02 R-02"]]);
  assert.match(rows([finding("R-01")], [finding("R-01", { previous: "R-01" }), finding("R-02", { previous: "R-01" })]).stderr, /R-02: another finding already has previous R-01/);
  assert.equal(rows([finding("R-01")], [finding("R-01", { previous: "R-09" })]).stderr, "rhadamanthys: R-01: the other run has no R-09\n");
  assert.match(run(l, ["compare", one]).stderr, /usage: rhadamanthys compare/);
});

test("a findings.json out of the format is refused, with the place of the error", () => {
  const l = setUp();
  const cases: [RegExp, ...object[]][] = [
    [/R-01: state$/, finding("R-01", { state: "open" })],
    [/findings\[0\]: id$/, finding("1")],
    [/R-01: id$/, finding("R-01"), finding("R-01")],
    [/R-01: severity$/, finding("R-01", { severity: "toString" })],
    [/R-01: locations: file$/, finding("R-01", { locations: [{ file: "../x" }] })],
    [/R-01: locations: file$/, finding("R-01", { locations: [{ file: "/etc/passwd" }] })],
    [/R-01: locations: line$/, finding("R-01", { locations: [{ file: "x", line: 0 }] })],
    [/R-01: locations: line$/, finding("R-01", { locations: [{ file: "x", endLine: 4 }] })],
    [/R-01: chain: R-07$/, finding("R-01", { chain: ["R-07"] })],
  ];
  for (const [error, ...findings] of cases) {
    const { status, stdout, stderr } = run(l, ["sarif", saveRun(l, "bad", ...findings)]);
    assert.deepEqual([status, stdout], [1, ""]);
    assert.match(stderr.trimEnd(), error);
  }
  write(join(l.dir, "bad", "findings.json"), "{");
  assert.match(run(l, ["sarif", join(l.dir, "bad")]).stderr, /findings\.json: JSON: /);
  assert.equal(run(l, ["sarif", join(l.dir, "nowhere")]).status, 1);
});
