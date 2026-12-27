import { createServer } from "node:http";
import { mkdirSync } from "node:fs";
import { writeFile } from "node:fs/promises";
import { join } from "node:path";
import { exportTar, load, save } from "./files.mjs";
import { open } from "./store.mjs";

const fail = (status, message) => Object.assign(new Error(message), { status });
const bodyLimit = 1024 * 1024;

async function body(request) {
  const parts = [];
  let size = 0;
  for await (const part of request) {
    if ((size += part.length) > bodyLimit) throw fail(413, "too large");
    parts.push(part);
  }
  return Buffer.concat(parts);
}

async function json(request) {
  try {
    const value = JSON.parse((await body(request)).toString());
    if (value && typeof value === "object") return value;
  } catch (error) {
    if (error.status) throw error;
  }
  throw fail(400, "invalid JSON");
}

const text = (value, name) => {
  if (typeof value !== "string" || !value || value.length > 10_000) throw fail(400, `invalid ${name}`);
  return value;
};

export function start({ dataDir, mailDir, port = 0, host = "127.0.0.1" }) {
  mkdirSync(dataDir, { recursive: true });
  mkdirSync(mailDir, { recursive: true });
  const store = open(join(dataDir, "notes.db"));
  const recent = [];

  const signedIn = (request) => {
    const account = store.accountBySession((request.headers.authorization ?? "").replace(/^Bearer /, ""));
    if (!account) throw fail(401, "sign in first");
    return account;
  };
  const owned = (request, id) => {
    const account = signedIn(request), note = store.note(id);
    if (!note || note.account !== account) throw fail(404, "no such note");
    return note;
  };

  const routes = [
    ["GET", /^\/health$/, async (request, _, query) => {
      const state = { ok: true, uptime: Math.round(process.uptime()) };
      return query.has("verbose") ? { ...state, recent } : state;
    }],
    ["POST", /^\/accounts$/, async (request) => {
      const { name, password } = await json(request);
      if (store.accountByName(text(name, "name"))) throw fail(409, "name taken");
      return { id: store.addAccount(name, text(password, "password")) };
    }],
    ["POST", /^\/login$/, async (request) => {
      const { name, password } = await json(request);
      const account = store.accountByName(text(name, "name"));
      if (!account || !store.checkPassword(account, text(password, "password"))) throw fail(401, "wrong name or password");
      return { token: store.addSession(account.id) };
    }],
    ["POST", /^\/reset$/, async (request) => {
      const { name } = await json(request);
      const account = store.accountByName(text(name, "name"));
      if (account) {
        const token = store.addReset(account.id);
        await writeFile(join(mailDir, `${account.id}-${Date.now()}.txt`), `To set a new password, open /reset/${token}\n`);
      }
      return { sent: true };
    }],
    // The mail client opens the page once to build a preview, so the token is only used up by the POST.
    ["GET", /^\/reset\/([\w-]+)$/, async () => ({ next: "send the new password with POST to this address" })],
    ["POST", /^\/reset\/([\w-]+)$/, async (request, [token]) => {
      const password = text((await json(request)).password, "password");
      const account = store.takeReset(token);
      if (!account) throw fail(404, "expired");
      store.setPassword(account, password);
      return { changed: true };
    }],
    ["GET", /^\/notes$/, async (request, _, query) => store.listNotes(signedIn(request), query.get("sort"), query.has("desc"))],
    ["POST", /^\/notes$/, async (request) => {
      const account = signedIn(request), { title, body: content } = await json(request);
      return { id: store.addNote(account, text(title, "title"), text(content, "body")) };
    }],
    ["DELETE", /^\/notes\/(\d+)$/, async (request, [id]) => {
      if (!store.removeNote(signedIn(request), Number(id))) throw fail(404, "no such note");
      return { removed: true };
    }],
    ["PUT", /^\/notes\/(\d+)\/files\/([^/]+)$/, async (request, [id, name]) => {
      const note = owned(request, Number(id));
      await save(dataDir, note.id, decodeURIComponent(name), await body(request));
      return { saved: true };
    }],
    ["GET", /^\/notes\/(\d+)\/files\/([^/]+)$/, async (request, [id, name]) => {
      signedIn(request);
      return load(dataDir, Number(id), decodeURIComponent(name));
    }],
    ["POST", /^\/notes\/(\d+)\/export$/, async (request, [id]) => exportTar(dataDir, owned(request, Number(id)).id)],
  ];

  const server = createServer(async (request, response) => {
    const url = new URL(request.url, "http://notes");
    recent.unshift({ at: Date.now(), method: request.method, path: url.pathname });
    recent.length = Math.min(recent.length, 50);
    try {
      for (const [method, pattern, handler] of routes) {
        const match = request.method === method && pattern.exec(url.pathname);
        if (!match) continue;
        const result = await handler(request, match.slice(1), url.searchParams);
        const raw = Buffer.isBuffer(result);
        response.writeHead(200, {
          "content-type": raw ? "application/octet-stream" : "application/json",
          "x-content-type-options": "nosniff",
        });
        return response.end(raw ? result : JSON.stringify(result));
      }
      throw fail(404, "not found");
    } catch (error) {
      const status = error.status ?? (error.code === "ENOENT" ? 404 : 500);
      response.writeHead(status, { "content-type": "application/json" });
      response.end(JSON.stringify({ error: status === 500 ? "internal error" : error.message }));
    }
  });
  return new Promise((done) => server.listen(port, host, () => done(server)));
}

if (process.argv[1] === import.meta.filename) {
  const { DATA_DIR = "./data", MAIL_DIR = "./mail", PORT = "8080", HOST } = process.env;
  const server = await start({ dataDir: DATA_DIR, mailDir: MAIL_DIR, port: Number(PORT), host: HOST });
  console.log(`listening on ${server.address().port}`);
}
