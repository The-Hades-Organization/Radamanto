#!/usr/bin/env bash
# Consistency checks: index, links, translations and artwork. Needs jq and python3.
set -euo pipefail
cd "$(dirname "$0")/.."

jq -e '. as $r | all(.skills[]; .root and .skill and ($r.sources[.source].commit | test("^[0-9a-f]{40}$")))' skills.json >/dev/null \
  || { echo "skills.json: skill without root, skill or a full commit" >&2; exit 1; }

python3 - <<'P'
import json, pathlib, re, subprocess, sys
bad = []
read = lambda p: pathlib.Path(p).read_text(encoding="utf-8")
files = subprocess.run(["git", "ls-files", "-co", "--exclude-standard"], capture_output=True, text=True, check=True).stdout.split("\n")
files = [f for f in files if f and pathlib.Path(f).exists()]

skill = read("SKILL.md")
table = skill.split("\n## Index\n")[1].split("\n## ")[0]
rows, ids = set(re.findall(r"^\| `([^`]+)`", table, re.M)), set(json.loads(read("skills.json"))["skills"])
if rows != ids: bad.append(f"SKILL.md index and skills.json differ: {sorted(rows ^ ids)}")
description = re.search(r"^description: (.+)$", skill, re.M)[1]
if len(description) > 1024: bad.append(f"SKILL.md: description has {len(description)} characters, the limit is 1024")
if ": " in description: bad.append("SKILL.md: ': ' in the description breaks the YAML")

def slugs(text):
    text = re.sub(r"^```.*?^```", "", text, flags=re.M | re.S)
    return {re.sub(r"[^\w\- ]", "", h.lower()).strip().replace(" ", "-") for h in re.findall(r"^#+ (.+)$", text, re.M)}
for f in (f for f in files if f.endswith(".md")):
    text = read(f)
    for link in re.findall(r"\]\(([^)\s]+)\)", text) + re.findall(r'src="([^"]+)"', text):
        if re.match(r"[a-z]+:", link): continue
        path, _, anchor = link.partition("#")
        target = pathlib.Path(f).parent / path if path else pathlib.Path(f)
        if not target.exists(): bad.append(f"{f}: broken link {link}")
        elif anchor and anchor not in slugs(read(target)): bad.append(f"{f}: missing anchor {link}")

shape = lambda t: [re.match(r"#+", l)[0] for l in t.split("\n") if re.match(r"#+ ", l)] + [str(t.count("\n|"))]
for a, b in (("README.md", "README.pt-BR.md"), ("references/report.md", "references/report.pt-BR.md")):
    if shape(read(a)) != shape(read(b)): bad.append(f"{a} and {b} have different headings or tables")

for f in (f for f in files if f.endswith(".svg")):
    if re.search(r"<(text|script|image|foreignObject)\b|\bhref=", read(f)): bad.append(f"{f}: only shapes are allowed")

print("\n".join(bad) or "ok", file=sys.stderr if bad else sys.stdout)
sys.exit(bool(bad))
P
