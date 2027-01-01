<p align="center">
  <img src="assets/banner.svg" alt="Rhadamanthys: find it, prove it, fix it, attack again. Security skill for coding agents, on any stack." width="100%">
</p>

# Rhadamanthys

[![CI](https://github.com/The-Hades-Organization/Rhadamanthys/actions/workflows/ci.yml/badge.svg)](https://github.com/The-Hades-Organization/Rhadamanthys/actions/workflows/ci.yml)
[![License: MIT](https://img.shields.io/badge/license-MIT-blue.svg)](LICENSE)

**English** · [Português (Brasil)](README.pt-BR.md)

Rhadamanthys is a security skill for coding agents. It takes a repository, on any stack, through a full cycle: find vulnerabilities, prove them by exploiting them locally, fix them, attack again, look for new gaps, and write a report that explains the cause and the fix. It is for people who already work with an agent such as Claude Code and want it to examine a project they own or are allowed to test.

Two rules hold it together. A finding counts only with proof, and a fix counts only when the same attack, repeated, fails.

[Website](https://rhadamanthys-hades.vercel.app) · [The skill](SKILL.md) · [Stacks](references/stacks.md) · [Exploitation](references/exploitation.md) · [Report template](references/report.md) · [Compatibility](COMPATIBILITY.md) · [Changelog](CHANGELOG.md) · [Security](SECURITY.md) · [Contributing](CONTRIBUTING.md)

> [!NOTE]
> The full cycle, fixes included, has run only on small test projects. On larger ones, Rhadamanthys found and proved flaws, and the fixes were written outside its audits. See [what was tested and measured](#what-was-tested-and-measured), and what was not.

If this tool is useful to you, consider leaving a ⭐: it helps other people find it.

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

### First run

Open your project in a new session of the agent, and start with the run that leaves the code as it is:

```
/rhadamanthys audit --analysis-only
```

The agent may ask up to three questions about the scope. Then it runs the project's build and tests, looks for flaws, and attacks a copy of the project on your machine to prove them. At the end, the chat shows the summary and the path of `report.md`. To have the flaws fixed, ask for `/rhadamanthys fix <finding>`, or for the full cycle with `/rhadamanthys audit`.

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

Radamanto is the former name, up to 1.0.0. `git fetch --tags` and `git checkout v1.2.0` are enough to update: the old command, variables, folders and `/radamanto` work through the whole 1.x line. To use the new name everywhere, run this in the folder that has your clone, in bash or fish 3 and newer. If your clone or your link has another name, change it in the commands:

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

For a new version of a project it audited before, ask for that: it repeats the old proofs against the new version and starts the reading with what the last run left out. You can also ask in your own words, in English or Portuguese. The report comes in the language you write in.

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

The report and the proofs go to `~/.local/state/rhadamanthys/`, outside the repository under analysis. To resume a run that was interrupted, ask the agent to continue it. The commands below run in the folder you cloned: `scripts/rhadamanthys runs <project>` shows the run folders, newest first. `scripts/rhadamanthys compare <run> <run>` lists what changed between two of them, and `scripts/rhadamanthys sarif <run>` prints the open findings as SARIF.

Each finding ends in one of these states:

| State | Meaning |
|---|---|
| `confirmed` | A proof passed |
| `fixed` | The fix is in place, and the same proof now fails |
| `awaiting decision` | Confirmed, and the fix depends on you |
| `accepted` | Confirmed, and you decided to leave it as it is. The next audit does not ask again, unless something about it changed |
| `latent` | The weakness is in the code, and no path for an attacker was found |
| `unverified` | Could not be decided, with what stood in the way |
| `dismissed` | Not a flaw, protected by something else, or merged into another finding |

## Limits and permissions

The agent asks before attacking anything that is not a local copy, sending code off the machine, running something paid, or installing tools on the system. It commits, pushes and opens issues or pull requests only when you ask. Reports to maintainers, advisories and CVE requests come out as drafts, and you send them.

Without asking, it can look up the public packages of the project by name and version, and download tools into the run folder. The report records both. If there are private packages, it asks first. A secret it finds appears there only as its location and first 4 characters, and is not tested on the real service.

These rules are instructions that the agent follows, and nothing in Rhadamanthys enforces them: keep the permission prompts of your agent on. The build and the tests of someone else's repository are code that may be hostile. The skill has the agent run them in a container with no network, or warn you first when there is none.

In a large repository, a full audit can use dozens of agents and take hours. The agent shows the plan and its cost, and waits for your answer.

An audit that finds nothing does not show that the project is safe. The report lists what was not covered.

## Any stack

[references/stacks.md](references/stacks.md) maps common stacks to their audit, static analysis and fuzzing tools. For a stack outside the table, it gives a method that starts from the language's sensitive points. The Perl test project was one of those. The same page says which subjects to go deeper into, from what the project has: a language model, sessions, a mobile app, cloud configuration.

## Indexed skills

The depth of each phase comes from 16 third-party skills, by Cloudflare, Trail of Bits, Sentry, OpenAI, Strix, Superagent and Addy Osmani. Rhadamanthys does not copy them: [`skills.json`](skills.json) records the source, the commit and the hash of the folder, and the script downloads each one when a phase needs it. In the folder you cloned:

```sh
scripts/rhadamanthys list          # source, commit and license
scripts/rhadamanthys fetch <id>    # download at the pinned commit
scripts/rhadamanthys outdated      # what changed upstream
scripts/rhadamanthys diff <id>     # the change since the pinned commit
scripts/rhadamanthys --help        # every command
```

`fetch` recalculates the hash from the files on disk each time, and refuses a download or a cached copy that does not match.

The agent follows the text of those skills, so the pinned commit keeps an upstream change from coming in unreviewed. The current versions were consulted to build the index, not read in full or audited. To update one, see [CONTRIBUTING.md](CONTRIBUTING.md#updating-an-indexed-skill).

## What was tested and measured

- **Rust projects of this organization**, in audits of what is new and most exposed in a version, not of every line. Flaws they confirmed are in the release notes of the versions that fix them: Zotz [0.5.2](https://github.com/The-Hades-Organization/Zotz/releases/tag/v0.5.2) and [0.6.2](https://github.com/The-Hades-Organization/Zotz/releases/tag/v0.6.2), Itzamna [0.2.1](https://github.com/The-Hades-Organization/Itzamna/releases/tag/v0.2.1) and [0.2.2](https://github.com/The-Hades-Organization/Itzamna/releases/tag/v0.2.2), Argos [0.3.1](https://github.com/The-Hades-Organization/Argos/releases/tag/v0.3.1) and Hephaestus [0.3.1](https://github.com/The-Hades-Organization/Hephaestus/releases/tag/v0.3.1). The fixes were written outside the audits, so Rhadamanthys has not written one at that size. For Zotz 0.5.2, Itzamna 0.2.1 and Argos 0.3.1, the original attacks were repeated against a fixed version, and failed. In Zotz, the code it generates was read and not run, because the project could not be built there.
- **Small test projects**, in Rust, Perl and JavaScript: the full cycle, fixes included.
- **CodeQL:** one run of its skill on a small planted project, where it reported one of four data-flow flaws.

**Not tested:** Strix, agents of vendors other than Anthropic, the scripts on macOS, the recipe for a virtual machine, an Android emulator, and the upload of the SARIF to GitHub. The commands for `trufflehog` and for the fuzzers come from their documentation, and were not run.

**1.2.0 against 1.0.0:** we compared them in 24 runs, 12 of each, on three small projects with planted flaws, and saw no loss. That is as far as the numbers go:

| Project | Chances | Found by 1.0.0 | Found by 1.2.0 |
|---|---|---|---|
| `notes-api` | 44 | 32 | 37 |
| `docs-tools` | 28 | 14 | 21 |
| `plotterd`, new to both | 24 | 24 | 24 |
| All | 96 | 70 | 82 |

- A chance is one flaw in one run. Both versions found every planted flaw, and the difference is in flaws nobody planted.
- The two projects with a difference are the ones that inspired the text of 1.2.0. In the new one, both found everything, so it cannot show a difference.
- With the answer key as it was before the runs, the difference is 7 and not 12.
- It was one model, and only finding was measured, not proving.
- A run of 1.2.0 costs more: 91 thousand tokens on average, against 69 thousand.

Neither version accused any of the decoys, the safe code that looks like a flaw. [The method, the numbers and their limits](evals/README.md#results).

## Compatibility

Through the whole 1.x line, the requests, commands, formats and states in [COMPATIBILITY.md](COMPATIBILITY.md) only gain additions. A change that would break one keeps the old form working, or waits for 2.0. The wording of the messages, the sections of the report and the indexed skills may change in any version.

## Security

Rhadamanthys tells an agent to run attacks, so a flaw in it can do harm on your machine. Report one in private, as [SECURITY.md](SECURITY.md) explains. A missed flaw or a false positive goes in an ordinary [issue](https://github.com/The-Hades-Organization/Rhadamanthys/issues).

## The name

Rhadamanthys was a lawgiver of Crete and became one of the three judges of the Greek underworld, with Minos and Aeacus. In the *Aeneid*, he makes the dead confess what they hid in life.

The ram comes from his oath. According to the [Suda](https://www.cs.uky.edu/~raphael/sol/sol-entries/lambda/93), a Byzantine lexicon, he was the first to forbid swearing by the gods, and had people swear by the goose, the dog and the ram instead. In Greek, *krios* is both the ram and the battering ram. Rhadamanthys takes nothing on faith, and strikes the same wall again.

## License

[MIT](LICENSE). Each indexed skill keeps the license of its source, including the CC-BY-SA-4.0 of the Trail of Bits skills.
