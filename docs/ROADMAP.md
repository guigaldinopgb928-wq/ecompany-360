# Próximas etapas

## Feito

- Demonstração com 34 telas, 4 lojas fictícias e 9 perfis.
- Banco, login, lojas, pessoas, permissões no servidor e registro do que cada um fez.
- Cadastro e importação por planilha de tudo o que as telas usam; pedido que baixa estoque e entra no caixa; NF-e pelo XML.
- Campanhas, cobrança, avaliações e follow-up com a mensagem pronta e um clique por pessoa.
- 55 testes automáticos.

Cada etapa abaixo termina com o painel funcionando para um cliente real antes de a próxima começar.

## 1. Conta mais segura

- Segundo fator para a equipe E‑Company.
- Recuperar a senha por e-mail (hoje o administrador gera uma senha provisória).

## 2. Caixa e notas com menos trabalho

- Importar o extrato do banco (arquivo OFX) e conciliar com as contas.
- Notas do fornecedor lidas da caixa de e-mail ou com o certificado da loja.

## 3. Loja virtual e anúncios (plano Ecom)

- Conector da plataforma da loja (Nuvemshop, Shopify, Tray ou WooCommerce, conforme o cliente): pedidos, clientes, funil.
- Meta Ads e Google Ads em modo leitura: gasto, compras e retorno por campanha, todo dia.
- Conferência de Pixel e GA4 contra os pedidos da plataforma.
- O relatório semanal passa a ser gerado sozinho e revisado pela especialista antes de ir para o cliente.

## 4. Relacionamento e atendimento (plano Performance)

- WhatsApp Cloud API: modelos de mensagem aprovados pela Meta, envio só para quem aceitou, descadastro respeitado.
- E-mail com domínio autenticado da loja.
- Automações enviando pelo servidor, com fila e aprovação do dono antes de cada envio em massa.
- Caixa única de conversas com a IA respondendo dúvidas de pedido e de produto e passando para a equipe quando não sabe.

## 5. IA e inteligência (plano AI Master)

- Ligar o Assistente E (chave da Anthropic no projeto, limite de uso por loja, custo acompanhado por mês).
- Buscas do site entrando sozinhas no garimpo de produtos.
- Prospecção com a API do Google Places, que cobra por busca: custo mostrado antes de cada pesquisa.
- Revisão da tela de impostos a cada decisão nova da reforma ([REFORMA-TRIBUTARIA.md](REFORMA-TRIBUTARIA.md)).

## Sempre

- Nada de dado pessoal de cliente fora do sistema, nem para a IA.
- Toda integração começa em modo leitura; gravar na plataforma do cliente só com a aprovação dele.
- Testes antes de publicar; registro de quem fez cada mudança.
