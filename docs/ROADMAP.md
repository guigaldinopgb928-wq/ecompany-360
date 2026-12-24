# Próximas etapas

Em ordem. Cada etapa termina com o painel funcionando para um cliente real antes de a próxima começar.

## 0. Demonstração (feita)

- 34 telas, 4 lojas fictícias, 9 perfis, níveis de acesso por plano e cargo.
- Leitura de NF-e, simulação da reforma, relatório semanal de anúncios, alertas pelo ponto de equilíbrio.
- Função do Assistente E com IA pronta, desligada.
- 20 testes automáticos.

## 1. Banco e login

- Postgres com a regra de acesso por linha de [ACESSO.md](ACESSO.md) e testes do banco para cada cargo.
- Login com e-mail; segundo fator obrigatório para a equipe E‑Company.
- `repo.ts` passa a ler e gravar no banco. As telas não mudam.
- Registro de tudo o que for aprovado, alterado e enviado, sem apagar.

## 2. Primeira loja real (plano Gestão da loja)

- Importação do catálogo e do estoque atual (planilha ou plataforma).
- Notas fiscais: XML enviado pelo painel ou lido da caixa de e-mail da loja.
- Caixa e contas a partir do extrato (arquivo OFX) ou lançamento manual.

## 3. Loja virtual e anúncios (plano Ecom)

- Conector da plataforma da loja (Nuvemshop, Shopify, Tray ou WooCommerce, conforme o cliente): pedidos, clientes, funil.
- Meta Ads e Google Ads em modo leitura: gasto, compras e retorno por campanha, todo dia.
- Conferência de Pixel e GA4 contra os pedidos da plataforma.
- O relatório semanal passa a ser gerado sozinho e revisado pela especialista antes de ir para o cliente.

## 4. Relacionamento e atendimento (plano Performance)

- WhatsApp Cloud API: modelos de mensagem aprovados pela Meta, envio só para quem aceitou, descadastro respeitado.
- E-mail com domínio autenticado da loja.
- Automações rodando no servidor, com fila e aprovação do dono antes de cada envio em massa.
- Caixa única de conversas com a IA respondendo dúvidas de pedido e de produto e passando para a equipe quando não sabe.

## 5. IA e inteligência (plano AI Master)

- Ligar o Assistente E (chave da Anthropic no projeto, limite de uso por loja, custo acompanhado por mês).
- Garimpo de produtos a partir das buscas reais do site e das cotações dos fornecedores.
- Prospecção com a API do Google Places, que cobra por busca: custo mostrado antes de cada pesquisa.
- Revisão da tela de impostos a cada decisão nova da reforma ([REFORMA-TRIBUTARIA.md](REFORMA-TRIBUTARIA.md)).

## Sempre

- Nada de dado pessoal de cliente fora do sistema, nem para a IA.
- Toda integração começa em modo leitura; gravar na plataforma do cliente só com a aprovação dele.
- Testes antes de publicar; registro de quem fez cada mudança.
