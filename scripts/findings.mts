// Reads the findings.json of a run (references/findings-format.md), turns it into SARIF and compares two of them.
// The file holds text from the analyzed repository: the caller prints everything through visible() or oneLine().
import { createHash } from "node:crypto";

export const states = ["candidate", "confirmed", "fixed", "awaiting decision", "accepted", "latent", "dismissed", "unverified"];
const severities: Record<string, { level: string; score: string }> = {
  critical: { level: "error", score: "9.5" }, high: { level: "error", score: "8.0" },
  medium: { level: "warning", score: "5.5" }, low: { level: "note", score: "2.5" },
};

export type Location = { file: string; line?: number; endLine?: number };
export type Finding = {
  id: string; state: string; title: string; severity?: string; cwe?: string[]; locations: Location[];
  chain?: string[]; previous?: string; proof?: string;
};
export type Findings = { version: 1; project?: string; commit?: string; findings: Finding[] };

// "fixed (not attacked again)" is the state `fixed` with a note.
export const stateOf = ({ state }: Finding) => state.replace(/ *\(.*\)$/s, "");
// What still asks for work: a fix that was not attacked again is not a fix yet.
export const open = (finding: Finding) => ["confirmed", "awaiting decision"].includes(stateOf(finding)) || /^fixed *\(not (yet )?attacked again/i.test(finding.state);

export function parse(text: string): Findings {
  const wrong = (where: string, what: string) => new Error(`findings.json: ${where}: ${what}`);
  let data: any;
  try { data = JSON.parse(text); } catch (error) { throw wrong("JSON", (error as Error).message); }
  if (data?.version !== 1) throw wrong("version", "expected 1");
  if (!Array.isArray(data.findings)) throw wrong("findings", "expected a list");
  const isText = (value: unknown) => typeof value === "string" && value.trim() !== "";
  const isId = (value: unknown) => typeof value === "string" && /^R-\d{2,}$/.test(value);
  const isLine = (value: unknown) => value === undefined || (Number.isInteger(value) && (value as number) > 0);
  const seen = new Set<string>();
  data.findings.forEach((f: any, i: number) => {
    const where = isId(f?.id) ? f.id : `findings[${i}]`, need = (ok: boolean, field: string) => { if (!ok) throw wrong(where, field); };
    need(isId(f?.id) && !seen.has(f.id), "id");
    seen.add(f.id);
    need(isText(f.state) && states.includes(stateOf(f)), "state");
    need(isText(f.title), "title");
    need(f.severity === undefined || Object.hasOwn(severities, f.severity), "severity");
    need(f.cwe === undefined || (Array.isArray(f.cwe) && f.cwe.every((cwe: unknown) => typeof cwe === "string" && /^CWE-\d+$/.test(cwe))), "cwe");
    need(f.previous === undefined || isId(f.previous), "previous");
    need(f.proof === undefined || isText(f.proof), "proof");
    need(f.chain === undefined || (Array.isArray(f.chain) && f.chain.every(isId)), "chain");
    need(Array.isArray(f.locations), "locations");
    for (const at of f.locations) {
      need(isText(at?.file) && !/^([\\/]|[a-z]:)/i.test(at.file) && !at.file.split(/[\\/]/).includes(".."), "locations: file");
      need(isLine(at.line) && isLine(at.endLine) && (at.endLine === undefined || at.endLine >= at.line), "locations: line");
    }
  });
  for (const { id, chain = [] } of data.findings as Finding[]) for (const link of chain) if (!seen.has(link) || link === id) throw wrong(id, `chain: ${link}`);
  return data;
}

const place = ({ cwe = [], locations }: Finding) => `${cwe[0] ?? ""} ${locations[0]?.file.replace(/^\.\//, "") ?? ""}`;

// Only the open findings: code scanning closes the alert of one that is no longer in the file.
export function sarif({ findings }: Findings, version: string) {
  const rules = new Map<string, object>(), count = new Map<string, number>();
  const results = findings.filter(open).map((finding) => {
    const { level, score } = severities[finding.severity ?? "medium"], name = finding.cwe?.[0] ?? "finding", ruleId = `${name}/${finding.severity ?? "medium"}`;
    const help = finding.cwe ? { helpUri: `https://cwe.mitre.org/data/definitions/${name.slice(4)}.html` } : {};
    rules.set(ruleId, { id: ruleId, name, shortDescription: { text: name }, ...help, properties: { tags: ["security"], "security-severity": score } });
    // With the title, a reworded finding opens a new alert. Without it, a new flaw could take the place of an alert that
    // somebody dismissed, and nobody would see it.
    const key = `${place(finding)} ${finding.title}`, n = (count.get(key) ?? 0) + 1;
    count.set(key, n);
    return {
      ruleId, level, message: { text: `${finding.title} (${finding.id}, ${finding.state})` },
      locations: finding.locations.slice(0, 1).map(({ file, line = 1, endLine }) => ({
        physicalLocation: {
          artifactLocation: { uri: file.replace(/^\.\//, "").split("/").map(encodeURIComponent).join("/") },
          region: { startLine: line, ...(endLine ? { endLine } : {}) },
        },
      })),
      partialFingerprints: { primaryLocationLineHash: createHash("sha256").update(`${key} ${n}`).digest("hex").slice(0, 16) + ":1" },
    };
  });
  return {
    $schema: "https://json.schemastore.org/sarif-2.1.0.json", version: "2.1.0",
    runs: [{ tool: { driver: { name: "Rhadamanthys", version, informationUri: "https://github.com/The-Hades-Organization/Rhadamanthys", rules: [...rules.values()] } }, results }],
  };
}

export type Change = { what: "new" | "gone" | "changed" | "same"; before?: Finding; after?: Finding; guess?: boolean };

// `previous` decides which finding is which. Without it, two are the same when they share a class and a file, and also
// the title or a line. With more than one candidate on either side they stay as `new` and `gone`: taking a new flaw for
// a known one would hide it. A pair made without `previous`, of findings that are not identical, is marked as a guess.
export function compare(before: Findings, after: Findings): Change[] {
  // A file against itself: here `previous` names ids of another run.
  if (JSON.stringify(before) === JSON.stringify(after)) return after.findings.map((finding) => ({ what: "same", before: finding, after: finding }));
  const left = [...before.findings], pairs = new Map<Finding, Finding>();
  const pair = (test: (now: Finding, old: Finding) => boolean) => {
    const free = after.findings.filter((now) => !pairs.has(now));
    const found = free.map((now) => [now, left.filter((old) => test(now, old))] as const)
      .filter(([, olds]) => olds.length === 1 && free.filter((now) => test(now, olds[0])).length === 1);
    for (const [now, [old]] of found) { pairs.set(now, old); left.splice(left.indexOf(old), 1); }
  };
  const path = (file: string) => file.replace(/^\.\//, "");
  const shareClass = (a: Finding, b: Finding) => (a.cwe ?? []).some((cwe) => b.cwe?.includes(cwe));
  const shareLine = (a: Finding, b: Finding) => a.locations.some((x) => b.locations.some((y) =>
    path(x.file) === path(y.file) && x.line !== undefined && y.line !== undefined && x.line <= (y.endLine ?? y.line) && y.line <= (x.endLine ?? x.line)));
  for (const now of after.findings) {
    const i = left.findIndex((old) => now.previous === old.id);
    if (i >= 0) pairs.set(now, left.splice(i, 1)[0]);
  }
  pair((now, old) => !now.previous && now.title === old.title && place(now) === place(old));
  pair((now, old) => !now.previous && shareClass(now, old) && shareLine(now, old));
  return [
    ...after.findings.map((finding): Change => {
      const old = pairs.get(finding);
      return { what: !old ? "new" : old.state === finding.state && old.severity === finding.severity ? "same" : "changed", before: old, after: finding, guess: Boolean(old && !finding.previous && JSON.stringify(old) !== JSON.stringify(finding)) };
    }),
    ...left.map((old): Change => ({ what: "gone", before: old })),
  ];
}
