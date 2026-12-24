# Modelo de relatório

O leitor é o dono do projeto e não acompanhou a execução. Versão em português de [report.md](report.md). Estados: `confirmed` é confirmado, `fixed` é corrigido, `awaiting decision` é aguarda decisão, `dismissed` é descartado, `unverified` é não verificado. Apague as seções que não se aplicam.

````markdown
# Relatório de segurança: <projeto>

- **Data e commit analisado:** <data>, `<sha>`
- **Escopo:** <o que foi pedido>
- **Stacks:** <lista>
- **Resultado:** <n> confirmados (<n> corrigidos, <n> aguardam decisão), <n> não verificados, <n> descartados

<Dois ou três parágrafos: o risco principal, o que mudou e o que o dono precisa decidir ou fazer.>

| ID | Severidade | Achado | Estado | Local |
|---|---|---|---|---|

## R-01: <efeito para o atacante, em uma frase>

- **Severidade:** <crítica, alta, média ou baixa>, porque <quem consegue atacar e o que ganha>
- **Classe:** <CWE-NNN>
- **Local:** `arquivo:linha`
- **Estado:** <estado>

**O que causava.** <Causa raiz: a suposição errada no código e o caminho do dado até o ponto sensível, com o trecho relevante.>

**Como foi explorado.** <Pré-condições, passos, comando e saída resumida. Aponte para `proofs/R-01/`.>

**Correção.** <O que mudou, em quais arquivos, por que resolve a causa, e a alternativa descartada se houver.>

**Novo ataque.** <Resultado da prova original e de cada tentativa de contorno.>

**Regressão.** <Nome do teste, com falha antes e sucesso depois. Suíte: antes e depois.>

**Variantes.** <Outros locais com a mesma causa, com o estado de cada um.>

**Risco restante.** <O que ainda depende de configuração, implantação ou decisão.>

## Não verificados

<Suspeita, motivo e o que falta para decidir.>

## Descartados

<Uma linha por item: suspeita e a proteção que a derruba.>

## Cobertura

| Área ou stack | Como foi vista | Lacuna |
|---|---|---|

<Ferramentas usadas com versão, skills usadas com commit, dados enviados para fora e o que não rodou.>

## Próximos passos

<Ações do dono, por prioridade: trocar segredo exposto, atualizar implantação, decidir pendências.>
````

Severidade considera alcance e impacto reais neste projeto: crítica é comprometimento sem autenticação ou de todos os dados; alta é acesso a dados ou ações de outros; média exige condição incomum ou tem efeito limitado; baixa tem pouco efeito sozinha.
