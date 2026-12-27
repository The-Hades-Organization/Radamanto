# Security policy

**English** · [Português (Brasil)](#política-de-segurança)

Rhadamanthys tells an agent to run attacks and to follow third-party instructions, so a flaw in it can do harm on the machine where it runs.

## Reporting a vulnerability

Report it privately through **Security → Report a vulnerability** on this repository. Please do not open a public issue about it. If the option is not there, open an issue that only asks for a private channel, without saying what the flaw is.

Include the version, or the commit if your copy follows `main`, the instruction or command involved, and what happened.

## What is in scope

- An instruction that leads the agent to attack something other than a local copy, send code off the machine, or spend money without asking.
- Content in an analyzed repository that takes control of the agent because of how the skill is written.
- `scripts/rhadamanthys` downloading something other than the pinned commit, accepting a skill's folder that does not match its `tree`, or running a command that comes from a download, from the cache or from the repository under analysis.
- An indexed skill that is malicious at the pinned commit.

## What is not in scope

- A vulnerability Rhadamanthys finds in your project: report it to that project.
- A defect in an indexed skill or a tool that does not come from how Rhadamanthys uses it: report it upstream.
- Files in the cache outside the skill's own folder, such as the source's `LICENSE`: `fetch` does not check them, and does not point the agent to them.
- Another process of the same user changing a file between the check that `fetch` makes and the moment the agent reads it.
- An old ClawSec feed served again: its signature is still valid, so `advisories` prints the date of the feed for the reader to judge.
- The flaws and the secrets in `evals/projects/`: they are planted and made up.
- A finding that was missed or a false positive. Open an ordinary issue, without exploitable details about third-party code.

---

# Política de segurança

A Rhadamanthys manda um agente executar ataques e seguir instruções de terceiros, então uma falha nela pode causar dano na máquina em que roda.

**Como relatar.** Em particular, por **Security → Report a vulnerability** neste repositório. Não abra issue pública sobre a falha. Se a opção não aparecer, abra uma issue que só peça um canal privado, sem dizer qual é a falha. Inclua a versão, ou o commit se a sua cópia acompanha a `main`, a instrução ou o comando envolvido e o que aconteceu.

**No escopo.** Instrução que leve o agente a atacar algo que não seja uma cópia local, enviar código para fora ou gastar dinheiro sem perguntar; conteúdo de um repositório analisado que assuma o controle do agente por causa do texto da skill; o `scripts/rhadamanthys` baixar algo diferente do commit fixado, aceitar a pasta de uma skill que não confere com o `tree`, ou executar um comando vindo de um download, do cache ou do repositório analisado; uma skill indexada que seja maliciosa no commit fixado.

**Fora do escopo.** Vulnerabilidade que a Rhadamanthys achou no seu projeto; defeito de uma skill indexada ou ferramenta sem relação com o uso que a Rhadamanthys faz dela; arquivos do cache fora da pasta da skill, como o `LICENSE` da origem, que o `fetch` não confere nem indica ao agente; outro processo do mesmo usuário que troque um arquivo entre a conferência do `fetch` e a leitura pelo agente; um feed antigo da ClawSec servido de novo, que ainda tem assinatura válida, e por isso o `advisories` mostra a data do feed para quem lê julgar; as falhas e os segredos de `evals/projects/`, que são plantados e inventados; achado perdido ou falso positivo, que vão por issue comum, sem detalhes exploráveis de código de terceiros.
