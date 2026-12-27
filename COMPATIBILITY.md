# Compatibility

**English** · [Português (Brasil)](#compatibilidade)

What you can build on. Within a major version, the names and formats below only gain additions: a change that would break them keeps the old form working, or waits for the next major version. They are the same since 0.3.0. The [changelog](CHANGELOG.md) says what to do in each case.

## Requests to the agent

| Request | In Portuguese |
|---|---|
| `audit`, with or without `--analysis-only` | `auditar`, `--so-analise` |
| `review <PR or diff>` | `revisar` |
| `confirm <finding>` | `confirmar` |
| `fix <finding>` | `corrigir` |
| `deps`, `ci`, `threats` | `deps`, `ci`, `ameacas` |
| `skill <path>` | `skill` |

## The command

| Command | Standard output |
|---|---|
| `scripts/radamanto list` | one skill per line: id, source, first 12 characters of the commit, license |
| `scripts/radamanto fetch <id>...` | for each skill, its id on one line, then `read:`, `baseDir:` and `plugin:`, each with an absolute path |
| `scripts/radamanto outdated` | one skill per line, with its state first: `up to date` or `outdated` (`em dia` or `desatualizada` in Portuguese). In a script, set `LC_ALL=C` |
| `scripts/radamanto diff <id>` | a git diff, or nothing |
| `scripts/radamanto tree <id>...` | one skill per line: hash, id |
| `scripts/radamanto advisories <runtime>` | one advisory per line, separated by tabs: id, severity, title |
| `scripts/radamanto advisories <id>` | the advisory, in JSON |
| `scripts/radamanto runs` | one project per line |
| `scripts/radamanto runs <project>` | one absolute path per line, newest run first; runs of the same minute are in the order of their names, reversed |
| `scripts/radamanto --version` | `radamanto <version>` |

`fetch` and `tree` take `--all` in place of the ids. They and `outdated` print the skills in no fixed order. Notes and errors go to standard error. The exit code is 0 on success, 1 on any error, including one skill among several, and 64 for an unknown command. A command ended by a signal exits with 128 plus its number.

| Variable | Use |
|---|---|
| `RADAMANTO_CACHE` | folder of the downloaded skills; the default is `radamanto` in `XDG_CACHE_HOME` or `~/.cache` |
| `RADAMANTO_TIMEOUT` | limit of each network operation, in whole seconds; the default is 120 |
| `XDG_STATE_HOME` | where the run folders are; the default is `~/.local/state` |
| `LC_ALL`, `LC_MESSAGES`, `LANG` | messages in Portuguese when the first one that is set starts with `pt` |

## The run folder

`<state>/radamanto/<project>/<YYYY-MM-DD-HHMM>/`, with an optional `-<label>` after the time.

| Path | What it holds |
|---|---|
| `findings.md` | each candidate, with id, state and evidence |
| `target.md` | how to prepare the target again |
| `coverage.md` | the slices of a large repository |
| `proofs/<id>/` | the proof, its command and its output |
| `report.md` | the report |

- **Id:** `R-` and a number with at least two digits. It does not change during a run.
- **State:** `candidate`, `confirmed`, `fixed`, `awaiting decision`, `latent`, `dismissed` or `unverified`. A note in parentheses may follow it, as in fixed (not attacked again).
- **Exit code of a proof:** 0 when the attack works, 1 when it is blocked, 2 when the control fails.

## `skills.json`

`sources.<owner/repo>` has `commit` and `license`. `skills.<id>` has `source`, `root`, `tree`, `skill` and, when the file to read is not `SKILL.md`, `entry`.

## What may change in any version

- The text of the messages, and the wording of `SKILL.md` and the references.
- The skills in the index and their commits. The changelog names an id that leaves.
- The sections of the report, which is written for people.
- The layout inside the cache. Use the paths that `fetch` prints.

---

# Compatibilidade

As tabelas acima valem para os dois idiomas. Dentro de uma versão principal, os nomes e formatos delas só ganham acréscimos: uma mudança que os quebraria mantém a forma antiga funcionando ou espera a próxima versão principal. Eles são os mesmos desde a 0.3.0. O [changelog](CHANGELOG.md) diz o que fazer em cada caso.

- **Pedidos ao agente:** os nomes em inglês e em português.
- **Comando:** os subcomandos, o formato da saída padrão, as variáveis de ambiente e o código de saída: 0 no sucesso, 1 em qualquer erro, 64 para comando desconhecido e 128 mais o número do sinal quando um sinal o encerra. Avisos e erros vão para a saída de erro.
- **Pasta da execução:** o caminho, os nomes dos arquivos, os ids, os estados e o código de saída das provas: 0 quando o ataque funciona, 1 quando é barrado, 2 quando o controle falha.
- **`skills.json`:** os campos.

Podem mudar em qualquer versão o texto das mensagens, a redação do `SKILL.md` e das referências, as skills do índice e seus commits, as seções do relatório e a organização interna do cache.
