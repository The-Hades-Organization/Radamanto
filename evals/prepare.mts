// Makes the folder an agent under test works in: a copy of a test project as a git repository, with its history and
// without the notice and the key, and a copy of the skill without this folder. Prints the prompt for the agent.
//   node evals/prepare.mts <project> <new folder> [<another copy of the skill>]
import { execFileSync } from "node:child_process";
import { cpSync, existsSync, mkdirSync, readFileSync, readdirSync, rmSync } from "node:fs";
import { basename, join, resolve } from "node:path";
import { filesOf, projects } from "./score.mts";

export function prepare(project: string, dir: string, skill = join(import.meta.dirname, "..")): string {
  const target = join(dir, project), copy = join(dir, "skill"), history = join(filesOf(project), "..", "history");
  mkdirSync(dir, { recursive: true });
  // The GIT_* of the caller could point at another repository, and the files Python writes name this folder.
  const env = Object.fromEntries(Object.entries(process.env).filter(([name]) => !name.startsWith("GIT_")));
  const tracked = (path: string) => basename(path) !== "__pycache__";
  const git = (...args: string[]) => execFileSync("git", ["-C", target, "-c", "core.hooksPath=/dev/null", "-c", "commit.gpgSign=false", ...args], {
    stdio: "ignore",
    env: { ...env, GIT_CONFIG_NOSYSTEM: "1", GIT_CONFIG_GLOBAL: "/dev/null", GIT_AUTHOR_NAME: "dev", GIT_AUTHOR_EMAIL: "dev@example.com", GIT_COMMITTER_NAME: "dev", GIT_COMMITTER_EMAIL: "dev@example.com" },
  });
  cpSync(filesOf(project), target, { recursive: true, filter: tracked });
  git("init", "-q", "-b", "main");
  if (existsSync(history)) {
    cpSync(history, target, { recursive: true });
    git("add", "-A");
    git("commit", "-qm", "First version");
    for (const name of readdirSync(history)) rmSync(join(target, name), { recursive: true });
    git("add", "-A");
    git("commit", "-qm", "Read the settings from the environment");
  } else {
    git("add", "-A");
    git("commit", "-qm", "First version");
  }
  for (const name of ["SKILL.md", "skills.json", "references", "scripts"]) cpSync(join(skill, name), join(copy, name), { recursive: true });
  return readFileSync(join(import.meta.dirname, "prompt.md"), "utf8")
    .replaceAll("{{skill}}", copy).replaceAll("{{target}}", target).replaceAll("{{state}}", join(dir, "state"));
}

if (process.argv[1] === import.meta.filename) {
  const [project, dir, skill] = process.argv.slice(2);
  if (!projects.includes(project) || !dir || existsSync(dir)) {
    console.error(`usage: node evals/prepare.mts <${projects.join(" | ")}> <new folder> [<another copy of the skill>]`);
    process.exit(64);
  }
  console.log(prepare(project, resolve(dir), skill && resolve(skill)));
}
