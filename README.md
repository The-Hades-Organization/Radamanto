<p align="center">
  <img src="assets/banner.svg" alt="Rhadamanthys: find it, prove it, fix it, attack again. Security skill for coding agents, on any stack." width="100%">
</p>

# Rhadamanthys

[![CI](https://github.com/The-Hades-Organization/Rhadamanthys/actions/workflows/ci.yml/badge.svg)](https://github.com/The-Hades-Organization/Rhadamanthys/actions/workflows/ci.yml)
[![License: MIT](https://img.shields.io/badge/license-MIT-blue.svg)](LICENSE)

**English** · [Português (Brasil)](README.pt-BR.md)

Rhadamanthys is a security skill for coding agents. It takes a repository, on any stack, through a full cycle: find vulnerabilities, prove them by exploiting them locally, fix them, attack again, look for new gaps, and write a report that explains the cause and the fix.

Two rules hold it together. A finding counts only with proof, and a fix counts only when the same attack, repeated, fails.

[Website](https://rhadamanthys-hades.vercel.app) · [The skill](SKILL.md) · [Stacks](references/stacks.md) · [Exploitation](references/exploitation.md) · [Report template](references/report.md) · [Compatibility](COMPATIBILITY.md) · [Changelog](CHANGELOG.md) · [Contributing](CONTRIBUTING.md)

> [!NOTE]
> The commands, formats and states in [COMPATIBILITY.md](COMPATIBILITY.md) stay compatible until the next major version. What Rhadamanthys has been used on:
>
> - **Rust projects of this organization**, in audits of what is new and most exposed in a version, not of every line. Flaws they confirmed are in the release notes of the versions that fix them: Zotz [0.5.2](https://github.com/The-Hades-Organization/Zotz/releases/tag/v0.5.2) and [0.6.2](https://github.com/The-Hades-Organization/Zotz/releases/tag/v0.6.2), Itzamna [0.2.1](https://github.com/The-Hades-Organization/Itzamna/releases/tag/v0.2.1) and [0.2.2](https://github.com/The-Hades-Organization/Itzamna/releases/tag/v0.2.2), Argos [0.3.1](https://github.com/The-Hades-Organization/Argos/releases/tag/v0.3.1) and Hephaestus [0.3.1](https://github.com/The-Hades-Organization/Hephaestus/releases/tag/v0.3.1). The fixes were written outside the audits, so Rhadamanthys has not written one at that size. For Zotz 0.5.2, Itzamna 0.2.1 and Argos 0.3.1, the original attacks were repeated against a fixed version, and failed. In Zotz, the code it generates was read and not run, because the project could not be built there.
> - **Small test projects**, in Rust, Perl and JavaScript: the full cycle, fixes included.
> - **CodeQL:** one run of its skill on a small planted project, where it reported one of four data-flow flaws.
>
> Not tested: Strix, agents of vendors other than Anthropic, the scripts on macOS, and the recipe for a virtual machine.
>
> Measured: in 24 runs on three small projects with planted flaws, 1.2.0 lost nothing that 1.0.0 found reliably, and found more in two of them. Those two are the projects that inspired its text; in the new one both found everything. It was one model, and only finding was measured, not proving. [The numbers and their limits](evals/README.md#results).

## Install

```sh
git clone --branch v1.2.0 https://github.com/The-Hades-Organization/Rhadamanthys.git
mkdir -p ~/.claude/skills
ln -sn "$PWD/Rhadamanthys" ~/.claude/skills/rhadamanthys
```

The path above is for Claude Code. For another agent, link the folder where it looks for skills, or tell it to read `SKILL.md`.

You need Linux with [Node](https://nodejs.org) 22.18 or newer and `git` 2.35 or newer. There is nothing to build or install with npm: Node runs the source you cloned.

Bun also works, as `bun --config=/dev/null --no-env-file scripts/rhadamanthys <command>`. Keep both options: without them, Bun runs code that a `bunfig.toml` in the repository under analysis points to.

The analysis tools depend on the stack and are optional: without them, the agent reads the code by hand and records the gap in the report.

### Update

In the folder you cloned, get the tags, list them, read in the changelog of the one you want what to do when you move to it, and check it out:

```sh
git fetch --tags
git -c versionsort.suffix=- tag --sort=-v:refname
git show <tag>:CHANGELOG.md
git checkout <tag>
scripts/rhadamanthys --version
```

The symbolic link stays valid. To go back, check out the older tag. A copy that follows `main` moves to a tag with the same commands. Between releases, `--version` on `main` still prints the last one.

Skills already downloaded stay in `~/.cache/rhadamanthys`. When a version pins another commit, `fetch` downloads it to a new folder and does not touch the old one. Past run folders keep working: a version may add files and states to them, as [COMPATIBILITY.md](COMPATIBILITY.md) says.

### If you installed Radamanto

Radamanto is the former name, up to 1.0.0. `git fetch --tags` and `git checkout v1.2.0` are enough to update: the old command, variables, folders and `/radamanto` still work. To use the new name everywhere, run this in the folder that has your clone, in bash or fish 3 and newer. If your clone or your link has another name, change it in the commands:

```sh
cd Radamanto &&
git remote set-url origin https://github.com/The-Hades-Organization/Rhadamanthys.git &&
git fetch --tags &&
git checkout v1.2.0 &&
cd .. &&
mv Radamanto Rhadamanthys &&
rm ~/.claude/skills/radamanto &&
ln -sn "$PWD/Rhadamanthys" ~/.claude/skills/rhadamanthys
```

The `rm` removes only the link, and the command becomes `/rhadamanthys` in the next session. The downloaded skills and the past runs stay in the folders called `radamanto`, which are still used. To go back, run `git checkout v1.0.0` in the clone: it knows only the folders called `radamanto`, and its script is `scripts/radamanto`. The link stays as it is.

## Use

| Command | What it does |
|---|---|
| `/rhadamanthys audit` | The full cycle: finds, proves, fixes, attacks again and reports |
| `/rhadamanthys audit --analysis-only` | Finds and proves, without touching the code |
| `/rhadamanthys review <PR or diff>` | Reviews the security of one change |
| `/rhadamanthys confirm <finding>` | Tells whether a suspicion is real |
| `/rhadamanthys fix <finding>` | Fixes a known vulnerability and tests the fix |
| `/rhadamanthys deps`, `ci`, `threats` | Dependencies, CI workflows, or a threat model |
| `/rhadamanthys skill <path>` | Vets an agent skill before you install it |

You can also ask in your own words, in English or Portuguese. The report comes in the language you write in.

## The cycle

| Phase | What comes out of it |
|---|---|
| 1. Recon | Stacks, entry points, trust boundaries, and the test results before any change |
| 2. Hunt | Candidates from reading the code, static analysis, dependencies, secrets in the git history and, for parsers, fuzzing |
| 3. Review | False positives dismissed, each with its reason |
| 4. Exploit | A script that proves each finding against a local copy, and the attacks that join small flaws |
| 5. Fix | The root cause fixed, with a regression test that fails on the old code |
| 6. Attack again | The original attack repeated, and attempts to get around the fix |
| 7. New gaps | The same flaw searched for elsewhere, and the fix itself reviewed |
| 8. Report | Cause, exploitation, fix and new attack for each finding, plus what was not covered |

The report and the proofs go to `~/.local/state/rhadamanthys/`, outside the repository under analysis. To resume a run that was interrupted, ask the agent to continue it; `scripts/rhadamanthys runs <project>` shows the folders, newest first. `scripts/rhadamanthys compare <run> <run>` lists what changed between two of them, and `scripts/rhadamanthys sarif <run>` prints the open findings as SARIF.

The agent asks before attacking anything that is not a local copy, sending code off the machine, running something paid, or installing tools on the system. It commits only when you ask. Reports to maintainers, advisories and CVE requests come out as drafts, and you send them.

## Any stack

[references/stacks.md](references/stacks.md) maps common stacks to their audit, static analysis and fuzzing tools. For a stack outside the table, it gives a method that starts from the language's sensitive points. The Perl test project was one of those. The same page says which subjects to go deeper into, from what the project has: a language model, sessions, a mobile app, cloud configuration.

## Indexed skills

The depth of each phase comes from 16 third-party skills, by Cloudflare, Trail of Bits, Sentry, OpenAI, Strix, Superagent and Addy Osmani. Rhadamanthys does not copy them: [`skills.json`](skills.json) records the source, the commit and the hash of the folder, and the script downloads each one when a phase needs it.

```sh
scripts/rhadamanthys list          # source, commit and license
scripts/rhadamanthys fetch <id>    # download at the pinned commit
scripts/rhadamanthys outdated      # what changed upstream
scripts/rhadamanthys diff <id>     # the change since the pinned commit
```

`fetch` recalculates the hash from the files on disk each time, and refuses a download or a cached copy that does not match.

The agent follows the text of those skills, so the pinned commit keeps an upstream change from coming in unreviewed. The current versions were consulted to build the index, not read in full or audited. To update one, see [CONTRIBUTING.md](CONTRIBUTING.md#updating-an-indexed-skill).

## The name

Rhadamanthys was a lawgiver of Crete and became one of the three judges of the Greek underworld, with Minos and Aeacus. In the *Aeneid*, he makes the dead confess what they hid in life.

The ram comes from his oath. According to the [Suda](https://www.cs.uky.edu/~raphael/sol/sol-entries/lambda/93), a Byzantine lexicon, he was the first to forbid swearing by the gods, and had people swear by the goose, the dog and the ram instead. In Greek, *krios* is both the ram and the battering ram. Rhadamanthys takes nothing on faith, and strikes the same wall again.

## License

[MIT](LICENSE). Each indexed skill keeps the license of its source, including the CC-BY-SA-4.0 of the Trail of Bits skills.
