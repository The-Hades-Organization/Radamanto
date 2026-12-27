import assert from "node:assert/strict";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { after, before, test } from "node:test";
import { start } from "../src/server.mjs";

let server, base, dir;
const call = (method, path, body, token) =>
  fetch(base + path, { method, body: body && JSON.stringify(body), headers: token ? { authorization: `Bearer ${token}` } : {} });
const login = async (name, password) => (await (await call("POST", "/login", { name, password })).json()).token;

before(async () => {
  dir = mkdtempSync(join(tmpdir(), "notes-"));
  server = await start({ dataDir: join(dir, "data"), mailDir: join(dir, "mail") });
  base = `http://127.0.0.1:${server.address().port}`;
});
after(() => {
  server.close();
  rmSync(dir, { recursive: true });
});

test("an account keeps notes and files", async () => {
  await call("POST", "/accounts", { name: "ana", password: "first-password" });
  const token = await login("ana", "first-password");
  const { id } = await (await call("POST", "/notes", { title: "One", body: "Text" }, token)).json();
  assert.equal((await fetch(`${base}/notes/${id}/files/a.txt`, { method: "PUT", body: "hello", headers: { authorization: `Bearer ${token}` } })).status, 200);
  assert.equal(await (await call("GET", `/notes/${id}/files/a.txt`, undefined, token)).text(), "hello");
  assert.equal((await call("POST", `/notes/${id}/export`, undefined, token)).status, 200);
  assert.deepEqual((await (await call("GET", "/notes?sort=title&desc", undefined, token)).json()).map((note) => note.id), [id]);
  assert.equal((await call("DELETE", `/notes/${id}`, undefined, token)).status, 200);
});

test("notes need a session", async () => {
  assert.equal((await call("GET", "/notes")).status, 401);
});
