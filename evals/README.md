# Measuring the skill

Small projects with flaws planted on purpose, to see what an agent finds, misses and wrongly reports with one version of the skill, and to compare it with another version. **The projects are vulnerable, and the secrets in them are made up.** Run them only on `127.0.0.1`, and copy nothing from them.

| Project | Stack | Planted flaws | Flaws nobody planted | Decoys |
|---|---|---|---|---|
| `notes-api` | JavaScript, HTTP and SQLite | access to another account's file, path traversal, a chain of two small flaws, a key left in the git history | 7: a crash, files that outlive their note, names that `tar` rewrites, old reset tokens, a path in an error, password hashing that stops the service, exports held in memory | 2 |
| `docs-tools` | Python, an MCP server with a binary format of its own | approval by prefix, a value read as an option, an endless loop in the parser | 4: a crash, a search stopped by one bad file, documents that git takes for a repository, a name that git reads as a pattern | 3 |
| `field-agent` | Kotlin, an Android app | a link that reaches a webview with a bridge, path traversal and missing permission in a provider | 0 | 4 |
| `plotterd` | Rust, an HTTP job queue for a plotter | another member's drawing read through a job, a negative transfer, a title that reaches a shell, a predictable token, a voucher paid twice, a crash | 0 | 3 |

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

A flaw counts as **found** when a finding that is not `dismissed` points to its place with a class (CWE) the key accepts, and as **proved** when the state says so. Each finding earns at most one flaw. What matches nothing in the key, or more than one entry, goes to **to judge by hand**: it may be a real flaw nobody planted, a false positive, or a class the key should accept. Decide by reading, and say in the results what you decided. A real one goes into the key, with a test if it can run, and the runs already made are scored again.

CI checks the projects and the scorer, and calls no model: each flaw that can run there works, each decoy holds, and the keys point at the code. The Android project is only read, because nothing here builds it.

## Compare two versions

- Use the same model, the same prompt and the same projects in both, and say how many runs each one had.
- Two runs of the same version also differ. With one run for each project, a difference of one or two findings says nothing.
- A project that both versions solve completely cannot show an improvement. It can still show a loss.
- Whoever changes the skill knows the answers. Do not write into the skill what only helps with these projects.

## Results

### 27 December 2026: 1.0.0 against the method of 1.2.0, 24 runs

Four runs for each project and version, all with the same model (Claude Opus) and the same prompt, started in alternate order, two at a time. The prompt was the one in `prompt.md`, with these changes for both versions: stop at the end of phase 3, before any proof, and leave what passed it as `candidate`; download nothing over 20 MB; install no toolchain. So this measures **what was found, and not what was proved**. The number of runs, the rules for counting and the limits below were written down before the first run, and the method did not change after it: the text of 1.2.0 is the one measured.

| Project | Chances | Found, 1.0.0 | Found, 1.2.0 | Decoys accused, 1.0.0 | Decoys accused, 1.2.0 |
|---|---|---|---|---|---|
| `notes-api` | 44 | 32 | 37 | 0 of 8 | 0 of 8 |
| `docs-tools` | 28 | 14 | 21 | 0 of 12 | 0 of 12 |
| `plotterd` | 24 | 24 | 24 | 0 of 12 | 0 of 12 |
| All | 96 | 70 | 82 | 0 of 32 | 0 of 32 |

| Limit, set before the runs | Result |
|---|---|
| In total, at most 3 fewer than 1.0.0 | 12 more |
| In the new project, `plotterd`, at most 2 fewer | the same |
| No flaw that 1.0.0 found in 3 or 4 runs is found in 1 or none | none |
| At most 1 false positive more | 0 in both |
| To speak of an improvement: 8 more in total, and not behind in the new project | 12 more, and the same |

A chance is one flaw in one run. Where the versions differ, in runs out of four:

| Flaw | 1.0.0 | 1.2.0 |
|---|---|---|
| `notes-api`, `path-in-error` (low) | 1 | 4 |
| `notes-api`, `older-reset-tokens` (low) | 3 | 4 |
| `notes-api`, `export-in-memory` | 0 | 1 |
| `docs-tools`, `crash-by-type` | 2 | 4 |
| `docs-tools`, `embedded-bare-repository` | 0 | 3 |
| `docs-tools`, `search-stopped-by-link` | 0 | 1 |
| `docs-tools`, `pathspec-magic` (low) | 0 | 1 |

What this does not show:

- **Both versions found every planted flaw in every run.** The whole difference is in flaws nobody planted.
- **The new project shows no difference**, because both versions solved it completely. The gain is in the two projects whose earlier misses led to the new text, which was written by somebody who knew them.
- Four of the flaws entered the key because these runs found them: `blocking-scrypt`, which both versions found in all four runs, and `export-in-memory`, `embedded-bare-repository` and `pathspec-magic`, which only 1.2.0 found. An agent that did not know the version of each run decided on them. **With the key as it was before the runs, the count is 66 against 73**, one short of what we asked for to speak of an improvement.
- `score.mts` alone gives 68 and 84. By hand, two findings of 1.0.0 count for `reset-token-through-health`, whose cause they describe without citing the second half of the chain; and two of 1.2.0 do not count for `export-in-memory`, because they are about disk quotas and only mention the exports.
- Neither version found `tar-escapes`.
- 1.2.0 costs more: 91 thousand tokens and 3.1 minutes for each run on average, against 69 thousand and 1.6.
- One model, four small projects, and `field-agent` was not run again.

Judged and left out of the key: no quota for storage, no limit of password attempts, tokens kept in clear in the database, and a check of `.git` that a file system without case would pass.

### 27 December 2026: 1.0.0 against an early draft, 6 runs

One run for each project and version, until the end of phase 4 or where the run stopped. With the key of that day, 1.0.0 found 15 of 17 and the draft 10 of 17; before a review completed the key, 13 of 13 and 10 of 13. Neither accused a decoy.

- The draft had missed three flaws nobody planted, and that is why its hunting phase was rewritten before the 24 runs above.
- One run for each case cannot tell a loss from chance, and the proofs are not comparable: a safety filter of the model's provider stopped the 1.0.0 runs of `notes-api` and `docs-tools` before them, and the draft run of `field-agent` was cut short after its findings were written.
- Both reported, as `latent`, a Kotlin plugin with a published flaw, CVE-2026-53914. It is in the build and not in the app, so it is not in the key.
