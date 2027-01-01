<p align="center">
  <img src="assets/banner.pt-BR.svg" alt="Rhadamanthys: achar, provar, corrigir, atacar de novo. Skill de segurança para agentes, em qualquer stack." width="100%">
</p>

# Rhadamanthys

[![CI](https://github.com/The-Hades-Organization/Rhadamanthys/actions/workflows/ci.yml/badge.svg)](https://github.com/The-Hades-Organization/Rhadamanthys/actions/workflows/ci.yml)
[![Licença: MIT](https://img.shields.io/badge/license-MIT-blue.svg)](LICENSE)

[English](README.md) · **Português (Brasil)**

A Rhadamanthys é uma skill de segurança para agentes de código. Ela leva um repositório, em qualquer stack, por um ciclo completo: achar vulnerabilidades, provar cada uma com exploração local, corrigir, atacar de novo, procurar novas brechas e escrever um relatório que explica a causa e a correção. É para quem já trabalha com um agente, como o Claude Code, e quer que ele examine um projeto próprio ou que tenha autorização para testar.

Duas regras sustentam tudo. Um achado só vale com prova, e uma correção só vale quando o mesmo ataque, repetido, falha.

[Site](https://rhadamanthys-hades.vercel.app/pt-br/) · [A skill](SKILL.md) · [Stacks](references/stacks.md) · [Exploração](references/exploitation.md) · [Modelo de relatório](references/report.pt-BR.md) · [Compatibilidade](COMPATIBILITY.md#compatibilidade) · [Changelog](CHANGELOG.md) · [Segurança](SECURITY.md#política-de-segurança) · [Como contribuir](CONTRIBUTING.md#contribuindo-com-a-rhadamanthys)

> [!NOTE]
> O ciclo completo, com as correções, só rodou em projetos pequenos de teste. Em projetos maiores, a Rhadamanthys achou e provou falhas, e as correções foram escritas fora das auditorias. Veja [o que foi testado e medido](#o-que-foi-testado-e-medido), e o que não foi.

Se esta ferramenta foi útil para você, considere deixar uma ⭐: ajuda outras pessoas a encontrá-la.

## Instalar

```sh
git clone --branch v1.2.0 https://github.com/The-Hades-Organization/Rhadamanthys.git
mkdir -p ~/.claude/skills
ln -sn "$PWD/Rhadamanthys" ~/.claude/skills/rhadamanthys
```

O caminho acima é o do Claude Code. Em outro agente, crie o link na pasta em que ele procura skills, ou peça para ele ler o `SKILL.md`.

Você precisa de Linux com [Node](https://nodejs.org) 22.18 ou mais novo e `git` 2.35 ou mais novo. Não há nada para compilar nem instalar com npm: o Node roda o código que você clonou.

O Bun também serve, com `bun --config=/dev/null --no-env-file scripts/rhadamanthys <comando>`. Mantenha as duas opções: sem elas, o Bun executa o código indicado por um `bunfig.toml` no repositório analisado.

As ferramentas de análise dependem da stack e são opcionais: sem elas, o agente lê o código à mão e registra a lacuna no relatório.

### Primeira execução

Abra o seu projeto numa sessão nova do agente e comece pela execução que deixa o código como está:

```
/rhadamanthys auditar --so-analise
```

O agente pode fazer até três perguntas sobre o escopo. Depois ele roda o build e os testes do projeto, procura falhas e ataca uma cópia do projeto na sua máquina para provar cada uma. No fim, o chat mostra o resumo e o caminho do `report.md`. Para corrigir as falhas, peça `/rhadamanthys corrigir <achado>`, ou o ciclo completo com `/rhadamanthys auditar`.

### Atualizar

Na pasta que você clonou, baixe as tags, liste, leia no changelog da que você quer o que fazer ao passar para ela, e faça o checkout:

```sh
git fetch --tags
git -c versionsort.suffix=- tag --sort=-v:refname
git show <tag>:CHANGELOG.md
git checkout <tag>
scripts/rhadamanthys --version
```

O link simbólico continua valendo. Para voltar, faça o checkout da tag anterior. Uma cópia que acompanha a `main` passa para uma tag com os mesmos comandos. Entre uma versão e outra, o `--version` na `main` ainda mostra a última.

As skills já baixadas ficam em `~/.cache/rhadamanthys`. Quando uma versão fixa outro commit, o `fetch` baixa para uma pasta nova e não mexe na antiga. As pastas de execuções passadas continuam valendo: uma versão pode acrescentar arquivos e estados a elas, como diz o [COMPATIBILITY.md](COMPATIBILITY.md#compatibilidade).

### Se você instalou a Radamanto

Radamanto é o nome anterior, até a 1.0.0. Para atualizar, bastam `git fetch --tags` e `git checkout v1.2.0`: o comando, as variáveis, as pastas e o `/radamanto` antigos funcionam em toda a linha 1.x. Para usar o nome novo em tudo, rode isto na pasta onde está o seu clone, em bash ou no fish 3 ou mais novo. Se o seu clone ou o seu link tiver outro nome, troque nos comandos:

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

O `rm` apaga só o link, e o comando passa a ser `/rhadamanthys` na próxima sessão. As skills baixadas e as execuções passadas ficam nas pastas chamadas `radamanto`, que continuam em uso. Para voltar, rode `git checkout v1.0.0` no clone: ela só conhece as pastas chamadas `radamanto`, e o script dela é o `scripts/radamanto`. O link fica como está.

## Usar

| Comando | O que faz |
|---|---|
| `/rhadamanthys auditar` | O ciclo completo: acha, prova, corrige, ataca de novo e relata |
| `/rhadamanthys auditar --so-analise` | Acha e prova, sem mexer no código |
| `/rhadamanthys revisar <PR ou diff>` | Revisa a segurança de uma mudança |
| `/rhadamanthys confirmar <achado>` | Diz se uma suspeita é real |
| `/rhadamanthys corrigir <achado>` | Corrige uma vulnerabilidade conhecida e testa a correção |
| `/rhadamanthys deps`, `ci`, `ameacas` | Dependências, workflows de CI ou modelo de ameaças |
| `/rhadamanthys skill <caminho>` | Avalia uma skill de agente antes de você instalar |

Para uma versão nova de um projeto que ela já auditou, peça isso: ela repete as provas antigas contra a versão nova e começa a leitura pelo que a última execução deixou de fora. Você também pode pedir com as suas palavras, em português ou inglês. O relatório vem no idioma em que você escreve.

## O ciclo

| Fase | O que sai dela |
|---|---|
| 1. Reconhecer | Stacks, pontos de entrada, fronteiras de confiança e o resultado dos testes antes de qualquer mudança |
| 2. Buscar | Candidatos vindos da leitura do código, da análise estática, das dependências, de segredos no histórico do git e, em parsers, de fuzzing |
| 3. Revisar | Falsos positivos descartados, cada um com o motivo |
| 4. Explorar | Um script que prova cada achado contra uma cópia local, e os ataques que juntam falhas pequenas |
| 5. Corrigir | A causa raiz corrigida, com um teste de regressão que falha no código antigo |
| 6. Atacar de novo | O ataque original repetido, e tentativas de contornar a correção |
| 7. Novas brechas | A mesma falha procurada no resto do código, e a própria correção revisada |
| 8. Relatar | Causa, exploração, correção e novo ataque de cada achado, mais o que não foi coberto |

O relatório e as provas ficam em `~/.local/state/rhadamanthys/`, fora do repositório analisado. Para retomar uma execução interrompida, peça ao agente para continuar. Os comandos a seguir rodam na pasta que você clonou: o `scripts/rhadamanthys runs <projeto>` mostra as pastas de execução, da mais recente para a mais antiga. O `scripts/rhadamanthys compare <execução> <execução>` lista o que mudou entre duas delas, e o `scripts/rhadamanthys sarif <execução>` mostra os achados abertos em SARIF.

Cada achado termina num destes estados. O `findings.json` usa o nome em inglês, e o relatório em português, o que está entre parênteses:

| Estado | Significado |
|---|---|
| `confirmed` (confirmado) | Uma prova passou |
| `fixed` (corrigido) | A correção está no código, e a mesma prova agora falha |
| `awaiting decision` (aguarda decisão) | Confirmado, e a correção depende de você |
| `accepted` (aceito) | Confirmado, e você decidiu deixar como está. A próxima auditoria não pergunta de novo, a não ser que algo nele tenha mudado |
| `latent` (latente) | A fraqueza está no código, e não foi achado um caminho para um invasor |
| `unverified` (não verificado) | Não deu para decidir, com o que impediu |
| `dismissed` (descartado) | Não é falha, algo já protege, ou foi juntado a outro achado |

## Limites e permissões

O agente pergunta antes de atacar algo que não seja uma cópia local, enviar código para fora da máquina, rodar algo pago ou instalar ferramentas no sistema. Ele só faz commit, push ou abre issues e pull requests quando você pede. Avisos a mantenedores, advisories e pedidos de CVE saem como rascunho, e quem envia é você.

Sem perguntar, ele pode consultar os pacotes públicos do projeto, por nome e versão, e baixar ferramentas para a pasta da execução. As duas coisas ficam no relatório. Se houver pacotes privados, ele pergunta antes. Um segredo que ele acha aparece ali só com o local e os 4 primeiros caracteres, e não é testado no serviço real.

Essas regras são instruções que o agente segue, e nada na Rhadamanthys as impõe: mantenha ligados os pedidos de permissão do seu agente. O build e os testes de um repositório de outra pessoa são código que pode ser hostil. A skill manda o agente rodar isso num contêiner sem rede, ou avisar você antes quando não houver um.

Num repositório grande, uma auditoria completa pode usar dezenas de agentes e levar horas. O agente mostra o plano e o custo, e espera a sua resposta.

Uma auditoria que não acha nada não mostra que o projeto é seguro. O relatório lista o que não foi coberto.

## Qualquer stack

O [references/stacks.md](references/stacks.md) liga as stacks comuns às ferramentas de auditoria, análise estática e fuzzing. Para uma stack fora da tabela, ele dá um método que parte dos pontos sensíveis da linguagem. O projeto de teste em Perl era um desses casos. A mesma página diz em quais assuntos se aprofundar, conforme o que o projeto tem: modelo de linguagem, sessões, aplicativo de celular, configuração de nuvem.

## Skills indexadas

A profundidade de cada fase vem de 16 skills de terceiros, da Cloudflare, Trail of Bits, Sentry, OpenAI, Strix, Superagent e Addy Osmani. A Rhadamanthys não copia nenhuma: o [`skills.json`](skills.json) registra a origem, o commit e o hash da pasta, e o script baixa cada uma quando uma fase precisa dela. Na pasta que você clonou:

```sh
scripts/rhadamanthys list          # origem, commit e licença
scripts/rhadamanthys fetch <id>    # baixa no commit fixado
scripts/rhadamanthys outdated      # o que mudou no upstream
scripts/rhadamanthys diff <id>     # a mudança desde o commit fixado
scripts/rhadamanthys --help        # todos os comandos
```

O `fetch` recalcula o hash a partir dos arquivos no disco a cada vez, e recusa um download ou uma cópia em cache que não confira.

O agente segue o texto dessas skills, então o commit fixado evita que uma mudança no upstream entre sem revisão. As versões atuais foram consultadas para montar o índice, mas não lidas por inteiro nem auditadas. Para atualizar uma, veja o [CONTRIBUTING.md](CONTRIBUTING.md#updating-an-indexed-skill).

## O que foi testado e medido

- **Projetos em Rust desta organização**, em auditorias do que há de novo e de mais exposto numa versão, e não de todas as linhas. Falhas que elas confirmaram estão nas notas das versões que as corrigem: Zotz [0.5.2](https://github.com/The-Hades-Organization/Zotz/releases/tag/v0.5.2) e [0.6.2](https://github.com/The-Hades-Organization/Zotz/releases/tag/v0.6.2), Itzamna [0.2.1](https://github.com/The-Hades-Organization/Itzamna/releases/tag/v0.2.1) e [0.2.2](https://github.com/The-Hades-Organization/Itzamna/releases/tag/v0.2.2), Argos [0.3.1](https://github.com/The-Hades-Organization/Argos/releases/tag/v0.3.1) e Hephaestus [0.3.1](https://github.com/The-Hades-Organization/Hephaestus/releases/tag/v0.3.1). As correções foram escritas fora das auditorias, então a Rhadamanthys ainda não escreveu uma nesse porte. No Zotz 0.5.2, no Itzamna 0.2.1 e no Argos 0.3.1, os ataques originais foram repetidos contra uma versão corrigida, e falharam. No Zotz, o código que ele gera foi lido, e não executado, porque não dava para compilar o projeto ali.
- **Projetos pequenos de teste**, em Rust, Perl e JavaScript: o ciclo completo, com as correções.
- **CodeQL:** uma execução da skill dele num projeto pequeno com falhas plantadas, em que ele apontou uma de quatro falhas de fluxo de dados.

**Não foram testados:** o Strix, agentes de outros fornecedores além da Anthropic, os scripts no macOS, a receita de máquina virtual, um emulador Android e o envio do SARIF ao GitHub. Os comandos do `trufflehog` e dos fuzzers vêm da documentação deles, e não foram rodados.

**1.2.0 contra 1.0.0:** comparamos as duas em 24 execuções, 12 de cada, em três projetos pequenos com falhas plantadas, e não vimos perda. Os números não vão além disso:

| Projeto | Oportunidades | Achadas pela 1.0.0 | Achadas pela 1.2.0 |
|---|---|---|---|
| `notes-api` | 44 | 32 | 37 |
| `docs-tools` | 28 | 14 | 21 |
| `plotterd`, novo para as duas | 24 | 24 | 24 |
| Todos | 96 | 70 | 82 |

- Uma oportunidade é uma falha numa execução. As duas versões acharam todas as falhas plantadas, e a diferença está em falhas que ninguém plantou.
- Os dois projetos com diferença são os que inspiraram o texto da 1.2.0. No projeto novo, as duas acharam tudo, então ele não tem como mostrar diferença.
- Com o gabarito como estava antes das execuções, a diferença é de 7, e não de 12.
- Foi um modelo só, e a medição conta o que foi achado, não o que foi provado.
- Uma execução da 1.2.0 custa mais: 91 mil tokens em média, contra 69 mil.

Nenhuma das duas acusou as iscas, que são código seguro com cara de falha. [O método, os números e seus limites, em inglês](evals/README.md#results).

## Compatibilidade

Em toda a linha 1.x, os pedidos, comandos, formatos e estados do [COMPATIBILITY.md](COMPATIBILITY.md#compatibilidade) só ganham acréscimos. Uma mudança que quebraria um deles mantém a forma antiga funcionando ou espera a 2.0. O texto das mensagens, as seções do relatório e as skills indexadas podem mudar em qualquer versão.

## Segurança

A Rhadamanthys manda um agente executar ataques, então uma falha nela pode causar dano na sua máquina. Relate em particular, como explica o [SECURITY.md](SECURITY.md#política-de-segurança). Uma falha que ela não achou ou um falso positivo vai numa [issue](https://github.com/The-Hades-Organization/Rhadamanthys/issues) comum.

## O nome

Rhadamanthys, ou Radamanto em português, foi um legislador de Creta e virou um dos três juízes do submundo grego, com Minos e Éaco. Na *Eneida*, ele faz os mortos confessarem o que esconderam em vida.

O carneiro vem do juramento dele. Segundo a [Suda](https://www.cs.uky.edu/~raphael/sol/sol-entries/lambda/93), um léxico bizantino, ele foi o primeiro a proibir que se jurasse pelos deuses, e mandou jurar pelo ganso, pelo cão e pelo carneiro. Em grego, *krios* é tanto o carneiro quanto o aríete. A Rhadamanthys não aceita nada por fé, e bate de novo no mesmo muro.

## Licença

[MIT](LICENSE). Cada skill indexada mantém a licença da origem, inclusive a CC-BY-SA-4.0 das skills da Trail of Bits.
