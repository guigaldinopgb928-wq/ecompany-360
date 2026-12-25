// As contas do negócio. Funções puras: recebem o banco e o período, devolvem números.
// As telas, o relatório, as tarefas do dia e o assistente usam as mesmas funções,
// então um número nunca aparece diferente em dois lugares.

import { arred, diasEntre, mesDe, somarDias, soma } from "./base";
import type { Banco, Campanha, Canal, Cliente, MetricaDia, Pedido, Produto } from "./tipos";

export type Periodo = { de: string; ate: string };

export function periodo(hoje: string, dias: number): Periodo {
  return { de: somarDias(hoje, -(dias - 1)), ate: hoje };
}
/** Anúncios: as plataformas fecham o dia seguinte, então o período termina ontem. */
export function periodoAnuncios(hoje: string, dias: number): Periodo {
  return periodo(somarDias(hoje, -1), dias);
}
export function anterior(p: Periodo): Periodo {
  const n = diasEntre(p.de, p.ate) + 1;
  return { de: somarDias(p.de, -n), ate: somarDias(p.de, -1) };
}
export const dentro = (data: string, p: Periodo) => data >= p.de && data <= p.ate;
export const valido = (p: Pedido) => p.status !== "cancelado";

export function pedidosDo(b: Banco, p: Periodo) {
  return b.pedidos.filter((x) => valido(x) && dentro(x.data, p));
}

// ---------- vendas ----------

export function resumoVendas(b: Banco, p: Periodo) {
  const peds = pedidosDo(b, p);
  const faturamento = soma(peds, (x) => x.total);
  const primeiro = primeiraCompraPorCliente(b);
  const novos = peds.filter((x) => primeiro.get(x.clienteId) === x.id).length;
  const custo = soma(peds, (x) => soma(x.itens, (i) => i.custo * i.quantidade));
  const itens = soma(peds, (x) => soma(x.itens, (i) => i.quantidade));
  return {
    faturamento,
    pedidos: peds.length,
    ticket: peds.length ? faturamento / peds.length : 0,
    novos,
    recorrentes: peds.length - novos,
    margemBruta: faturamento ? (soma(peds, (x) => x.subtotal - x.desconto) - custo) / faturamento : 0,
    itens,
    descontos: soma(peds, (x) => x.desconto),
    cancelados: b.pedidos.filter((x) => x.status === "cancelado" && dentro(x.data, p)).length,
  };
}

let cachePrimeira: { b: Banco; n: number; m: Map<string, string> } | null = null;
export function primeiraCompraPorCliente(b: Banco) {
  if (cachePrimeira && cachePrimeira.b === b && cachePrimeira.n === b.pedidos.length) return cachePrimeira.m;
  const m = new Map<string, string>();
  for (const p of b.pedidos) if (valido(p) && !m.has(p.clienteId)) m.set(p.clienteId, p.id);
  cachePrimeira = { b, n: b.pedidos.length, m };
  return m;
}

export function seriePorDia(b: Banco, p: Periodo, f: (x: Pedido) => number = (x) => x.total) {
  const n = diasEntre(p.de, p.ate) + 1;
  const dias = Array.from({ length: n }, (_, i) => somarDias(p.de, i));
  const m = new Map<string, number>(dias.map((d) => [d, 0]));
  for (const x of pedidosDo(b, p)) m.set(x.data, (m.get(x.data) ?? 0) + f(x));
  return dias.map((d) => ({ data: d, valor: m.get(d) ?? 0 }));
}

export function porCanal(b: Banco, p: Periodo) {
  const m = new Map<Canal, { pedidos: number; faturamento: number }>();
  for (const x of pedidosDo(b, p)) {
    const g = m.get(x.canal) ?? { pedidos: 0, faturamento: 0 };
    g.pedidos++;
    g.faturamento += x.total;
    m.set(x.canal, g);
  }
  return [...m].map(([canal, v]) => ({ canal, ...v })).sort((a, z) => z.faturamento - a.faturamento);
}

export const NOME_CANAL: Record<Canal, string> = { site: "Site", loja: "Loja física", whatsapp: "WhatsApp", instagram: "Instagram", marketplace: "Marketplace" };

export function rankingProdutos(b: Banco, p: Periodo) {
  const m = new Map<string, { quantidade: number; receita: number; lucro: number }>();
  for (const x of pedidosDo(b, p))
    for (const i of x.itens) {
      const g = m.get(i.produtoId) ?? { quantidade: 0, receita: 0, lucro: 0 };
      g.quantidade += i.quantidade;
      g.receita += i.preco * i.quantidade;
      g.lucro += (i.preco - i.custo) * i.quantidade;
      m.set(i.produtoId, g);
    }
  const produtos = new Map(b.produtos.map((x) => [x.id, x]));
  return [...m]
    .map(([id, v]) => ({ produto: produtos.get(id)!, ...v }))
    .filter((x) => x.produto)
    .sort((a, z) => z.receita - a.receita);
}

export function porDiaDaSemana(b: Banco, p: Periodo) {
  const nomes = ["Dom", "Seg", "Ter", "Qua", "Qui", "Sex", "Sáb"];
  const v = Array(7).fill(0);
  for (const x of pedidosDo(b, p)) v[new Date(x.data + "T12:00").getDay()] += x.total;
  return nomes.map((nome, i) => ({ nome, valor: v[i] }));
}

// ---------- clientes: grupos por recência, frequência e valor ----------

export type Grupo = "campeoes" | "fieis" | "novos" | "promissores" | "em-risco" | "sumidos" | "perdidos";
export const GRUPOS: Record<Grupo, { nome: string; frase: string; acao: string }> = {
  campeoes: { nome: "Campeões", frase: "Compram muito, com frequência e há pouco tempo.", acao: "Lançamento antecipado, sem desconto." },
  fieis: { nome: "Fiéis", frase: "Voltam sempre. O ticket pode crescer.", acao: "Combo e indicação." },
  novos: { nome: "Novos", frase: "Primeira compra nos últimos 30 dias.", acao: "Boas-vindas e segunda compra." },
  promissores: { nome: "Promissores", frase: "Compraram 1 ou 2 vezes, há pouco tempo.", acao: "Lembrar com produto que combina." },
  "em-risco": { nome: "Em risco", frase: "Eram bons clientes e estão demorando a voltar.", acao: "Mensagem pessoal antes do cupom." },
  sumidos: { nome: "Sumidos", frase: "Passaram muito do tempo normal de recompra.", acao: "Reativação com oferta." },
  perdidos: { nome: "Perdidos", frase: "Uma compra só, há muito tempo.", acao: "Só e-mail, sem insistir." },
};

export type FichaCliente = { cliente: Cliente; pedidos: number; total: number; primeira: string; ultima: string; diasSem: number; ciclo: number; grupo: Grupo; ticket: number };

let cacheFichas: { b: Banco; n: number; hoje: string; f: FichaCliente[] } | null = null;
export function fichasClientes(b: Banco, hoje: string): FichaCliente[] {
  if (cacheFichas && cacheFichas.b === b && cacheFichas.n === b.pedidos.length + b.clientes.length && cacheFichas.hoje === hoje) return cacheFichas.f;
  const agg = new Map<string, { n: number; t: number; pri: string; ult: string }>();
  for (const p of b.pedidos) {
    if (!valido(p)) continue;
    const g = agg.get(p.clienteId);
    if (g) {
      g.n++;
      g.t += p.total;
      if (p.data > g.ult) g.ult = p.data;
      if (p.data < g.pri) g.pri = p.data;
    } else agg.set(p.clienteId, { n: 1, t: p.total, pri: p.data, ult: p.data });
  }
  const totais = [...agg.values()].map((g) => g.t).sort((a, z) => a - z);
  const p80 = totais[Math.floor(totais.length * 0.8)] ?? 0;
  const out: FichaCliente[] = [];
  for (const c of b.clientes) {
    const g = agg.get(c.id);
    if (!g) continue;
    const diasSem = diasEntre(g.ult, hoje);
    const ciclo = g.n > 1 ? Math.max(14, Math.round(diasEntre(g.pri, g.ult) / (g.n - 1))) : 60;
    let grupo: Grupo;
    if (g.n === 1 && diasEntre(g.pri, hoje) <= 30) grupo = "novos";
    else if (diasSem <= ciclo * 1.3 && g.n >= 4 && g.t >= p80) grupo = "campeoes";
    else if (diasSem <= ciclo * 1.5 && g.n >= 3) grupo = "fieis";
    else if (diasSem <= 75 && g.n <= 2) grupo = "promissores";
    else if (g.n >= 3 && diasSem <= ciclo * 3) grupo = "em-risco";
    else if (g.n >= 2 || diasSem <= 200) grupo = "sumidos";
    else grupo = "perdidos";
    out.push({ cliente: c, pedidos: g.n, total: g.t, primeira: g.pri, ultima: g.ult, diasSem, ciclo, grupo, ticket: g.t / g.n });
  }
  cacheFichas = { b, n: b.pedidos.length + b.clientes.length, hoje, f: out };
  return out;
}

export function contarGrupos(f: FichaCliente[]) {
  const m: Record<Grupo, { n: number; total: number }> = { campeoes: { n: 0, total: 0 }, fieis: { n: 0, total: 0 }, novos: { n: 0, total: 0 }, promissores: { n: 0, total: 0 }, "em-risco": { n: 0, total: 0 }, sumidos: { n: 0, total: 0 }, perdidos: { n: 0, total: 0 } };
  for (const x of f) {
    m[x.grupo].n++;
    m[x.grupo].total += x.total;
  }
  return m;
}

// ---------- estoque ----------

export type FichaEstoque = { produto: Produto; vendaDia: number; cobertura: number; sugestao: number; parado: boolean; situacao: "zerado" | "acabando" | "baixo" | "ok" | "excesso" };

export function fichasEstoque(b: Banco, hoje: string): FichaEstoque[] {
  const p30 = periodo(hoje, 30);
  const vend = new Map<string, number>();
  const ultimaVenda = new Map<string, string>();
  for (const x of b.pedidos) {
    if (!valido(x)) continue;
    for (const i of x.itens) {
      if (dentro(x.data, p30)) vend.set(i.produtoId, (vend.get(i.produtoId) ?? 0) + i.quantidade);
      const u = ultimaVenda.get(i.produtoId);
      if (!u || x.data > u) ultimaVenda.set(i.produtoId, x.data);
    }
  }
  const forn = new Map(b.fornecedores.map((f) => [f.id, f]));
  return b.produtos.map((produto) => {
    const vendaDia = (vend.get(produto.id) ?? 0) / 30;
    const cobertura = vendaDia > 0 ? produto.estoque / vendaDia : produto.estoque > 0 ? 999 : 0;
    const prazo = forn.get(produto.fornecedorId)?.prazoDias ?? 7;
    const alvo = Math.ceil(vendaDia * (prazo + 21)) + produto.minimo;
    const sugestao = Math.max(0, alvo - produto.estoque);
    const u = ultimaVenda.get(produto.id);
    const parado = produto.estoque > 0 && (!u || diasEntre(u, hoje) > 45);
    let situacao: FichaEstoque["situacao"] = "ok";
    if (produto.estoque <= 0) situacao = "zerado";
    else if (vendaDia > 0 && cobertura <= prazo + 2) situacao = "acabando";
    else if (produto.estoque < produto.minimo) situacao = "baixo";
    else if (cobertura > 120) situacao = "excesso";
    return { produto, vendaDia, cobertura, sugestao: situacao === "ok" || situacao === "excesso" ? 0 : sugestao, parado, situacao };
  });
}

// ---------- anúncios ----------

export type Totais = { gasto: number; impressoes: number; alcance: number; cliques: number; conversas: number; carrinhos: number; compras: number; receita: number };
export function totais(dias: MetricaDia[]): Totais {
  const t: Totais = { gasto: 0, impressoes: 0, alcance: 0, cliques: 0, conversas: 0, carrinhos: 0, compras: 0, receita: 0 };
  for (const d of dias) {
    t.gasto += d.gasto;
    t.impressoes += d.impressoes;
    t.alcance += d.alcance;
    t.cliques += d.cliques;
    t.conversas += d.conversas;
    t.carrinhos += d.carrinhos;
    t.compras += d.compras;
    t.receita += d.receita;
  }
  return t;
}
export const derivados = (t: Totais) => ({
  roas: t.gasto ? t.receita / t.gasto : 0,
  cpa: t.compras ? t.gasto / t.compras : 0,
  ctr: t.impressoes ? t.cliques / t.impressoes : 0,
  cpc: t.cliques ? t.gasto / t.cliques : 0,
  cpm: t.impressoes ? (t.gasto / t.impressoes) * 1000 : 0,
  custoConversa: t.conversas ? t.gasto / t.conversas : 0,
});

export function diasDe(c: Campanha, p: Periodo) {
  return c.dias.filter((d) => dentro(d.data, p));
}

/** Retorno mínimo para o anúncio se pagar: R$ 1 ÷ o que sobra de cada venda depois do custo da mercadoria, do imposto e das taxas. */
export function roasMinimo(b: Banco, hoje: string) {
  const r = resumoVendas(b, periodo(hoje, 30));
  const aliq = b.loja.regime === "simples" ? 0.068 : b.loja.regime === "presumido" ? 0.1265 : 0.098;
  return 1 / Math.max(0.08, r.margemBruta - aliq - 0.05);
}

export type Alerta = { campanhaId: string; tipo: "fadiga" | "cpa-alto" | "escalar"; titulo: string; detalhe: string };

export function alertasAnuncios(b: Banco, hoje: string): Alerta[] {
  const p14 = periodoAnuncios(hoje, 14);
  const ant = anterior(p14);
  // média das campanhas que buscam cliente novo: marca e remarketing rendem sempre mais e distorcem a comparação
  const geral = derivados(totais(b.campanhas.filter((c) => c.objetivo !== "remarketing" && c.objetivo !== "pesquisa").flatMap((c) => diasDe(c, p14))));
  const minimo = roasMinimo(b, hoje);
  const v = (x: number) => x.toFixed(1).replace(".", ",");
  const out: Alerta[] = [];
  for (const c of b.campanhas.filter((x) => x.status === "ativa")) {
    const a = derivados(totais(diasDe(c, p14)));
    const z = derivados(totais(diasDe(c, ant)));
    if (c.frequencia >= 3.5 && z.ctr > 0 && a.ctr < z.ctr * 0.85 && c.objetivo !== "remarketing")
      out.push({ campanhaId: c.id, tipo: "fadiga", titulo: `Criativo cansado em "${c.nome}"`, detalhe: `Frequência ${c.frequencia.toLocaleString("pt-BR")} e taxa de clique ${Math.round((1 - a.ctr / z.ctr) * 100)}% menor que nas duas semanas anteriores. Hora de trocar o criativo.` });
    if (a.roas > 0 && a.roas < minimo * 1.1 && c.objetivo !== "conversas")
      out.push({ campanhaId: c.id, tipo: "cpa-alto", titulo: a.roas < minimo ? `"${c.nome}" está dando prejuízo` : `"${c.nome}" está no limite do prejuízo`, detalhe: `Retorno de ${v(a.roas)} para cada R$ 1 nas duas últimas semanas. Com a margem da loja, o anúncio só se paga acima de ${v(minimo)}. Reduzir a verba e trocar o público antes de voltar a investir.` });
    if (a.roas > geral.roas * 1.4 && a.roas > minimo * 2 && c.objetivo !== "pesquisa" && c.objetivo !== "remarketing")
      out.push({ campanhaId: c.id, tipo: "escalar", titulo: `"${c.nome}" aguenta mais verba`, detalhe: `Retorno de ${v(a.roas)} por R$ 1, contra ${v(geral.roas)} da média das campanhas de venda. Subir 20% da verba a cada 3 dias, olhando o custo por compra.` });
  }
  return out;
}

/** Projeção simples com retorno decrescente: cada real a mais rende um pouco menos. */
export function projetar(gastoAtual: number, receitaAtual: number, gastoNovo: number) {
  if (gastoAtual <= 0) return 0;
  const elasticidade = 0.78;
  return receitaAtual * Math.pow(gastoNovo / gastoAtual, elasticidade);
}

// ---------- funil do site ----------

export function funil(b: Banco, p: Periodo, dispositivo?: "celular" | "computador") {
  const dias = b.site.filter((d) => dentro(d.data, p) && (!dispositivo || d.dispositivo === dispositivo));
  const t = {
    visitas: soma(dias, (d) => d.visitas),
    produto: soma(dias, (d) => d.produto),
    carrinho: soma(dias, (d) => d.carrinho),
    checkout: soma(dias, (d) => d.checkout),
    compras: soma(dias, (d) => d.compras),
  };
  const etapas = [
    { id: "visitas", nome: "Entraram no site", valor: t.visitas },
    { id: "produto", nome: "Viram um produto", valor: t.produto },
    { id: "carrinho", nome: "Puseram no carrinho", valor: t.carrinho },
    { id: "checkout", nome: "Começaram a pagar", valor: t.checkout },
    { id: "compras", nome: "Compraram", valor: t.compras },
  ];
  return { ...t, etapas, conversao: t.visitas ? t.compras / t.visitas : 0 };
}

// ---------- lucro e DRE ----------

export function dre(b: Banco, mes: string) {
  const peds = b.pedidos.filter((p) => valido(p) && mesDe(p.data) === mes);
  const bruta = soma(peds, (p) => p.subtotal + p.frete);
  const descontos = soma(peds, (p) => p.desconto);
  const lanc = b.lancamentos.filter((l) => l.tipo === "saida" && mesDe(l.vencimento) === mes);
  const porCat = (cat: string) => soma(lanc.filter((l) => l.categoria === cat), (l) => l.valor);
  const regime = b.loja.regime;
  const receitaLiquidaBase = bruta - descontos;
  const aliq = regime === "simples" ? 0.068 : regime === "presumido" ? 0.1265 : 0.098;
  const impostos = arred(receitaLiquidaBase * aliq);
  const receitaLiquida = receitaLiquidaBase - impostos;
  const cmv = soma(peds, (p) => soma(p.itens, (i) => i.custo * i.quantidade));
  const taxas = porCat("Taxas");
  const logistica = porCat("Logística");
  const marketing = porCat("Marketing");
  const margemContribuicao = receitaLiquida - cmv - taxas - logistica - marketing;
  const fixas = porCat("Ocupação") + porCat("Pessoas") + porCat("Serviços");
  const depreciacao = arred(b.loja.custoFixoMensal * 0.025);
  const resultado = margemContribuicao - fixas - depreciacao;
  const pctMC = bruta ? margemContribuicao / bruta : 0;
  const pontoEquilibrio = pctMC > 0 ? (fixas + depreciacao) / pctMC : 0;
  return { mes, pedidos: peds.length, bruta, descontos, impostos, receitaLiquida, cmv, taxas, logistica, marketing, margemContribuicao, fixas, depreciacao, resultado, pctMC, pontoEquilibrio, aliquotaUsada: aliq };
}

export function lucroPorProduto(b: Banco, p: Periodo) {
  return rankingProdutos(b, p)
    .map((x) => ({ ...x, margem: x.receita ? x.lucro / x.receita : 0 }))
    .sort((a, z) => z.lucro - a.lucro);
}

// ---------- caixa ----------

/** Loja de verdade: o que já entrou e saiu, mais o acerto com o saldo do banco. Conta vencida e não paga pesa já no primeiro dia. */
function saldoReal(b: Banco, hoje: string, dias: number) {
  const mais = (l: Banco["lancamentos"][number]) => (l.tipo === "entrada" ? l.valor : -l.valor);
  const abertos = b.lancamentos.filter((l) => !l.pagoEm);
  let saldo = saldoHoje(b, hoje);
  return Array.from({ length: dias + 1 }, (_, i) => {
    const d = somarDias(hoje, i);
    saldo += soma(abertos.filter((l) => (i ? l.vencimento === d : l.vencimento <= d)), mais);
    return { data: d, valor: arred(saldo) };
  });
}
/** Quanto a loja tem agora, pelo que foi lançado como pago ou recebido. */
export const saldoHoje = (b: Banco, hoje: string) => arred((b.loja.saldoAjuste ?? 0) + soma(b.lancamentos.filter((l) => l.pagoEm && l.pagoEm <= hoje), (l) => (l.tipo === "entrada" ? l.valor : -l.valor)));

export function saldoProjetado(b: Banco, hoje: string, dias = 30) {
  if (!b.loja.ficticia) return saldoReal(b, hoje, dias);
  const pagos = b.lancamentos.filter((l) => l.pagoEm && l.pagoEm <= hoje);
  let saldo = 18000 + soma(pagos.filter((l) => l.pagoEm! >= somarDias(hoje, -60)), (l) => (l.tipo === "entrada" ? l.valor : -l.valor)) * 0.25;
  saldo = Math.max(9000, saldo);
  const serie: { data: string; valor: number }[] = [];
  for (let i = 0; i <= dias; i++) {
    const d = somarDias(hoje, i);
    const doDia = b.lancamentos.filter((l) => !l.pagoEm && l.vencimento === d);
    saldo += soma(doDia, (l) => (l.tipo === "entrada" ? l.valor : -l.valor));
    serie.push({ data: d, valor: arred(saldo) });
  }
  return serie;
}

// ---------- utilidades para o resto do sistema ----------

const indices = new WeakMap<Banco, { clientes: Map<string, Cliente>; produtos: Map<string, Produto> }>();
function indice(b: Banco) {
  let i = indices.get(b);
  if (!i) {
    i = { clientes: new Map(b.clientes.map((c) => [c.id, c])), produtos: new Map(b.produtos.map((c) => [c.id, c])) };
    indices.set(b, i);
  }
  return i;
}
export function cliente(b: Banco, id: string) {
  return indice(b).clientes.get(id);
}
export function produto(b: Banco, id: string) {
  return indice(b).produtos.get(id);
}
