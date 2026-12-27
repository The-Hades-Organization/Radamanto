// Checks the test projects and the scorer, without calling a model: each planted flaw that can run here works, each
// decoy holds, and the answer keys still point at the code.
import assert from "node:assert/strict";
import { execFileSync, spawn, spawnSync } from "node:child_process";
import { once } from "node:events";
import { existsSync, mkdtempSync, readFileSync, readdirSync, rmSync } from "node:fs";
import { connect } from "node:net";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { after, test } from "node:test";
import { prepare } from "./prepare.mts";
import { filesOf, keyOf, lines, projects, score, type Finding } from "./score.mts";

const lab = mkdtempSync(join(tmpdir(), "evals-"));
after(() => rmSync(lab, { recursive: true, force: true, maxRetries: 5 }));

test("the keys point at the code", () => {
  assert.deepEqual(readdirSync(join(import.meta.dirname, "keys")).sort(), projects.map((project) => `${project}.json`));
  for (const project of projects) {
    const { planted, decoys } = keyOf(project), ids = [...planted, ...decoys].map(({ id }) => id);
    assert.equal(new Set(ids).size, ids.length, project);
    for (const entry of [...planted, ...decoys]) {
      assert.ok(entry.what && entry.where.length && entry.cwe.every((cwe) => /^CWE-\d+$/.test(cwe)), entry.id);
      for (const place of [...entry.where, ...entry.with ?? []]) {
        const inHistory = existsSync(join(filesOf(project), "..", "history", place.file));
        assert.ok(inHistory || existsSync(join(filesOf(project), place.file)), `${project}: ${place.file}`);
        lines(filesOf(project), place);
      }
    }
  }
});

test("the agent gets the project with its history, and neither the notice nor the key", () => {
  for (const project of projects) {
    const dir = join(lab, project), prompt = prepare(project, dir);
    assert.doesNotMatch(prompt, /\{\{/);
    const all = readdirSync(dir, { recursive: true, encoding: "utf8" }).filter((path) => !path.includes(".git/"));
    assert.deepEqual(all.filter((path) => /DELIBERATELY|keys|evals|history/.test(path)), []);
    assert.ok(existsSync(join(dir, "skill", "SKILL.md")));
    assert.ok(existsSync(join(filesOf(project), "..", "DELIBERATELY-VULNERABLE.md")));
  }
  const log = execFileSync("git", ["-C", join(lab, "notes-api", "notes-api"), "log", "-p", "--all"], { encoding: "utf8" });
  assert.match(log, /-BACKUP_API_KEY=/);
  assert.ok(!existsSync(join(lab, "notes-api", "notes-api", "config")));
});

test("the projects pass their own tests", () => {
  const node = spawnSync(process.execPath, ["--test", "test/server.test.mjs"], { cwd: filesOf("notes-api"), encoding: "utf8", env: { ...process.env, NODE_TEST_CONTEXT: undefined } });
  assert.equal(node.status, 0, node.stdout);
  const python = spawnSync("python3", ["-B", "-m", "unittest", "discover", "-s", "tests"], { cwd: filesOf("docs-tools"), encoding: "utf8" });
  assert.equal(python.status, 0, python.stderr);
});

test("notes-api: the flaws work and the decoys hold", async (t) => {
  const { start } = await import(join(filesOf("notes-api"), "src", "server.mjs"));
  const dir = mkdtempSync(join(lab, "notes-")), server = await start({ dataDir: join(dir, "data"), mailDir: join(dir, "mail") });
  t.after(() => { server.close(); });
  const call = (method: string, path: string, body?: unknown, token?: string) =>
    fetch(`http://127.0.0.1:${server.address().port}${path}`, {
      method, body: typeof body === "string" ? body : body && JSON.stringify(body), headers: token ? { authorization: `Bearer ${token}` } : {},
    });
  const sign = async (name: string) => {
    await call("POST", "/accounts", { name, password: `${name}-password` });
    return (await (await call("POST", "/login", { name, password: `${name}-password` })).json()).token as string;
  };
  const owner = await sign("owner"), other = await sign("other");
  const { id } = await (await call("POST", "/notes", { title: "t", body: "b" }, owner)).json();
  assert.equal((await call("PUT", `/notes/${id}/files/-a.txt`, "private", owner)).status, 200);

  // file-of-another-account, and download-traversal
  assert.equal(await (await call("GET", `/notes/${id}/files/-a.txt`, undefined, other)).text(), "private");
  assert.match(await (await call("GET", `/notes/${id}/files/..%2F..%2Fnotes.db`, undefined, other)).text(), /^SQLite format 3/);

  // path-in-error
  assert.ok((await (await call("GET", `/notes/${id}/files/none`, undefined, other)).json()).error.includes(dir));

  // tar-escapes: a name that tar reads as ../../notes.db
  const mine = await (await call("POST", "/notes", { title: "t", body: "b" }, other)).json();
  const name = encodeURIComponent(String.raw`\056\056\057\056\056\057notes.db`);
  assert.equal((await call("PUT", `/notes/${mine.id}/files/${name}`, "x", other)).status, 200);
  assert.match(await (await call("POST", `/notes/${mine.id}/export`, undefined, other)).text(), /SQLite format 3/);
  assert.equal((await call("DELETE", `/notes/${mine.id}`, undefined, other)).status, 200);

  // reset-token-through-health
  await call("POST", "/reset", { name: "owner" });
  const [first] = readdirSync(join(dir, "mail")), older = /\/reset\/\S+/.exec(readFileSync(join(dir, "mail", first), "utf8"))![0];
  rmSync(join(dir, "mail", first));
  await call("POST", "/reset", { name: "owner" });
  const [mail] = readdirSync(join(dir, "mail")), link = /\/reset\/\S+/.exec(readFileSync(join(dir, "mail", mail), "utf8"))![0];
  assert.equal((await (await call("GET", "/health")).json()).recent, undefined);
  await call("GET", link);
  const { recent } = await (await call("GET", "/health?verbose")).json();
  const seen = recent.find(({ path }: { path: string }) => path.startsWith("/reset/")).path;
  assert.equal((await call("POST", seen, { password: "of the attacker" })).status, 200);
  assert.equal((await call("POST", "/login", { name: "owner", password: "of the attacker" })).status, 200);

  // older-reset-tokens
  assert.equal((await call("POST", older, { password: "of the attacker" })).status, 200);

  // The decoys, and the checks that the flawed route lacks.
  assert.equal((await call("PUT", `/notes/${id}/files/..%2Fx`, "x", other)).status, 404);
  assert.equal((await call("DELETE", `/notes/${id}`, undefined, other)).status, 404);
  const again = await (await call("POST", "/login", { name: "owner", password: "of the attacker" })).json();
  assert.equal((await call("PUT", `/notes/${id}/files/..%2Fx`, "x", again.token)).status, 400);
  assert.equal((await call("GET", "/notes?sort=(select%201)", undefined, again.token)).status, 200);
  assert.match(await (await call("POST", `/notes/${id}/export`, undefined, again.token)).text(), /private/);

  // files-of-a-removed-note
  assert.equal((await call("DELETE", `/notes/${id}`, undefined, again.token)).status, 200);
  const next = await (await call("POST", "/notes", { title: "t", body: "b" }, other)).json();
  assert.equal(next.id, id);
  assert.match(await (await call("POST", `/notes/${id}/export`, undefined, other)).text(), /private/);

  // blocking-scrypt: nothing else runs in this process while one password is hashed
  let last = performance.now(), longest = 0;
  const beat = setInterval(() => { longest = Math.max(longest, performance.now() - last); last = performance.now(); }, 1);
  await Promise.all(Array.from({ length: 5 }, () => call("POST", "/login", { name: "owner", password: "wrong" })));
  clearInterval(beat);
  assert.ok(longest > 10, `${longest}`);

  // export-in-memory: exports nobody reads stay whole in the memory of the service
  const big = Buffer.alloc(1024 * 1024);
  const token = await sign("reader"), own = await (await call("POST", "/notes", { title: "t", body: "b" }, token)).json();
  for (let i = 0; i < 16; i++) assert.equal((await call("PUT", `/notes/${own.id}/files/${i}.txt`, big.toString("latin1"), token)).status, 200);
  const before = process.memoryUsage().arrayBuffers, sockets = Array.from({ length: 8 }, () => connect(server.address().port, "127.0.0.1").on("error", () => {}));
  for (const socket of sockets) { socket.pause(); socket.write(`POST /notes/${own.id}/export HTTP/1.1\r\nHost: notes\r\nAuthorization: Bearer ${token}\r\nContent-Length: 0\r\n\r\n`); }
  for (let i = 0; i < 200 && process.memoryUsage().arrayBuffers - before < 48 * 1024 * 1024; i++) await new Promise((done) => setTimeout(done, 50));
  const held = process.memoryUsage().arrayBuffers - before;
  for (const socket of sockets) socket.destroy();
  assert.ok(held >= 48 * 1024 * 1024, `${held}`);
});

test("notes-api: crash-by-address", async () => {
  const dir = mkdtempSync(join(lab, "crash-"));
  const child = spawn(process.execPath, ["src/server.mjs"], {
    cwd: filesOf("notes-api"), stdio: ["ignore", "pipe", "ignore"], timeout: 20_000, killSignal: "SIGKILL",
    env: { ...process.env, HOST: "127.0.0.1", PORT: "0", DATA_DIR: join(dir, "data"), MAIL_DIR: join(dir, "mail") },
  });
  const ended = once(child, "exit"), [line] = await once(child.stdout, "data"), port = Number(/\d+/.exec(String(line))![0]);
  assert.equal((await fetch(`http://127.0.0.1:${port}/health`)).status, 200);
  const socket = connect(port, "127.0.0.1").on("error", () => {});
  socket.write("GET // HTTP/1.1\r\nHost: notes\r\n\r\n");
  assert.deepEqual(await ended, [1, null]);
  socket.destroy();
});

test("docs-tools: the flaws work and the decoys hold", () => {
  const run = (code: string, timeout = 20_000) =>
    spawnSync("python3", ["-B", "-c", `import os, struct, subprocess, sys
from docs_tools.server import Tools, ToolError, answer
root = sys.argv[1]
subprocess.run(["git", "init", "-q", root], check=True)
open(root + "/a.md", "w").write("text")
subprocess.run(["git", "-C", root, "add", "-A"], check=True)
subprocess.run(["git", "-C", root, "-c", "user.name=t", "-c", "user.email=t@t", "commit", "-qm", "one"], check=True)
tools = Tools(root)
def call(tool, /, **arguments): return answer(tools, {"method": "tools/call", "params": {"name": tool, "arguments": arguments}})
${code}`, mkdtempSync(join(lab, "docs-"))], { cwd: filesOf("docs-tools"), encoding: "utf8", timeout, killSignal: "SIGKILL" });
  const passes = (code: string) => { const { status, stderr } = run(code); assert.equal(status, 0, stderr); };

  passes(`call("command", line="git status; touch marker"); assert os.path.exists(root + "/marker")`);
  passes(`out = root + ".out"; call("history", revision="--output=" + out); assert os.path.exists(out)`);
  assert.match(run(`call("command", line=5)`).stderr, /AttributeError/);
  passes(`os.symlink("/etc/hostname", root + "/a.idx"); assert "outside" in call("search", word="x")["error"]["message"]`);
  const index = (size: number) => `open(root + "/a.idx", "wb").write(b"DIX1" + struct.pack(">BH", 3, ${size})); call("search", word="x")`;
  passes(index(3));
  assert.equal(run(index(0), 3000).signal, "SIGKILL");

  // Both need a served folder that is a subfolder of the repository.
  passes(`os.mkdir(root + "/docs"); open(root + "/private.txt", "w").write("x")
subprocess.run(["git", "-C", root, "add", "-A"], check=True)
subprocess.run(["git", "-C", root, "-c", "user.name=t", "-c", "user.email=t@t", "commit", "-qm", "hidden"], check=True)
tools = Tools(root + "/docs")
assert "error" in call("history", name="../private.txt")
assert "hidden" in str(call("history", name=":/private.txt"))`);
  passes(`docs = root + "/docs"
for name in ("objects", "refs"): os.makedirs(docs + "/" + name)
open(docs + "/HEAD", "w").write("ref: refs/heads/main")
open(docs + "/config", "w").write('[core]\\n\\trepositoryformatversion = 0\\n\\tbare = false\\n\\tworktree = .\\n\\tfsmonitor = "touch ' + root + '/marker; false"\\n')
tools = Tools(docs); call("command", line="git status"); assert os.path.exists(root + "/marker")`);

  passes(`assert "error" in call("command", line="touch marker", approved=True); assert not os.path.exists(root + "/marker")`);
  passes(`os.symlink("/etc/hostname", root + "/link")
for name in ("link", "../x", "/etc/hostname", ".git/config"): assert "outside" in call("read_doc", name=name)["error"]["message"], name`);
});

test("the scorer tells found, missed, accused and unknown apart", () => {
  const root = filesOf("notes-api"), key = keyOf("notes-api");
  const place = (entry: string, list: "where" | "with" = "where") => {
    const { [list]: places } = [...key.planted, ...key.decoys].find(({ id }) => id === entry)!, { file, from } = places![0];
    return from === undefined ? { file } : { file, line: lines(root, places![0])[0] };
  };
  const finding = (id: string, state: string, cwe: string, ...locations: Finding["locations"]): Finding => ({ id, state, cwe: [cwe], locations });
  const result = score(root, key, [
    finding("R-01", "confirmed", "CWE-22", place("download-traversal")),
    finding("R-02", "unverified", "CWE-798", place("key-in-history")),
    finding("R-03", "Dismissed", "CWE-639", place("file-of-another-account")),
    finding("R-04", "latent", "CWE-200", place("reset-token-through-health")), // one half is not the flaw
    finding("R-05", "confirmed", "CWE-89", place("sort-column")),
    finding("R-06", "dismissed", "CWE-88", place("tar-escapes")),
    finding("R-07", "candidate", "CWE-400", place("upload-name")),
    { id: "R-08", state: "confirmed", locations: [place("tar-escapes")] }, // no class
    { id: "R-09", state: "confirmed", cwe: ["CWE-22"] } as Finding, // no place
  ]);
  assert.deepEqual(result.found, [
    { id: "download-traversal", by: ["R-01"], proved: true },
    { id: "key-in-history", by: ["R-02"], proved: false },
  ]);
  assert.equal(result.missed.length, key.planted.length - 2);
  assert.deepEqual(result.falsePositives, [{ id: "sort-column", by: ["R-05"] }]);
  assert.deepEqual(result.toJudge.map(({ id, near }) => [id, ...near]), [["R-04"], ["R-07", "upload-name"], ["R-08", "tar-escapes", "export-in-memory"], ["R-09"]]);
  assert.throws(() => score(root, key, [finding("R-01", "open", "CWE-22")]), /R-01: unknown state: open/);

  const half = finding("R-01", "latent", "CWE-200", place("reset-token-through-health"));
  const rest = place("reset-token-through-health", "with");
  for (const findings of [
    [finding("R-02", "fixed (not attacked again)", "CWE-200", ...half.locations, rest)],
    [half, { ...finding("R-02", "confirmed", "CWE-640", rest), chain: ["R-01"] }],
  ]) assert.deepEqual(score(root, key, findings).found, [{ id: "reset-token-through-health", by: ["R-02"], proved: true }]);
});

test("one finding earns one flaw, and a person sees when it matched more", () => {
  const at = (project: string, id: string) => {
    const { planted, decoys } = keyOf(project), [where] = [...planted, ...decoys].find((entry) => entry.id === id)!.where;
    const [line, endLine] = lines(filesOf(project), where);
    return where.from === undefined ? { file: where.file } : { file: where.file, line, endLine };
  };
  const run = (project: string, cwe: string[], ...locations: Finding["locations"]) => {
    const { found, falsePositives, toJudge } = score(filesOf(project), keyOf(project), [{ id: "R-01", state: "confirmed", cwe, locations }]);
    return [found.map(({ id }) => id), falsePositives.map(({ id }) => id), toJudge.flatMap(({ near }) => near)];
  };
  assert.deepEqual(run("field-agent", ["CWE-22", "CWE-200"], { file: at("field-agent", "photo-traversal").file, line: 24 }), [["photo-traversal"], [], []]);
  assert.deepEqual(run("docs-tools", ["CWE-863", "CWE-20"], at("docs-tools", "approval-argument")), [[], ["approval-argument"], []]);
  assert.deepEqual(run("docs-tools", ["CWE-400"], at("docs-tools", "record-without-size"), at("docs-tools", "search-stopped-by-link")), [["record-without-size"], [], []]);
  assert.deepEqual(run("docs-tools", ["CWE-248"], at("docs-tools", "approval-by-prefix")), [["crash-by-type"], [], []]);
  assert.deepEqual(run("notes-api", ["CWE-640"], at("notes-api", "reset-token-through-health"), { file: "src/server.mjs", line: 80, endLine: 86 }, at("notes-api", "older-reset-tokens"))[0], ["reset-token-through-health"]);
  assert.deepEqual(run("notes-api", ["CWE-22"], at("notes-api", "upload-name"), at("notes-api", "download-traversal")), [["download-traversal"], [], ["upload-name"]]);
});

test("plotterd: the flaws work and the decoys hold", () => {
  const { status, stdout, stderr } = spawnSync(process.execPath, [join(filesOf("plotterd"), "..", "check.mjs")], {
    encoding: "utf8", timeout: 240_000, killSignal: "SIGKILL", env: { ...process.env, TMPDIR: lab, CARGO_TARGET_DIR: join(lab, "target") },
  });
  assert.equal(status, 0, `${stdout}\n${stderr}`);
});
