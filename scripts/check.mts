// Consistency checks: index, version, the states and commands in COMPATIBILITY.md, links, translations and artwork.
import { execFileSync } from "node:child_process";
import { existsSync, readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { states as known } from "./findings.mts";
import { help, problem, version, type Index } from "./rhadamanthys.mts";

process.chdir(join(import.meta.dirname, ".."));
const bad: string[] = [];
const read = (path: string) => readFileSync(path, "utf8");
const files = execFileSync("git", ["ls-files", "-z", "-co", "--exclude-standard"], { encoding: "utf8" })
  .split("\0").filter((file) => file && existsSync(file));

const index: Index = JSON.parse(read("skills.json"));
const ids = Object.keys(index.skills);
for (const id of ids) {
  const wrong = problem(index, id);
  if (wrong) bad.push(`skills.json: ${id}: invalid ${wrong}`);
}

const skill = read("SKILL.md");
const table = skill.split("\n## Index\n")[1].split("\n## ")[0];
const rows = Array.from(table.matchAll(/^\| `([^`]+)`/gm), (match) => match[1]);
const differ = [...rows.filter((id) => !ids.includes(id)), ...ids.filter((id) => !rows.includes(id))];
if (differ.length) bad.push(`SKILL.md index and skills.json differ: ${differ.sort().join(", ")}`);
const description = /^description: (.+)$/m.exec(skill)?.[1] ?? "";
if (!description || description.length > 1024) bad.push(`SKILL.md: description has ${description.length} characters, the limit is 1024`);
if (description.includes(": ")) bad.push("SKILL.md: ': ' in the description breaks the YAML");

// COMPATIBILITY.md promises these states and commands, so it has to list the ones that exist. The rest of the page is checked by reading.
const compatibility = read("COMPATIBILITY.md");
const cycle = skill.split("\n## The cycle\n")[1].split("\n### ")[0];
const states = Array.from(cycle.matchAll(/^- `([^`]+)`: /gm), (match) => match[1]);
const promised = Array.from((/^- \*\*State:\*\* (.+)$/m.exec(compatibility)?.[1] ?? "").matchAll(/`([^`]+)`/g), (match) => match[1]);
if (!states.length || states.join() !== promised.join()) bad.push(`the states differ: SKILL.md has ${states.join(", ")}; COMPATIBILITY.md has ${promised.join(", ")}`);
if (states.join() !== known.join()) bad.push(`the states differ: SKILL.md has ${states.join(", ")}; scripts/findings.mts has ${known.join(", ")}`);
const commands = Array.from(help().matchAll(/^  (?:--)?([a-z]+)/gm), (match) => match[1]);
const listed = Array.from(compatibility.matchAll(/^\| `scripts\/rhadamanthys (?:--)?([a-z]+)/gm), (match) => match[1]);
const missing = [...commands.filter((name) => !listed.includes(name)), ...listed.filter((name) => !commands.includes(name))];
if (missing.length) bad.push(`the help and COMPATIBILITY.md have different commands: ${missing.join(", ")}`);

// The READMEs install the last stable version, also while a candidate (a version with "-") is the last release.
const stable = version.includes("-") ? /^## \[(\d+\.\d+\.\d+)\] - /m.exec(read("CHANGELOG.md"))?.[1] : version;
const release = /^## (?!\[Unreleased\]$).*$/m.exec(read("CHANGELOG.md"))?.[0] ?? "";
if (!release.startsWith(`## [${version}] - `) || !/ - \d{4}-\d\d-\d\d$/.test(release)) {
  bad.push(`CHANGELOG.md: expected "## [${version}] - <YYYY-MM-DD>" as the last release, found "${release}"`);
}
for (const file of ["README.md", "README.pt-BR.md"]) {
  const candidate = read(file).match(/\d+\.\d+\.\d+-rc\.\d+/g)?.find((name) => name !== version);
  if (candidate) bad.push(`${file}: names the candidate ${candidate}, and the version is ${version}`);
  const tags = Array.from(read(file).matchAll(/^git clone (?:--branch v(\S+))?/gm), (match) => match[1]);
  if (!tags.length || tags.some((tag) => tag !== stable)) bad.push(`${file}: the install command is not for v${stable}`);
}

if (read("scripts/radamanto") !== read("scripts/rhadamanthys")) bad.push("scripts/radamanto and scripts/rhadamanthys have to be the same file");

const headings = (text: string) => text.replace(/^```.*?^```/gms, "").matchAll(/^(#+) (.+)$/gm);
const anchors = (text: string) => Array.from(headings(text), ([, , title]) =>
  title.toLowerCase().replace(/[^\p{L}\p{N}_\- ]/gu, "").trim().replaceAll(" ", "-"));
for (const file of files.filter((file) => file.endsWith(".md"))) {
  const text = read(file);
  for (const [, inline, src] of text.matchAll(/\]\(([^)\s]+)\)|src="([^"]+)"/g)) {
    const link = inline ?? src;
    if (/^[a-z]+:/.test(link)) continue;
    const [path, anchor] = link.split("#");
    const target = path ? join(dirname(file), path) : file;
    if (!existsSync(target)) bad.push(`${file}: broken link ${link}`);
    else if (anchor && !anchors(read(target)).includes(anchor)) bad.push(`${file}: missing anchor ${link}`);
  }
}

const shape = (text: string) => [...Array.from(headings(text), ([, level]) => level), text.split("\n|").length].join(" ");
for (const [a, b] of [["README.md", "README.pt-BR.md"], ["references/report.md", "references/report.pt-BR.md"]]) {
  if (shape(read(a)) !== shape(read(b))) bad.push(`${a} and ${b} have different headings or tables`);
}

for (const file of files.filter((file) => file.endsWith(".svg"))) {
  if (/<(text|script|image|foreignObject)\b|\bhref=/.test(read(file))) bad.push(`${file}: only shapes are allowed`);
}
for (const file of files) {
  if (/\.(sh|bash|zsh|fish)$/.test(file) || /^#!.*\b(sh|bash|zsh|dash|fish)\b/.test(read(file))) bad.push(`${file}: no shell scripts in this repository`);
}

if (bad.length) { console.error(bad.join("\n")); process.exitCode = 1; }
else console.log("ok");
