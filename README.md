# E‑Company 360

O sistema em que a E‑Company entrega o seu serviço para e-commerces e lojas de varejo: **estoque, notas fiscais, vendas do site, anúncios, financeiro, impostos da reforma de 2027, campanhas, atendimento e automações num painel só**, com a marca da E‑Company.

Cada loja vê só as áreas do plano que contratou. A E‑Company vê todas as lojas que atende.

> **Estado atual (v0.1.0):** demonstração navegável com **dados fictícios**, fixados num dia de operação (23/12/2026). As integrações (Meta, Google, plataforma da loja, WhatsApp, e-mail, emissor de nota) ainda são simuladas e passam a ser reais na implantação de cada cliente. O Assistente E responde com cálculos do próprio sistema e já tem a função da IA pronta, desligada até a chave ser configurada. Ver [Estado atual](#estado-atual).

<p>
  <img src="docs/telas/01-hoje.png" width="49%" alt="Tela Hoje: o que aconteceu, o que vence e as tarefas que esperam aprovação">
  <img src="docs/telas/02-relatorio.png" width="49%" alt="Relatório semanal de anúncios, do alcance à venda">
</p>
<p>
  <img src="docs/telas/03-impostos.png" width="49%" alt="Impostos e reforma: linha do tempo e simulação da CBS para a loja">
  <img src="docs/telas/04-acesso.png" width="49%" alt="Usuários e acesso: o que cada cargo vê e edita">
</p>

## Por que existe

Uma loja que vende pela internet costuma operar em seis ou sete sistemas: a plataforma da loja, o gerenciador de anúncios, o Google, uma planilha de estoque, o WhatsApp, o banco e o contador. Os números não conversam, e as tarefas chatas (repor estoque, cobrar, responder, pedir avaliação, avisar do pedido, lançar nota) dependem de alguém lembrar.

O E‑Company 360 junta tudo num lugar e deixa a parte repetitiva com as automações. A pessoa abre o painel e vê o que precisa de atenção hoje, já com o próximo passo.

## O que tem dentro

| Área | Telas | Plano mínimo |
|---|---|---|
| Início | Hoje (resumo e aprovações), Assistente E | Gestão da loja; Assistente no AI Master |
| Loja e estoque | Pedidos, Produtos, Estoque, Notas fiscais (importa o XML da NF-e), Fornecedores | Gestão da loja |
| Vendas e site | Vendas, Funil do site, Clientes (grupos por compra), Pixels e rastreamento | Ecom |
| Anúncios | Anúncios (Meta e Google, medidos em venda), Relatório semanal | Ecom |
| Financeiro | Caixa e contas, Lucro e DRE, Cobrança, Impostos e reforma | Gestão da loja a AI Master |
| Marketing | Campanhas no WhatsApp, E-mail, Cupons, Reativação, Avaliações, Avisos do pedido, Conteúdo | Performance; Conteúdo no AI Master |
| Comercial | Leads e follow-up, Prospecção, Agenda | Performance; Prospecção no AI Master |
| Atendimento | Caixa única de conversas, Automações | Performance |
| Inteligência | Garimpo de produtos (o que vender e de quem comprar) | AI Master |
| E‑Company | Clientes, Implantação, Usuários e acesso, Registro | Só a equipe E‑Company |

São 34 telas. Os planos são cumulativos: cada um inclui tudo do anterior.

| Plano | O que libera |
|---|---|
| Gestão da loja | Estoque, notas, pedidos, fornecedores e o caixa da loja |
| Ecom | Mais vendas do site, anúncios, pixels, clientes e relatório semanal |
| Performance | Mais WhatsApp, e-mail, cupons, cobrança, atendimento e automações |
| AI Master | Tudo, com o Assistente E, impostos e reforma, garimpo de produtos e prospecção |

Dentro do plano, o **cargo** de cada pessoa define o que ela vê e edita (dono, gerente, estoque, atendimento, marketing, contador). A E‑Company ainda pode liberar ou desligar uma área avulsa por loja. Regra completa em [docs/ACESSO.md](docs/ACESSO.md).

## Demonstração

Quatro lojas fictícias, uma em cada plano:

| Loja | Segmento | Plano | Regime |
|---|---|---|---|
| Casa Lume | Decoração e iluminação | AI Master | Lucro Presumido |
| Kairo Suplementos | Suplementos | Performance | Lucro Real |
| Ateliê Bruma | Moda feminina | Ecom | Simples Nacional |
| Empório Serra Azul | Mercearia e empório | Gestão da loja | Simples Nacional |

A primeira tela pergunta com quem entrar (o administrador da E‑Company, a especialista, cada dono, o estoque, o atendimento, o contador). **Trocar de perfil**, no menu lateral, volta para essa escolha e mostra o mesmo sistema do jeito que outra pessoa vê. Tudo o que for alterado fica salvo só no navegador; **Registro → Recomeçar a demonstração** volta ao início.

## Início rápido

Pré-requisito: Node.js 20 ou mais novo.

```powershell
npm install
npm run dev        # abre em http://localhost:5173
npm test           # 20 testes: dados, acesso, impostos, nota fiscal e a função da IA
npm run build      # confere os tipos e gera a pasta dist
```

`?hoje=2027-01-20` no endereço muda o dia da demonstração.

### Ligar a IA do Assistente E

A função [api/assistente.ts](api/assistente.ts) chama o Claude (modelo `claude-opus-5-6`). Ela só funciona com a variável `ANTHROPIC_API_KEY` configurada no projeto da Vercel (*Settings → Environment Variables*). Sem a variável, a função responde 503 e o painel usa as respostas calculadas, marcadas assim na tela.

Para testar no próprio computador, com a [CLI `ant`](https://platform.claude.com/docs/en/cli-sdks-libraries/cli/quickstart):

```powershell
ant auth login     # ou defina ANTHROPIC_API_KEY
```

O painel envia para a IA só números agregados da loja (faturamento, grupos de clientes, campanhas, estoque crítico, buscas sem resultado). Nome, telefone ou e-mail de cliente não saem do sistema. Cada pergunta tem custo por uso na conta da Anthropic.

## Estado atual

| Parte | Situação |
|---|---|
| Telas, cálculos, níveis de acesso | Prontos e testados com dados fictícios |
| Leitura do XML da NF-e | Pronta (sem DTD, limite de tamanho, confere por código de barras) |
| Simulação da reforma tributária | Pronta, com as datas e alíquotas conferidas em 23/12/2026 e a fonte de cada uma |
| Assistente E com IA | Função pronta, desligada até a chave ser configurada |
| Integrações (Meta, Google, plataforma, WhatsApp, e-mail, emissor) | Simuladas; conectadas na implantação de cada cliente |
| Banco de dados e login | Navegador (demonstração); em produção, banco com regra de acesso no servidor |

O que vem a seguir, em ordem: [docs/ROADMAP.md](docs/ROADMAP.md).

## Documentação

| Documento | Conteúdo |
|---|---|
| [docs/ARQUITETURA.md](docs/ARQUITETURA.md) | Como o código está organizado e por quê |
| [docs/ACESSO.md](docs/ACESSO.md) | Planos, cargos e a regra de acesso no banco para produção |
| [docs/REFORMA-TRIBUTARIA.md](docs/REFORMA-TRIBUTARIA.md) | O que a tela de impostos afirma e de onde vem cada dado |
| [docs/ROADMAP.md](docs/ROADMAP.md) | Próximas etapas |

## Tecnologia

React 18 · TypeScript (strict) · Vite · CSS próprio · gráficos em SVG próprios · Vitest · Vercel Functions · Claude API

---

Projeto da [E‑Company](https://ecompany-site-steel.vercel.app). Código público para consulta: ver [LICENSE](LICENSE).
