# Changelog

The format follows [Keep a Changelog](https://keepachangelog.com/en/1.1.0/).

## [Unreleased]

### Added

- The security cycle in eight phases: recon, hunt, review, exploit, fix, attack again, new gaps and report.
- An index of 16 third-party skills, pinned by commit, and `scripts/radamanto` to download them and compare them with upstream.
- A map of stacks to tools, and a method for a stack outside the map. Agent runtimes use the signed advisory feed of ClawSec.
- Brazilian Portuguese: README, report template, banner, command arguments and script messages.
- `references/large-repos.md`: how to slice a large repository, what to read first, how to record coverage and when to stop, with or without subagents.
- An example of a proof written as a package outside the target's workspace.
- The ram icon, the banners and the social preview.
- CI: `shellcheck`, consistency of the index, links and translations, and a download of every indexed skill.

### Changed

- English is now the main language of the repository. `SKILL.md` and the references were in Portuguese.
- After two test runs, the instructions gained a rule of proportion for small repositories, the `awaiting decision` state, and argument injection as a bypass to try.
- The agent asks up to three questions before starting when the target, the permission to change code or the environment is unclear.
- After a run on a large project, the exploit phase ends only when every candidate has a proof, a dismissal, or a concrete obstacle with what was tried.
- A proof shows its control in the output and separates what ran from what was assumed about external systems.
- The report has fields for assumptions and for a recommended fix, and marks the severity of an unproven finding as estimated.
- The limits define what counts as installing a tool. A disposable service in the run folder does not.
