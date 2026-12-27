# Changelog

The format follows [Keep a Changelog](https://keepachangelog.com/en/1.1.0/).

## [Unreleased]

### Changed

- Both READMEs have a first run, the states of a finding, the limits, what was tested and measured with the numbers, the compatibility of 1.x, and a link to `SECURITY.md`. The skill and the scripts did not change.

## [1.2.0] - 2026-12-27

The agent now writes its own list of candidates before it opens a guide or runs a tool, and has guides for secrets, fuzzing, chains, mobile apps, real environments and disclosure. Every command, format and name of 1.1.0 still works, `radamanto` included.

We compared 1.0.0 with this method in 24 runs on three small projects, and saw no loss: 82 flaws found of 96 chances, against 70, and no decoy accused by either. It found more in two of the three projects, and those two are the ones that inspired the new text. In the new project both found everything, so it shows no difference. With the answer key as it was before the runs, the difference is 7 and not 12. It was a single model, and only finding was measured, not proving. A run also costs more: 91 thousand tokens on average, against 69 thousand. [The numbers and their limits](evals/README.md#results).

### Added

- [evals/](evals/README.md): four small projects with planted flaws and decoys, their answer keys and a scorer, to measure what an agent finds with a version of the skill. CI checks the projects and the scorer, without calling a model.
- A table that goes from a sign in the project to the guide of `security-audit` to read: AI and MCP, sessions and OAuth, mobile and local IPC, cloud, protocols and six more subjects. The index only presented that skill as an expensive sweep.
- The state `accepted`, for a confirmed finding that the owner decided not to fix. It comes back in the next audit as decided, and not as a question.
- Chains: after the individual proofs, the agent looks for weaknesses that together make one attack, and proves the whole sequence.
- [references/secrets.md](references/secrets.md): how to search the files and the history with `gitleaks` or `trufflehog`, without letting the repository silence the tool and without testing a secret on the real service.
- [references/fuzzing.md](references/fuzzing.md): when to fuzz, for how long, and how to turn a crash into a proof.
- [references/real-environment.md](references/real-environment.md): systemd, a database restore, TLS and graphical interfaces; a disposable virtual machine; and staging, only with the user's authorization, a written scope and limits. The recipe for the virtual machine comes from the documentation and was not run.
- [references/disclosure.md](references/disclosure.md): affected versions, advisory, CVE and the maintainer of someone else's code. The agent prepares the draft; the user sends it.
- `findings.json` beside the report, in [this format](references/findings-format.md), and two commands that read it: `sarif`, for the open findings in the format GitHub code scanning takes, and `compare`, for what changed between two runs. Neither sends anything.
- Rows for Android and iOS in the stacks, and what to look for in a mobile app.

### Changed

- **If you already installed it:** check out the tag; there is nothing else to do. A run folder from an older version can be resumed. A program that reads the states has to accept `accepted`. To go back, check out `v1.1.0`: it keeps your runs, and does not know `accepted`, `sarif` or `compare`.
- The hunt starts with the agent's own list, saved before the first guide or tool, with a line for each entry point. A candidate no longer leaves the list without a reason.
- In a small repository, the agent also reads the guides that match it.
- The stack table no longer sends Swift and CocoaPods to `osv-scanner`, which does not read their lockfiles: it is `trivy`.
- Both READMEs link to the website at its new address, rhadamanthys-hades.vercel.app.

## [1.1.0] - 2026-12-27

Radamanto is now called Rhadamanthys, in every language. Everything that had the old name still works.

### Added

- `scripts/rhadamanthys`, `RHADAMANTHYS_CACHE`, `RHADAMANTHYS_TIMEOUT`, and the folder `rhadamanthys` in the cache and in the state.
- The table of old and new names in [COMPATIBILITY.md](COMPATIBILITY.md#the-former-name), and how to change an installation to the new name in both READMEs.

### Changed

- **If you already installed it:** check out the tag; there is nothing else to do. `/radamanto`, `scripts/radamanto`, `RADAMANTO_CACHE`, `RADAMANTO_TIMEOUT` and your folders keep working, and nothing is moved. When both names are set, the new one wins.
- `runs` lists the runs of both folders together, newest first.
- An installation without a folder called `radamanto` creates its cache and its runs under the new name. Version 1.0.0 does not see those.

## [1.0.0] - 2026-12-27

First stable version. The commands, the formats and the states are those of 0.3.0, and a change that breaks one of them now waits for a new major version: [COMPATIBILITY.md](COMPATIBILITY.md) lists them. There was no release candidate and no trial period after 0.3.0. The READMEs say what was not tested.

### Added

- What to try before recording that a browser or raw sockets are missing: any browser on the machine, and a network namespace.

### Changed

- **If you already installed it:** check out the tag; there is nothing else to do. To go back, check out `v0.3.0`: run folders and downloaded skills work in both.
- What a run did not check opens the next run of the same project, and what two runs left comes first of all. The report says for how many runs each gap has been open.
- Both READMEs say where Radamanto has been used, and what was not tested: Strix, agents of other vendors, and macOS. A run with Strix, which 0.3.0 asked for, is no longer a condition for 1.0.
- `SECURITY.md` has one private way to report a flaw, the form on GitHub, and says what to do if it is not available.

## [0.3.0] - 2026-12-27

The names and formats of the skill are now listed and kept. The method covers a target that cannot be built and a fix that arrives in a new version, after a run on a large Rust project whose maintainers wrote the fixes. Still untried, and needed for 1.0: a run with Strix.

### Added

- The state `latent`, for a weakness that is in the code and that no attacker was found to reach. It used to share `unverified` with what could not be tested. The report templates have a section for it.
- `target.md` in the run folder records how to prepare the target again, so a run can be resumed after its copies are deleted.
- [COMPATIBILITY.md](COMPATIBILITY.md) lists the requests, commands, formats and states that later versions keep.
- What to do when the target cannot be built: which phases still run, what waits for the next version, and how to check generated code without building it.
- A route for a new version of a project audited before. It repeats the proof of every finding that was ever confirmed, and not only of those the release notes mention.
- Rules for proofs of resource exhaustion, and for proofs on a machine without the usual network tools.

### Changed

- **If you already installed it:** check out the tag; there is nothing else to do. The commands are the same, the skills already downloaded stay valid, and a run folder from 0.2.0 can be resumed: it has no `target.md`, so write one when you go on. In an old `findings.md`, `unverified` may include what is now `latent`.
- After a run by another model on a small planted project, the instructions say when an earlier instruction of the user counts as the answer to a question, warn about running the build of a third-party repository before phase 4, and settle how `fp-check` and phase 7 work on a small repository.
- The `codeql` row in the index states the limit of its license and how it reads Rust, after a run with CodeQL 2.27.7 on a small planted project. It reported one of the two command injections in JavaScript, and neither the path traversal nor the command injection in Rust.
- An `unverified` finding says if the obstacle is the environment, the operating system or a build.

### Fixed

- `advisories` prints valid JSON, and one line per advisory, when the feed has an invisible character or a line break.
- An unknown command prints the help on standard error.
- The command to list the tags, in the READMEs, puts a release candidate below its final version.
- `radamanto runs <project>` lists a run folder with a label after the time, such as `2026-12-27-0118-v2`. It used to leave it out without a word, so an older run appeared as the newest.

## [0.2.0] - 2026-12-27

An audit of a large Rust project was interrupted and had to be resumed by hand. This version makes that easier. At that size, a fix has been tried only in part, and attacking again is still untested.

### Added

- `radamanto runs [project]` lists past run folders, newest first, so an interrupted audit is easy to resume: with no argument it lists the projects under the state directory, with a project it lists that project's run folders by date. It reads only the state directory, not the index or the network.

### Changed

- **If you already installed it:** nothing you run changes; `runs` is new and the other commands are unchanged.

## [0.1.0] - 2026-12-24

The first tagged release. "Changed" and "Fixed" are for those who already used the skill from `main`.

### Added

- The security cycle in eight phases: recon, hunt, review, exploit, fix, attack again, new gaps and report.
- An index of 16 third-party skills, pinned by commit, and `scripts/radamanto` to download them and compare them with upstream.
- A map of stacks to tools, and a method for a stack outside the map. Agent runtimes use the signed advisory feed of ClawSec.
- Brazilian Portuguese: README, report template, banner, command arguments and script messages.
- `references/large-repos.md`: how to slice a large repository, what to read first, how to record coverage and when to stop, with or without subagents.
- An example of a proof written as a package outside the target's workspace.
- The ram icon, the banners and the social preview.
- `skills.json` records the git tree hash of each skill's folder, and `fetch` checks it against the files on disk. `radamanto tree <id>` prints it.
- `radamanto advisories <runtime | id>` reads the ClawSec feed after verifying its signature, and prints the date of the feed.
- Tests of the script, against a local upstream.
- CI: tests, consistency of the index, links and translations, and a download of every indexed skill.
- Link to the website in both READMEs.
- `radamanto --version`, and how to install a tag and move to another one in both READMEs.

### Changed

- **If you already installed it:** the script now needs Node 22.18 or newer, and no longer needs `bash` or `jq`. The command, the symbolic link and the downloaded skills stay as they are.
- The scripts are now TypeScript without dependencies, run from the source by Node. The repository has no shell scripts.
- `outdated` and `diff` no longer download to the cache, and `--help` exits with 0.
- The example of an outside proof in Cargo no longer needs a script.
- English is now the main language of the repository. `SKILL.md` and the references were in Portuguese.
- After two test runs, the instructions gained a rule of proportion for small repositories, the `awaiting decision` state, and argument injection as a bypass to try.
- The agent asks up to three questions before starting when the target, the permission to change code or the environment is unclear.
- After a run on a large project, the exploit phase ends only when every candidate has a proof, a dismissal, or a concrete obstacle with what was tried.
- A proof shows its control in the output and separates what ran from what was assumed about external systems.
- The report has fields for assumptions and for a recommended fix, and marks the severity of an unproven finding as estimated.
- The limits define what counts as installing a tool. A disposable service in the run folder does not.

### Fixed

- `fetch` run with `GIT_DIR` set, as inside a git hook, no longer adds a remote to that repository or moves its HEAD.
- A cached skill with a new file, or with a change hidden from git, is refused.
- Git configuration of the user, of the cache or of upstream can no longer run a command. The user's proxy and certificate file still apply, including those set for one address, and there is a warning if they cannot be read.
- An invalid `skills.json` is an error in `fetch --all` and `outdated`, which used to exit with 0, and an invalid field is named.
- Runs at the same time no longer fail on a git lock.
- A link that leaves the skill's folder is refused.
- `diff` shows control and invisible characters, and changes that upstream attributes would hide.
- Output that cannot be written, as on a full disk, is an error.
- The network has a time limit (`RADAMANTO_TIMEOUT`, 120 seconds) and git never asks for a credential. Ending the script ends its downloads.
