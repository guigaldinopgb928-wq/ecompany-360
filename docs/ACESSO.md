# Níveis de acesso

Duas camadas decidem o que cada pessoa vê, sempre juntas:

1. **O plano da loja** libera as áreas (nível 1 a 4, cumulativo). A E‑Company pode liberar uma área a mais (`extras`) ou desligar uma área do plano (`desligados`) para uma loja específica.
2. **O cargo da pessoa** define o que ela vê e o que edita dentro do que o plano libera.

O administrador da E‑Company vê e edita tudo, de todas as lojas, inclusive o que está fora do plano (para configurar e dar suporte).

A regra está em [src/nucleo/acesso.ts](../src/nucleo/acesso.ts) e vale nos dois lados: **a tela esconde, o servidor barra.** Está coberta por [testes/acesso.test.ts](../testes/acesso.test.ts) e, com banco de verdade, por [testes/servidor.test.ts](../testes/servidor.test.ts).

## Planos

| Nível | Plano | Áreas |
|---|---|---|
| 1 | Gestão da loja | Hoje, Pedidos, Produtos, Estoque, Notas fiscais, Fornecedores, Caixa e contas |
| 2 | Ecom | + Vendas, Funil do site, Clientes, Pixels e rastreamento, Anúncios, Relatório semanal, Lucro e DRE |
| 3 | Performance | + Cobrança, WhatsApp, E-mail, Cupons, Reativação, Avaliações, Avisos do pedido, Leads, Agenda, Atendimento, Automações |
| 4 | AI Master | + Assistente E, Impostos e reforma, Conteúdo, Prospecção, Garimpo de produtos |
| 0 | Equipe E‑Company | Clientes E‑Company, Implantação, Usuários e acesso, Registro |

## Cargos

| Cargo | Vê | Edita |
|---|---|---|
| Administrador E‑Company | Tudo, todas as lojas | Tudo, inclusive planos e usuários |
| Especialista E‑Company | Todas as áreas do plano das lojas que atende; Clientes E‑Company | Áreas do plano; Implantação |
| Dono da loja | Tudo o que o plano libera | Tudo o que o plano libera, inclusive aprovar automações |
| Gerente | Tudo o que o plano libera | Tudo o que o plano libera |
| Estoque | Hoje, Pedidos, Produtos, Estoque, Notas, Fornecedores | Os mesmos, menos Hoje |
| Atendimento | Hoje, Atendimento, Pedidos, Clientes, Avisos, Avaliações, Agenda, Leads | Atendimento, Pedidos, Avaliações, Agenda, Leads |
| Marketing | Hoje, Relatório, Anúncios, Pixels, Funil, Vendas, Clientes, WhatsApp, E-mail, Cupons, Reativação, Conteúdo, Assistente | Anúncios, Pixels, WhatsApp, E-mail, Cupons, Reativação, Conteúdo |
| Contador | Caixa, Lucro e DRE, Impostos, Notas, Fornecedores | Só as simulações de Impostos |

Resultado de `acesso(pessoa, loja, área)`: `editar`, `ver`, `fora-do-plano` (mostra a tela de área bloqueada com o plano que libera) ou `sem-permissao` (a área nem aparece no menu).

## Como o servidor aplica a regra

Toda leitura e toda gravação passam por [servidor/dados.ts](../servidor/dados.ts), que usa as tabelas de [src/nucleo/regras.ts](../src/nucleo/regras.ts):

- **Leitura.** Cada coleção (pedidos, clientes, contas…) lista as áreas em que aparece. A pessoa só recebe a coleção se vê pelo menos uma dessas áreas. O estoque, por exemplo, nunca recebe as contas da loja, nem escondidas.
- **Contato de cliente.** Quem não tem a área Clientes recebe só o nome. Telefone, e-mail, aniversário e marcadores são retirados no servidor.
- **Gravação.** Cada coleção lista as áreas que podem alterar. Campo desconhecido é descartado, tipo errado é recusado, e o que chega fora da permissão é negado inteiro.
- **Outra loja.** O código da loja vem do pedido, mas o servidor confere se a pessoa pertence a ela antes de qualquer consulta.

### Exceções, e por que existem

| Quem | Pode | Por quê |
|---|---|---|
| Quem edita Pedidos | Criar cliente, produto, baixa de estoque, entrada no caixa e boleto | Um pedido lançado mexe em tudo isso de uma vez |
| Quem edita Pedidos ou Cobrança | Marcar como paga a entrada ou o boleto que nasceu do pedido | Confirmar o pagamento é parte do atendimento |
| Quem edita Pedidos | Remover a entrada e o boleto do pedido | Cancelar precisa desfazer o que o pedido criou |
| Quem manda mensagem | Registrar que o cliente não quer mais receber | O pedido de saída vale na hora |

Fora do Financeiro ninguém cria despesa, muda valor de conta nem vê o saldo.

### Contas de acesso

- Só o administrador cria pessoas, lojas e muda planos. A pessoa nova recebe uma senha provisória e só consegue trocá-la até escolher a própria.
- Desligar uma pessoa derruba a sessão dela na hora.
- O registro guarda quem fez o quê e quando. O aplicativo não tem como editar nem apagar uma linha dele.
- Apagar um cliente que já comprou remove os dados pessoais e mantém o pedido, sem nome.
