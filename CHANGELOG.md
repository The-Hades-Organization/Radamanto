# Changelog

The format follows [Keep a Changelog](https://keepachangelog.com/en/1.1.0/).

## [Unreleased]

### Added

- The security cycle in eight phases: recon, hunt, review, exploit, fix, attack again, new gaps and report.
- An index of 16 third-party skills, pinned by commit, and `scripts/radamanto` to download them and compare them with upstream.
- A map of stacks to tools, and a method for a stack outside the map. Agent runtimes use the signed advisory feed of ClawSec.
- Brazilian Portuguese: README, report template, banner, command arguments and script messages.
- The ram icon, the banners and the social preview.
- CI: `shellcheck`, consistency of the index, links and translations, and a download of every indexed skill.
- Link to the website in both READMEs.

### Changed

- English is now the main language of the repository. `SKILL.md` and the references were in Portuguese.
- After two test runs, the instructions gained a rule of proportion for small repositories, the `awaiting decision` state, and argument injection as a bypass to try.
- The agent asks up to three questions before starting when the target, the permission to change code or the environment is unclear.
