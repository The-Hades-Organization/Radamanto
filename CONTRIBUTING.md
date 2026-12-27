# Contributing to Rhadamanthys

**English** · [Português (Brasil)](#contribuindo-com-a-rhadamanthys)

Issues and pull requests are welcome in English or Brazilian Portuguese. Security problems go through [SECURITY.md](SECURITY.md).

## Development

[AGENTS.md](AGENTS.md) has the layout and the conventions. These are the commands CI runs:

```sh
node --test scripts/rhadamanthys.test.mts
node --test evals/evals.test.mts
node scripts/check.mts
scripts/rhadamanthys fetch --all
```

A change to the instructions needs a real run: give the skill to an agent with no other context, on the project in [evals/](evals/README.md) that the change touches most, or on a new one if none does. Say in the pull request the score, how many runs it comes from, and where the instructions confused the agent.

## Updating an indexed skill

1. Run `scripts/rhadamanthys outdated` to see what changed.
2. Read `scripts/rhadamanthys diff <id>` for every indexed skill of that source. The agent will follow this text, so look for new commands, network access and instructions that go beyond the skill's purpose.
3. Change the source's `commit` in `skills.json`.
4. Run `scripts/rhadamanthys tree <id>...` with every skill of that source, and copy each hash to its `tree`. Review comes first: the hash only says that people receive what you read.
5. Run `scripts/rhadamanthys fetch <id>...`, and update the rows in the `SKILL.md` index if the limits changed.

## Adding a skill

Add it to `skills.json`, with the `tree` that `scripts/rhadamanthys tree <id>` prints, and to the index in `SKILL.md`, with its phase, when to use it and its limits. It must cover something no indexed skill does. Vet it first with the `skill-security` skill.

By contributing you agree that your contribution is licensed under the [MIT License](LICENSE).

---

# Contribuindo com a Rhadamanthys

Issues e pull requests são bem-vindos em português ou inglês. Problemas de segurança vão pelo [SECURITY.md](SECURITY.md).

- **Desenvolvimento:** o [AGENTS.md](AGENTS.md) traz a organização e as convenções. Os comandos do CI estão na seção em inglês acima.
- **Mudança nas instruções:** precisa de uma execução real. Dê a skill a um agente sem outro contexto, no projeto de [evals/](evals/README.md) que a mudança mais afeta, ou num novo se nenhum servir. Conte na PR a pontuação, de quantas execuções ela veio e onde as instruções confundiram o agente.
- **Atualizar uma skill indexada:** rode `scripts/rhadamanthys outdated`, leia o `scripts/rhadamanthys diff <id>` de cada skill daquela origem e troque o `commit` em `skills.json`. Depois rode `scripts/rhadamanthys tree <id>...` com todas as skills da origem e copie cada hash para o `tree` dela. A leitura vem antes: o hash só garante que as pessoas recebem o que você leu. O agente vai seguir esse texto: procure comandos novos, acesso à rede e instruções que fujam do propósito da skill.
- **Incluir uma skill:** acrescente-a ao `skills.json`, com o `tree` que o `scripts/rhadamanthys tree <id>` mostra, e ao índice do `SKILL.md`, com fase, quando usar e limites. Ela precisa cobrir algo que nenhuma outra cobre. Avalie-a antes com a `skill-security`.
- **Idiomas:** atualize os dois READMEs juntos, e os dois modelos de relatório também.

Ao contribuir, você concorda que sua contribuição fica sob a [licença MIT](LICENSE).
