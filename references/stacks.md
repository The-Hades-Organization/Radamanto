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
feed=https://clawsec.prompt.security/advisories
key=https://raw.githubusercontent.com/prompt-security/clawsec/8f2c44cf7cb172172144e9bea25f226d5c492f78/advisories/feed-signing-public.pem
curl -fsS "$feed/feed.json" -o feed.json && curl -fsS "$feed/feed.json.sig" | openssl base64 -d -A > feed.sig && curl -fsS "$key" -o feed.pem
openssl pkeyutl -verify -pubin -inkey feed.pem -sigfile feed.sig -rawin -in feed.json &&
  jq -r --arg p hermes '.advisories[] | select(.platforms // [] | index($p)) | [.id, .severity, .title] | @tsv' feed.json
```

Use the feed only if the signature verifies. An entry that names the runtime is a candidate, not a finding: `affected` is often `*`, so compare the version in the project with the text of the advisory.

## A stack outside the table

1. Find out from the manifest or the CI how the project builds, tests and resolves dependencies.
2. Look for the ecosystem's official auditor. Without one, try `osv-scanner` or query OSV by package and version.
3. Check whether `semgrep` or `codeql` supports the language. If not, use `grep` for its dangerous functions.
4. List the language's **sensitive points** and read backwards from them to the input: command execution, an argument passed on to another program, database query, file and path, outgoing request, deserialization, code evaluation, template, cryptography, memory, authorization.
5. Without a manifest, the dependencies are the interpreter and the programs the code calls (`git`, `ffmpeg`, `convert`). Record the version of each.
6. Without a test framework, write the regression test as a script and say in the report how to run it.

## Proof as an outside package

A model to adapt, in Cargo. `run.sh` takes the target's path, so the same proof runs on the old code and on the fixed one:

```sh
#!/usr/bin/env bash
set -euo pipefail
target=$(realpath "$1"); cd "$(dirname "$0")"
cat > Cargo.toml <<EOF
[package]
name = "proof"
version = "0.0.0"
edition = "2021"
[workspace]
[dependencies]
some-crate = { path = "$target/crates/some-crate" }
EOF
cp "$target/Cargo.lock" .   # same dependency versions as the target
CARGO_TARGET_DIR="$PWD/target" cargo run --quiet   # the attack and the control are in src/main.rs
```

The empty `[workspace]` keeps Cargo from attaching the proof to a workspace above it. Cargo ignores the target's `[patch]` and `[profile]` here: copy them if the target has them. A build error exits with 101, which is neither result of the proof.

The same idea elsewhere: `replace` in `go.mod`, a `file:` dependency in `package.json`, an editable install in a virtual environment.

## Missing tool

Try in this order: the one the project already ships; running without installing on the system (`uvx`, `npx`, a container), which downloads packages to a cache; the official binary in the run folder; asking the user to install it; reading by hand. The last option goes into the report as a gap.

The `semgrep` skill's script looks for the command on the PATH. With `uv`, run it as `uvx --from semgrep bash <baseDir>/scripts/run-scans.sh …`.
