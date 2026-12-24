# Reforma tributária na tela de Impostos

O que a tela **Impostos e reforma** afirma, e de onde vem cada dado. Revisado em **23/12/2026**. Datas e alíquotas ainda podem mudar: a tela mostra a data da revisão e pede a conferência do contador antes de qualquer decisão de preço ou de regime. Não é parecer jurídico nem contábil.

Código: [src/nucleo/impostos.ts](../src/nucleo/impostos.ts). Testes: [testes/impostos.test.ts](../testes/impostos.test.ts).

## Datas

| Quando | O que acontece | Fonte |
|---|---|---|
| 2026 | Ano de teste: CBS de 0,9% e IBS de 0,1% destacados na nota, sem cobrança para quem cumpre as obrigações | Ministério da Fazenda |
| Janeiro e fevereiro de 2027 | Teste prorrogado. PIS, Cofins e IPI seguem até 28/02/2027, por acordo homologado no STF em 21/12/2026 (adiamento tratado como único; a decisão ainda vai ao plenário) | Agência Brasil, 21/12/2026 |
| 1º de março de 2027 | PIS e Cofins acabam e a CBS passa a ser cobrada. IPI a zero, exceto Zona Franca de Manaus. Começa o Imposto Seletivo | Senado Notícias, 09/12/2026 |
| 2º semestre de 2027 | Split payment, primeira fase, facultativa entre empresas; data depende de ato da Receita e do Comitê Gestor do IBS | Contábeis |
| 2028 | Mesma regra de 2027, com nova alíquota fixada pelo Senado a partir do cálculo do TCU | Senado Notícias |
| 2029 a 2032 | ICMS e ISS caem para 90%, 80%, 70% e 60%; o IBS sobe na mesma medida | Ministério da Fazenda |
| 2033 | Ficam só CBS, IBS e Imposto Seletivo | Ministério da Fazenda |

## Alíquotas usadas na simulação

| Item | Valor | Fonte |
|---|---|---|
| CBS de referência em 2027 | 10,5% | Resolução do Senado nº 61/2026 |
| Desconto de transição em 2027 e 2028 | 0,1 ponto (por causa do IBS de 0,1%) | Resolução do Senado nº 61/2026 |
| CBS efetiva em 2027 | 10,4% | cálculo |
| IBS em 2027 | 0,1% | LC 214/2025 |
| PIS e Cofins hoje, Lucro Presumido | 3,65% (cumulativo) | legislação vigente |
| PIS e Cofins hoje, Lucro Real | 9,25% (não cumulativo) | legislação vigente |
| Redução de 60% | paga 40% da alíquota | LC 214/2025 |
| Cesta Básica Nacional | alíquota zero de CBS e IBS | LC 214/2025 |

Imposto Seletivo em 2027 (MP 1.399/2026, resumo de consultoria; conferir no Diário Oficial): bebidas açucaradas 2,6%, cervejas 4,2%, vinhos 8%, demais bebidas alcoólicas 12% a 24%, cigarros 66,7% mais R$ 3,50 por maço.

## Como a simulação calcula

Para cada loja, com os números do último mês. É uma estimativa de ordem de grandeza: usa o faturamento como base nos dois casos e não trata ICMS, substituição tributária nem regimes especiais.

- **Hoje:** PIS e Cofins pelo regime (Presumido sobre o faturamento; Real sobre o faturamento menos os créditos).
- **A partir de março de 2027:** CBS sobre as vendas de cada classe (cheia, redução de 60%, zero), menos o crédito das compras e das despesas que dão crédito (frete, embalagem, energia, aluguel de empresa, sistemas, anúncios).
- **Fornecedor do Simples** gera menos crédito que fornecedor do regime regular. A tela compara o custo líquido dos dois para R$ 100 de compra.
- **Loja do Simples:** a CBS entra no lugar do PIS e da Cofins dentro do DAS e a conta quase não muda. A tela explica a opção de recolher IBS e CBS pelo regime regular e quando ela vale a pena (venda para empresa, que aproveita o crédito).

Os cinco testes conferem: CBS efetiva de 10,4%, a conta do Presumido, o crédito menor do fornecedor do Simples, a loja do Simples sem diferença na conta e o produto de alíquota zero sem débito.

## Fontes

| Fonte | Data | Oficial |
|---|---|---|
| [Senado Notícias: alíquota de 10,5% para a CBS em 2027](https://www12.senado.leg.br/noticias/senado-agora/2026/12/09/aliquota-da-cbs-para-2027-aprovada) | 09/12/2026 | sim |
| [Resolução do Senado Federal nº 61/2026](https://www2.camara.leg.br/legin/fed/ressen/2026/resolucao-61-10-dezembro-2026-800467-publicacaooriginal-182479-pl.html) | 10/12/2026 | sim |
| [Agência Brasil: Toffoli homologa acordo que adia a reforma em dois meses](https://agenciabrasil.ebc.com.br/economia/noticia/2026-12/toffoli-homologa-acordo-que-adia-reforma-tributaria-em-dois-meses) | 21/12/2026 | não (imprensa pública) |
| [Agência Brasil: governo aceita aumentar o período de testes](https://agenciabrasil.ebc.com.br/economia/noticia/2026-12/governo-aceita-aumentar-periodo-de-testes-da-reforma-tributaria) | 19/12/2026 | não (imprensa pública) |
| [Receita Federal: Simples Nacional 2027, prazos de opção](https://www.gov.br/receitafederal/pt-br/assuntos/noticias/2026/setembro/simples-nacional-2027-entenda-os-novos-prazos-e-faca-sua-escolha-com-consciencia-e-tranquilidade) | 09/2026 | sim |
| [Ministério da Fazenda: como será a transição](https://www.gov.br/fazenda/pt-br/acesso-a-informacao/acoes-e-programas/reforma-tributaria/perguntas-e-respostas/como-sera-a-transicao-para) | 2026 | sim |
| [Lei Complementar nº 214/2025](https://www.planalto.gov.br/ccivil_03/leis/lcp/lcp214.htm) | 16/01/2025 | sim |
| [Contábeis: cronograma do split payment](https://www.contabeis.com.br/noticias/80411/split-payment-comeca-a-ser-implementado-em-2027-veja-o-cronograma/) | 2026 | não |
| [Imposto Seletivo 2027 (MP 1.399/2026), resumo de consultoria](https://apogeu.tech/blog/imposto-seletivo-aliquotas-2027-mp-1399) | 11/2026 | não |

## Manutenção

Quando sair uma decisão nova (plenário do STF, ato da Receita, alíquota de 2028), atualizar `FONTES`, `LINHA_DO_TEMPO` e `REVISADO_EM` em `impostos.ts`, rodar `npm test` e atualizar esta página.
