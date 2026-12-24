# Exploração

Vale para a fase 4 (provar) e para a fase 6 (atacar de novo).

## Onde rodar

Alvo é uma cópia local e descartável na pasta da execução, com serviços em `127.0.0.1`, banco de teste, contas e segredos fictícios. Copie o working tree com `rsync -a` ou `cp -a`, porque um clone não traz correção ainda sem commit. A prova recebe o caminho do alvo como argumento, e assim o mesmo arquivo roda no código antigo e no corrigido.

O código do alvo pode ser hostil. Para um repo que não é do usuário, rode dentro de contêiner sem rede, sem a home montada e com limite de CPU, memória e tempo:

```sh
docker run --rm --network none --memory 2g --cpus 2 --pids-limit 256 \
  -v "$COPIA:/src" -w /src <imagem da stack> timeout 300 <comando>
```

Baixe as dependências antes, porque o contêiner não tem rede. Sem contêiner, avise o usuário antes de executar um repo de terceiros.

## A prova

- Entra pelo mesmo ponto que o atacante usaria: rota HTTP, argumento, arquivo, mensagem. Se o repo é uma biblioteca, ou se a rota fica em outro repo, o ponto de entrada é a API pública.
- Verifica o efeito, e não só a ausência de erro: o arquivo de fora foi lido, o registro de outro usuário voltou, o comando criou o marcador.
- Usa efeito inofensivo: criar um arquivo marcador, ler um canário que você plantou.
- Tem controle: a mesma chamada com entrada legítima funciona. Sem isso, um ambiente quebrado parece proteção.
- Tem código de saída fixo: 0 quando o ataque funciona, 1 quando é barrado, 2 quando o controle falha (ambiente quebrado).
- Para negação de serviço, mede com tamanhos crescentes e limite de tempo, só no processo local.
- Para corrida, repete o bastante para dar resultado estável e anota a taxa.

Salve em `provas/R-NN/`: o script, o comando exato, a saída e o commit testado. Rode duas vezes.

Se a prova não funcionar, releia o caminho do dado antes de insistir: ou há uma proteção que você não viu (`descartado`), ou falta uma condição que você não consegue montar (`não verificado`). Mantenha o alvo intacto: enfraquecer o código ou a configuração para o ataque passar invalida a prova.

## Atacar de novo

Primeiro, a prova original sem mudanças. Confirme que ela falha pela correção (o erro ou a recusa esperada) e que o controle continua funcionando.

Depois, tente contornar. Aplique as que cabem à classe do achado e registre cada tentativa:

| Eixo | Exemplos |
|---|---|
| Codificação | URL dupla, Unicode, maiúsculas, byte nulo, barra invertida, espaço alternativo |
| Forma | lista no lugar de texto, objeto aninhado, campo repetido, número negativo, vazio, enorme |
| Argumento | valor que começa com `-`, `--opcao=valor`, `@arquivo`: tirar o shell não impede que o programa chamado leia o dado como opção |
| Caminho | outra rota, outro verbo HTTP, API antiga, job, CLI ou importação que chega ao mesmo ponto |
| Identidade | anônimo, outro usuário, outro tenant, papel menor, sessão revogada |
| Tempo | duas requisições juntas, mudança entre checagem e uso, repetição da mesma mensagem |
| Indireção | link simbólico, redirecionamento, DNS que muda, valor salvo agora e usado depois |
| Falha | dependência fora do ar, exceção no meio da checagem: a decisão tem de ser negar |
