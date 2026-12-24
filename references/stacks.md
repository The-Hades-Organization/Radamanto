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
| `SKILL.md`, `AGENTS.md`, an MCP server | by language | the `skill-security` skill | none | prompt injection, tools with too much power |

`security-audit` also reads lockfiles from several ecosystems (npm, Go, crates.io, PyPI, Maven, RubyGems, Packagist) and queries OSV. Use it when the ecosystem's own tool is missing.

## A stack outside the table

1. Find out from the manifest or the CI how the project builds, tests and resolves dependencies.
2. Look for the ecosystem's official auditor. Without one, try `osv-scanner` or query OSV by package and version.
3. Check whether `semgrep` or `codeql` supports the language. If not, use `grep` for its dangerous functions.
4. List the language's **sensitive points** and read backwards from them to the input: command execution, an argument passed on to another program, database query, file and path, outgoing request, deserialization, code evaluation, template, cryptography, memory, authorization.
5. Without a manifest, the dependencies are the interpreter and the programs the code calls (`git`, `ffmpeg`, `convert`). Record the version of each.
6. Without a test framework, write the regression test as a script and say in the report how to run it.

## Missing tool

Try in this order: the one the project already ships; running without installing on the system (`uvx`, `npx`, a container), which downloads packages to a cache; asking the user to install it; reading by hand. The last option goes into the report as a gap.

The `semgrep` skill's script looks for the command on the PATH. With `uv`, run it as `uvx --from semgrep bash <baseDir>/scripts/run-scans.sh …`.
