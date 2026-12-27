# Stacks

Use the table to choose the phase 2 tools. Prefer what the project already uses. One repository can match several rows.

| Sign in the repository | Dependencies | Static analysis | Fuzzing | Watch for |
|---|---|---|---|---|
| `Cargo.toml` | `cargo audit` (needs `Cargo.lock`; if there is none, generate it in the copy), `cargo deny` | `cargo clippy`, `semgrep`, `codeql` | `cargo fuzz` | `unsafe`, FFI, `unwrap` on external input, overflow in release, `Command` with a shell |
| `package.json` | `npm audit`, `pnpm audit` or `yarn npm audit`, by lockfile | `semgrep`, `codeql` | `jazzer.js` | prototype pollution, XSS, SSRF, ReDoS, install scripts |
| `pyproject.toml`, `requirements*.txt` | `pip-audit` | `bandit`, `semgrep`, `codeql` | `atheris` | `pickle`, `yaml.load`, `shell=True`, templates built from user input |
| `go.mod` | `govulncheck` | `gosec`, `semgrep`, `codeql` | `go test -fuzz` | ignored errors, races (`-race`), `text/template` in HTML |
| `pom.xml`, `build.gradle*` | OWASP Dependency-Check, `osv-scanner` | SpotBugs with FindSecBugs, `semgrep`, `codeql` | `jazzer` | deserialization, XXE, SpEL, JNDI |
| `*.csproj`, `*.sln` | `dotnet list package --vulnerable --include-transitive` | .NET analyzers, `semgrep`, `codeql` | SharpFuzz | deserialization, concatenated SQL, antiforgery |
| `Gemfile` | `bundler-audit` | `brakeman`, `semgrep`, `codeql` | none | mass assignment, `send`, `Marshal.load`, `html_safe` |
| `composer.json` | `composer audit` | `psalm --taint-analysis`, `semgrep` | none | `unserialize`, dynamic `include`, uploads |
| `mix.exs` | `mix deps.audit` | `sobelow` | none | `binary_to_term`, atoms created from external input |
| `Package.swift`, `Podfile`, `pubspec.yaml` | `osv-scanner` | `semgrep`; `codeql` for Swift | none | local storage, deep links, TLS |
| `CMakeLists.txt`, `Makefile`, `*.c`, `*.cpp` | `osv-scanner`, vendored versions by hand | `clang-tidy`, `cppcheck`, `semgrep`, `codeql` | libFuzzer, AFL++ | memory: build the proof with ASan and UBSan |
| `*.sh` | none | `shellcheck` | none | unquoted variables, `eval`, predictable temporary files |
| `Dockerfile`, `*.tf`, k8s manifests | `trivy` | `trivy config`, `checkov`, `hadolint` | none | running as root, secrets in the image, broad permissions |
| `.github/workflows/` | actions pinned by SHA | `zizmor`, the `ci-cd-security` skill | none | `pull_request_target`, expressions with external input in `run:` |
| An agent runtime or a plugin for one (OpenClaw, Hermes, NanoClaw, PicoClaw, NemoClaw, OpenShell) | by language, plus the ClawSec feed (below) | by language | none | hooks that run on their own, broad file and network access, versions with published flaws |
| `SKILL.md`, `AGENTS.md`, an MCP server | by language | the `skill-security` skill | none | prompt injection, tools with too much power |

`security-audit` also reads lockfiles from several ecosystems (npm, Go, crates.io, PyPI, Maven, RubyGems, Packagist) and queries OSV. Use it when the ecosystem's own tool is missing.

## Agent runtimes: the ClawSec feed

[ClawSec](https://github.com/prompt-security/clawsec), by Prompt Security, publishes a signed feed of advisories about agent runtimes. It includes GitHub advisories without a CVE and records that OSV may not have. The query downloads the whole feed and sends nothing about the project.

```sh
<this skill's folder>/scripts/rhadamanthys advisories hermes            # id, severity and title of each advisory for the runtime
<this skill's folder>/scripts/rhadamanthys advisories CVE-2026-156522   # the whole advisory
```

The command prints an advisory only if the feed's signature verifies. The date of the feed goes to stderr; if it is old, say so in the report. If nothing else comes out, there is no advisory for that name; the feed writes names in lowercase. If it fails, record the gap. An entry that names the runtime is a candidate, not a finding: `affected` is often `*`, so compare the version in the project with the text of the advisory.

## A stack outside the table

1. Find out from the manifest or the CI how the project builds, tests and resolves dependencies.
2. Look for the ecosystem's official auditor. Without one, try `osv-scanner` or query OSV by package and version.
3. Check whether `semgrep` or `codeql` supports the language. If not, use `grep` for its dangerous functions.
4. List the language's **sensitive points** and read backwards from them to the input: command execution, an argument passed on to another program, database query, file and path, outgoing request, deserialization, code evaluation, template, cryptography, memory, authorization.
5. Without a manifest, the dependencies are the interpreter and the programs the code calls (`git`, `ffmpeg`, `convert`). Record the version of each.
6. Without a test framework, write the regression test as a script and say in the report how to run it.

## Proof as an outside package

A model to adapt, in Cargo. The attack and the control are in `src/main.rs`, and this is the `Cargo.toml`:

```toml
[package]
name = "proof"
version = "0.0.0"
edition = "2021"
[workspace]
[dependencies]
some-crate = { path = "<target>/crates/some-crate" }
```

`<target>` is an absolute path, and appears only on that line: to attack the fixed code, change it and leave the rest of the proof as it was. Copy the target's lockfile before each run, to get the same dependency versions:

```sh
cp <target>/Cargo.lock . && cargo run --quiet
```

The empty `[workspace]` keeps Cargo from attaching the proof to a workspace above it. Cargo ignores the target's `[patch]` and `[profile]` here: copy them if the target has them. A build error exits with 101, which is neither result of the proof.

The same idea elsewhere: `replace` in `go.mod`, a `file:` dependency in `package.json`, an editable install in a virtual environment.

## Missing tool

First check if another program on the machine does the same job. Then try in this order: the one the project already ships; running without installing on the system (`uvx`, `npx`, a container), which downloads packages to a cache; the official binary in the run folder; asking the user to install it; reading by hand. The last option goes into the report as a gap.

Running the tool in the project's CI is a push, so it needs the user's request. In a public repository the log and the artifacts are public too: do not run it there on code that may have an unpublished flaw.

The `semgrep` skill's script looks for the command on the PATH. With `uv`, run it as `uvx --from semgrep bash <baseDir>/scripts/run-scans.sh …`.
