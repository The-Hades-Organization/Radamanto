# Radamanto

Skill de segurança para agentes, em qualquer stack. Conduz um repositório pelo ciclo completo: reconhecer, buscar, revisar, explorar, corrigir, atacar de novo, procurar novas brechas e relatar.

O ciclo está em [`SKILL.md`](SKILL.md). Para o detalhe de cada fase, ele indexa 14 skills de terceiros, sem copiar o conteúdo delas. O script baixa cada uma quando é necessária, sempre no commit fixado em [`skills.json`](skills.json).

## Instalar

```sh
git clone https://github.com/The-Hades-Organization/Radamanto.git
ln -s "$PWD/Radamanto" ~/.claude/skills/radamanto
```

Precisa de `git` e `jq`. As ferramentas de análise dependem da stack e são opcionais: sem elas, o agente lê o código à mão e registra a lacuna.

## Usar

```
/radamanto auditar
/radamanto auditar --so-analise
/radamanto revisar <PR ou diff>
/radamanto corrigir <achado>
```

O relatório e as provas ficam em `~/.local/state/radamanto/`, fora do repositório analisado.

## Skills indexadas

```sh
scripts/radamanto list          # origem, commit e licença
scripts/radamanto outdated      # o que mudou no upstream
scripts/radamanto diff <id>     # a mudança desde o commit fixado
```

Para atualizar uma origem, leia o `diff` de cada skill dela e troque o `commit` em `skills.json`. O agente segue o texto dessas skills, então o commit fixo evita que uma mudança no upstream entre sem revisão. O conteúdo atual foi consultado para montar o índice, mas não lido por inteiro nem auditado.

Cada skill mantém a licença da origem, inclusive as da Trail of Bits (CC-BY-SA-4.0).
