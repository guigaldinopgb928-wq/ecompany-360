# Arquitetura

## Visão geral

```
navegador                                         Vercel
┌───────────────────────────────────────────┐     ┌──────────────────────────┐
│ src/telas      34 telas, uma por módulo   │     │ api/assistente.ts        │
│ src/ui         ícones, gráficos SVG, peças│     │ Claude API (desligada    │
│ src/Contexto   sessão, permissão, rota #/ │ ──▶ │ sem ANTHROPIC_API_KEY)   │
│ src/nucleo     dados, cálculos, regras    │     └──────────────────────────┘
│   repo ─ localStorage (e360:v1:*)         │
└───────────────────────────────────────────┘
```

A demonstração roda inteira no navegador. A única chamada a servidor é a do Assistente E com IA.

## Pastas

| Pasta | O que tem |
|---|---|
| `src/nucleo/tipos.ts` | Tipos de tudo: loja, produto, pedido, cliente, campanha, conta, conversa, lead |
| `src/nucleo/base.ts` | Datas, formatação em pt-BR, sorteador com semente, o dia da demonstração |
| `src/nucleo/catalogos.ts` | As 4 lojas fictícias: produtos, fornecedores, campanhas, metas de retorno |
| `src/nucleo/semente.ts` | Gera 400 dias de operação de cada loja a partir do catálogo |
| `src/nucleo/repo.ts` | Lê o banco da loja e aplica as mudanças salvas no navegador |
| `src/nucleo/calculos.ts` | Períodos, vendas, funil, grupos de clientes, estoque, lucro, alertas de anúncio |
| `src/nucleo/tarefas.ts` | As tarefas que as automações preparam para o dia (repor, cobrar, responder) |
| `src/nucleo/impostos.ts` | Reforma tributária: linha do tempo, fontes, simulação por regime |
| `src/nucleo/nfe.ts` | Leitura do XML da NF-e |
| `src/nucleo/acesso.ts` | Planos, cargos e a função `acesso()` |
| `src/nucleo/assistente.ts` | Respostas calculadas e o resumo enviado para a IA |
| `src/telas/` | Uma tela por módulo; `indice.ts` liga o módulo à tela |
| `src/ui/` | Ícones, gráficos (linha, colunas, barras, barra segmentada, minigráfico) e peças comuns |
| `api/` | Funções da Vercel |
| `testes/` | Vitest |

## Decisões

**Dados determinísticos.** O banco de cada loja nasce de uma semente fixa (`mulberry32`). Os mesmos números aparecem em qualquer navegador e no teste. Embaralhar é sempre Fisher–Yates: `sort(() => Math.random() - 0.5)` dá resultados diferentes entre motores de JavaScript.

**Um dia fixo.** A demonstração é o retrato de um dia de operação, 23/12/2026. Campanhas de Natal, cupons, contas a vencer e a contagem para a reforma ficam coerentes em qualquer data em que alguém abrir. `?hoje=AAAA-MM-DD` muda o dia para testar.

**Anúncios fecham no dia anterior.** Meta e Google só consolidam o dia depois que ele acaba, então todo período de anúncio termina ontem (`periodoAnuncios`). Sem isso, o gráfico cai a zero no último ponto.

**Alerta de anúncio pelo ponto de equilíbrio.** Uma campanha só é marcada como "dando prejuízo" quando o retorno fica abaixo do mínimo que paga o custo da mercadoria, os impostos sobre a venda (pelo regime da loja) e as taxas de pagamento. Esse mínimo é `1 ÷ (margem bruta − impostos − taxas)`, recalculado com as vendas dos últimos 30 dias. Marca e remarketing ficam fora da média de comparação, porque sempre rendem mais.

**Cálculo separado da tela.** Tudo o que tem regra (lucro, imposto, acesso, alertas, leitura da nota) está em `src/nucleo`, em funções puras testadas sem abrir o navegador.

**Mudanças por cima da semente.** O que a pessoa altera (aprovar uma tarefa, mudar uma etapa, ligar uma automação) é gravado como uma lista de mudanças no `localStorage`, com o prefixo `e360:v1:`. O banco é a semente com as mudanças aplicadas. Recomeçar a demonstração é apagar a lista.

**Sem biblioteca de gráfico nem de interface.** Gráficos em SVG próprio, com uma escala, linhas de 2 px, dica ao passar o mouse e "Ver em tabela" em todos. O pacote inteiro fica em cerca de 143 KB compactado.

**IA só com número agregado.** O Assistente E recebe faturamento, grupos de clientes, campanhas, estoque crítico e buscas sem resultado. Nunca nome, telefone ou e-mail de cliente. Sem a chave, as respostas são calculadas pelo sistema e a tela diz isso.

## Para produção

| Hoje (demonstração) | Em produção |
|---|---|
| Semente no navegador | Banco Postgres por cliente, com regra de acesso por linha ([ACESSO.md](ACESSO.md)) |
| Mudanças no `localStorage` | Gravação no banco, com registro de quem fez |
| Escolher o perfil sem senha | Login com e-mail e senha forte ou link mágico, e segundo fator para a equipe E‑Company |
| Integrações simuladas | Conectores por cliente: plataforma da loja, Meta, Google, WhatsApp Cloud API, e-mail, emissor de nota |
| Automações calculadas na hora | Rotinas agendadas no servidor, com fila e aprovação do dono antes de enviar |

A interface de `repo.ts` (`banco`, `criar`, `alterar`, `remover`, `registrar`) é o ponto de troca: as telas não sabem de onde vem o dado.

## Segurança já aplicada

- Política de conteúdo (CSP) estrita, sem script de terceiros: `vercel.json`.
- Leitura da NF-e recusa DTD e entidades (sem XXE) e tem limite de tamanho.
- A função da IA aceita só a origem do próprio painel, limita o tamanho do pedido e o número de perguntas por hora, e trata o conteúdo da loja como dado, não como instrução.
- A chave da IA fica só na variável de ambiente da Vercel.
