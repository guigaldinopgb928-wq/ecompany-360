// Reforma tributária do consumo (EC 132/2023, LC 214/2025) aplicada ao varejo.
// Fatos revisados em 23/12/2026, com a fonte de cada um. Datas e alíquotas mudam:
// a tela mostra a data da revisão e pede a conferência do contador antes de qualquer decisão.

import type { ClasseTributaria, Regime } from "./tipos";

export const REVISADO_EM = "2026-12-23";

export type Fonte = { nome: string; url: string; data: string; oficial: boolean };

export const FONTES: Record<string, Fonte> = {
  senadoCbs: { nome: "Senado Notícias: alíquota de 10,5% para a CBS em 2027", url: "https://www12.senado.leg.br/noticias/senado-agora/2026/12/09/aliquota-da-cbs-para-2027-aprovada", data: "2026-12-09", oficial: true },
  resolucao61: { nome: "Resolução do Senado Federal nº 61/2026", url: "https://www2.camara.leg.br/legin/fed/ressen/2026/resolucao-61-10-dezembro-2026-800467-publicacaooriginal-182479-pl.html", data: "2026-12-10", oficial: true },
  adiamento: { nome: "Agência Brasil: Toffoli homologa acordo que adia a reforma em dois meses", url: "https://agenciabrasil.ebc.com.br/economia/noticia/2026-12/toffoli-homologa-acordo-que-adia-reforma-tributaria-em-dois-meses", data: "2026-12-21", oficial: false },
  testes: { nome: "Agência Brasil: governo aceita aumentar o período de testes", url: "https://agenciabrasil.ebc.com.br/economia/noticia/2026-12/governo-aceita-aumentar-periodo-de-testes-da-reforma-tributaria", data: "2026-12-19", oficial: false },
  simples: { nome: "Receita Federal: Simples Nacional 2027, prazos de opção", url: "https://www.gov.br/receitafederal/pt-br/assuntos/noticias/2026/setembro/simples-nacional-2027-entenda-os-novos-prazos-e-faca-sua-escolha-com-consciencia-e-tranquilidade", data: "2026-09", oficial: true },
  transicao: { nome: "Ministério da Fazenda: como será a transição", url: "https://www.gov.br/fazenda/pt-br/acesso-a-informacao/acoes-e-programas/reforma-tributaria/perguntas-e-respostas/como-sera-a-transicao-para", data: "2026", oficial: true },
  lc214: { nome: "Lei Complementar nº 214/2025 (Planalto)", url: "https://www.planalto.gov.br/ccivil_03/leis/lcp/lcp214.htm", data: "2025-01-16", oficial: true },
  split: { nome: "Contábeis: split payment começa a ser implementado em 2027", url: "https://www.contabeis.com.br/noticias/80411/split-payment-comeca-a-ser-implementado-em-2027-veja-o-cronograma/", data: "2026", oficial: false },
  seletivo: { nome: "Alíquotas do Imposto Seletivo em 2027 (MP 1.399/2026), resumo de consultoria", url: "https://apogeu.tech/blog/imposto-seletivo-aliquotas-2027-mp-1399", data: "2026-11", oficial: false },
};

export type Marco = { quando: string; inicio: string; titulo: string; texto: string; fonte: keyof typeof FONTES; destaque?: boolean };

export const LINHA_DO_TEMPO: Marco[] = [
  { quando: "2026", inicio: "2026-01-01", titulo: "Ano de teste", texto: "CBS de 0,9% e IBS de 0,1% destacados na nota, sem cobrança para quem cumpre as obrigações. PIS, Cofins, ICMS e ISS seguem como sempre.", fonte: "transicao" },
  { quando: "jan e fev de 2027", inicio: "2027-01-01", titulo: "Teste prorrogado por dois meses", texto: "Acordo homologado pelo STF em 21/12/2026: PIS, Cofins e IPI continuam valendo até 28 de fevereiro. O adiamento foi tratado como único e improrrogável. A decisão ainda vai ao plenário do STF.", fonte: "adiamento", destaque: true },
  { quando: "1º de março de 2027", inicio: "2027-03-01", titulo: "A CBS passa a ser cobrada", texto: "PIS e Cofins acabam. A CBS entra com alíquota de referência de 10,5% em 2027, com desconto de 0,1 ponto em 2027 e 2028 por causa do IBS de 0,1%. O IPI vai a zero, exceto para produtos da Zona Franca de Manaus. Começa o Imposto Seletivo.", fonte: "senadoCbs", destaque: true },
  { quando: "2º semestre de 2027", inicio: "2027-07-01", titulo: "Split payment, primeira fase", texto: "O imposto passa a ser separado no momento do pagamento, começando de forma facultativa entre empresas (Pix, boleto e transferência). A data exata depende de ato da Receita Federal e do Comitê Gestor do IBS.", fonte: "split" },
  { quando: "2028", inicio: "2028-01-01", titulo: "Mesma regra, nova alíquota", texto: "Segue o modelo de 2027. A alíquota da CBS de 2028 será fixada de novo pelo Senado, a partir de cálculo do TCU.", fonte: "senadoCbs" },
  { quando: "2029 a 2032", inicio: "2029-01-01", titulo: "ICMS e ISS diminuem ano a ano", texto: "ICMS e ISS caem para 90%, 80%, 70% e 60% das alíquotas atuais, e o IBS sobe na mesma medida.", fonte: "transicao" },
  { quando: "2033", inicio: "2033-01-01", titulo: "Sistema novo completo", texto: "ICMS e ISS deixam de existir. Ficam CBS (federal), IBS (estados e municípios) e Imposto Seletivo.", fonte: "transicao" },
];

export const PONTOS_ECOMMERCE: { titulo: string; texto: string; fonte: keyof typeof FONTES }[] = [
  { titulo: "Imposto do lugar de quem compra", texto: "O IBS pertence ao estado e ao município do comprador. Para quem vende pela internet para o Brasil inteiro, a alíquota passa a depender do destino, conforme o IBS cresce a partir de 2029.", fonte: "lc214" },
  { titulo: "Crédito amplo", texto: "Quase tudo o que a empresa compra para operar gera crédito de CBS: mercadoria, frete, embalagem, energia, aluguel de empresa, sistemas e anúncios. Uso pessoal não gera.", fonte: "lc214" },
  { titulo: "Marketplace pode responder pelo imposto", texto: "A plataforma digital responde pelo IBS e pela CBS das vendas feitas por ela quando o vendedor é de fora do país ou não emite nota fiscal eletrônica.", fonte: "lc214" },
  { titulo: "Simples Nacional continua", texto: "A empresa do Simples pode seguir como está ou recolher IBS e CBS pelo regime regular, por semestre. A janela para o 1º semestre de 2027 foi de 1º de setembro a 30 de outubro de 2026. A data da próxima ainda deve ser confirmada.", fonte: "simples" },
  { titulo: "Imposto Seletivo chega pelo custo", texto: "O Imposto Seletivo é cobrado do fabricante ou importador de bebidas alcoólicas, bebidas açucaradas e cigarros. No varejo, ele aparece no preço de compra.", fonte: "seletivo" },
];

export const CHECKLIST: { id: string; titulo: string; detalhe: string; quem: "loja" | "contador" | "e-company" }[] = [
  { id: "ncm", titulo: "Conferir a NCM e a classe de cada produto", detalhe: "Cesta básica (zero), redução de 60% ou alíquota cheia. Produto com classe errada sai com imposto errado na nota.", quem: "contador" },
  { id: "emissor", titulo: "Atualizar o emissor de nota e o sistema da loja", detalhe: "Campos de IBS e CBS na NF-e e na NFC-e. Para quem não é do Simples, o destaque já é exigido em 2026.", quem: "e-company" },
  { id: "precos", titulo: "Rever os preços para 1º de março", detalhe: "A CBS é calculada por fora do preço. Rode a simulação abaixo e ajuste a margem por categoria.", quem: "loja" },
  { id: "simples", titulo: "Decidir o regime do próximo semestre (Simples)", detalhe: "Quem vende para empresas pode ganhar clientes recolhendo IBS e CBS pelo regime regular, porque o comprador aproveita o crédito inteiro.", quem: "contador" },
  { id: "fornecedores", titulo: "Comparar fornecedores pelo custo líquido", detalhe: "Fornecedor do Simples gera menos crédito. O mais barato na nota pode sair mais caro depois do crédito.", quem: "loja" },
  { id: "caixa", titulo: "Preparar o caixa para o split payment", detalhe: "Com o imposto separado na hora do pagamento, o dinheiro do imposto deixa de passar pelo caixa da loja.", quem: "loja" },
  { id: "marketplace", titulo: "Confirmar a regra de cada marketplace", detalhe: "Como cada plataforma vai reter e repassar IBS e CBS, e o que muda no repasse.", quem: "e-company" },
  { id: "seletivo", titulo: "Rever a margem dos produtos com Imposto Seletivo", detalhe: "Bebidas alcoólicas, bebidas açucaradas e cigarros vão chegar mais caros a partir de março.", quem: "loja" },
  { id: "contratos", titulo: "Rever contratos longos", detalhe: "Aluguel, fornecimento e serviços com cláusula de reequilíbrio por mudança de tributo.", quem: "contador" },
];

export const CLASSES: Record<ClasseTributaria, { nome: string; frase: string; fatorCbs: number }> = {
  padrao: { nome: "Alíquota cheia", frase: "Paga a alíquota de referência.", fatorCbs: 1 },
  reduzida60: { nome: "Redução de 60%", frase: "Paga 40% da alíquota (alguns alimentos, higiene e limpeza, medicamentos).", fatorCbs: 0.4 },
  zero: { nome: "Cesta básica · zero", frase: "Alíquota zero de CBS e IBS para os produtos da Cesta Básica Nacional.", fatorCbs: 0 },
  seletivo: { nome: "Com Imposto Seletivo", frase: "Paga CBS normal e o Imposto Seletivo chega embutido no custo.", fatorCbs: 1 },
};

/** Alíquotas do Imposto Seletivo em 2027 (MP 1.399/2026, conferir no Diário Oficial). */
export const SELETIVO_2027: { item: string; aliquota: string }[] = [
  { item: "Bebidas açucaradas", aliquota: "2,6%" },
  { item: "Cervejas", aliquota: "4,2%" },
  { item: "Vinhos", aliquota: "8%" },
  { item: "Demais bebidas alcoólicas", aliquota: "12% a 24%" },
  { item: "Cigarros", aliquota: "66,7% + R$ 3,50 por maço de 20" },
];

export const ALIQUOTAS = {
  cbsReferencia2027: 0.105,
  descontoTransicao: 0.001,
  ibs2027: 0.001,
  pisCofinsPresumido: 0.0365,
  pisCofinsReal: 0.0925,
};
export const cbsEfetiva2027 = () => ALIQUOTAS.cbsReferencia2027 - ALIQUOTAS.descontoTransicao;

export type EntradaSimulacao = {
  regime: Regime;
  faturamentoMes: number;
  /** parte das vendas em cada classe (soma 1) */
  mix: Record<ClasseTributaria, number>;
  comprasMes: number; // mercadoria para revenda
  parteComprasSimples: number; // parte das compras feitas de fornecedores do Simples
  despesasComCredito: number; // frete, embalagem, energia, aluguel PJ, sistemas, anúncios
  creditoFornecedorSimples: number; // crédito estimado por real comprado de fornecedor do Simples
};

export type ResultadoSimulacao = {
  hoje: number;
  hojeExplicacao: string;
  debitoCbs: number;
  creditoCbs: number;
  cbs: number;
  ibs: number;
  marco2027: number;
  diferenca: number;
  cargaHoje: number;
  carga2027: number;
  observacao: string;
};

/**
 * Compara o PIS e a Cofins de hoje com a CBS + IBS a partir de 1º/3/2027.
 * Estimativa de ordem de grandeza: usa o faturamento como base nos dois casos e
 * não trata ICMS, substituição tributária nem regimes especiais. Não substitui o contador.
 */
export function simular(e: EntradaSimulacao): ResultadoSimulacao {
  const cbs = cbsEfetiva2027();
  const fatorVendas = e.mix.padrao * 1 + e.mix.seletivo * 1 + e.mix.reduzida60 * 0.4 + e.mix.zero * 0;
  if (e.regime === "simples") {
    const parteDas = 0.155; // parte de PIS e Cofins dentro do DAS no comércio (Anexo I), aproximada
    const das = e.faturamentoMes * 0.068;
    const hoje = das * parteDas;
    return {
      hoje,
      hojeExplicacao: "PIS e Cofins dentro do DAS (cerca de 15% do DAS no comércio).",
      debitoCbs: hoje,
      creditoCbs: 0,
      cbs: hoje,
      ibs: 0,
      marco2027: hoje,
      diferenca: 0,
      cargaHoje: e.faturamentoMes ? hoje / e.faturamentoMes : 0,
      carga2027: e.faturamentoMes ? hoje / e.faturamentoMes : 0,
      observacao:
        "No Simples, a CBS entra no lugar do PIS e da Cofins dentro do DAS e a conta da loja quase não muda. A decisão importante é outra: se a loja vende para empresas, recolher IBS e CBS pelo regime regular dá ao cliente o crédito inteiro. Vale fazer essa conta com o contador antes da próxima janela.",
    };
  }
  const debitoCbs = e.faturamentoMes * fatorVendas * cbs;
  const comprasRegular = e.comprasMes * (1 - e.parteComprasSimples);
  const comprasSimples = e.comprasMes * e.parteComprasSimples;
  const creditoCbs = comprasRegular * fatorVendas * cbs + comprasSimples * e.creditoFornecedorSimples + e.despesasComCredito * cbs;
  const cbsDevida = Math.max(0, debitoCbs - creditoCbs);
  const ibs = Math.max(0, e.faturamentoMes * fatorVendas - (e.comprasMes + e.despesasComCredito) * fatorVendas) * ALIQUOTAS.ibs2027;
  let hoje: number;
  let hojeExplicacao: string;
  if (e.regime === "presumido") {
    hoje = e.faturamentoMes * (1 - e.mix.zero) * ALIQUOTAS.pisCofinsPresumido;
    hojeExplicacao = "PIS 0,65% + Cofins 3% sobre o faturamento, sem crédito (regime cumulativo).";
  } else {
    hoje = Math.max(0, (e.faturamentoMes - e.comprasMes - e.despesasComCredito * 0.5) * (1 - e.mix.zero) * ALIQUOTAS.pisCofinsReal);
    hojeExplicacao = "PIS 1,65% + Cofins 7,6% com crédito das compras e de parte das despesas (não cumulativo).";
  }
  const marco2027 = cbsDevida + ibs;
  const diferenca = marco2027 - hoje;
  const observacao =
    e.regime === "presumido"
      ? diferenca > 0
        ? "No Lucro Presumido a loja paga hoje pouco PIS e Cofins e não tem crédito. Com a CBS, paga a alíquota maior mas desconta o que pagou nas compras. Com margem alta, como a desta loja, a conta sobe: o preço e a margem precisam ser revistos antes de março."
        : "Com a margem desta loja, o crédito das compras compensa a alíquota maior. Ainda assim, confira o preço de cada categoria."
      : diferenca > 0
        ? "No Lucro Real a loja já trabalha com crédito. A diferença vem da alíquota maior e do crédito menor das compras feitas de fornecedores do Simples."
        : "No Lucro Real o crédito amplo de despesas (frete, energia, anúncios) ajuda a CBS a sair menor que o PIS e a Cofins de hoje.";
  return {
    hoje,
    hojeExplicacao,
    debitoCbs,
    creditoCbs,
    cbs: cbsDevida,
    ibs,
    marco2027,
    diferenca,
    cargaHoje: e.faturamentoMes ? hoje / e.faturamentoMes : 0,
    carga2027: e.faturamentoMes ? marco2027 / e.faturamentoMes : 0,
    observacao,
  };
}

/** Custo líquido de uma compra depois do crédito de CBS (a partir de março de 2027). */
export function custoLiquido(preco: number, regimeFornecedor: "simples" | "regular", classe: ClasseTributaria, creditoSimples = 0.012) {
  const credito = regimeFornecedor === "regular" ? preco * cbsEfetiva2027() * CLASSES[classe].fatorCbs : preco * creditoSimples;
  return { credito, liquido: preco - credito };
}

export const NOME_REGIME: Record<Regime, string> = { simples: "Simples Nacional", presumido: "Lucro Presumido", real: "Lucro Real" };
