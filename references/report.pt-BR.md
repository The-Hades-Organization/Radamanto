# Modelo de relatório

O leitor é o dono do projeto e não acompanhou a execução. Versão em português de [report.md](report.md). Estados: `confirmed` é confirmado, `fixed` é corrigido, `awaiting decision` é aguarda decisão, `accepted` é aceito (o dono decidiu não corrigir), `latent` é latente (a fraqueza existe, sem caminho de ataque encontrado), `dismissed` é descartado, `unverified` é não verificado. Apague as seções e os campos que não se aplicam.

````markdown
# Relatório de segurança: <projeto>

- **Data e commit analisado:** <data>, `<sha>`
- **Escopo:** <o que foi pedido>
- **Stacks:** <lista>
- **Resultado:** <n> confirmados (<n> corrigidos, <n> aguardam decisão, <n> aceitos), <n> latentes, <n> não verificados, <n> descartados

<Dois ou três parágrafos: o risco principal, o que mudou e o que o dono precisa decidir ou fazer.>

| ID | Severidade | Achado | Estado | Local |
|---|---|---|---|---|

## R-01: <efeito para o atacante, em uma frase>

- **Severidade:** <crítica, alta, média ou baixa>, porque <quem consegue atacar e o que ganha>. <Acrescente "(estimada)" aqui e na tabela enquanto o achado não estiver confirmado>
- **Classe:** <CWE-NNN>
- **Local:** `arquivo:linha`
- **Cadeia:** <só para uma cadeia: os ids dos elos, em ordem>
- **Estado:** <estado>

**O que causava.** <Causa raiz: a suposição errada no código e o caminho do dado até o ponto sensível, com o trecho relevante.>

**Como foi explorado.** <Pré-condições, passos, comando e saída resumida, com o resultado do controle. Aponte para `proofs/R-01/`.>

**O que foi suposto.** <O que a prova simulou ou tomou como certo sobre sistemas externos, com a fonte de cada suposição. "Nada" se tudo rodou.>

**Correção.** <O que mudou, em quais arquivos, por que resolve a causa, e a alternativa descartada se houver.>

**Novo ataque.** <Resultado da prova original e de cada tentativa de contorno.>

**Regressão.** <Nome do teste, com falha antes e sucesso depois. Suíte: antes e depois.>

**Correção recomendada.** <Quando o código não foi alterado, no lugar dos três campos acima: onde mudar, por que isso resolve a causa e o teste que deve acompanhar. Se aguarda decisão, as opções e a sua recomendação.>

**Variantes.** <Outros locais com a mesma causa, com o estado de cada um.>

**Risco restante.** <O que ainda depende de configuração, implantação ou decisão.>

**Decisão.** <Só para os aceitos: quem decidiu deixar assim, quando, por quê, e o que reabriria o achado.>

## Latentes

<Para cada um: a fraqueza, o local, os caminhos tentados, o que a tornaria alcançável e a correção recomendada, ou a mudança que já a cobre. Não tem severidade.>

## Não verificados

<Para cada um: a suspeita, a severidade estimada, o local, o que foi tentado, o que falta para decidir (ambiente, sistema operacional ou build) e a correção recomendada.>

## Descartados

<Uma linha por item: suspeita e a proteção que a derruba.>

## Cobertura

| Área ou stack | Como foi vista | Lacuna |
|---|---|---|
| Segredos, arquivos e histórico | <ferramenta e versão, ou à mão> | |

<Para cada lacuna: o que impediu, e em quantas execuções seguidas ela está aberta. A próxima execução começa por elas.>

<Ferramentas usadas com versão, skills usadas com commit, dados enviados para fora e o que não rodou.>

## Próximos passos

<Ações do dono, por prioridade: trocar segredo exposto, atualizar implantação, decidir pendências, enviar ou publicar um rascunho de divulgação.>
````

Severidade considera alcance e impacto reais neste projeto: crítica é comprometimento sem autenticação ou de todos os dados; alta é acesso a dados ou ações de outros; média exige condição incomum ou tem efeito limitado; baixa tem pouco efeito sozinha.
