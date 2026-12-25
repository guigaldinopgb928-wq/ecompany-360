# Arquitetura

## Visão geral

```
navegador                                      Vercel (São Paulo)
┌────────────────────────────────────────┐     ┌────────────────────────────────┐
│ src/telas     34 telas + conta         │     │ api/index.ts  → servidor/      │
│ src/ui        cadastro, planilha, SVG  │     │   rotas · usuarios · dados     │
│ src/Contexto  sessão, permissão, rota  │ ──▶ │   regras de acesso (as mesmas) │ ──▶ Postgres
│ src/nucleo    cálculos e regras        │     │ api/assistente.ts  (IA)        │
│   repo ─ remoto (conta)                │     └────────────────────────────────┘
│        └ localStorage (demonstração)   │
└────────────────────────────────────────┘
```

Com conta, os dados vêm do banco. Na demonstração, tudo roda no navegador e nada chega ao servidor.

## Pastas

| Pasta | O que tem |
|---|---|
| `src/nucleo/tipos.ts` | Tipos de tudo: loja, produto, pedido, cliente, campanha, conta, conversa, lead |
| `src/nucleo/base.ts` | Datas, formatação em pt-BR, sorteador com semente, o dia da demonstração |
| `src/nucleo/catalogos.ts` | As 4 lojas fictícias: produtos, fornecedores, campanhas, metas de retorno |
| `src/nucleo/semente.ts` | Gera 400 dias de operação de cada loja a partir do catálogo |
| `src/nucleo/repo.ts` | Ponto único de leitura e gravação: conta de verdade ou demonstração |
| `src/nucleo/remoto.ts` | Conversa com a API: carga em partes, fila de gravação, atualização do que outra pessoa mudou |
| `src/nucleo/regras.ts` | O que cada cargo pode ler e mudar em cada coleção. Usado pela tela e pelo servidor |
| `src/nucleo/cadastros.ts` | Campos de cada cadastro e a importação de planilha |
| `src/nucleo/planilha.ts` | Leitura de CSV, número, data e telefone do jeito brasileiro |
| `src/nucleo/calculos.ts` | Períodos, vendas, funil, grupos de clientes, estoque, lucro, alertas de anúncio |
| `src/nucleo/tarefas.ts` | As tarefas que as automações preparam para o dia (repor, cobrar, responder) |
| `src/nucleo/impostos.ts` | Reforma tributária: linha do tempo, fontes, simulação por regime |
| `src/nucleo/nfe.ts` | Leitura do XML da NF-e |
| `src/nucleo/acesso.ts` | Planos, cargos e a função `acesso()` |
| `src/nucleo/assistente.ts` | Respostas calculadas e o resumo enviado para a IA |
| `src/telas/` | Uma tela por módulo; `indice.ts` liga o módulo à tela |
| `src/ui/` | Ícones, gráficos (linha, colunas, barras, barra segmentada, minigráfico) e peças comuns |
| `servidor/` | Rotas, contas, lojas, dados e a base de segurança (`base/`); `local.ts` roda tudo no computador |
| `api/` | Funções da Vercel |
| `testes/` | Vitest |

## Decisões

**Um registro por linha, em JSON.** A tabela `item` guarda cada registro com loja, coleção e id. O servidor confere cargo, plano, coleção, campos e tamanho antes de gravar. Uma tabela só deixa acrescentar campo sem migração; os totais são calculados no navegador, com a loja inteira carregada em partes.

**Soma no banco.** Estoque e uso de cupom mudam por diferença (`soma`), não por valor final. Duas pessoas vendendo o mesmo produto ao mesmo tempo não apagam a baixa uma da outra.

**A mesma regra nos dois lados.** `regras.ts` decide na tela o que mostrar e no servidor o que aceitar. O servidor nunca confia na tela.

**O pedido leva o resto junto.** Pedido, baixa de estoque, entrada no caixa, boleto e cupom vão na mesma gravação: ou entra tudo, ou não entra nada.

**Dados fictícios determinísticos.** O banco de cada loja da demonstração nasce de uma semente fixa (`mulberry32`). Os mesmos números aparecem em qualquer navegador e no teste. Embaralhar é sempre Fisher–Yates: `sort(() => Math.random() - 0.5)` dá resultados diferentes entre motores de JavaScript.

**Um dia fixo.** A demonstração é o retrato de um dia de operação, 23/12/2026. Campanhas de Natal, cupons, contas a vencer e a contagem para a reforma ficam coerentes em qualquer data em que alguém abrir. `?hoje=AAAA-MM-DD` muda o dia para testar.

**Anúncios fecham no dia anterior.** Meta e Google só consolidam o dia depois que ele acaba, então todo período de anúncio termina ontem (`periodoAnuncios`). Sem isso, o gráfico cai a zero no último ponto.

**Alerta de anúncio pelo ponto de equilíbrio.** Uma campanha só é marcada como "dando prejuízo" quando o retorno fica abaixo do mínimo que paga o custo da mercadoria, os impostos sobre a venda (pelo regime da loja) e as taxas de pagamento. Esse mínimo é `1 ÷ (margem bruta − impostos − taxas)`, recalculado com as vendas dos últimos 30 dias. Marca e remarketing ficam fora da média de comparação, porque sempre rendem mais.

**Cálculo separado da tela.** Tudo o que tem regra (lucro, imposto, acesso, alertas, leitura da nota) está em `src/nucleo`, em funções puras testadas sem abrir o navegador.

**Mudanças por cima da semente (demonstração).** O que a pessoa altera (aprovar uma tarefa, mudar uma etapa, ligar uma automação) é gravado como uma lista de mudanças no `localStorage`, com o prefixo `e360:v1:`. O banco é a semente com as mudanças aplicadas. Recomeçar a demonstração é apagar a lista.

**Sem biblioteca de gráfico nem de interface.** Gráficos em SVG próprio, com uma escala, linhas de 2 px, dica ao passar o mouse e "Ver em tabela" em todos. O pacote inteiro fica em cerca de 182 KB compactado.

**IA só com número agregado.** O Assistente E recebe faturamento, grupos de clientes, campanhas, estoque crítico e buscas sem resultado. Nunca nome, telefone ou e-mail de cliente. Sem a chave, as respostas são calculadas pelo sistema e a tela diz isso.

## Segurança

- Senha guardada com scrypt; sessão aleatória em cookie `HttpOnly`, `Secure` e `SameSite`, e só o resumo dela no banco. Desligar uma pessoa derruba a sessão na hora.
- Toda gravação confere a origem do pedido, e entrar e criar conta têm limite de tentativas.
- Cargo sem acesso ao contato recebe o cliente sem telefone e sem e-mail, direto do servidor.
- Planilha exportada não executa fórmula: célula que começa com `=`, `+`, `-` ou `@` sai como texto.
- Política de conteúdo (CSP) estrita, sem script de terceiros: `vercel.json`.
- Leitura da NF-e recusa DTD e entidades (sem XXE) e tem limite de tamanho.
- A função da IA exige login, aceita só a origem do próprio painel, limita o tamanho do pedido e o número de perguntas por hora, e trata o conteúdo da loja como dado, não como instrução.
- A chave da IA fica só na variável de ambiente da Vercel.
