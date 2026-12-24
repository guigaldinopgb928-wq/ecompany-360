// Gera o banco de demonstração de cada loja a partir de uma semente fixa.
// Os dados terminam sempre "hoje", então a demonstração nunca envelhece.
// Nada aqui é dado real: empresas, pessoas, telefones e e-mails são inventados (exemplo.com).

import { arred, diaDaSemana, hashTexto, limitar, mesDe, paraISO, deISO, somarDias, sorteador, type Sorteador } from "./base";
import { EMPRESAS_B2B, NOMES, PERFIS, SOBRENOMES, type PerfilLoja } from "./catalogos";
import type {
  AutomacaoEmail, Agendamento, Avaliacao, Banco, BuscaSite, Campanha, CampanhaMensagem, Canal, Cliente, Cobranca, Conteudo, Conversa,
  Cupom, DiaSite, EmpresaProspectada, EtapaCobranca, FluxoAviso, Fornecedor, Lancamento, Lead, Loja, MetricaDia, Movimento, Nota, Pedido,
  Pixel, Produto, PublicoAnuncios, Recorte,
} from "./tipos";

const DIAS_HISTORICO = 400;

export function lojasDemo(): Loja[] {
  return PERFIS.map((p) => ({ ...p.loja, extras: [], desligados: [], ficticia: true }));
}

function sazonal(iso: string) {
  const d = deISO(iso);
  const m = d.getMonth();
  const dia = d.getDate();
  const meses = [0.82, 0.78, 0.9, 0.92, 1.05, 0.95, 0.9, 0.97, 0.95, 1.0, 1.28, 1.45];
  let f = meses[m];
  if (m === 10 && dia >= 24 && dia <= 30) f *= 1.9; // semana da Black Friday
  if (m === 11 && dia >= 10 && dia <= 22) f *= 1.25; // reta do Natal
  if (m === 11 && dia >= 25) f *= 0.6;
  return f;
}

function fatorSemana(iso: string, perfil: PerfilLoja) {
  const w = diaDaSemana(iso);
  if (!perfil.temSite) return [0.55, 1.0, 0.95, 1.0, 1.05, 1.25, 1.45][w];
  return [0.85, 1.12, 1.08, 1.04, 1.0, 0.92, 0.82][w];
}

function cnpjFicticio(s: Sorteador) {
  const n = () => s.inteiro(0, 9);
  return `${n()}${n()}.${n()}${n()}${n()}.${n()}${n()}${n()}/0001-${n()}${n()}`;
}

function telefoneFicticio(s: Sorteador, ddd = "15") {
  return `(${ddd}) 9${s.inteiro(1000, 9999)}-${s.inteiro(1000, 9999)}`;
}

function nomePessoa(s: Sorteador) {
  return `${s.um(NOMES)} ${s.um(SOBRENOMES)}`;
}

function email(nome: string, s: Sorteador) {
  const base = nome.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/\s+/g, ".");
  return `${base}${s.chance(0.3) ? s.inteiro(1, 99) : ""}@exemplo.com`;
}

export function gerarBanco(lojaId: string, hoje: string): Banco {
  const perfil = PERFIS.find((p) => p.loja.id === lojaId);
  if (!perfil) throw new Error(`Loja desconhecida: ${lojaId}`);
  const s = sorteador(hashTexto(lojaId) ^ 0x9e3779b9);
  const loja: Loja = { ...perfil.loja, extras: [], desligados: [], ficticia: true };
  const inicio = somarDias(hoje, -DIAS_HISTORICO);
  const ddd = perfil.loja.cidade.includes("Campinas") ? "19" : perfil.loja.cidade.includes("Itu") ? "11" : "15";

  // ---------- fornecedores ----------
  const fornecedores: Fornecedor[] = perfil.fornecedores.map((f, i) => ({
    id: `f${i + 1}`,
    nome: f.nome,
    cidade: f.cidade,
    uf: f.uf,
    cnpj: cnpjFicticio(s),
    regime: f.regime,
    categorias: f.categorias,
    prazoDias: f.prazo,
    pedidoMinimo: f.minimo,
    avaliacao: arred(s.entre(3.6, 4.9), 1),
    contato: nomePessoa(s),
  }));

  // ---------- produtos ----------
  const produtos: Produto[] = [];
  let sku = 1000;
  for (const linha of perfil.linhas) {
    const fornecedoresDaLinha = fornecedores.filter((f) => f.categorias.includes(linha.categoria));
    for (const nome of linha.nomes) {
      const preco = arred(Math.round(s.entre(linha.preco[0], linha.preco[1]) * 10) / 10 - (linha.preco[1] > 60 ? 0.1 : 0), 2);
      const margem = s.entre(linha.margem[0], linha.margem[1]);
      const popularidade = Math.pow(s.n(), 1.8) * 10 + 0.4;
      sku += s.inteiro(1, 7);
      produtos.push({
        id: `p${produtos.length + 1}`,
        sku: `${lojaId.slice(0, 2).toUpperCase()}-${sku}`,
        ean: `789${String(s.inteiro(100000000, 999999999))}${s.inteiro(0, 9)}`,
        nome,
        categoria: linha.categoria,
        ncm: linha.ncm,
        classe: linha.classe,
        classeConferida: linha.conferida,
        preco,
        custo: arred(preco * (1 - margem), 2),
        estoque: 0,
        minimo: perfil.temSite ? s.inteiro(3, 10) : s.inteiro(8, 30),
        fornecedorId: (fornecedoresDaLinha.length ? s.um(fornecedoresDaLinha) : fornecedores[0]).id,
        popularidade,
        criadoEm: somarDias(hoje, -s.inteiro(40, DIAS_HISTORICO + 200)),
        ativo: true,
      });
    }
  }
  const pesosProdutos = produtos.map((p) => p.popularidade);

  // ---------- clientes e pedidos ----------
  const clientes: Cliente[] = [];
  const vida: { ate: string; peso: number }[] = [];
  const pedidos: Pedido[] = [];
  const canais = perfil.canais.map((c) => c[0]);
  const pesosCanais = perfil.canais.map((c) => c[1]);
  const cupons: Cupom[] = gerarCupons(s, hoje, perfil);
  const campanhasIds = perfil.campanhas.map((_, i) => `c${i + 1}`);

  const novoCliente = (dia: string, b2b = false): number => {
    const nome = b2b ? s.um(EMPRESAS_B2B) : nomePessoa(s);
    const cli: Cliente = {
      id: `cl${clientes.length + 1}`,
      nome,
      telefone: telefoneFicticio(s, ddd),
      email: email(nome, s),
      cidade: s.pesado(perfil.cidades, perfil.cidades.map((_, i) => (i < 3 ? 6 : 1))),
      origem: b2b ? "Indicação" : s.pesado(["Instagram", "Google", "Indicação", "Loja física", "Marketplace", "WhatsApp"], perfil.temSite ? [30, 26, 12, 10, 12, 10] : [8, 4, 22, 58, 0, 8]),
      criadoEm: dia,
      aceiteWhatsapp: s.chance(0.68),
      aceiteEmail: s.chance(perfil.temSite ? 0.74 : 0.3),
      tipo: b2b ? "empresa" : "consumidor",
      tags: [],
      aniversario: `${String(s.inteiro(1, 12)).padStart(2, "0")}-${String(s.inteiro(1, 28)).padStart(2, "0")}`,
    };
    clientes.push(cli);
    vida.push({ ate: somarDias(dia, Math.round(-Math.log(Math.max(s.n(), 0.001)) * (perfil.temSite ? 210 : 420))), peso: 0.2 + Math.pow(s.n(), 2.4) * 6 });
    return clientes.length - 1;
  };

  // base inicial de clientes antigos
  const baseInicial = perfil.temSite ? 160 : 260;
  for (let i = 0; i < baseInicial; i++) novoCliente(somarDias(inicio, -s.inteiro(10, 500)));
  for (let i = 0; i < 6; i++) novoCliente(somarDias(inicio, -s.inteiro(10, 300)), true);

  let numero = 10230;
  for (let d = 0; d <= DIAS_HISTORICO; d++) {
    const dia = somarDias(inicio, d);
    const crescimento = 0.78 + 0.32 * (d / DIAS_HISTORICO);
    const media = perfil.pedidosDia * sazonal(dia) * fatorSemana(dia, perfil) * crescimento;
    const qtd = d === DIAS_HISTORICO ? Math.round(s.poisson(media) * 0.55) : s.poisson(media);
    for (let k = 0; k < qtd; k++) {
      let ci: number;
      if (s.chance(perfil.novos) || clientes.length < 20) ci = novoCliente(dia);
      else {
        let tent = 0;
        do {
          ci = s.inteiro(0, clientes.length - 1);
          tent++;
        } while (tent < 30 && (vida[ci].ate < dia || clientes[ci].criadoEm > dia || s.n() > vida[ci].peso / 6));
        if (vida[ci].ate < dia || clientes[ci].criadoEm > dia) ci = novoCliente(dia);
      }
      const cli = clientes[ci];
      const canal: Canal = cli.tipo === "empresa" ? "whatsapp" : (s.pesado(canais, pesosCanais) as Canal);
      const nItens = cli.tipo === "empresa" ? s.inteiro(3, 8) : s.inteiro(perfil.itensPedido[0], perfil.itensPedido[1]);
      const itens: Pedido["itens"] = [];
      for (let j = 0; j < nItens; j++) {
        const p = s.pesado(produtos, pesosProdutos);
        if (p.criadoEm > dia) continue;
        const ja = itens.find((x) => x.produtoId === p.id);
        const q = cli.tipo === "empresa" ? s.inteiro(2, 12) : perfil.temSite ? 1 : s.inteiro(1, 3);
        if (ja) ja.quantidade += q;
        else itens.push({ produtoId: p.id, quantidade: q, preco: p.preco, custo: p.custo });
      }
      if (!itens.length) continue;
      const subtotal = arred(itens.reduce((t, i) => t + i.preco * i.quantidade, 0));
      let desconto = 0;
      let cupom: string | undefined;
      const cuponsValidos = cupons.filter((c) => c.validade >= dia && somarDias(c.validade, -60) <= dia && subtotal >= c.minimo);
      if (canal !== "loja" && cuponsValidos.length && s.chance(0.14)) {
        const c = s.um(cuponsValidos);
        cupom = c.codigo;
        desconto = c.tipo === "percentual" ? arred(subtotal * (c.valor / 100)) : c.tipo === "valor" ? c.valor : 0;
      }
      const entrega = canal === "site" || canal === "marketplace" || (canal === "whatsapp" && s.chance(0.6)) || canal === "instagram";
      let frete = entrega ? arred(s.entre(14, 42)) : 0;
      if (cupom && cupons.find((c) => c.codigo === cupom)?.tipo === "frete") {
        desconto = frete;
      }
      if (subtotal > 399 && perfil.temSite) frete = 0;
      const idade = DIAS_HISTORICO - d;
      let status: Pedido["status"] = "entregue";
      if (s.chance(0.028)) status = "cancelado";
      else if (idade === 0) status = s.pesado(["aguardando", "pago", "separando"], [2, 5, 2]);
      else if (idade === 1) status = s.pesado(["pago", "separando", "enviado"], [2, 4, 3]);
      else if (idade <= 4) status = entrega ? s.pesado(["separando", "enviado", "entregue"], [1, 4, 3]) : "entregue";
      else if (idade <= 7 && entrega) status = s.pesado(["enviado", "entregue"], [1, 4]);
      const pagamento: Pedido["pagamento"] =
        canal === "loja" ? s.pesado(["pix", "cartao", "dinheiro"], [40, 48, 12]) : cli.tipo === "empresa" ? "boleto" : s.pesado(["pix", "cartao", "boleto"], [46, 50, 4]);
      const pedido: Pedido = {
        id: `pd${numero}`,
        numero: numero++,
        clienteId: cli.id,
        data: dia,
        hora: canal === "loja" ? s.inteiro(9, 18) : s.pesado([7, 8, 9, 10, 11, 12, 13, 14, 15, 16, 17, 18, 19, 20, 21, 22, 23, 0], [1, 2, 3, 4, 4, 5, 5, 4, 4, 4, 4, 5, 6, 8, 9, 8, 5, 2]),
        canal,
        itens,
        subtotal,
        desconto,
        frete,
        total: arred(subtotal - desconto + frete),
        status,
        pagamento,
        cupom,
        campanhaId: campanhasIds.length && (canal === "site" || canal === "instagram") && s.chance(0.45) ? s.um(campanhasIds) : undefined,
        cidade: cli.cidade,
      };
      pedidos.push(pedido);
      if (cupom) {
        const c = cupons.find((x) => x.codigo === cupom)!;
        if (status !== "cancelado") {
          c.usos++;
          c.receita = arred(c.receita + pedido.total);
          c.descontoDado = arred(c.descontoDado + desconto);
        }
      }
    }
  }

  // ---------- coleção anterior: peças que ficaram na prateleira (sem venda nenhuma no histórico) ----------
  for (const base of [...produtos].sort((a, b) => a.popularidade - b.popularidade).slice(0, 3)) {
    sku += s.inteiro(1, 7);
    produtos.push({
      ...base,
      id: `p${produtos.length + 1}`,
      sku: `${lojaId.slice(0, 2).toUpperCase()}-${sku}`,
      ean: `789${String(s.inteiro(100000000, 999999999))}${s.inteiro(0, 9)}`,
      nome: `${base.nome} · coleção anterior`,
      popularidade: 0,
      criadoEm: somarDias(hoje, -s.inteiro(160, 260)),
    });
  }

  // ---------- estoque atual e movimentos (últimos 60 dias) ----------
  const vendidos60 = new Map<string, number>();
  const movimentos: Movimento[] = [];
  const corte60 = somarDias(hoje, -60);
  for (const p of pedidos) {
    if (p.data < corte60 || p.status === "cancelado") continue;
    for (const i of p.itens) {
      vendidos60.set(i.produtoId, (vendidos60.get(i.produtoId) ?? 0) + i.quantidade);
      movimentos.push({ id: `mv${movimentos.length + 1}`, produtoId: i.produtoId, data: p.data, tipo: "saida", quantidade: i.quantidade, origem: "venda", ref: `#${p.numero}` });
    }
  }
  for (const p of produtos) {
    const porDia = (vendidos60.get(p.id) ?? 0) / 60;
    const cobertura = s.pesado([0, 0.4, 1, 2, 3.5, 7], [6, 10, 22, 30, 22, 10]);
    p.estoque = Math.max(0, Math.round(porDia * 30 * cobertura + (porDia === 0 ? s.inteiro(2, 14) : 0)));
    if (p.estoque > 0 && p.estoque < p.minimo && s.chance(0.3)) p.estoque = p.minimo + s.inteiro(0, 6);
  }
  // alguns produtos parados (sem venda há muito tempo) para o alerta de estoque sem giro
  for (const p of produtos.filter((x) => !vendidos60.get(x.id)).slice(0, 4)) p.estoque += s.inteiro(6, 20);

  // ---------- notas de entrada (90 dias) ----------
  const notas: Nota[] = [];
  let numNota = s.inteiro(18000, 52000);
  for (let d = 90; d >= 0; d -= s.inteiro(2, 5)) {
    const dia = somarDias(hoje, -d);
    const f = s.um(fornecedores);
    const doForn = produtos.filter((p) => p.fornecedorId === f.id && p.popularidade > 0);
    if (!doForn.length) continue;
    const qtdItens = Math.min(doForn.length, s.inteiro(3, 9));
    const escolhidos = s.embaralhar(doForn).slice(0, qtdItens);
    const itens = escolhidos.map((p, idx) => {
      const quantidade = perfil.temSite ? s.inteiro(4, 24) : s.inteiro(12, 60);
      const ajuste = d <= 6 && idx === 0 ? 1.083 : 1;
      const valorUnit = arred(p.custo * ajuste);
      return {
        codigo: `${f.id.toUpperCase()}${s.inteiro(1000, 9999)}`,
        ean: p.ean,
        descricao: p.nome.toUpperCase(),
        ncm: p.ncm.replace(/\./g, ""),
        quantidade,
        unidade: "UN",
        valorUnit,
        total: arred(valorUnit * quantidade),
        produtoId: p.id,
      };
    });
    const valor = arred(itens.reduce((t, i) => t + i.total, 0));
    const pendente = d <= 6;
    const n: Nota = {
      id: `nf${notas.length + 1}`,
      numero: String(numNota++),
      serie: "1",
      chave: chaveFicticia(s, f.uf, dia),
      fornecedorId: f.id,
      emitente: f.nome,
      data: dia,
      valor,
      frete: arred(valor > 3000 ? 0 : s.entre(40, 180)),
      itens,
      status: pendente ? "importada" : "lancada",
      vencimento: somarDias(dia, 28),
    };
    notas.push(n);
    if (!pendente) for (const i of itens) movimentos.push({ id: `mv${movimentos.length + 1}`, produtoId: i.produtoId!, data: dia, tipo: "entrada", quantidade: i.quantidade, origem: "nota", ref: `NF ${n.numero}`, custoUnit: i.valorUnit });
  }
  movimentos.sort((a, b) => (a.data < b.data ? 1 : -1));

  // ---------- site: funil diário e buscas ----------
  const site: DiaSite[] = [];
  const buscas: BuscaSite[] = [];
  if (perfil.temSite) {
    const porDia = new Map<string, number>();
    for (const p of pedidos) if (p.canal === "site") porDia.set(p.data, (porDia.get(p.data) ?? 0) + 1);
    for (let d = 120; d >= 0; d--) {
      const dia = somarDias(hoje, -d);
      const compras = porDia.get(dia) ?? 0;
      for (const disp of ["celular", "computador"] as const) {
        const parte = disp === "celular" ? 0.58 : 0.42;
        const c = Math.round(compras * parte + (s.n() - 0.5));
        const conv = disp === "celular" ? s.entre(0.0085, 0.011) : s.entre(0.019, 0.024);
        const visitas = Math.max(c, Math.round((Math.max(c, 0.6) / conv) * (disp === "celular" ? 1.25 : 1)));
        const produto = Math.round(visitas * s.entre(0.5, 0.58));
        const carrinho = Math.round(visitas * (disp === "celular" ? s.entre(0.07, 0.085) : s.entre(0.08, 0.095)));
        const checkout = Math.max(c, Math.round(carrinho * (disp === "celular" ? s.entre(0.5, 0.56) : s.entre(0.55, 0.62))));
        site.push({ data: dia, dispositivo: disp, visitas, produto, carrinho, checkout, compras: Math.max(0, c) });
      }
    }
    for (const termo of perfil.buscasSemResultado) buscas.push({ termo, buscas: s.inteiro(18, 240), resultados: 0, ultima: somarDias(hoje, -s.inteiro(0, 6)) });
    for (const p of [...produtos].sort((a, b) => b.popularidade - a.popularidade).slice(0, 6))
      buscas.push({ termo: p.nome.split(" ").slice(0, 2).join(" ").toLowerCase(), buscas: s.inteiro(120, 900), resultados: s.inteiro(2, 14), ultima: hoje });
    buscas.sort((a, b) => b.buscas - a.buscas);
  }

  // ---------- anúncios ----------
  const campanhas: Campanha[] = perfil.campanhas.map((c, i) => {
    const iniDias = c.nome.startsWith("Natal") ? 34 : c.nome.startsWith("Lançamento") ? 26 : s.inteiro(95, 300);
    const ini = somarDias(hoje, -iniDias);
    const dias: MetricaDia[] = [];
    const ticket = arred(pedidos.slice(-200).reduce((t, p) => t + p.total, 0) / Math.max(1, Math.min(200, pedidos.length)));
    let resto = 0; // fração de compra que passa para o dia seguinte, para o total do período bater com o retorno
    for (let d = Math.min(iniDias, 90); d >= 1; d--) {
      const dia = somarDias(hoje, -d);
      const f = sazonal(dia) * fatorSemana(dia, perfil);
      const gasto = arred(c.orcamento * s.entre(0.86, 1.02));
      const cpm = c.plataforma === "meta" ? s.entre(14, 26) : s.entre(22, 48);
      const impressoes = Math.round((gasto / cpm) * 1000);
      const ctr = c.objetivo === "pesquisa" ? s.entre(0.06, 0.11) : c.objetivo === "remarketing" ? s.entre(0.018, 0.03) : s.entre(0.009, 0.019);
      // criativo cansando: a campanha de alcance amplo perde CTR nas últimas semanas
      const fadiga = i === 0 && d < 21 ? 1 - (21 - d) * 0.022 : 1;
      const cliques = Math.round(impressoes * ctr * fadiga);
      // a época do ano aumenta a venda da loja, mas o leilão também encarece: o retorno do anúncio quase não muda
      const roasDia = c.roas * s.entre(0.8, 1.2) * (0.92 + 0.08 * f) * (i === 0 && d < 21 ? fadiga : 1);
      const receita = arred(gasto * roasDia);
      const exatas = receita / Math.max(60, ticket * s.entre(0.85, 1.15)) + resto;
      const compras = Math.max(0, Math.floor(exatas));
      resto = exatas - compras;
      dias.push({
        data: dia,
        gasto,
        impressoes,
        alcance: Math.round(impressoes / s.entre(1.6, c.objetivo === "remarketing" ? 4.2 : 2.6)),
        cliques,
        conversas: c.objetivo === "conversas" ? Math.round(cliques * s.entre(0.22, 0.34)) : Math.round(cliques * s.entre(0.005, 0.02)),
        carrinhos: Math.round(cliques * s.entre(0.05, 0.1)),
        compras,
        receita: arred(compras * ticket * s.entre(0.9, 1.1)),
      });
    }
    return {
      id: `c${i + 1}`,
      plataforma: c.plataforma,
      nome: c.nome,
      objetivo: c.objetivo,
      status: "ativa" as const,
      orcamentoDia: c.orcamento,
      inicio: ini,
      dias,
      frequencia: arred(c.objetivo === "remarketing" ? s.entre(3.2, 4.4) : i === 0 ? 3.9 : s.entre(1.4, 2.6), 1),
      publico: c.publico,
      criativos: s.inteiro(3, 9),
    };
  });
  const totalGasto = campanhas.reduce((t, c) => t + c.dias.slice(-30).reduce((x, y) => x + y.gasto, 0), 0);
  const totalCompras = campanhas.reduce((t, c) => t + c.dias.slice(-30).reduce((x, y) => x + y.compras, 0), 0);
  const corta = (rotulos: string[], pesos: number[], conv: number[]): Recorte[] =>
    rotulos.map((rotulo, i) => {
      const parte = pesos[i] / pesos.reduce((a, b) => a + b, 0);
      return { rotulo, gasto: arred(totalGasto * parte), compras: Math.round(totalCompras * parte * conv[i]), alcance: Math.round(totalGasto * parte * s.entre(40, 70)) };
    });
  const publico: PublicoAnuncios = {
    genero: corta(["Mulheres", "Homens"], lojaId === "kairo" ? [42, 58] : [74, 26], lojaId === "kairo" ? [0.9, 1.07] : [1.08, 0.78]),
    idade: corta(["18 a 24", "25 a 34", "35 a 44", "45 a 54", "55 a 64", "65 ou mais"], [9, 31, 29, 18, 9, 4], [0.5, 1.0, 1.18, 1.12, 0.9, 0.62]),
    cidades: corta(perfil.cidades.slice(0, 6), [40, 16, 12, 14, 10, 8], [1.15, 0.95, 0.9, 1.0, 0.85, 0.8]),
    posicionamentos: corta(["Feed do Instagram", "Stories e Reels", "Feed do Facebook", "Rede de pesquisa", "Shopping", "Audience Network"], [30, 28, 12, 10, 14, 6], [1.05, 1.0, 0.7, 1.6, 1.3, 0.2]),
  };

  // ---------- pixels ----------
  const pixels: Pixel[] = perfil.temSite
    ? gerarPixels(s, hoje, site, pedidos, lojaId)
    : [];

  // ---------- financeiro ----------
  const lancamentos = gerarLancamentos(s, hoje, perfil, pedidos, notas, campanhas);

  // ---------- cobranças (clientes empresa, boleto) ----------
  const etapasCobranca: EtapaCobranca[] = [
    { id: "e1", dias: -2, canal: "whatsapp", titulo: "Lembrete antes do vencimento", texto: "Oi, {nome}! Passando para lembrar que o boleto de {valor} da {loja} vence em {vencimento}. Se já pagou, pode ignorar.", ativa: true },
    { id: "e2", dias: 1, canal: "whatsapp", titulo: "Venceu ontem", texto: "Oi, {nome}. O boleto de {valor} venceu ontem. Mandei o link atualizado aqui: {link}. Qualquer coisa, é só responder.", ativa: true },
    { id: "e3", dias: 5, canal: "email", titulo: "Segunda via por e-mail", texto: "Olá, {nome}. Segue a segunda via do boleto de {valor}, vencido em {vencimento}. Se preferir parcelar, responda este e-mail.", ativa: true },
    { id: "e4", dias: 10, canal: "whatsapp", titulo: "Proposta de acordo", texto: "{nome}, podemos dividir os {valor} em duas vezes, sem juros. Quer que eu mande a proposta?", ativa: true },
  ];
  const cobrancas: Cobranca[] = [];
  const empresas = clientes.filter((c) => c.tipo === "empresa");
  for (const p of pedidos.filter((x) => x.pagamento === "boleto" && x.data >= somarDias(hoje, -75))) {
    const venc = somarDias(p.data, 21);
    const vencida = venc < hoje;
    const paga = vencida ? s.chance(0.72) : s.chance(0.1);
    const atraso = vencida ? Math.floor((deISO(hoje).getTime() - deISO(venc).getTime()) / 86400000) : -1;
    cobrancas.push({
      id: `cb${cobrancas.length + 1}`,
      clienteId: p.clienteId,
      descricao: `Pedido #${p.numero}`,
      valor: p.total,
      vencimento: venc,
      status: paga ? "paga" : atraso > 12 && s.chance(0.4) ? "negociando" : "aberta",
      pagoEm: paga ? [somarDias(venc, s.inteiro(-3, 4)), hoje].sort()[0] : undefined,
      etapas: paga ? [] : etapasCobranca.filter((e) => e.dias <= atraso).map((e) => e.id).slice(0, s.inteiro(0, 3)),
    });
  }
  if (!cobrancas.filter((c) => c.status !== "paga").length && empresas.length) {
    cobrancas.push({ id: "cb-extra", clienteId: empresas[0].id, descricao: "Pedido de fim de ano", valor: 2380, vencimento: somarDias(hoje, -4), status: "aberta", etapas: ["e2"] });
  }

  // ---------- marketing ----------
  const mensagens = gerarCampanhasMensagem(s, hoje, perfil, cupons);
  const automacoesEmail: AutomacaoEmail[] = [
    { id: "a1", nome: "Boas-vindas", gatilho: "Cadastro ou primeira compra", ativa: true, enviados30: s.inteiro(80, 260), receita30: arred(s.entre(900, 4800)), abertura: s.entre(0.48, 0.62) },
    { id: "a2", nome: "Carrinho abandonado", gatilho: "Carrinho sem compra por 2 horas", ativa: true, enviados30: s.inteiro(120, 420), receita30: arred(s.entre(3800, 14000)), abertura: s.entre(0.38, 0.5) },
    { id: "a3", nome: "Pós-compra", gatilho: "3 dias depois da entrega", ativa: true, enviados30: s.inteiro(100, 300), receita30: arred(s.entre(600, 3200)), abertura: s.entre(0.42, 0.55) },
    { id: "a4", nome: "Aniversário", gatilho: "No dia do aniversário, com cupom", ativa: false, enviados30: 0, receita30: 0, abertura: 0 },
    { id: "a5", nome: "Sentimos sua falta", gatilho: "90 dias sem comprar", ativa: true, enviados30: s.inteiro(60, 200), receita30: arred(s.entre(700, 5200)), abertura: s.entre(0.24, 0.34) },
  ];
  const avaliacoes = gerarAvaliacoes(s, hoje, pedidos);
  const avisos: FluxoAviso[] = [
    { id: "pago", evento: "Pagamento aprovado", titulo: "Recebemos o seu pagamento", texto: "Oi, {nome}! O pagamento do pedido #{numero} foi aprovado. Já estamos separando.", ativo: true, canal: "whatsapp", enviados30: 0 },
    { id: "pix", evento: "Pix pendente há 30 min", titulo: "Seu Pix ainda não caiu", texto: "Oi, {nome}. O Pix do pedido #{numero} ainda não apareceu aqui. O código vale até {prazo}: {link}", ativo: true, canal: "whatsapp", enviados30: 0 },
    { id: "separando", evento: "Pedido em separação", titulo: "Separando o seu pedido", texto: "Seu pedido #{numero} está sendo separado e embalado.", ativo: false, canal: "whatsapp", enviados30: 0 },
    { id: "enviado", evento: "Pedido enviado", titulo: "Seu pedido saiu", texto: "{nome}, o pedido #{numero} foi enviado. Rastreio: {rastreio}. Previsão: {previsao}.", ativo: true, canal: "whatsapp", enviados30: 0 },
    { id: "entregue", evento: "Pedido entregue", titulo: "Chegou?", texto: "O pedido #{numero} consta como entregue. Se algo não estiver certo, responda aqui que a gente resolve.", ativo: true, canal: "whatsapp", enviados30: 0 },
    { id: "retirada", evento: "Pronto para retirar", titulo: "Pode buscar", texto: "Seu pedido #{numero} está pronto para retirada na loja, das 9h às 18h.", ativo: true, canal: "whatsapp", enviados30: 0 },
  ];
  const ult30 = pedidos.filter((p) => p.data >= somarDias(hoje, -30));
  for (const a of avisos) {
    const base = a.id === "pix" ? ult30.filter((p) => p.pagamento === "pix").length * 0.18 : a.id === "retirada" ? ult30.filter((p) => p.frete === 0 && p.canal !== "loja").length : ult30.filter((p) => p.canal !== "loja").length;
    a.enviados30 = a.ativo ? Math.round(base) : 0;
  }

  // ---------- comercial ----------
  const leads = gerarLeads(s, hoje, perfil, ddd);
  const prospeccao = gerarProspeccao(s, perfil);
  const agenda = gerarAgenda(s, hoje, perfil, clientes);

  // ---------- atendimento e conteúdo ----------
  const conversas = gerarConversas(s, hoje, perfil, clientes, pedidos, produtos);
  const conteudos = gerarConteudos(s, hoje, produtos, perfil);

  // clientes: marca as tags a partir do comportamento
  return {
    loja,
    fornecedores,
    produtos,
    movimentos,
    notas: notas.reverse(),
    clientes,
    pedidos,
    site,
    buscas,
    campanhas,
    publico,
    pixels,
    lancamentos,
    cobrancas,
    etapasCobranca,
    mensagens,
    automacoesEmail,
    cupons,
    avaliacoes,
    avisos,
    leads,
    prospeccao,
    conversas,
    conteudos,
    agenda,
  };
}

function chaveFicticia(s: Sorteador, uf: string, dia: string) {
  const cod: Record<string, string> = { SP: "35", MG: "31", PR: "41", SC: "42", RJ: "33" };
  let k = (cod[uf] ?? "35") + dia.slice(2, 4) + dia.slice(5, 7);
  while (k.length < 44) k += String(s.inteiro(0, 9));
  return k;
}

function gerarCupons(_s: Sorteador, hoje: string, perfil: PerfilLoja): Cupom[] {
  if (!perfil.temSite && perfil.canais.every((c) => c[0] === "loja" || c[0] === "whatsapp")) {
    return [{ codigo: "VIZINHO10", tipo: "percentual", valor: 10, minimo: 80, validade: somarDias(hoje, 20), limite: 300, usos: 0, receita: 0, descontoDado: 0, ativo: true }];
  }
  const nome = perfil.loja.nome.split(" ")[0].toUpperCase().slice(0, 5);
  return [
    { codigo: "BEMVINDO10", tipo: "percentual", valor: 10, minimo: 0, validade: somarDias(hoje, 90), limite: 0, usos: 0, receita: 0, descontoDado: 0, ativo: true, campanha: "Boas-vindas" },
    { codigo: "VOLTA15", tipo: "percentual", valor: 15, minimo: 150, validade: somarDias(hoje, 25), limite: 400, usos: 0, receita: 0, descontoDado: 0, ativo: true, campanha: "Reativação" },
    { codigo: "FRETEGRATIS", tipo: "frete", valor: 0, minimo: 199, validade: somarDias(hoje, 12), limite: 0, usos: 0, receita: 0, descontoDado: 0, ativo: true },
    { codigo: `${nome}NATAL`, tipo: "valor", valor: 30, minimo: 250, validade: somarDias(hoje, 3), limite: 500, usos: 0, receita: 0, descontoDado: 0, ativo: true, campanha: "Natal" },
    { codigo: "BLACK20", tipo: "percentual", valor: 20, minimo: 0, validade: somarDias(hoje, -24), limite: 0, usos: 0, receita: 0, descontoDado: 0, ativo: false, campanha: "Black Friday" },
    { codigo: "INSTA5", tipo: "percentual", valor: 5, minimo: 0, validade: somarDias(hoje, 60), limite: 0, usos: 0, receita: 0, descontoDado: 0, ativo: true, campanha: "Instagram" },
  ].map((c) => ({ ...c, tipo: c.tipo as Cupom["tipo"] }));
}

function gerarPixels(s: Sorteador, hoje: string, site: DiaSite[], pedidos: Pedido[], lojaId: string): Pixel[] {
  const ontem = site.filter((d) => d.data === somarDias(hoje, -1));
  const v = ontem.reduce((t, d) => t + d.visitas, 0);
  const pr = ontem.reduce((t, d) => t + d.produto, 0);
  const ca = ontem.reduce((t, d) => t + d.carrinho, 0);
  const ch = ontem.reduce((t, d) => t + d.checkout, 0);
  const co = pedidos.filter((p) => p.data === somarDias(hoje, -1) && p.canal === "site" && p.status !== "cancelado").length;
  const mascara = () => `${s.inteiro(1000, 9999)}••••${s.inteiro(10, 99)}`;
  const kairo = lojaId === "kairo";
  return [
    {
      id: "meta",
      nome: "Pixel do Meta + API de Conversões",
      plataforma: "meta",
      identificador: mascara(),
      status: "atencao",
      ultimoEvento: "há 2 minutos",
      qualidade: kairo ? 6.1 : 7.4,
      eventos: [
        { nome: "PageView", site: v, plataforma: Math.round(v * 0.96) },
        { nome: "ViewContent", site: pr, plataforma: Math.round(pr * 0.95) },
        { nome: "AddToCart", site: ca, plataforma: Math.round(ca * 0.93) },
        { nome: "InitiateCheckout", site: ch, plataforma: Math.round(ch * 0.61) },
        { nome: "Purchase", site: co, plataforma: Math.round(co * 1.22) },
      ],
      problemas: [
        "InitiateCheckout não dispara no celular quando o cliente entra pelo botão de compra rápida.",
        "Purchase chega duas vezes em parte dos pedidos pagos por Pix: o navegador e o servidor mandam o mesmo pedido sem o mesmo código de evento.",
      ],
    },
    {
      id: "ga4",
      nome: "Google Analytics 4",
      plataforma: "ga4",
      identificador: `G-${s.inteiro(100000, 999999)}••`,
      status: "ok",
      ultimoEvento: "há 1 minuto",
      eventos: [
        { nome: "page_view", site: v, plataforma: Math.round(v * 0.92) },
        { nome: "view_item", site: pr, plataforma: Math.round(pr * 0.91) },
        { nome: "add_to_cart", site: ca, plataforma: Math.round(ca * 0.9) },
        { nome: "begin_checkout", site: ch, plataforma: Math.round(ch * 0.9) },
        { nome: "purchase", site: co, plataforma: Math.round(co * 0.94) },
      ],
      problemas: [],
    },
    {
      id: "gads",
      nome: "Tag do Google Ads",
      plataforma: "google-ads",
      identificador: `AW-${s.inteiro(100000, 999999)}••`,
      status: "atencao",
      ultimoEvento: "há 6 minutos",
      eventos: [{ nome: "Compra", site: co, plataforma: Math.round(co * 0.83) }],
      problemas: ["Conversões otimizadas desligadas: o Google perde parte das compras feitas em outro aparelho."],
    },
    {
      id: "tiktok",
      nome: "Pixel do TikTok",
      plataforma: "tiktok",
      identificador: "não instalado",
      status: "parado",
      ultimoEvento: "nunca",
      eventos: [],
      problemas: ["Não instalado. Só vale a pena se a loja for anunciar no TikTok."],
    },
  ];
}

function gerarLancamentos(s: Sorteador, hoje: string, perfil: PerfilLoja, pedidos: Pedido[], notas: Nota[], campanhas: Campanha[]): Lancamento[] {
  const out: Lancamento[] = [];
  const add = (l: Omit<Lancamento, "id">) => out.push({ ...l, id: `l${out.length + 1}` });
  const fixos: [string, string, number, number][] = [
    ["Aluguel", "Ocupação", 0.3, 5],
    ["Folha de pagamento", "Pessoas", 0.36, 5],
    ["Pró-labore", "Pessoas", 0.14, 5],
    ["Contador", "Serviços", 0.04, 10],
    ["Sistemas e assinaturas", "Serviços", 0.03, 12],
    ["Energia e internet", "Ocupação", 0.05, 15],
    ["E‑Company · gestão e marketing", "Marketing", 0.08, 10],
  ];
  const ini = mesDe(somarDias(hoje, -185));
  const meses: string[] = [];
  for (let d = deISO(ini + "-01"); paraISO(d) <= somarDias(hoje, 35); d = new Date(d.getFullYear(), d.getMonth() + 1, 1, 12)) meses.push(paraISO(d).slice(0, 7));
  for (const mes of meses) {
    for (const [desc, cat, parte, dia] of fixos) {
      const venc = `${mes}-${String(dia).padStart(2, "0")}`;
      if (venc > somarDias(hoje, 35)) continue;
      add({ tipo: "saida", categoria: cat, descricao: desc, valor: arred(perfil.loja.custoFixoMensal * parte), vencimento: venc, pagoEm: venc < hoje ? venc : undefined, recorrente: true });
    }
    const doMes = pedidos.filter((p) => p.data.startsWith(mes) && p.status !== "cancelado");
    const fat = doMes.reduce((t, p) => t + p.total, 0);
    if (fat > 0) {
      const venc = somarDias(`${mes}-20`, 30);
      const aliq = perfil.loja.regime === "simples" ? 0.068 : perfil.loja.regime === "presumido" ? 0.1265 : 0.098;
      if (venc <= somarDias(hoje, 35)) add({ tipo: "saida", categoria: "Impostos", descricao: perfil.loja.regime === "simples" ? "DAS do Simples Nacional" : "PIS, Cofins e ICMS do mês", valor: arred(fat * aliq), vencimento: venc, pagoEm: venc < hoje ? venc : undefined });
      const cartao = doMes.filter((p) => p.pagamento === "cartao").reduce((t, p) => t + p.total, 0);
      add({ tipo: "saida", categoria: "Taxas", descricao: "Taxas de cartão e Pix", valor: arred(cartao * 0.034 + (fat - cartao) * 0.009), vencimento: `${mes}-28` > hoje ? hoje : `${mes}-28`, pagoEm: `${mes}-28` > hoje ? undefined : `${mes}-28` });
      const mkt = doMes.filter((p) => p.canal === "marketplace").reduce((t, p) => t + p.total, 0);
      if (mkt > 0) add({ tipo: "saida", categoria: "Taxas", descricao: "Comissão do marketplace", valor: arred(mkt * 0.165), vencimento: `${mes}-28` > hoje ? hoje : `${mes}-28`, pagoEm: `${mes}-28` > hoje ? undefined : `${mes}-28` });
      const ads = campanhas.reduce((t, c) => t + c.dias.filter((d) => d.data.startsWith(mes)).reduce((x, y) => x + y.gasto, 0), 0);
      if (ads > 0) add({ tipo: "saida", categoria: "Marketing", descricao: "Anúncios (Meta e Google)", valor: arred(ads), vencimento: `${mes}-28` > hoje ? hoje : `${mes}-28`, pagoEm: `${mes}-28` > hoje ? undefined : `${mes}-28` });
      const fretes = doMes.reduce((t, p) => t + (p.frete > 0 ? p.frete * 0.92 : 0), 0) + doMes.filter((p) => p.frete === 0 && p.canal === "site").length * 24;
      if (fretes > 0) add({ tipo: "saida", categoria: "Logística", descricao: "Fretes e embalagens", valor: arred(fretes), vencimento: `${mes}-25` > hoje ? hoje : `${mes}-25`, pagoEm: `${mes}-25` > hoje ? undefined : `${mes}-25` });
    }
  }
  // recebimentos de vendas por semana
  const semanas = new Map<string, number>();
  for (const p of pedidos) {
    if (p.status === "cancelado" || p.data < somarDias(hoje, -185) || p.pagamento === "boleto") continue;
    const rec = p.pagamento === "cartao" ? somarDias(p.data, 30) : p.data;
    const w = diaDaSemana(rec);
    const semana = somarDias(rec, w === 0 ? 1 : 8 - w);
    semanas.set(semana, (semanas.get(semana) ?? 0) + p.total);
  }
  for (const [semana, valor] of [...semanas].sort()) {
    if (semana > somarDias(hoje, 35)) continue;
    add({ tipo: "entrada", categoria: "Vendas", descricao: "Recebimento de vendas (Pix, dinheiro e cartão)", valor: arred(valor), vencimento: semana, pagoEm: semana <= hoje ? semana : undefined });
  }
  for (const n of notas) {
    add({ tipo: "saida", categoria: "Fornecedores", descricao: `${n.emitente} · NF ${n.numero}`, valor: arred(n.valor + n.frete), vencimento: n.vencimento, pagoEm: n.vencimento < hoje ? n.vencimento : undefined, ref: n.id });
  }
  void s;
  return out.sort((a, b) => (a.vencimento < b.vencimento ? 1 : -1));
}

function gerarCampanhasMensagem(s: Sorteador, hoje: string, perfil: PerfilLoja, cupons: Cupom[]): CampanhaMensagem[] {
  const base = perfil.temSite ? 1 : 0.45;
  const itens: [CampanhaMensagem["canal"], string, string, string, number][] = [
    ["whatsapp", "Natal: presentes até R$ 150", "Compraram nos últimos 12 meses", "Oi, {nome}! Separamos presentes até R$ 150 que chegam antes do Natal. Com o cupom {cupom} sai R$ 30 mais barato: {link}", -6],
    ["email", "Guia de presentes de Natal", "Toda a base com aceite de e-mail", "Os mais pedidos de dezembro, por faixa de preço.", -9],
    ["whatsapp", "Black Friday: acesso antecipado", "Clientes fiéis", "{nome}, a Black Friday abre amanhã, mas para você já está liberada: 20% em tudo com {cupom}.", -28],
    ["email", "Black Friday: começou", "Toda a base com aceite de e-mail", "Até 20% em toda a loja, só até domingo.", -27],
    ["whatsapp", "Volta pra gente: 15% de desconto", "Sumidos há mais de 120 dias", "Oi, {nome}, faz tempo! Chegou coisa nova que é a sua cara. Com {cupom} você leva 15% de desconto até o fim do mês.", -45],
    ["email", "Novidades de outubro", "Compraram nos últimos 6 meses", "Chegaram as peças da nova coleção.", -62],
    ["whatsapp", "Reposição: o seu favorito voltou", "Avisar quando chegar", "{nome}, o produto que você pediu para avisar voltou ao estoque: {link}", -15],
  ];
  return itens.map(([canal, nome, segmento, texto, dias], i) => {
    const enviados = Math.round((canal === "whatsapp" ? s.inteiro(180, 640) : s.inteiro(900, 3200)) * base);
    const abertos = Math.round(enviados * (canal === "whatsapp" ? s.entre(0.78, 0.9) : s.entre(0.24, 0.38)));
    const cliques = Math.round(abertos * (canal === "whatsapp" ? s.entre(0.12, 0.22) : s.entre(0.05, 0.11)));
    const vendas = Math.round(cliques * s.entre(0.08, 0.18));
    const cupom = texto.includes("{cupom}") ? cupons.find((c) => (nome.includes("Natal") ? c.codigo.endsWith("NATAL") : nome.includes("Black") ? c.codigo === "BLACK20" : c.codigo === "VOLTA15"))?.codigo : undefined;
    return {
      id: `m${i + 1}`,
      canal,
      nome,
      segmento,
      texto,
      assunto: canal === "email" ? nome : undefined,
      status: "enviada" as const,
      data: somarDias(hoje, dias),
      enviados,
      abertos,
      cliques,
      respostas: canal === "whatsapp" ? Math.round(enviados * s.entre(0.06, 0.14)) : 0,
      vendas,
      receita: arred(vendas * s.entre(160, 320)),
      descadastros: Math.round(enviados * s.entre(0.002, 0.009)),
      cupom,
    };
  });
}

function gerarAvaliacoes(s: Sorteador, hoje: string, pedidos: Pedido[]): Avaliacao[] {
  const out: Avaliacao[] = [];
  const comentarios5 = ["Chegou antes do prazo e muito bem embalado.", "Atendimento excelente, tiraram todas as dúvidas pelo WhatsApp.", "Produto igual à foto, qualidade ótima.", "Já é a terceira vez que compro. Recomendo.", "Embalagem caprichada, deu para dar de presente direto."];
  const comentarios4 = ["Gostei, só demorou um pouco para sair.", "Produto bom, o frete poderia ser mais barato.", "Tudo certo, faltou o cartão de presente que pedi."];
  const comentariosRuins = ["Veio com uma peça trincada. Mandei foto no WhatsApp e ainda não tive retorno.", "Atrasou 6 dias e ninguém avisou.", "A cor é bem diferente da foto do site.", "Pedi troca há uma semana e ainda não responderam."];
  for (const p of pedidos) {
    if (p.status !== "entregue" || p.data < somarDias(hoje, -60) || p.canal === "loja") continue;
    if (!s.chance(0.6)) continue;
    const enviada = somarDias(p.data, s.inteiro(5, 9));
    if (enviada > hoje) continue;
    const responde = s.chance(0.42);
    const nota = responde ? s.pesado([5, 4, 3, 2, 1], [62, 22, 8, 4, 4]) : undefined;
    out.push({
      id: `av${out.length + 1}`,
      pedidoId: p.id,
      clienteId: p.clienteId,
      pedidoEm: p.data,
      enviadaEm: enviada,
      status: responde ? "respondida" : somarDias(enviada, 7) < hoje ? "sem-resposta" : "aguardando",
      nota,
      comentario: nota === undefined ? undefined : nota === 5 ? (s.chance(0.6) ? s.um(comentarios5) : undefined) : nota === 4 ? s.um(comentarios4) : s.um(comentariosRuins),
      resolvida: nota !== undefined && nota <= 3 ? s.chance(0.45) : undefined,
      noGoogle: nota !== undefined && nota >= 4 ? s.chance(0.55) : nota !== undefined ? s.chance(0.3) : undefined,
    });
  }
  return out.sort((a, b) => (a.enviadaEm < b.enviadaEm ? 1 : -1));
}

function gerarLeads(s: Sorteador, hoje: string, perfil: PerfilLoja, ddd: string): Lead[] {
  const out: Lead[] = [];
  const origens = ["Formulário do Instagram", "WhatsApp", "Site", "Indicação", "Anúncio de conversas"];
  // textos em rodízio (embaralhados) para não repetir o mesmo pedido em sequência
  const textos = s.embaralhar(perfil.leads.textos);
  const [vMin, vMax] = perfil.leads.valor;
  for (let i = 0; i < 46; i++) {
    const texto = textos[i % textos.length];
    // pergunta solta vale pouco; pedido de empresa ou em quantidade vale mais
    const pequeno = /pesquisando|só queria|quanto custa|saber se|tem lactose/i.test(texto);
    const grande = /\d{2,}|revender|restaurante|empresa|academia|casa inteira|funcionários|atacado|grupo/i.test(texto);
    const valor = pequeno ? s.entre(vMin, vMin * 2.5) : grande ? s.entre(vMin + (vMax - vMin) * 0.35, vMax) : s.entre(vMin * 1.5, vMin + (vMax - vMin) * 0.5);
    const criado = somarDias(hoje, -Math.round(Math.pow(s.n(), 1.6) * 75));
    const etapa = s.pesado(["novo", "conversando", "orcamento", "negociacao", "ganho", "perdido"] as const, [10, 12, 9, 6, 7, 9]);
    const nome = nomePessoa(s);
    const ultimo = somarDias(criado, s.inteiro(0, Math.max(0, Math.min(20, Math.round((deISO(hoje).getTime() - deISO(criado).getTime()) / 86400000)))));
    out.push({
      id: `ld${i + 1}`,
      nome,
      empresa: s.chance(0.45) ? s.um(EMPRESAS_B2B) : undefined,
      telefone: telefoneFicticio(s, ddd),
      origem: s.um(origens),
      texto,
      etapa,
      valor: Math.round(valor / 10) * 10,
      criadoEm: criado,
      ultimoContato: ultimo > hoje ? hoje : ultimo,
      proximoContato: etapa === "ganho" || etapa === "perdido" ? undefined : somarDias(hoje, s.inteiro(-4, 5)),
      followups: s.inteiro(0, 4),
      motivo: etapa === "perdido" ? s.um(["Preço", "Comprou em outro lugar", "Parou de responder", "Prazo de entrega"]) : undefined,
    });
  }
  return out.sort((a, b) => (a.criadoEm < b.criadoEm ? 1 : -1));
}

function gerarProspeccao(s: Sorteador, perfil: PerfilLoja): EmpresaProspectada[] {
  const prefixos = ["Studio", "Espaço", "Grupo", "Casa", "Ateliê", "Centro", "Oficina", "Clube", "Núcleo", "Ponto"];
  const sufixos = ["Aurora", "Horizonte", "Bela Vista", "Jardins", "Santa Rosa", "Campolim", "Trujillo", "Mangal", "Vergueiro", "Paineiras", "Granja", "Éden"];
  const bairros = ["Centro", "Campolim", "Jardim Europa", "Vila Hortência", "Parque Três Meninos", "Além Ponte", "Jardim Vergueiro", "Santa Rosália"];
  const out: EmpresaProspectada[] = [];
  for (let i = 0; i < 34; i++) {
    const cat = s.um(perfil.prospeccao.categorias);
    out.push({
      id: `pr${i + 1}`,
      nome: `${s.um(prefixos)} ${s.um(sufixos)}${s.chance(0.3) ? " " + cat.split(" ")[0] : ""}`,
      categoria: cat,
      cidade: perfil.loja.cidade.replace(/ \(.*\)/, ""),
      bairro: s.um(bairros),
      nota: arred(s.entre(3.6, 5), 1),
      avaliacoes: s.inteiro(4, 420),
      temSite: s.chance(0.55),
      instagram: s.chance(0.8),
      status: s.pesado(["nova", "abordada", "respondeu", "reuniao", "cliente", "descartada"] as const, [16, 8, 4, 2, 1, 3]),
      busca: perfil.prospeccao.busca,
    });
  }
  return out;
}

function gerarAgenda(s: Sorteador, hoje: string, perfil: PerfilLoja, clientes: Cliente[]): Agendamento[] {
  const out: Agendamento[] = [];
  for (let i = 0; i < 24; i++) {
    let data = somarDias(hoje, s.inteiro(-6, 9));
    // loja fechada no domingo, no Natal e no Ano-Novo
    while (diaDaSemana(data) === 0 || data.endsWith("-12-25") || data.endsWith("-01-01")) data = somarDias(data, 1);
    const passado = data < hoje;
    out.push({
      id: `ag${i + 1}`,
      tipo: s.um(perfil.agenda),
      clienteId: s.um(clientes).id,
      data,
      hora: `${String(s.inteiro(9, 17)).padStart(2, "0")}:${s.um(["00", "30"])}`,
      duracao: s.um([30, 45, 60, 90]),
      status: passado ? s.pesado(["feito", "faltou"] as const, [9, 1]) : s.pesado(["marcado", "confirmado", "remarcar"] as const, [4, 5, 1]),
      lembrete: s.chance(0.8),
    });
  }
  return out.sort((a, b) => (a.data + a.hora < b.data + b.hora ? -1 : 1));
}

function gerarConversas(s: Sorteador, hoje: string, perfil: PerfilLoja, clientes: Cliente[], pedidos: Pedido[], produtos: Produto[]): Conversa[] {
  const out: Conversa[] = [];
  const recentes = pedidos.filter((p) => p.data >= somarDias(hoje, -6) && p.canal !== "loja");
  const roteiros: { assunto: string; msgs: (p: Produto, numero: number) => [Conversa["mensagens"][number]["autor"], string][]; resolvida: boolean; equipe: boolean }[] = [
    { assunto: "Prazo de entrega", resolvida: true, equipe: false, msgs: (_p, n) => [["cliente", `Oi! Meu pedido #${n} já saiu?`], ["ia", `Oi! Saiu sim, ontem à tarde. O rastreio é BR${s.inteiro(100000000, 999999999)}BR e a previsão é de 3 dias úteis.`], ["cliente", "Perfeito, obrigada!"]] },
    { assunto: "Disponibilidade", resolvida: true, equipe: false, msgs: (p) => [["cliente", `Vocês têm ${p.nome.toLowerCase()} para pronta entrega?`], ["ia", `Temos ${Math.max(1, p.estoque)} em estoque. Sai por ${p.preco.toFixed(2).replace(".", ",")} e chega em até 4 dias úteis na sua região. Quer que eu mande o link?`], ["cliente", "Manda sim"], ["ia", "Aqui está o link do produto. Se pagar no Pix até 15h, sai hoje."]] },
    { assunto: "Troca", resolvida: false, equipe: true, msgs: (p, n) => [["cliente", `Recebi o pedido #${n} mas quero trocar ${p.nome.toLowerCase()} por outro tamanho/cor.`], ["ia", "Claro. A troca é grátis em até 7 dias. Passei para a equipe, que já te responde com a etiqueta de devolução."], ["nota", "IA transferiu: troca precisa de aprovação humana."]] },
    { assunto: "Frete", resolvida: true, equipe: false, msgs: () => [["cliente", "Quanto fica o frete para Curitiba?"], ["ia", "Para Curitiba fica entre R$ 28 e R$ 36, dependendo do tamanho. Acima de R$ 199, com o cupom FRETEGRATIS, sai sem frete."]] },
    { assunto: "Pix pendente", resolvida: false, equipe: false, msgs: (_p, n) => [["ia", `Oi! O Pix do pedido #${n} ainda não caiu. O código vale até as 23h. Quer que eu gere um novo?`]] },
    { assunto: "Reclamação", resolvida: false, equipe: true, msgs: (p, n) => [["cliente", `O ${p.nome.toLowerCase()} do pedido #${n} chegou com defeito. Estou bem chateada.`], ["ia", "Sinto muito. Já chamei a equipe para resolver com prioridade. Pode mandar uma foto?"], ["nota", "IA transferiu: reclamação. Prazo de resposta: 1 hora."]] },
    { assunto: "Orçamento", resolvida: false, equipe: true, msgs: () => [["cliente", s.um(perfil.leads.textos)], ["ia", "Que bom! Para orçar certinho: qual a cidade de entrega e para quando você precisa?"], ["cliente", "Para o mês que vem, aqui na região mesmo."], ["nota", "Virou lead em Leads e follow-up."]] },
  ];
  for (let i = 0; i < 26; i++) {
    const r = s.pesado(roteiros, [5, 6, 2, 3, 2, 1, 3]);
    const ped = recentes.length ? s.um(recentes) : pedidos[pedidos.length - 1];
    const cli = clientes.find((c) => c.id === ped.clienteId) ?? s.um(clientes);
    const prod = produtos.find((p) => p.id === ped.itens[0].produtoId) ?? s.um(produtos);
    const data = somarDias(hoje, -Math.round(Math.pow(s.n(), 2) * 4));
    let h = s.inteiro(8, 21);
    const msgs = r.msgs(prod, ped.numero).map(([autor, texto]) => ({ autor, texto, hora: `${String(h).padStart(2, "0")}:${String(s.inteiro(0, 59)).padStart(2, "0")}` }));
    h++;
    const resolvida = r.resolvida && data < hoje ? true : r.resolvida && s.chance(0.6);
    out.push({
      id: `cv${i + 1}`,
      clienteId: cli.id,
      nome: cli.nome,
      canal: s.pesado(["whatsapp", "instagram", "site"] as const, [70, 20, 10]),
      status: resolvida ? "resolvida" : r.equipe ? "aguardando" : "aberta",
      responsavel: r.equipe ? "equipe" : "ia",
      assunto: r.assunto,
      data,
      naoLida: !resolvida && s.chance(0.6),
      mensagens: msgs,
    });
  }
  return out.sort((a, b) => (a.data < b.data ? 1 : a.data > b.data ? -1 : a.status === "resolvida" ? 1 : -1));
}

function gerarConteudos(s: Sorteador, hoje: string, produtos: Produto[], perfil: PerfilLoja): Conteudo[] {
  const top = [...produtos].sort((a, b) => b.popularidade - a.popularidade);
  const ideias: [Conteudo["formato"], string, string, number][] = [
    ["carrossel", `5 jeitos de usar ${top[0].nome.split(" ").slice(0, 2).join(" ").toLowerCase()} em casa`, "Antes e depois, com o preço no último slide", -5],
    ["reels", "Bastidores: como embalamos o seu pedido", "Os primeiros 2 segundos mostram a caixa abrindo", -3],
    ["post", `Voltou ao estoque: ${top[1].nome}`, "Foto do produto + 'últimas unidades' só se for verdade", -1],
    ["story", "Enquete: qual cor vocês preferem?", "Duas fotos lado a lado, enquete nativa", 0],
    ["carrossel", "Guia de presentes por faixa de preço", "Até R$ 100, até R$ 200, até R$ 400", 1],
    ["reels", `${top[2].nome} em 15 segundos`, "Close no detalhe, música calma, preço na tela", 2],
    ["post", "Depoimento de cliente (com autorização)", "Print da avaliação com nome abreviado", 3],
    ["story", "Contagem regressiva do frete grátis", "Figurinha de contagem + link", 4],
    ["carrossel", "Erros comuns ao escolher " + perfil.linhas[0].categoria.toLowerCase(), "Gancho: 'você provavelmente está comprando o tamanho errado'", 6],
    ["reels", "Um dia na loja", "Sem roteiro engessado, 30 segundos", 8],
  ];
  return ideias.map(([formato, tema, gancho, d], i) => ({
    id: `ct${i + 1}`,
    formato,
    tema,
    gancho,
    data: somarDias(hoje, d),
    status: d < 0 ? "publicado" : d === 0 ? "pronto" : d <= 2 ? "produzindo" : "ideia",
    produtoId: i < 3 ? top[i].id : undefined,
    alcance: d < 0 ? s.inteiro(900, 14000) : undefined,
    slides:
      formato === "carrossel"
        ? [
            { titulo: tema, texto: "Capa: o problema em uma frase." },
            { titulo: "O que quase todo mundo faz", texto: "O erro comum, mostrado em foto." },
            { titulo: "O que funciona", texto: "A solução com o produto em uso." },
            { titulo: "Na prática", texto: "Medidas, materiais e cuidados." },
            { titulo: "Quer o seu?", texto: "Preço, prazo e link na bio." },
          ]
        : undefined,
  }));
}

/** Atalho para limitar listas enormes nos testes. */
export const _interno = { sazonal, fatorSemana, limitar };
