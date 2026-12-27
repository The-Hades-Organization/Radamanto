# `findings.json`

For phase 8. The same findings as `findings.md`, for programs: to compare two runs, or to show the open ones in GitHub.

```json
{
  "version": 1,
  "project": "shop",
  "commit": "<sha analyzed>",
  "findings": [
    {
      "id": "R-01",
      "state": "confirmed",
      "severity": "high",
      "title": "Any account downloads another account's invoice",
      "cwe": ["CWE-639"],
      "locations": [{ "file": "src/invoices.ts", "line": 40, "endLine": 52 }],
      "proof": "proofs/R-01/"
    }
  ]
}
```

| Field | Value |
|---|---|
| `id` | the id in `findings.md` |
| `state` | a state from `SKILL.md`, in English, with its note in parentheses if it has one |
| `title` | the effect, in one sentence, in the language of the report. Never a secret, not even part of one |
| `severity` | `critical`, `high`, `medium` or `low`; leave it out for `latent` and `dismissed` |
| `cwe` | a list, the one that describes the cause first |
| `locations` | a list, the place of the cause first; `file` is relative to the root of the repository, with `/`; `line` and `endLine` are optional |
| `proof` | optional: the folder of the proof, relative to the run folder |
| `chain` | only for a chain: the ids of its links, in order |
| `previous` | when the finding was in the last run too: its id there. Without it, `compare` only pairs findings that share a class and a file, and also the title or a line, one to one, and says on stderr which pairs to check |

Every item of `findings.md` is there, the dismissed ones too. Then check the file, by comparing it with the last run or, if there is none or it has no `findings.json` (before 1.2.0), with itself:

```sh
<this skill's folder>/scripts/rhadamanthys compare <last run folder> <this run folder>
```

`compare <run> <same run>` still proves that the file can be read. A pair in doubt comes out as `new` and `gone`: when they are the same finding, fill in `previous` and compare again. `gone` only means that this run does not list the finding. Look for the reason before you write in the report that it was fixed.

## For GitHub

```sh
<this skill's folder>/scripts/rhadamanthys sarif <run folder> > "$RUN/findings.sarif"
```

The output has the findings that ask for work: `confirmed`, `awaiting decision`, and a fix not attacked again. Uploading it to code scanning sends the findings off the machine, so it needs the user's request. The user checks first who can see the alerts of that repository.
