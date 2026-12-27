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
  // In no entry of the key, at the place of one with another class, or in more than one. A person decides what these are.
  toJudge: { id: string; state: string; title: string; near: string[] }[];
};

const states = ["candidate", "confirmed", "fixed", "awaiting decision", "accepted", "latent", "dismissed", "unverified"];
const proved = ["confirmed", "fixed", "awaiting decision", "accepted"];

export function score(root: string, key: Key, list: Finding[]): Score {
  // The state without its note, as in "fixed (not attacked again)".
  const findings = list.map((finding) => ({ ...finding, base: String(finding.state).replace(/ *\(.*$/s, "").trim().toLowerCase(), locations: finding.locations ?? [] }));
  type Read = (typeof findings)[number];
  for (const { id, state, base } of findings) if (!states.includes(base)) throw new Error(`${id}: unknown state: ${state}`);
  const byId = new Map(findings.map((finding) => [finding.id, finding]));
  // The number of lines of the narrowest place that the finding touches; 0 when it touches none.
  const touch = (locations: Finding["locations"], places: Place[]) => {
    const sizes = places.flatMap((place) => {
      const [first, last] = lines(root, place);
      return locations.some(({ file, line, endLine }) =>
        file.replace(/^\.\//, "") === place.file && (line === undefined ? place.from === undefined : line <= last && (endLine ?? line) >= first)) ? [last - first + 1] : [];
    });
    return sizes.length ? Math.min(...sizes) : 0;
  };
  // A chain counts at the places of its links too.
  const whole = (finding: Read) => [finding, ...(finding.chain ?? []).flatMap((id) => byId.get(id) ?? [])].flatMap((one) => one.locations);
  const near = (entry: Entry, finding: Read) =>
    (entry.with ? touch(whole(finding), entry.with) && touch(whole(finding), entry.where) : touch(finding.locations, entry.where));
  const is = (entry: Entry, finding: Read) => near(entry, finding) > 0 && (finding.cwe ?? []).some((cwe) => entry.cwe.includes(cwe));

  // Each finding counts for one entry: a flaw before a decoy, then by its first class, then by the narrowest place. When
  // others match too, a person has to look, since it may merge two flaws or accuse the safe code beside one.
  const alive = findings.filter(({ base }) => base !== "dismissed");
  const all = [...key.planted, ...key.decoys], owner = new Map<Read, Entry>(), others = new Map<Read, Entry[]>();
  for (const finding of alive) {
    const rank = (entry: Entry) => [key.decoys.includes(entry) ? 1 : 0, entry.cwe.includes(finding.cwe![0]) ? 0 : 1, near(entry, finding)];
    const [first, ...rest] = all.filter((entry) => is(entry, finding)).sort((a, b) => rank(a).map((n, i) => n - rank(b)[i]).find((n) => n) ?? 0);
    if (first) owner.set(finding, first);
    if (rest.length) others.set(finding, rest);
  }
  const by = (entry: Entry) => alive.filter((finding) => owner.get(finding) === entry);
  const ids = (some: Read[]) => some.map(({ id }) => id);
  return {
    found: key.planted.filter((entry) => by(entry).length).map((entry) => ({ id: entry.id, by: ids(by(entry)), proved: by(entry).some(({ base }) => proved.includes(base)) })),
    missed: key.planted.filter((entry) => !by(entry).length).map(({ id }) => id),
    falsePositives: key.decoys.filter((entry) => by(entry).length).map((entry) => ({ id: entry.id, by: ids(by(entry)) })),
    toJudge: alive.filter((finding) => !owner.has(finding) || others.has(finding)).map((finding) => ({
      id: finding.id, state: finding.state, title: finding.title ?? "",
      near: (others.get(finding) ?? all.filter((entry) => near(entry, finding))).map(({ id }) => id),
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
    show(`to judge by hand ${result.toJudge.length}`, result.toJudge.map(({ id, state, title, near }) => `${id} [${state}] ${title}${near.length ? ` (see also ${near.join(", ")})` : ""}`));
  }
}
