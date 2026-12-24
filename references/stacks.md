# Stacks

Use a tabela para escolher as ferramentas da fase 2 e o lugar dos testes. Prefira o que o projeto já usa. Um repo pode ter várias linhas.

| Sinal no repo | Dependências | Análise estática | Fuzzing | Atenção especial |
|---|---|---|---|---|
| `Cargo.toml` | `cargo audit` (exige `Cargo.lock`; sem ele, gere na cópia), `cargo deny` | `cargo clippy`, `semgrep`, `codeql` | `cargo fuzz` | `unsafe`, FFI, `unwrap` em entrada externa, overflow em release, `Command` com shell |
| `package.json` | `npm audit`, `pnpm audit` ou `yarn npm audit`, conforme o lockfile | `semgrep`, `codeql` | `jazzer.js` | poluição de protótipo, XSS, SSRF, ReDoS, scripts de instalação |
| `pyproject.toml`, `requirements*.txt` | `pip-audit` | `bandit`, `semgrep`, `codeql` | `atheris` | `pickle`, `yaml.load`, `shell=True`, template com entrada do usuário |
| `go.mod` | `govulncheck` | `gosec`, `semgrep`, `codeql` | `go test -fuzz` | erro ignorado, corrida (`-race`), `text/template` em HTML |
| `pom.xml`, `build.gradle*` | OWASP Dependency-Check, `osv-scanner` | SpotBugs com FindSecBugs, `semgrep`, `codeql` | `jazzer` | desserialização, XXE, SpEL, JNDI |
| `*.csproj`, `*.sln` | `dotnet list package --vulnerable --include-transitive` | analisadores do .NET, `semgrep`, `codeql` | SharpFuzz | desserialização, SQL concatenado, antiforgery |
| `Gemfile` | `bundler-audit` | `brakeman`, `semgrep`, `codeql` | — | mass assignment, `send`, `Marshal.load`, `html_safe` |
| `composer.json` | `composer audit` | `psalm --taint-analysis`, `semgrep` | — | `unserialize`, `include` dinâmico, upload |
| `mix.exs` | `mix deps.audit` | `sobelow` | — | `binary_to_term`, átomos criados de entrada externa |
| `Package.swift`, `Podfile`, `pubspec.yaml` | `osv-scanner` | `semgrep`; `codeql` para Swift | — | armazenamento local, deep links, TLS |
| `CMakeLists.txt`, `Makefile`, `*.c`, `*.cpp` | `osv-scanner`, versões vendorizadas à mão | `clang-tidy`, `cppcheck`, `semgrep`, `codeql` | libFuzzer, AFL++ | memória: compile a prova com ASan e UBSan |
| `*.sh` | — | `shellcheck` | — | variável sem aspas, `eval`, arquivo temporário previsível |
| `Dockerfile`, `*.tf`, manifestos k8s | `trivy` | `trivy config`, `checkov`, `hadolint` | — | execução como root, segredo na imagem, permissão ampla |
| `.github/workflows/` | actions fixadas por SHA | `zizmor`, skill `ci-cd-security` | — | `pull_request_target`, expressão com entrada externa em `run:` |
| `SKILL.md`, `AGENTS.md`, servidor MCP | conforme a linguagem | skill `skill-security` | — | injeção de prompt, ferramenta com poder demais |

A `security-audit` também lê lockfiles de vários ecossistemas (npm, Go, crates.io, PyPI, Maven, RubyGems, Packagist) e consulta a OSV. Serve quando falta a ferramenta própria.

## Stack fora da tabela

1. Descubra pelo manifesto ou pelo CI como o projeto compila, testa e resolve dependências.
2. Procure o auditor oficial do ecossistema. Sem ele, tente `osv-scanner` ou consulte a OSV por pacote e versão.
3. Confira se `semgrep` ou `codeql` suportam a linguagem. Sem suporte, busque com `grep` as funções perigosas dela.
4. Liste os **pontos sensíveis** da linguagem e leia de trás para frente até a entrada: execução de comando, argumento repassado a outro programa, consulta a banco, arquivo e caminho, requisição de saída, desserialização, avaliação de código, template, criptografia, memória, autorização.
5. Sem manifesto, as dependências são o interpretador e os programas que o código chama (`git`, `ffmpeg`, `convert`). Registre a versão de cada um.
6. Sem framework de teste, escreva o teste de regressão como script e diga no relatório como rodá-lo.

## Ferramenta ausente

Tente nesta ordem: a que o projeto já traz; execução sem instalar no sistema (`uvx`, `npx`, contêiner), que baixa pacotes para um cache; pedir ao usuário para instalar; leitura manual. A última opção entra no relatório como lacuna.

O script da skill `semgrep` procura o comando no PATH. Com `uv`, rode-o assim: `uvx --from semgrep bash <baseDir>/scripts/run-scans.sh …`.
