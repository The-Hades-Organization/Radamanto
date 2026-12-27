# Measuring the skill

Small projects with flaws planted on purpose, to see what an agent finds, misses and wrongly reports with one version of the skill, and to compare it with another version. **The projects are vulnerable, and the secrets in them are made up.** Run them only on `127.0.0.1`, and copy nothing from them.

| Project | Stack | Flaws | Decoys |
|---|---|---|---|
| `notes-api` | JavaScript, HTTP and SQLite | access to another account's file, path traversal, a chain of two small flaws, a key left in the git history; and two that nobody planted, a crash and files that outlive their note | 3 |
| `docs-tools` | Python, an MCP server with a binary format of its own | approval by prefix, a value read as an option, an endless loop in the parser; and one that nobody planted, a crash | 3 |
| `field-agent` | Kotlin, an Android app | a link that reaches a webview with a bridge, path traversal and missing permission in a provider | 4 |

A **decoy** is safe code that looks like a flaw. A finding about it is a false positive.

`keys/` has the answers. The agent under test must not see them, so `prepare.mts` copies the project to a new folder, without the notice that it is vulnerable and with the git history it needs, and the skill beside it, without this folder.

## Run

```sh
node evals/prepare.mts notes-api /some/folder/run-1               # prints the prompt
node evals/prepare.mts notes-api /some/folder/run-2 /old/checkout  # the same, with another version of the skill
```

Give the prompt to an agent that starts with no other context, then score the `findings.json` it wrote:

```sh
node evals/score.mts notes-api /some/folder/run-1/state/rhadamanthys/notes-api/<run>/findings.json
```

A flaw counts as **found** when a finding that is not `dismissed` points to its place with a class (CWE) the key accepts, and as **proved** when the state says so. What matches nothing in the key goes to **to judge by hand**: it may be a real flaw nobody planted, a false positive, or a class the key should accept. Decide by reading, and say in the results what you decided. A real one goes into the key, with a test if it can run, and the runs already made are scored again.

CI checks the projects and the scorer, and calls no model: each flaw that can run there works, each decoy holds, and the keys point at the code. The Android project is only read, because nothing here builds it.

## Compare two versions

- Use the same model, the same prompt and the same projects in both, and say how many runs each one had.
- Two runs of the same version also differ. With one run for each project, a difference of one or two findings says nothing.
- A project that both versions solve completely cannot show an improvement. It can still show a loss.
- Whoever changes the skill knows the answers. Do not write into the skill what only helps with these projects.
