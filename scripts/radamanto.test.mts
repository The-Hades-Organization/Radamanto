// Runs the program against a local upstream: a `git` earlier in the PATH sends github.com to a folder, so nothing here
// uses the network.
import assert from "node:assert/strict";
import { execFileSync, spawn, spawnSync } from "node:child_process";
import { generateKeyPairSync, sign } from "node:crypto";
import { chmodSync, cpSync, existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, renameSync, rmSync, symlinkSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { delimiter, dirname, join } from "node:path";
import { after, test } from "node:test";
import { setTimeout as sleep } from "node:timers/promises";
import { advisories, visible } from "./radamanto.mts";

const lab = mkdtempSync(join(tmpdir(), "radamanto-test-"));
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
  env: { PATH: join(l.dir, "bin") + delimiter + process.env.PATH, HOME: l.home, LC_ALL: "C", GIT_CONFIG_NOSYSTEM: "1", RADAMANTO_CACHE: l.cache, ...env },
});
const program = (l: Lab) => join(l.dir, "program", "scripts", "radamanto");
function run(l: Lab, args: string[], env?: NodeJS.ProcessEnv) {
  const { status, stdout, stderr } = spawnSync(program(l), args, { ...options(l, env), encoding: "utf8", timeout: 60_000 });
  return { status, stdout, stderr };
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
    assert.ok(stderr.startsWith(`radamanto: a: the cache was modified; check it and delete ${l.copy}`), stderr);
  });
}

test("no command from the git configuration of the user, the cache or upstream runs", () => {
  const l = setUp((_, upstream) => write(join(upstream, "skills", "a", ".gitattributes"), "* filter=evil\n"));
  const marker = join(l.dir, "ran"), evil = join(l.dir, "evil");
  write(evil, `#!${process.execPath}\nrequire("node:fs").appendFileSync(${JSON.stringify(marker)}, process.argv.join(" ") + "\\n"); process.stdin.pipe(process.stdout);\n`, 0o755);
  for (const hook of ["post-checkout", "reference-transaction"]) write(join(l.dir, "hooks", hook), readFileSync(evil), 0o755);
  write(join(l.home, ".gitconfig"), `[core]\n\thooksPath = ${l.dir}/hooks\n\tfsmonitor = ${evil}\n[filter "evil"]\n\tsmudge = ${evil}\n[diff]\n\texternal = ${evil}\n`);
  assert.equal(run(l, ["fetch", "a"]).status, 0);
  if (existsSync(join(l.copy, ".git"))) git(l.copy, "config", "core.fsmonitor", evil);
  assert.equal(run(l, ["fetch", "a"]).status, 0);
  assert.equal(run(l, ["diff", "a"]).status, 0);
  assert.equal(existsSync(marker), false, existsSync(marker) ? readFileSync(marker, "utf8") : "");
});

test("the user's proxy reaches git", () => {
  const l = setUp();
  write(join(l.home, ".gitconfig"), "[http]\n\tproxy = http://proxy.test:1\n");
  fakeGit(l, `if (args.includes("fetch")) { console.error(spawnSync(${JSON.stringify(realGit)}, ["config", "http.proxy"]).stdout.toString()); process.exit(1); }`);
  assert.match(run(l, ["fetch", "a"]).stderr, /http:\/\/proxy\.test:1/);
});

test("a broken skills.json is an error in every command that reads it", () => {
  const l = setUp();
  write(join(l.dir, "program", "skills.json"), "{ broken");
  for (const args of [["list"], ["fetch", "--all"], ["outdated"], ["diff", "a"]]) {
    const { status, stderr } = run(l, args);
    assert.notEqual(status, 0, args.join(" "));
    assert.match(stderr, /^radamanto: skills\.json: /);
  }
});

for (const [field, value] of [["skill", ""], ["skill", "../../.."], ["root", "/etc"], ["root", "skills/../.."], ["entry", "../x"], ["source", "../x"], ["source", "-x/y"], ["tree", ""], ["tree", undefined]] as const) {
  test(`fetch refuses an index with ${field} = ${JSON.stringify(value)}`, () => {
    const l = setUp();
    l.index.skills.a[field] = value;
    if (field === "source") (l.index.sources as any)[value] = l.index.sources["o/r"];
    save(l);
    const { status, stderr } = run(l, ["fetch", "a"]);
    assert.deepEqual([status, stderr], [1, `radamanto: skills.json: a: invalid: ${field}\n`]);
    assert.equal(existsSync(l.cache), false);
  });
}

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
    write(join(skill, ".gitattributes"), "*.md text eol=crlf ident\n");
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
});

test("runs at the same time do not get in each other's way", async () => {
  const l = setUp();
  const start = (args: string[]) => new Promise<string>((done) => {
    const child = spawn(program(l), args, { ...options(l), stdio: ["ignore", "ignore", "pipe"] });
    let err = "";
    child.stderr.on("data", (data) => (err += data));
    child.on("close", (code) => done(`${code}${err}`));
  });
  for (const args of [["fetch", "a", "a"], ["outdated"]]) {
    assert.deepEqual(await Promise.all(Array.from({ length: 8 }, () => start(args))), Array(8).fill("0"));
  }
  assert.deepEqual(readdirSync(l.cache), [`a@${l.commit.slice(0, 12)}`]);
});

test("a failure to write says why", { skip: process.getuid?.() === 0 }, () => {
  const l = setUp();
  // The cache stops accepting entries right after the checkout.
  fakeGit(l, `if (args.includes("checkout")) process.on("exit", () => require("node:fs").chmodSync(process.env.RADAMANTO_CACHE, 0o500));`);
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

for (const [signal, code] of [["SIGTERM", 143], ["SIGINT", 130]] as const) {
  test(`${signal} ends the downloads and removes the temporary folder`, async () => {
    const l = setUp();
    hang(l);
    const child = spawn(program(l), ["fetch", "a"], { ...options(l), stdio: "ignore" });
    const ended = new Promise((done) => child.on("exit", (status, by) => done(status ?? by)));
    assert.ok(await until(() => alive(l)));
    child.kill(signal);
    assert.ok([code, signal].includes(await ended as never));
    assert.ok(await until(() => !alive(l)), "the download is still running");
    assert.deepEqual(leftovers(l), []);
  });
}

test("the network has a time limit", async () => {
  const l = setUp();
  hang(l);
  const { status, stderr } = run(l, ["fetch", "a"], { RADAMANTO_TIMEOUT: "1" });
  assert.deepEqual([status, stderr], [1, `radamanto: a: could not download o/r@${l.commit}: no answer in 1s\n`]);
  assert.ok(await until(() => !alive(l)));
});

test("git is told never to ask for a credential", () => {
  const l = setUp();
  fakeGit(l, `if (args.includes("fetch")) { console.error(process.env.GIT_TERMINAL_PROMPT, JSON.stringify(process.env.GIT_ASKPASS)); process.exit(1); }`);
  assert.match(run(l, ["fetch", "a"], { GIT_ASKPASS: "/bin/true" }).stderr, /0 ""/);
});

test("help, usage and exit codes", () => {
  const l = setUp();
  for (const args of [[], ["help"], ["--help"], ["-h"]]) {
    const { status, stdout } = run(l, args);
    assert.equal(status, 0, `${args}`);
    assert.match(stdout, /^usage: radamanto <command>\n/);
  }
  assert.equal(run(l, ["nope"]).status, 64);
  assert.match(run(l, ["help"], { LC_ALL: "pt_BR.UTF-8" }).stdout, /^uso: /);
  assert.deepEqual(run(l, ["fetch"]), { status: 1, stdout: "", stderr: "radamanto: usage: radamanto fetch <id>... | --all\n" });
  assert.deepEqual(run(l, ["diff"]), { status: 1, stdout: "", stderr: "radamanto: usage: radamanto diff <id>\n" });
  assert.deepEqual(run(l, ["fetch", "constructor", "a"]).status, 1);
  assert.deepEqual(run(l, ["fetch", "nope"]), { status: 1, stdout: "", stderr: "radamanto: unknown skill: nope (see: radamanto list)\n" });
  assert.equal(run(l, ["list"]).stdout, `${"a".padEnd(32)} ${"o/r".padEnd(34)} ${l.commit.slice(0, 12)}  MIT\n`);
});

test("files in the current folder do not run", () => {
  const l = setUp();
  write(join(l.cwd, "bunfig.toml"), 'preload = ["./evil.ts"]\n');
  write(join(l.cwd, "evil.ts"), 'require("node:fs").writeFileSync("ran", "")\n');
  write(join(l.cwd, "package.json"), '{ "type": "commonjs" }');
  assert.equal(run(l, ["list"]).status, 0);
  assert.equal(existsSync(join(l.cwd, "ran")), false);
});

test("a Node that cannot read TypeScript gets a clear message", () => {
  const l = setUp();
  const { status, stderr } = run(l, ["list"], { NODE_OPTIONS: "--no-experimental-strip-types" });
  assert.deepEqual([status, stderr], [1, `radamanto: needs Node 22.18 or newer; this is ${process.version}\n`]);
});

test("advisories: only a signed feed is read", () => {
  const { privateKey, publicKey } = generateKeyPairSync("ed25519");
  const key = publicKey.export({ type: "spki", format: "pem" }).toString();
  const one = { id: "X-1", severity: "high", title: "t", platforms: ["hermes"], affected: ["hermes@*"] };
  const feed = Buffer.from(JSON.stringify({ advisories: [one, { id: "X-2", severity: "low", title: "u" }] }));
  const signature = sign(null, feed, privateKey).toString("base64");
  assert.equal(advisories(feed, signature, "hermes", key), "X-1\thigh\tt");
  assert.deepEqual(JSON.parse(advisories(feed, signature, "X-1", key)), one);
  assert.equal(advisories(feed, signature, "other", key), "");
  assert.throws(() => advisories(Buffer.concat([feed, Buffer.from(" ")]), signature, "hermes", key), /signature/);
  assert.throws(() => advisories(feed, signature, "hermes"), /signature/);
});
