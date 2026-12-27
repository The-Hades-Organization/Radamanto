# AGENTS.md

This file is for working on this repository. To use the skill on a project, read [SKILL.md](SKILL.md).

## Layout

| Path | What is there |
|---|---|
| `SKILL.md` | The cycle, the index table and the limits. The source of truth for the method |
| `references/` | Material a phase opens when it needs it: stacks, large repositories, secrets, fuzzing, exploitation, real environments, disclosure, report templates |
| `COMPATIBILITY.md` | The names and formats people can rely on. Read it before changing one |
| `skills.json` | Source, pinned commit, license, path and `tree` (the git hash of the folder) of each indexed skill; `entry` names the file to read when it is not `SKILL.md` |
| `scripts/rhadamanthys` | The command: checks the Node version and loads `rhadamanthys.mts`. Plain JavaScript, so an old Node can read it |
| `scripts/radamanto` | The same file as `scripts/rhadamanthys`, for whoever installed it under its former name. See `COMPATIBILITY.md` |
| `scripts/rhadamanthys.mts` | Downloads the indexed skills, checks them and compares them with upstream |
| `scripts/findings.mts` | Reads `findings.json`, turns it into SARIF and compares two of them |
| `scripts/rhadamanthys.test.mts` | Its tests, against a local upstream |
| `scripts/check.mts` | Checks the index, version, the states and commands in `COMPATIBILITY.md`, links, translations and artwork |
| `evals/` | Projects with planted flaws, their answer keys and a scorer, to measure the skill. **Vulnerable on purpose**: see its README |
| `assets/` | Icon, banners and social preview |

## Conventions

- English is the main language. `README.pt-BR.md` mirrors `README.md`, and `references/report.pt-BR.md` mirrors `references/report.md`: change each pair together.
- `SKILL.md` and the other references exist in English only, so the method has one source. The agent answers in the user's language.
- Scripts are TypeScript that Node runs from the source: only `node:` modules, only syntax that Node can strip (no `enum`), no dependencies. The repository has no shell scripts.
- `scripts/rhadamanthys` runs with a possibly hostile repository as the current folder, and handles third-party content. Read nothing from the current folder, call `git` only through `git()`, and print third-party text through `visible()`.
- Messages in `scripts/rhadamanthys.mts` go through `m "english" "português"`.
- Keep the skill independent of any stack. Anything specific to one goes in `references/stacks.md`.
- Third-party skills are referenced, never copied: some are CC-BY-SA-4.0.
- An id in `skills.json` has a row in the `SKILL.md` index, and the other way round.
- Commits follow `<type>: <description>` (`feat`, `fix`, `refactor`, `test`, `docs`, `chore`). Add a line to `CHANGELOG.md` under `Unreleased`.

To release, in one pull request: change `version` in `scripts/rhadamanthys.mts` and the tag in the install command of both READMEs, and turn `Unreleased` in `CHANGELOG.md` into a dated version that says what a person who updates has to do. `check.mts` compares the three. A candidate (`X.Y.Z-rc.N`) leaves the install command at the last stable version, and its GitHub release is a prerelease. After the merge, tag that commit of `main` as `vX.Y.Z` once its CI is green.

Run `node --test scripts/rhadamanthys.test.mts`, `node --test evals/evals.test.mts` and `node scripts/check.mts` before opening a pull request.
