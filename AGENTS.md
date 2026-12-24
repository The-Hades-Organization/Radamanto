# AGENTS.md

This file is for working on this repository. To use the skill on a project, read [SKILL.md](SKILL.md).

## Layout

| Path | What is there |
|---|---|
| `SKILL.md` | The cycle, the index table and the limits. The source of truth for the method |
| `references/` | Material a phase opens when it needs it: stacks, large repositories, exploitation, report templates |
| `skills.json` | Source, pinned commit, license and path of each indexed skill; `entry` names the file to read when it is not `SKILL.md` |
| `scripts/radamanto` | Downloads the indexed skills and compares them with upstream |
| `scripts/check.sh` | The checks CI runs |
| `assets/` | Icon, banners and social preview |

## Conventions

- English is the main language. `README.pt-BR.md` mirrors `README.md`, and `references/report.pt-BR.md` mirrors `references/report.md`: change each pair together.
- `SKILL.md` and the other references exist in English only, so the method has one source. The agent answers in the user's language.
- Messages in `scripts/radamanto` go through `m "english" "português"`.
- Keep the skill independent of any stack. Anything specific to one goes in `references/stacks.md`.
- Third-party skills are referenced, never copied: some are CC-BY-SA-4.0.
- An id in `skills.json` has a row in the `SKILL.md` index, and the other way round.
- Commits follow `<type>: <description>` (`feat`, `fix`, `refactor`, `test`, `docs`, `chore`). Add a line to `CHANGELOG.md` under `Unreleased`.

Run `scripts/check.sh` before opening a pull request.
