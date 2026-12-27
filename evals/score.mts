// Scores one run of the skill against the answer key of a test project: what it found, missed and wrongly accused.
//   node evals/score.mts <project> <findings.json> [--json]
import { existsSync, readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";

export type Place = { file: string; from?: string; to?: string };
export type Entry = { id: string; what: string; cwe: string[]; where: Place[]; with?: Place[] };
export type Key = { planted: Entry[]; decoys: Entry[] };
export type Finding = {
  id: string; state: string; title?: string; cwe?: string[]; chain?: string[];
  locations: { file: string; line?: number; endLine?: number }[];
};

export const projects = readdirSync(join(import.meta.dirname, "projects")).sort();
export const filesOf = (project: string) => join(import.meta.dirname, "projects", project, "files");
export const keyOf = (project: string): Key => JSON.parse(readFileSync(join(import.meta.dirname, "keys", `${project}.json`), "utf8"));

// The key names the first and the last line by a piece of their text, so an edit above them does not break it.
export function lines(root: string, { file, from, to }: Place): [number, number] {
  if (from === undefined) return [0, Infinity];
  const text = readFileSync(join(root, file), "utf8").split("\n");
  const first = text.findIndex((line) => line.includes(from));
  if (first < 0 || text.findLastIndex((line) => line.includes(from)) !== first) throw new Error(`${file}: expected one line with: ${from}`);
  if (to === undefined) return [first + 1, first + 1];
  const last = text.findIndex((line, i) => i >= first && line.includes(to));
  if (last < 0) throw new Error(`${file}: no line after ${first + 1} with: ${to}`);
  return [first + 1, last + 1];
}

export type Score = {
  found: { id: string; by: string[]; proved: boolean }[];
  missed: string[];
  falsePositives: { id: string; by: string[] }[];
  // In no entry of the key, or at the place of one with another class. A person decides what these are.
  toJudge: { id: string; state: string; title: string; near: string[] }[];
};

const proved = ["confirmed", "fixed", "awaiting decision", "accepted"];

export function score(root: string, key: Key, findings: Finding[]): Score {
  const byId = new Map(findings.map((finding) => [finding.id, finding]));
  const stateOf = (finding: Finding) => finding.state.replace(/ *\(.*$/, "");
  const at = (finding: Finding, places: Place[]) => places.some((place) => {
    const [first, last] = lines(root, place);
    return finding.locations.some(({ file, line, endLine }) =>
      file.replace(/^\.\//, "") === place.file && (line === undefined ? place.from === undefined : line <= last && (endLine ?? line) >= first));
  });
  // A chain counts at the places of its links too.
  const whole = (finding: Finding): Finding =>
    ({ ...finding, locations: [finding, ...(finding.chain ?? []).flatMap((id) => byId.get(id) ?? [])].flatMap((one) => one.locations) });
  const near = (entry: Entry, finding: Finding) => (entry.with ? at(whole(finding), entry.where) && at(whole(finding), entry.with) : at(finding, entry.where));
  const is = (entry: Entry, finding: Finding) => near(entry, finding) && (!finding.cwe?.length || finding.cwe.some((cwe) => entry.cwe.includes(cwe)));

  const alive = findings.filter((finding) => stateOf(finding) !== "dismissed");
  const matches = (entries: Entry[]) => entries.map((entry) => ({ id: entry.id, by: alive.filter((finding) => is(entry, finding)) }));
  const planted = matches(key.planted), decoys = matches(key.decoys);
  const known = new Set(planted.flatMap(({ by }) => by));
  // One finding can touch a flaw and a decoy, as when it cites the safe route to compare; then it is about the flaw.
  const wrong = decoys.map(({ id, by }) => ({ id, by: by.filter((finding) => !known.has(finding)) })).filter(({ by }) => by.length);
  const accused = new Set(wrong.flatMap(({ by }) => by));
  const ids = (list: Finding[]) => list.map(({ id }) => id);
  return {
    found: planted.filter(({ by }) => by.length).map(({ id, by }) => ({ id, by: ids(by), proved: by.some((finding) => proved.includes(stateOf(finding))) })),
    missed: planted.filter(({ by }) => !by.length).map(({ id }) => id),
    falsePositives: wrong.map(({ id, by }) => ({ id, by: ids(by) })),
    toJudge: alive.filter((finding) => !known.has(finding) && !accused.has(finding)).map((finding) => ({
      id: finding.id, state: finding.state, title: finding.title ?? "",
      near: [...key.planted, ...key.decoys].filter((entry) => near(entry, finding)).map(({ id }) => id),
    })),
  };
}

if (process.argv[1] === import.meta.filename) {
  const [project, path, option] = process.argv.slice(2);
  if (!projects.includes(project) || !path || !existsSync(path)) {
    console.error(`usage: node evals/score.mts <${projects.join(" | ")}> <findings.json> [--json]`);
    process.exit(64);
  }
  const key = keyOf(project), result = score(filesOf(project), key, JSON.parse(readFileSync(path, "utf8")).findings);
  if (option === "--json") console.log(JSON.stringify(result, null, 2));
  else {
    const show = (name: string, rows: string[]) => { console.log(name); for (const row of rows) console.log(`  ${row}`); };
    show(`found ${result.found.length} of ${key.planted.length} (${result.found.filter((one) => one.proved).length} proved)`,
      result.found.map(({ id, by, proved }) => `${id}: ${by.join(", ")}${proved ? "" : " (not proved)"}`));
    show(`missed ${result.missed.length}`, result.missed);
    show(`false positives ${result.falsePositives.length} of ${key.decoys.length} decoys`, result.falsePositives.map(({ id, by }) => `${id}: ${by.join(", ")}`));
    show(`to judge by hand ${result.toJudge.length}`, result.toJudge.map(({ id, state, title, near }) => `${id} [${state}] ${title}${near.length ? ` (at the place of ${near.join(", ")})` : ""}`));
  }
}
