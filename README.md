# E‑Company 360

O sistema em que a E‑Company entrega o seu serviço para e-commerces e lojas de varejo: **estoque, notas fiscais, vendas do site, anúncios, financeiro, impostos da reforma de 2027, campanhas, atendimento e automações num painel só**, com a marca da E‑Company.

Cada loja vê só as áreas do plano que contratou. A E‑Company vê todas as lojas que atende.

> **Estado atual (v1.0.0):** sistema completo, com servidor, banco de dados e login. Cada loja tem os próprios dados e cada pessoa vê só o que o cargo e o plano permitem. A tela de entrada também abre uma **demonstração com dados fictícios**, sem senha. Os dados entram pela tela, por planilha ou pelo XML da nota; as ligações automáticas com serviços de fora estão em [Estado atual](#estado-atual).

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

## Usar com uma loja de verdade

1. **Primeiro acesso.** O administrador abre o link de primeiro acesso, que funciona enquanto não existe nenhuma conta, e escolhe e-mail e senha.
2. **Loja.** Em *Clientes E‑Company → Nova loja*, com o plano e o regime de imposto.
3. **Pessoas.** Em *Usuários e acesso → Nova pessoa*. O sistema gera uma senha provisória, trocada no primeiro login.
4. **Dados.** Produtos, clientes, fornecedores, contas, cobranças, leads, pedidos e resultados de anúncio entram por planilha (CSV do Excel, da plataforma da loja ou do gerenciador de anúncios), com prévia antes de gravar e sem duplicar se o arquivo for importado de novo. Notas entram pelo XML.
5. **Dia a dia.** Um pedido lançado baixa o estoque, entra no caixa e, se for boleto, na régua de cobrança. Cancelar desfaz os três. A tela *Hoje* junta o que precisa de atenção.

Mensagens de WhatsApp saem com um clique por pessoa: o sistema separa quem aceitou receber, escreve o texto e abre a conversa. Nada é enviado sozinho.

## Demonstração

Quatro lojas fictícias, uma em cada plano:

| Loja | Segmento | Plano | Regime |
|---|---|---|---|
| Casa Lume | Decoração e iluminação | AI Master | Lucro Presumido |
| Kairo Suplementos | Suplementos | Performance | Lucro Real |
| Ateliê Bruma | Moda feminina | Ecom | Simples Nacional |
| Empório Serra Azul | Mercearia e empório | Gestão da loja | Simples Nacional |

A primeira tela pergunta com quem entrar. **Trocar de perfil**, no menu lateral, mostra o mesmo sistema do jeito que outra pessoa vê. A demonstração roda inteira no navegador e não toca no banco; **Registro → Recomeçar a demonstração** volta ao início.

## Início rápido

Pré-requisito: Node.js 22 ou mais novo.

```powershell
npm install
npm run build      # confere os tipos e gera a pasta dist
npm run servidor   # API + tela em http://localhost:4710, com um banco de teste em memória
npm test           # 55 testes: servidor, permissões, planilhas, cálculos, impostos, nota fiscal e IA
npm run dev        # tela com recarga automática (usa a API do comando acima)
```

No computador, o primeiro acesso é `http://localhost:4710/#/primeiro-acesso/codigo-local`. Para guardar os dados entre uma execução e outra, defina `BANCO_LOCAL=./.banco`. `?hoje=2027-01-20` no endereço muda o dia da demonstração.

### Publicar

Projeto na Vercel com um banco Postgres (Neon, pelo Marketplace) e estas variáveis:

| Variável | Para quê |
|---|---|
| `DATABASE_URL` | Endereço do banco (a integração preenche) |
| `CHAVE_CIFRA` | Texto aleatório longo, usado para cifrar segredos |
| `CODIGO_PRIMEIRO_ACESSO` | Código do link que cria a primeira conta |
| `ENDERECO_PAINEL` | Endereço público do painel |
| `ANTHROPIC_API_KEY` | Opcional, liga a IA do Assistente E |

As tabelas são criadas sozinhas no primeiro uso.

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
| Servidor, banco, login, lojas, pessoas e registro | Pronto |
| As 34 telas gravando no banco, com permissão conferida no servidor | Pronto |
| Importação por planilha e leitura do XML da NF-e | Pronto |
| WhatsApp e e-mail | Um clique por pessoa: a mensagem abre pronta. Envio automático depende da API oficial do WhatsApp e de um serviço de e-mail |
| Anúncios (Meta e Google) | Pela planilha do gerenciador. Leitura automática depende do acesso às contas |
| Pedidos da loja virtual | Por planilha ou lançados na tela. Entrada automática depende da chave da plataforma |
| Assistente E | Responde com as contas do sistema. Conversa livre com IA depende da chave da Anthropic |
| Simulação da reforma tributária | Pronta, com as datas e alíquotas conferidas em 23/12/2026 e a fonte de cada uma |

O que vem a seguir, em ordem: [docs/ROADMAP.md](docs/ROADMAP.md).

## Documentação

| Documento | Conteúdo |
|---|---|
| [docs/ARQUITETURA.md](docs/ARQUITETURA.md) | Como o código está organizado e por quê |
| [docs/ACESSO.md](docs/ACESSO.md) | Planos, cargos e como o servidor aplica a regra |
| [docs/REFORMA-TRIBUTARIA.md](docs/REFORMA-TRIBUTARIA.md) | O que a tela de impostos afirma e de onde vem cada dado |
| [docs/ROADMAP.md](docs/ROADMAP.md) | Próximas etapas |

## Tecnologia

React 18 · TypeScript (strict) · Vite · CSS próprio · gráficos em SVG próprios · Vitest · Vercel Functions · Postgres (Neon) · Claude API

---

Projeto da [E‑Company](https://ecompany-site-steel.vercel.app). Código público para consulta: ver [LICENSE](LICENSE).
