import { execFile } from "node:child_process";
import { mkdir, readFile, readdir, writeFile } from "node:fs/promises";
import { basename, join } from "node:path";
import { promisify } from "node:util";

const run = promisify(execFile);
const folder = (root, note) => join(root, "files", String(note));

export async function save(root, note, name, content) {
  if (name !== basename(name) || name.startsWith(".")) throw Object.assign(new Error("invalid name"), { status: 400 });
  await mkdir(folder(root, note), { recursive: true });
  await writeFile(join(folder(root, note), name), content);
}

export async function load(root, note, name) {
  return readFile(join(folder(root, note), name));
}

// A name can start with "-", so the list goes after "--".
export async function exportTar(root, note) {
  const dir = folder(root, note);
  const names = await readdir(dir);
  const { stdout } = await run("tar", ["-cf", "-", "-C", dir, "--", ...names], { encoding: "buffer", maxBuffer: 64 * 1024 * 1024 });
  return stdout;
}
