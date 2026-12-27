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
| `AndroidManifest.xml`, or `com.android.application` in Gradle | `osv-scanner` (needs `gradle.lockfile` or `gradle/verification-metadata.xml`) | the project's own `lint` task, `mobsfscan`, `semgrep`, `codeql` (builds the app) | `jazzer`, for a parser that runs on the JVM | see "Mobile apps" below |
| `Package.swift`, `Podfile`, `*.xcodeproj` | `trivy fs` (needs `Package.resolved` or `Podfile.lock`) | `mobsfscan`, `semgrep`, `codeql` (needs macOS) | libFuzzer | see "Mobile apps" below |
| `pubspec.yaml` | `osv-scanner` (`pubspec.lock`) | `dart analyze`, and the rows of the `android/` and `ios/` folders | none | platform channels, and "Mobile apps" below |
| `CMakeLists.txt`, `Makefile`, `*.c`, `*.cpp` | `osv-scanner`, vendored versions by hand | `clang-tidy`, `cppcheck`, `semgrep`, `codeql` | libFuzzer, AFL++ | memory: build the proof with ASan and UBSan |
| `*.sh` | none | `shellcheck` | none | unquoted variables, `eval`, predictable temporary files |
| `Dockerfile`, `*.tf`, k8s manifests | `trivy` | `trivy config`, `checkov`, `hadolint` | none | running as root, secrets in the image, broad permissions |
| `.github/workflows/` | actions pinned by SHA | `zizmor`, the `ci-cd-security` skill | none | `pull_request_target`, expressions with external input in `run:` |
| An agent runtime or a plugin for one (OpenClaw, Hermes, NanoClaw, PicoClaw, NemoClaw, OpenShell) | by language, plus the ClawSec feed (below) | by language | none | hooks that run on their own, broad file and network access, versions with published flaws |
| `SKILL.md`, `AGENTS.md`, an MCP server | by language | the `skill-security` skill | none | prompt injection, tools with too much power |

## The guides of `security-audit`

`fetch security-audit` brings a set of guides, each a list of attack classes for one subject. Using them is its "guidance mode": it starts no agent and writes nothing. Look for each sign in the repository, and in phase 2, after your own list is saved, open the guides that match, usually two to four. Read the classes that fit. Skip the rest: its instructions about agents, ledgers and reports, and its rules about what counts as a finding, because `SKILL.md` decides that here.

| Sign in the project | Guide |
|---|---|
| calls to a language model, prompts, embeddings, tools a model calls, an MCP server or client | `AI-AND-LLM.md` |
| sessions, cookies, passwords, JWT, OAuth, OIDC, SAML, passkeys, password reset; a proxy, a cache or an HTTP parser of its own | `WEB-PROTOCOL-AND-AUTH.md` |
| pages with their own JavaScript, a browser extension, CORS, `postMessage`, WebSocket | `CLIENT-SIDE.md` |
| an app for Android, iOS or the desktop, deep links, a webview; a local daemon, a Unix socket, D-Bus, XPC, a privileged helper | `DESKTOP-MOBILE-AND-LOCAL-IPC.md` |
| Terraform, Kubernetes, IAM, serverless, buckets and signed URLs | `CLOUD-AND-DEPLOYMENT.md` |
| gRPC, GraphQL, Protobuf, queues, webhooks, a binary protocol of its own | `PROTOCOLS-RPC-AND-MESSAGING.md` |
| C, C++, `unsafe`, FFI, a decoder, a loader | `MEMORY-SAFETY-AND-BINARY.md` |
| more than one tenant, search, export, backup, restore, deletion or retention of data | `DATA-ISOLATION-AND-LIFECYCLE.md` |
| a server, or another process that goes on running for more than one request or person; work whose size a stranger chooses: upload, decompression, regular expressions, jobs, calls that cost money | `RESOURCE-EXHAUSTION-AND-AVAILABILITY.md` |
| installers, updates, plugins, releases, generated code | `SUPPLY-CHAIN-AND-RELEASE.md` |
| the configuration of a known framework or server | its section in `FRAMEWORK-DEFAULTS.md`, and no other |
| none of these | `ATTACK-CLASSES.md`, the classes that fit |

In a large repository, let its adviser count and choose. It reads the code, runs none of it, and uses no network:

```sh
node <baseDir>/advise.cjs --repo <repository>
```

It stops with exit code 11 when the repository has symbolic links: show them to the user, and repeat with the option they choose. The first lines are the signs it found. The rest is the plan of the full audit with its cost, which needs the user's yes.

`security-audit` also reads lockfiles from several ecosystems (npm, Go, crates.io, PyPI, Maven, RubyGems, Packagist) and queries OSV. Use it when the ecosystem's own tool is missing.

## Agent runtimes: the ClawSec feed

[ClawSec](https://github.com/prompt-security/clawsec), by Prompt Security, publishes a signed feed of advisories about agent runtimes. It includes GitHub advisories without a CVE and records that OSV may not have. The query downloads the whole feed and sends nothing about the project.

```sh
<this skill's folder>/scripts/rhadamanthys advisories hermes            # id, severity and title of each advisory for the runtime
<this skill's folder>/scripts/rhadamanthys advisories CVE-2026-156522   # the whole advisory
```

The command prints an advisory only if the feed's signature verifies. The date of the feed goes to stderr; if it is old, say so in the report. If nothing else comes out, there is no advisory for that name; the feed writes names in lowercase. If it fails, record the gap. An entry that names the runtime is a candidate, not a finding: `affected` is often `*`, so compare the version in the project with the text of the advisory.

## Mobile apps

The attacker is another app on the phone, a link, a page in a webview, the network, or someone with the phone in hand. The server the app talks to is another target.

**Android.** Start at the merged `AndroidManifest.xml`: each `exported="true"` component, and each one with an `<intent-filter>`, is an entry point.

- An exported activity, service, receiver or provider without a `permission` of level `signature`, or that trusts the extras it gets.
- A provider that opens files: `Uri.lastPathSegment` and `getPathSegments()` come decoded, so `..%2F` leaves the folder. Compare the canonical path. In a `FileProvider`, a `<root-path>` or `path="."` gives away too much.
- A deep link or an extra that reaches `WebView.loadUrl`: the check must compare scheme and host after parsing, since `startsWith("https://site.com")` accepts `https://site.com.evil.com`. With `addJavascriptInterface`, every page that loads there gets the bridge, frames included.
- A mutable `PendingIntent`, an implicit intent that carries data, an intent received and passed on to `startActivity`.
- Tokens on external storage, in logs or in a backup (`allowBackup`, `dataExtractionRules`). In the app's private folder, a token is not a finding by itself.
- A `TrustManager` or `HostnameVerifier` that accepts anything, `onReceivedSslError` that goes on, cleartext traffic allowed outside debug.

**iOS.** Start at `Info.plist` and the entitlements: URL schemes, universal links, app groups, and exceptions to App Transport Security. Look for tokens in `UserDefaults`, a keychain item with an accessibility of `Always`, a URL handler that acts without asking, and a `WKScriptMessageHandler` that does not check the frame's origin.

**Proving it.** In order: a test on the JVM, where Robolectric runs the app's own classes on the code of the Android framework with no device (its webview is a double that records the address and does not run the page, so say what that leaves assumed); an emulator the user already has, with a small app that asks for no permission as the attacker; a build and the exact steps, for the owner to run. `adb shell am start -a android.intent.action.VIEW -d '<link>'` is a good test for a link. `adb shell` itself can do more than an ordinary app, so for a component without protection it does not replace the attacking app. A device in use belongs to the user: ask first. Without any of these, the finding is `unverified`, with the emulator as the obstacle, and still goes in the report with its path.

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
