// Assistente E. Com a IA ligada (variável ANTHROPIC_API_KEY na hospedagem), a pergunta vai para
// /api/assistente junto com um resumo dos números da loja. Sem a chave (como nesta demonstração),
// as respostas são calculadas aqui, pelas mesmas funções das telas, e a tela diz isso.

import { diasEntre, mesDe, pct, reais0, semAcento, somarDias, soma } from "./base";
import { alertasAnuncios, anterior, contarGrupos, derivados, diasDe, dre, fichasClientes, fichasEstoque, funil, GRUPOS, periodo, periodoAnuncios, rankingProdutos, resumoVendas, totais } from "./calculos";
import { cbsEfetiva2027, NOME_REGIME, simular } from "./impostos";
import type { Banco } from "./tipos";

export type Resposta = { texto: string[]; numeros?: { rotulo: string; valor: string }[]; links?: { modulo: string; rotulo: string }[]; fonte: "calculo" | "ia" };

export const SUGESTOES = [
  "Como foram as vendas esta semana?",
  "Onde estou perdendo clientes?",
  "Qual campanha devo cortar?",
  "O que preciso repor?",
  "Quanto estou lucrando este mês?",
  "O que muda com a reforma tributária?",
  "Que produto eu deveria começar a vender?",
  "Vou bater a meta do mês?",
];

type Intencao = { id: string; palavras: string[]; responder: (b: Banco, hoje: string) => Resposta };

const R = (texto: string[], extra: Omit<Resposta, "texto" | "fonte"> = {}): Resposta => ({ texto, fonte: "calculo", ...extra });

const INTENCOES: Intencao[] = [
  {
    id: "meta",
    palavras: ["meta", "bater", "objetivo", "projecao", "fechar o mes"],
    responder: (b, hoje) => {
      const mes = mesDe(hoje);
      const inicio = `${mes}-01`;
      const feito = resumoVendas(b, { de: inicio, ate: hoje }).faturamento;
      const dias = diasEntre(inicio, hoje) + 1;
      const fim = new Date(Number(mes.slice(0, 4)), Number(mes.slice(5, 7)), 0).getDate();
      const proj = (feito / dias) * fim;
      const meta = b.loja.metaMensal;
      if (!meta) return R([`Até agora o mês fez ${reais0(feito)}, e no ritmo atual fecha perto de ${reais0(proj)}. A loja ainda não tem meta: defina em Lucro e DRE, no botão Ajustar meta.`], { links: [{ modulo: "lucro", rotulo: "Abrir Lucro e DRE" }] });
      return R(
        [
          `Até agora o mês fez ${reais0(feito)}, ${pct(feito / meta, 0)} da meta de ${reais0(meta)}.`,
          proj >= meta
            ? `No ritmo atual o mês fecha perto de ${reais0(proj)}: a meta vem, com folga de ${reais0(proj - meta)}.`
            : `No ritmo atual o mês fecha perto de ${reais0(proj)}. Faltam ${reais0(meta - proj)}: dá ${reais0((meta - feito) / Math.max(1, fim - dias))} por dia até o fim do mês.`,
        ],
        { numeros: [{ rotulo: "Feito no mês", valor: reais0(feito) }, { rotulo: "Projeção", valor: reais0(proj) }, { rotulo: "Meta", valor: reais0(meta) }], links: [{ modulo: "lucro", rotulo: "Ver metas e lucro" }] },
      );
    },
  },
  {
    id: "vendas",
    palavras: ["venda", "vendas", "faturamento", "faturei", "vendi", "semana", "pedidos"],
    responder: (b, hoje) => {
      const p = periodo(hoje, 7);
      const a = resumoVendas(b, p);
      const z = resumoVendas(b, anterior(p));
      const top = rankingProdutos(b, p)[0];
      if (!a.pedidos && !z.pedidos) return R(["Não há pedidos nas últimas duas semanas. Lance ou importe os pedidos para eu acompanhar as vendas."], { links: [{ modulo: "pedidos", rotulo: "Abrir Pedidos" }] });
      const v = z.faturamento ? a.faturamento / z.faturamento - 1 : 0;
      return R(
        [
          `Nos últimos 7 dias foram ${reais0(a.faturamento)} em ${a.pedidos} pedidos${z.faturamento ? `, ${v >= 0 ? "alta" : "queda"} de ${pct(Math.abs(v), 0)} sobre os 7 dias anteriores` : ". Nos 7 dias anteriores não houve venda"}.`,
          `O ticket médio ficou em ${reais0(a.ticket)} e ${a.novos} pedidos vieram de clientes novos.${top ? ` O produto que mais faturou foi ${top.produto.nome} (${reais0(top.receita)}).` : ""}`,
        ],
        { numeros: [{ rotulo: "Faturamento", valor: reais0(a.faturamento) }, { rotulo: "Pedidos", valor: String(a.pedidos) }, { rotulo: "Ticket médio", valor: reais0(a.ticket) }], links: [{ modulo: "vendas", rotulo: "Abrir Vendas" }] },
      );
    },
  },
  {
    id: "perdendo",
    palavras: ["perdendo", "perco", "desiste", "abandon", "carrinho", "sumiram", "sumido", "churn"],
    responder: (b, hoje) => {
      const texto: string[] = [];
      const links: Resposta["links"] = [];
      if (b.site.length) {
        const p = periodo(hoje, 30);
        const f = funil(b, p);
        const quedas = f.etapas.slice(1).map((e, i) => ({ de: f.etapas[i], para: e, perda: 1 - e.valor / Math.max(1, f.etapas[i].valor) }));
        const pior = [...quedas].sort((x, y) => y.perda - x.perda)[0];
        const cel = funil(b, p, "celular");
        const pc = funil(b, p, "computador");
        texto.push(`No site, a maior perda é entre "${pior.de.nome.toLowerCase()}" e "${pior.para.nome.toLowerCase()}": ${pct(pior.perda, 0)} não seguem.`);
        texto.push(`No celular a conversão é ${pct(cel.conversao, 1)} e no computador ${pct(pc.conversao, 1)}. Se o celular convertesse como o computador no checkout, seriam ${Math.round(cel.checkout * (pc.compras / Math.max(1, pc.checkout) - cel.compras / Math.max(1, cel.checkout)))} compras a mais no mês.`);
        links.push({ modulo: "funil", rotulo: "Abrir o funil" });
      }
      const g = contarGrupos(fichasClientes(b, hoje));
      texto.push(`Na base, ${g["em-risco"].n} bons clientes estão demorando a voltar e ${g.sumidos.n} já passaram muito do tempo normal. ${GRUPOS["em-risco"].acao}`);
      links.push({ modulo: "reativacao", rotulo: "Abrir Reativação" });
      return R(texto, { links });
    },
  },
  {
    id: "anuncios",
    palavras: ["campanha", "anuncio", "anuncios", "cortar", "pausar", "trafego", "roas", "meta ads", "google ads", "verba"],
    responder: (b, hoje) => {
      if (!b.campanhas.length) return R(["Esta loja não tem campanhas de anúncio ligadas ao sistema."], b.loja.ficticia ? {} : { links: [{ modulo: "anuncios", rotulo: "Importar em Anúncios" }] });
      const p = periodoAnuncios(hoje, 14);
      const lista = b.campanhas.map((c) => ({ c, d: derivados(totais(diasDe(c, p))), t: totais(diasDe(c, p)) })).filter((x) => x.t.gasto > 0);
      if (!lista.length) return R(["Nenhuma campanha teve investimento nos últimos 14 dias. Se elas estão rodando, importe a planilha mais recente do gerenciador."], { links: [{ modulo: "anuncios", rotulo: "Abrir Anúncios" }] });
      if (lista.length === 1) return R([`Nos últimos 14 dias só "${lista[0].c.nome}" teve investimento: ${reais0(lista[0].t.gasto)}, com retorno de ${lista[0].d.roas.toFixed(1).replace(".", ",")} para cada R$ 1.`, ...alertasAnuncios(b, hoje).map((a) => a.detalhe)], { links: [{ modulo: "anuncios", rotulo: "Abrir Anúncios" }] });
      const pior = [...lista].sort((x, y) => x.d.roas - y.d.roas)[0];
      const melhor = [...lista].sort((x, y) => y.d.roas - x.d.roas)[0];
      const alertas = alertasAnuncios(b, hoje);
      return R(
        [
          `Nos últimos 14 dias, a que menos devolve é "${pior.c.nome}": ${reais0(pior.t.gasto)} investidos e retorno de ${pior.d.roas.toFixed(1).replace(".", ",")} para cada R$ 1.`,
          `A melhor é "${melhor.c.nome}", com ${melhor.d.roas.toFixed(1).replace(".", ",")} por R$ 1. Tirar verba da primeira e passar uma parte para a segunda é o movimento mais seguro.`,
          ...alertas.filter((a) => a.tipo === "fadiga").map((a) => a.detalhe),
        ],
        { links: [{ modulo: "anuncios", rotulo: "Abrir Anúncios" }, { modulo: "relatorio", rotulo: "Relatório semanal" }] },
      );
    },
  },
  {
    id: "estoque",
    palavras: ["repor", "estoque", "acabando", "comprar", "falta", "parado", "encalhado"],
    responder: (b, hoje) => {
      const f = fichasEstoque(b, hoje);
      const zerados = f.filter((x) => x.situacao === "zerado");
      const acabando = f.filter((x) => x.situacao === "acabando");
      const parados = f.filter((x) => x.parado);
      return R(
        [
          `${zerados.length} produtos estão zerados e ${acabando.length} acabam antes da próxima entrega do fornecedor.${acabando[0] ? ` O mais urgente é ${acabando.sort((a, z) => a.cobertura - z.cobertura)[0].produto.nome}.` : ""}`,
          `A compra sugerida soma ${reais0(soma([...zerados, ...acabando], (x) => x.sugestao * x.produto.custo))}.`,
          parados.length ? `E ${parados.length} produtos estão parados há mais de 45 dias, com ${reais0(soma(parados, (x) => x.produto.estoque * x.produto.custo))} de custo na prateleira: dá para fazer combo ou oferta.` : "Nenhum produto parado há mais de 45 dias.",
        ],
        { links: [{ modulo: "estoque", rotulo: "Abrir Estoque" }] },
      );
    },
  },
  {
    id: "lucro",
    palavras: ["lucro", "lucrando", "sobra", "dre", "margem", "equilibrio", "despesa"],
    responder: (b, hoje) => {
      const d = dre(b, mesDe(somarDias(hoje, -diasEntre(`${mesDe(hoje)}-01`, hoje) - 1)));
      const atual = dre(b, mesDe(hoje));
      return R(
        [
          `No mês passado fechado, de ${reais0(d.bruta)} vendidos sobraram ${reais0(d.resultado)} (${pct(d.bruta ? d.resultado / d.bruta : 0, 1)}) depois de mercadoria, impostos, taxas, frete, marketing e despesas fixas.`,
          `O ponto de equilíbrio é de ${reais0(d.pontoEquilibrio)} por mês. Este mês, até hoje, a margem de contribuição está em ${pct(atual.pctMC, 1)}.`,
        ],
        { numeros: [{ rotulo: "Vendido", valor: reais0(d.bruta) }, { rotulo: "Sobrou", valor: reais0(d.resultado) }, { rotulo: "Equilíbrio", valor: reais0(d.pontoEquilibrio) }], links: [{ modulo: "lucro", rotulo: "Abrir Lucro e DRE" }] },
      );
    },
  },
  {
    id: "reforma",
    palavras: ["reforma", "imposto", "impostos", "cbs", "ibs", "tribut", "pis", "cofins", "simples", "2027", "seletivo", "split"],
    responder: (b, hoje) => {
      const d = dre(b, mesDe(somarDias(`${mesDe(hoje)}-01`, -1)));
      const mix = { padrao: 0, reduzida60: 0, zero: 0, seletivo: 0 };
      const rk = rankingProdutos(b, periodo(hoje, 90));
      const tot = soma(rk, (x) => x.receita) || 1;
      for (const x of rk) mix[x.produto.classe] += x.receita / tot;
      const r = simular({ regime: b.loja.regime, faturamentoMes: d.bruta, mix, comprasMes: d.cmv, parteComprasSimples: 0.35, despesasComCredito: d.taxas + d.logistica + d.marketing, creditoFornecedorSimples: 0.012 });
      const faltam = diasEntre(hoje, "2027-03-01");
      return R(
        [
          `${faltam > 0 ? `Faltam ${faltam} dias para` : "Desde"} 1º de março de 2027, quando PIS e Cofins acabam e a CBS passa a ser cobrada (referência de 10,5%, ${pct(cbsEfetiva2027(), 1)} na prática em 2027). A data mudou em dezembro: o STF homologou o acordo que adiou a cobrança de janeiro para março.`,
          `A loja está no ${NOME_REGIME[b.loja.regime]}. ${r.observacao}`,
          b.loja.regime === "simples" ? "" : `Na simulação com o último mês, o imposto federal sobre as vendas vai de ${reais0(r.hoje)} para cerca de ${reais0(r.marco2027)} por mês.`,
          "É uma estimativa com os números da loja. Antes de mudar preço ou regime, confirme com o contador.",
        ].filter(Boolean),
        { links: [{ modulo: "impostos", rotulo: "Abrir Impostos e reforma" }] },
      );
    },
  },
  {
    id: "garimpo",
    palavras: ["produto novo", "vender", "comecar a vender", "garimpo", "fornecedor", "tendencia", "o que vender", "lancar"],
    responder: (b) => {
      const sem = b.buscas.filter((x) => x.resultados === 0).slice(0, 3);
      if (!sem.length) return R(["Esta loja não tem busca no site para medir procura. O caminho é olhar os produtos que mais giram e pedir ao fornecedor as variações deles."], { links: [{ modulo: "garimpo", rotulo: "Abrir Garimpo" }] });
      return R(
        [
          `O sinal mais forte vem do próprio site: gente procurando e não achando. Nos últimos 30 dias, "${sem[0].termo}" foi buscado ${sem[0].buscas} vezes sem nenhum resultado${sem[1] ? `, seguido de "${sem[1].termo}" (${sem[1].buscas})` : ""}${sem[2] ? ` e "${sem[2].termo}" (${sem[2].buscas})` : ""}.`,
          "São produtos que o cliente já pediu. Começar por um deles, com poucas unidades, é aposta de risco baixo.",
        ],
        { links: [{ modulo: "garimpo", rotulo: "Abrir Garimpo de produtos" }] },
      );
    },
  },
  {
    id: "cobranca",
    palavras: ["devendo", "deve", "cobranca", "cobrar", "inadimpl", "boleto", "atrasado"],
    responder: (b, hoje) => {
      const v = b.cobrancas.filter((c) => c.status !== "paga" && c.status !== "cancelada" && c.vencimento < hoje);
      if (!v.length) return R(["Nenhuma cobrança vencida hoje."], { links: [{ modulo: "cobranca", rotulo: "Abrir Cobrança" }] });
      return R([`${v.length === 1 ? "1 cobrança vencida soma" : `${v.length} cobranças vencidas somam`} ${reais0(soma(v, (c) => c.valor))}. ${b.loja.ficticia ? "A régua manda lembrete no WhatsApp e segunda via por e-mail, sem constranger o cliente." : "A mensagem de cada uma já está escrita, conforme os dias de atraso: é só abrir e enviar."}`], { links: [{ modulo: "cobranca", rotulo: "Abrir Cobrança" }] });
    },
  },
];

export function responderLocal(pergunta: string, b: Banco, hoje: string): Resposta {
  const p = semAcento(pergunta);
  let melhor: Intencao | undefined;
  let pontos = 0;
  for (const i of INTENCOES) {
    const n = i.palavras.filter((w) => p.includes(w)).length;
    if (n > pontos) {
      pontos = n;
      melhor = i;
    }
  }
  if (!melhor)
    return R([`${b.loja.ficticia ? "Nesta demonstração eu" : "Eu"} respondo sobre vendas, clientes que você está perdendo, anúncios, estoque, lucro, cobrança, reforma tributária e produtos para vender. Com a IA ligada, a conversa é livre.`], {
      links: [{ modulo: "hoje", rotulo: "Voltar para Hoje" }],
    });
  return melhor.responder(b, hoje);
}

/** Resumo dos números enviado para a IA de verdade, quando ela está ligada. Sem dado pessoal de cliente. */
export function contextoParaIA(b: Banco, hoje: string) {
  const p = periodo(hoje, 30);
  const v = resumoVendas(b, p);
  const g = contarGrupos(fichasClientes(b, hoje));
  return {
    loja: { nome: b.loja.nome, segmento: b.loja.segmento, regime: b.loja.regime, cidade: b.loja.cidade },
    hoje,
    vendas30: { faturamento: Math.round(v.faturamento), pedidos: v.pedidos, ticket: Math.round(v.ticket), novos: v.novos },
    grupos: Object.fromEntries(Object.entries(g).map(([k, x]) => [k, x.n])),
    campanhas: b.campanhas.map((c) => ({ nome: c.nome, ...derivados(totais(diasDe(c, p))), gasto: Math.round(totais(diasDe(c, p)).gasto) })),
    estoqueCritico: fichasEstoque(b, hoje).filter((f) => f.situacao === "zerado" || f.situacao === "acabando").map((f) => f.produto.nome).slice(0, 15),
    buscasSemResultado: b.buscas.filter((x) => !x.resultados).map((x) => x.termo),
  };
}

/** A função responde 503 quando a IA não está ligada: depois da primeira vez, nem tenta de novo nesta visita. */
let iaDesligada = false;

export async function perguntar(pergunta: string, b: Banco, hoje: string): Promise<Resposta> {
  if (iaDesligada) return responderLocal(pergunta, b, hoje);
  try {
    const r = await fetch("/api/assistente", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ pergunta: pergunta.slice(0, 1200), contexto: contextoParaIA(b, hoje) }),
    });
    if (r.status === 503 || r.status === 404 || r.status === 401) iaDesligada = true;
    if (r.ok) {
      const j = (await r.json()) as { texto?: string };
      if (j.texto) return { texto: j.texto.split(/\n{2,}/), fonte: "ia" };
    }
  } catch {
    /* sem servidor: cai no cálculo local */
  }
  return responderLocal(pergunta, b, hoje);
}
