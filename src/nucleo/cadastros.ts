// A ficha de cada cadastro, num lugar só: o formulário, a importação de planilha e a planilha baixada usam a mesma.

import { semAcento, somarDias } from "./base";
import { cliente } from "./calculos";
import { lerData, lerNumero, lerSim, novoId } from "./planilha";
import type { Mudanca } from "./regras";
import type { Banco, Campanha, Colecao, MetricaDia, Pedido, Produto } from "./tipos";

export type Campo = {
  id: string;
  r: string;
  t: "texto" | "longo" | "numero" | "dinheiro" | "data" | "hora" | "sim" | "opcoes" | "lista" | "cliente" | "produto" | "fornecedor" | "pedido";
  op?: [string, string][];
  falta?: boolean; // obrigatório
  padrao?: unknown;
  ajuda?: string;
  nomes?: string[]; // outros nomes da coluna na planilha
  novo?: boolean; // só aparece ao criar
  tel?: boolean;
  faixa?: [number, number];
};
type V = Record<string, any>;
export type Cadastro = {
  c: Colecao;
  modulo: string;
  novo: string;
  varios: string;
  campos: Campo[];
  nascer: (v: V, hoje: string, b: Banco) => V;
  junto?: (x: V, hoje: string) => Mudanca[];
  /** chaves que dizem que duas linhas são a mesma pessoa, produto ou dia */
  iguais?: (x: V) => string[];
  /** para o que pode se repetir de verdade (duas contas iguais): importar a mesma planilha outra vez não duplica */
  repete?: (x: V) => string;
  titulo: (x: V, b: Banco) => string;
  /** por que não dá para apagar (ou null, se dá) */
  prende?: (x: V, b: Banco) => string | null;
  importa?: boolean;
  /** o que muda junto quando a pessoa edita o registro */
  aoMudar?: (x: V) => V;
};

const so = (t?: string) => (t ?? "").replace(/\D/g, "");
const ch = (p: string, v?: string) => (v ? [`${p}:${semAcento(v)}`] : []);
export const CATEGORIAS_CAIXA = ["Fornecedores", "Ocupação", "Pessoas", "Serviços", "Marketing", "Logística", "Taxas", "Impostos", "Vendas", "Outros"];

export const CADASTROS: Record<string, Cadastro> = {
  produtos: {
    c: "produtos", modulo: "produtos", novo: "Novo produto", varios: "produtos", importa: true,
    campos: [
      { id: "nome", r: "Nome", t: "texto", falta: true, nomes: ["produto", "descrição", "nome do produto", "título"] },
      { id: "sku", r: "Código (SKU)", t: "texto", nomes: ["código", "referência", "ref", "cod"] },
      { id: "ean", r: "Código de barras (EAN)", t: "texto", nomes: ["ean", "gtin", "código de barras", "ean13"] },
      { id: "categoria", r: "Categoria", t: "texto", nomes: ["departamento", "grupo", "categorias"] },
      { id: "preco", r: "Preço de venda", t: "dinheiro", falta: true, nomes: ["preço", "valor", "valor de venda", "preço venda"] },
      { id: "custo", r: "Custo", t: "dinheiro", nomes: ["preço de custo", "custo unitário", "valor de custo"] },
      { id: "estoque", r: "Estoque atual", t: "numero", novo: true, nomes: ["estoque", "quantidade", "saldo", "qtd"] },
      { id: "minimo", r: "Estoque mínimo", t: "numero", nomes: ["mínimo"] },
      { id: "fornecedorId", r: "Fornecedor", t: "fornecedor", nomes: ["fornecedor"] },
      { id: "ncm", r: "NCM", t: "texto" },
      { id: "ativo", r: "À venda", t: "sim", padrao: true, nomes: ["ativo", "situação"] },
    ],
    nascer: (v, hoje, b) => ({ classe: "padrao", classeConferida: false, popularidade: 0, criadoEm: hoje, estoque: 0, ...v, categoria: v.categoria || "Sem categoria", sku: v.sku || `P${String(b.produtos.length + 1).padStart(4, "0")}` }),
    junto: (x, hoje) => (x.estoque > 0 ? [{ c: "movimentos", op: "criar", id: novoId("mv"), dados: { produtoId: x.id, data: hoje, tipo: "entrada", quantidade: x.estoque, origem: "manual", ref: "Saldo inicial" } }] : []),
    iguais: (x) => [...ch("sku", x.sku), ...ch("ean", x.ean)],
    titulo: (x) => x.nome,
    prende: (x, b) => (b.pedidos.some((p) => p.itens.some((i) => i.produtoId === x.id)) ? "Este produto já foi vendido. Em vez de apagar, desligue \"À venda\": o histórico continua certo." : null),
  },
  fornecedores: {
    c: "fornecedores", modulo: "fornecedores", novo: "Novo fornecedor", varios: "fornecedores", importa: true,
    campos: [
      { id: "nome", r: "Nome", t: "texto", falta: true, nomes: ["fornecedor", "razão social", "empresa"] },
      { id: "cnpj", r: "CNPJ", t: "texto" },
      { id: "cidade", r: "Cidade", t: "texto" },
      { id: "uf", r: "Estado (UF)", t: "texto", nomes: ["uf", "estado"] },
      { id: "regime", r: "Regime de imposto", t: "opcoes", op: [["regular", "Regime regular"], ["simples", "Simples Nacional"]] },
      { id: "prazoDias", r: "Entrega em quantos dias", t: "numero", padrao: 7, nomes: ["prazo", "prazo de entrega"] },
      { id: "pedidoMinimo", r: "Pedido mínimo", t: "dinheiro" },
      { id: "contato", r: "Contato", t: "texto", nomes: ["telefone", "vendedor", "e-mail"], ajuda: "Nome e telefone ou e-mail de quem atende." },
    ],
    nascer: (v) => ({ categorias: [], avaliacao: 0, prazoDias: 7, ...v }),
    iguais: (x) => [...ch("cnpj", so(x.cnpj)), ...ch("nome", x.nome)],
    titulo: (x) => x.nome,
    prende: (x, b) => (b.produtos.some((p) => p.fornecedorId === x.id) ? "Há produtos ligados a este fornecedor. Troque o fornecedor deles antes de apagar." : null),
  },
  clientes: {
    c: "clientes", modulo: "clientes", novo: "Novo cliente", varios: "clientes", importa: true,
    campos: [
      { id: "nome", r: "Nome", t: "texto", falta: true, nomes: ["cliente", "nome completo", "razão social"] },
      { id: "telefone", r: "Telefone com DDD", t: "texto", tel: true, nomes: ["telefone", "celular", "whatsapp", "fone"] },
      { id: "email", r: "E-mail", t: "texto", nomes: ["email", "e-mail"] },
      { id: "cidade", r: "Cidade", t: "texto" },
      { id: "tipo", r: "Tipo", t: "opcoes", op: [["consumidor", "Pessoa"], ["empresa", "Empresa"]] },
      { id: "origem", r: "Como chegou", t: "texto", nomes: ["origem", "canal"] },
      { id: "aniversario", r: "Aniversário (dia/mês)", t: "texto", nomes: ["nascimento", "data de nascimento", "aniversário"] },
      { id: "aceiteWhatsapp", r: "Aceitou receber WhatsApp", t: "sim", nomes: ["aceita whatsapp", "opt-in whatsapp"], ajuda: "Marque só se a pessoa autorizou. Sem isso, ela fica fora das campanhas." },
      { id: "aceiteEmail", r: "Aceitou receber e-mail", t: "sim", nomes: ["aceita e-mail", "aceita email", "newsletter", "aceita marketing"] },
      { id: "tags", r: "Marcadores", t: "lista", ajuda: "Separe por vírgula." },
    ],
    nascer: (v, hoje) => ({ criadoEm: hoje, tags: [], ...v, origem: v.origem || "Cadastro manual" }),
    iguais: (x) => [...ch("tel", so(x.telefone).slice(-11)), ...ch("email", x.email)],
    titulo: (x) => x.nome,
  },
  lancamentos: {
    c: "lancamentos", modulo: "financeiro", novo: "Novo lançamento", varios: "lançamentos", importa: true,
    campos: [
      { id: "tipo", r: "Tipo", t: "opcoes", op: [["saida", "Conta a pagar"], ["entrada", "Valor a receber"]], nomes: ["entrada ou saída"] },
      { id: "descricao", r: "Descrição", t: "texto", falta: true, nomes: ["histórico", "nome", "conta"] },
      { id: "categoria", r: "Categoria", t: "opcoes", op: CATEGORIAS_CAIXA.map((c) => [c, c]), padrao: "Outros" },
      { id: "valor", r: "Valor", t: "dinheiro", falta: true, nomes: ["valor (R$)", "total"] },
      { id: "vencimento", r: "Vencimento", t: "data", falta: true, nomes: ["data", "vence", "data de vencimento"] },
      { id: "pagoEm", r: "Pago em (se já foi)", t: "data", nomes: ["pagamento", "data de pagamento", "pago"] },
      { id: "recorrente", r: "Repete todo mês", t: "sim", nomes: ["recorrente", "fixa", "mensal"], ajuda: "Ao marcar como paga, a do mês seguinte já fica lançada." },
    ],
    nascer: (v) => ({ ...v, valor: Math.abs(v.valor) }),
    repete: (x) => `${semAcento(x.descricao)}|${Math.abs(x.valor)}|${x.vencimento}`,
    titulo: (x) => x.descricao,
  },
  cobrancas: {
    c: "cobrancas", modulo: "cobranca", novo: "Nova cobrança", varios: "cobranças", importa: true,
    campos: [
      { id: "clienteId", r: "Cliente", t: "cliente", falta: true, nomes: ["cliente", "nome", "devedor"] },
      { id: "descricao", r: "Referente a", t: "texto", falta: true, nomes: ["descrição", "documento", "pedido"] },
      { id: "valor", r: "Valor", t: "dinheiro", falta: true, nomes: ["total", "valor em aberto"] },
      { id: "vencimento", r: "Vencimento", t: "data", falta: true, nomes: ["vence", "data de vencimento"] },
    ],
    nascer: (v) => ({ status: "aberta", etapas: [], ...v }),
    repete: (x) => `${x.clienteId}|${semAcento(x.descricao)}|${x.valor}|${x.vencimento}`,
    titulo: (x) => x.descricao,
  },
  leads: {
    c: "leads", modulo: "leads", novo: "Novo lead", varios: "leads", importa: true,
    campos: [
      { id: "nome", r: "Nome", t: "texto", falta: true, nomes: ["nome completo", "contato"] },
      { id: "empresa", r: "Empresa", t: "texto" },
      { id: "telefone", r: "Telefone com DDD", t: "texto", tel: true, nomes: ["telefone", "celular", "whatsapp"] },
      { id: "origem", r: "Como chegou", t: "opcoes", op: ["WhatsApp", "Site", "Indicação", "Anúncio de conversas", "Formulário do Instagram", "Loja", "Outro"].map((x) => [x, x]) },
      { id: "valor", r: "Valor estimado", t: "dinheiro", nomes: ["valor", "orçamento"] },
      { id: "etapa", r: "Etapa", t: "opcoes", op: [["novo", "Novo"], ["conversando", "Conversando"], ["orcamento", "Orçamento enviado"], ["negociacao", "Negociação"], ["ganho", "Fechou"], ["perdido", "Perdido"]] },
      { id: "proximoContato", r: "Próximo contato", t: "data" },
      { id: "texto", r: "O que a pessoa pediu", t: "longo", nomes: ["mensagem", "observação", "pedido", "obs"] },
    ],
    nascer: (v, hoje) => ({ criadoEm: hoje, ultimoContato: hoje, followups: 0, ...v, proximoContato: v.proximoContato ?? (v.etapa === "ganho" || v.etapa === "perdido" ? undefined : hoje) }),
    iguais: (x) => ch("tel", so(x.telefone).slice(-11)),
    titulo: (x) => x.nome,
  },
  prospeccao: {
    c: "prospeccao", modulo: "prospeccao", novo: "Nova empresa", varios: "empresas", importa: true,
    campos: [
      { id: "nome", r: "Empresa", t: "texto", falta: true, nomes: ["nome", "razão social"] },
      { id: "categoria", r: "Tipo de negócio", t: "texto", nomes: ["categoria", "ramo", "segmento"] },
      { id: "telefone", r: "Telefone comercial", t: "texto", tel: true, nomes: ["telefone", "whatsapp"] },
      { id: "cidade", r: "Cidade", t: "texto" },
      { id: "bairro", r: "Bairro", t: "texto" },
      { id: "nota", r: "Nota no Google", t: "numero", faixa: [0, 5], nomes: ["nota", "avaliação"] },
      { id: "avaliacoes", r: "Quantas avaliações", t: "numero", nomes: ["avaliações", "total de avaliações"] },
      { id: "temSite", r: "Tem site", t: "sim", nomes: ["site"] },
      { id: "instagram", r: "Tem Instagram", t: "sim", nomes: ["instagram"] },
    ],
    nascer: (v) => ({ status: "nova", busca: "", ...v, categoria: v.categoria || "Empresa" }),
    iguais: (x) => [...ch("tel", so(x.telefone)), ...ch("nome", x.nome + (x.bairro ?? ""))],
    titulo: (x) => x.nome,
  },
  agenda: {
    c: "agenda", modulo: "agenda", novo: "Novo horário", varios: "horários",
    campos: [
      { id: "clienteId", r: "Cliente", t: "cliente", falta: true },
      { id: "tipo", r: "O que é", t: "texto", falta: true, ajuda: "Retirada, visita, consultoria…" },
      { id: "data", r: "Dia", t: "data", falta: true },
      { id: "hora", r: "Hora", t: "hora", falta: true, padrao: "10:00" },
      { id: "duracao", r: "Duração (minutos)", t: "numero", padrao: 30 },
    ],
    nascer: (v) => ({ status: "marcado", lembrete: true, duracao: 30, ...v }),
    titulo: (x) => x.tipo,
  },
  avaliacoes: {
    c: "avaliacoes", modulo: "avaliacoes", novo: "Registrar avaliação", varios: "avaliações",
    campos: [
      { id: "pedidoId", r: "Pedido", t: "pedido", falta: true },
      { id: "nota", r: "Nota (1 a 5)", t: "numero", falta: true, padrao: 5, faixa: [1, 5] },
      { id: "comentario", r: "O que a pessoa disse", t: "longo" },
      { id: "noGoogle", r: "Publicou no Google", t: "sim" },
    ],
    nascer: (v, hoje, b) => {
      const p = b.pedidos.find((x) => x.id === v.pedidoId);
      return { status: "respondida", enviadaEm: hoje, clienteId: p?.clienteId ?? "", pedidoEm: p?.data ?? hoje, ...v, nota: Math.min(5, Math.max(1, Math.round(v.nota))) };
    },
    aoMudar: () => ({ status: "respondida" }),
    titulo: () => "Avaliação",
  },
  conteudos: {
    c: "conteudos", modulo: "conteudo", novo: "Novo post", varios: "posts",
    campos: [
      { id: "tema", r: "Tema", t: "texto", falta: true },
      { id: "formato", r: "Formato", t: "opcoes", op: [["reels", "Reels"], ["carrossel", "Carrossel"], ["post", "Post"], ["story", "Story"]] },
      { id: "data", r: "Dia de publicar", t: "data", falta: true },
      { id: "status", r: "Situação", t: "opcoes", op: [["ideia", "Ideia"], ["produzindo", "Produzindo"], ["pronto", "Pronto"], ["publicado", "Publicado"]] },
      { id: "gancho", r: "Gancho ou roteiro", t: "longo" },
      { id: "produtoId", r: "Produto", t: "produto" },
      { id: "alcance", r: "Alcance (depois de publicar)", t: "numero" },
    ],
    nascer: (v) => v,
    titulo: (x) => x.tema,
  },
  pixels: {
    c: "pixels", modulo: "rastreamento", novo: "Nova ferramenta", varios: "ferramentas",
    campos: [
      { id: "nome", r: "Nome", t: "texto", falta: true, ajuda: "Ex.: Pixel da loja" },
      { id: "plataforma", r: "Plataforma", t: "opcoes", op: [["meta", "Meta (Facebook e Instagram)"], ["ga4", "Google Analytics 4"], ["google-ads", "Google Ads"], ["tiktok", "TikTok"]] },
      { id: "identificador", r: "Código (ID)", t: "texto" },
      { id: "status", r: "Situação", t: "opcoes", op: [["ok", "Funcionando"], ["atencao", "Com problema"], ["parado", "Parado"]] },
      { id: "problemas", r: "O que precisa arrumar", t: "lista", ajuda: "Separe por vírgula." },
    ],
    nascer: (v) => ({ ultimoEvento: "não ligado ao sistema", eventos: [], problemas: [], ...v }),
    titulo: (x) => x.nome,
  },
  site: {
    c: "site", modulo: "funil", novo: "Lançar um dia", varios: "dias", importa: true,
    campos: [
      { id: "data", r: "Dia", t: "data", falta: true, nomes: ["data"] },
      { id: "dispositivo", r: "Aparelho", t: "opcoes", op: [["celular", "Celular"], ["computador", "Computador"]], nomes: ["dispositivo", "categoria do dispositivo", "device"] },
      { id: "visitas", r: "Visitas", t: "numero", falta: true, nomes: ["sessões", "acessos", "usuários"] },
      { id: "produto", r: "Viram um produto", t: "numero", nomes: ["visualizações de item", "produto"] },
      { id: "carrinho", r: "Puseram no carrinho", t: "numero", nomes: ["adições ao carrinho", "carrinho"] },
      { id: "checkout", r: "Começaram a pagar", t: "numero", nomes: ["finalizações de compra", "checkouts", "checkout"] },
      { id: "compras", r: "Compraram", t: "numero", nomes: ["compras", "pedidos", "transações"] },
    ],
    nascer: (v) => v,
    iguais: (x) => [`${x.data}:${x.dispositivo}`],
    titulo: (x) => x.data,
  },
  buscas: {
    c: "buscas", modulo: "garimpo", novo: "Nova busca", varios: "buscas", importa: true,
    campos: [
      { id: "termo", r: "O que procuraram", t: "texto", falta: true, nomes: ["termo", "busca", "palavra", "termo de pesquisa"] },
      { id: "buscas", r: "Quantas vezes", t: "numero", falta: true, padrao: 1, nomes: ["buscas", "quantidade", "pesquisas"] },
      { id: "resultados", r: "Quantos produtos apareceram", t: "numero", nomes: ["resultados"] },
      { id: "ultima", r: "Última vez", t: "data", nomes: ["data", "última busca"] },
    ],
    nascer: (v, hoje) => ({ ...v, ultima: v.ultima ?? hoje }),
    iguais: (x) => [semAcento(x.termo ?? "")],
    titulo: (x) => x.termo,
  },
  campanhas: {
    c: "campanhas", modulo: "anuncios", novo: "Nova campanha", varios: "campanhas",
    campos: [
      { id: "nome", r: "Nome", t: "texto", falta: true },
      { id: "plataforma", r: "Plataforma", t: "opcoes", op: [["meta", "Meta (Facebook e Instagram)"], ["google", "Google"]] },
      { id: "objetivo", r: "Objetivo", t: "opcoes", op: [["vendas", "Vendas"], ["conversas", "Conversas no WhatsApp"], ["remarketing", "Remarketing"], ["alcance", "Alcance"], ["pesquisa", "Pesquisa"], ["shopping", "Shopping"]] },
      { id: "status", r: "Situação", t: "opcoes", op: [["ativa", "Ativa"], ["pausada", "Pausada"], ["encerrada", "Encerrada"]] },
      { id: "orcamentoDia", r: "Verba por dia", t: "dinheiro" },
      { id: "publico", r: "Público", t: "texto" },
      { id: "frequencia", r: "Frequência", t: "numero" },
    ],
    nascer: (v, hoje) => ({ inicio: hoje, dias: [], criativos: 0, ...v }),
    iguais: (x) => ch("nome", x.nome),
    titulo: (x) => x.nome,
  },
};

export const chaveDoItem = (c: Colecao, x: V): string => (c === "cupons" ? x.codigo : c === "buscas" ? x.termo : c === "site" ? `${x.data}:${x.dispositivo}` : x.id);

/** Do texto digitado para o valor guardado. Devolve o motivo quando não dá. */
export function converter(c: Campo, t: string | boolean | undefined): { v?: unknown; erro?: string } {
  if (c.t === "sim") return { v: typeof t === "boolean" ? t : lerSim(String(t ?? "")) };
  const s = String(t ?? "").trim();
  if (!s) return c.falta ? { erro: `Falta ${c.r.toLowerCase()}.` } : { v: c.t === "numero" || c.t === "dinheiro" ? (typeof c.padrao === "number" ? c.padrao : 0) : c.t === "lista" ? [] : c.t === "opcoes" ? c.padrao ?? c.op![0][0] : c.t === "data" ? undefined : "" };
  if (c.t === "numero" || c.t === "dinheiro") {
    const n = lerNumero(s);
    if (n !== null && c.faixa && (n < c.faixa[0] || n > c.faixa[1])) return { erro: `${c.r} vai de ${c.faixa[0]} a ${c.faixa[1]}.` };
    return n === null ? { erro: `"${s.slice(0, 30)}" não é um número em ${c.r.toLowerCase()}.` } : { v: c.t === "dinheiro" ? Math.round(n * 100) / 100 : n };
  }
  if (c.t === "data") {
    const d = lerData(s);
    return d ? { v: d } : { erro: `"${s.slice(0, 30)}" não é uma data em ${c.r.toLowerCase()}. Use dia/mês/ano.` };
  }
  if (c.t === "opcoes") {
    const k = semAcento(s);
    const achado = c.op!.find(([v, r]) => semAcento(v) === k || semAcento(r) === k) ?? c.op!.find(([v, r]) => semAcento(r).includes(k) || k.includes(semAcento(v)));
    return { v: achado ? achado[0] : c.padrao ?? (c.id === "dispositivo" ? (/mob|cel|phone/.test(k) ? "celular" : "computador") : c.op![0][0]) };
  }
  if (c.t === "lista") return { v: s.split(/[,;|]/).map((x) => x.trim()).filter(Boolean) };
  return { v: s };
}

// ---------- planilhas ----------

export type Importacao = { mudancas: Mudanca[]; novos: number; atualizados: number; repetidos: number; erros: { linha: number; motivo: string }[]; notas: string[] };
const nadaAinda = (): Importacao => ({ mudancas: [], novos: 0, atualizados: 0, repetidos: 0, erros: [], notas: [] });

type Linha = { n: number; v: Record<string, string> };

/** Acha o cliente pelo telefone, e-mail ou nome; se não existir, cria. */
function clientesDaPlanilha(b: Banco, hoje: string, r: Importacao) {
  const achar = new Map<string, string>();
  for (const c of b.clientes) for (const k of [...CADASTROS.clientes.iguais!(c), `nome:${semAcento(c.nome)}`]) if (!achar.has(k)) achar.set(k, c.id);
  let criados = 0;
  return {
    pegar(d: { nome: string; telefone?: string; email?: string; cidade?: string; origem?: string }) {
      const ks = CADASTROS.clientes.iguais!(d);
      const id = ks.map((k) => achar.get(k)).find(Boolean) ?? (ks.length ? undefined : achar.get(`nome:${semAcento(d.nome)}`));
      if (id) return id;
      const novo = novoId("c");
      r.mudancas.push({ c: "clientes", op: "criar", id: novo, dados: { ...CADASTROS.clientes.nascer({ nome: d.nome, telefone: d.telefone ?? "", email: d.email ?? "", cidade: d.cidade ?? "", origem: d.origem ?? "Planilha", tipo: "consumidor", aceiteWhatsapp: false, aceiteEmail: false }, hoje, b), id: novo } });
      for (const k of [...ks, `nome:${semAcento(d.nome)}`]) if (!achar.has(k)) achar.set(k, novo);
      criados++;
      return novo;
    },
    fim: () => criados && r.notas.push(`${criados} ${criados === 1 ? "cliente novo entra" : "clientes novos entram"} no cadastro, sem autorização de campanha.`),
  };
}

export function importarCadastro(cad: Cadastro, linhas: Linha[], b: Banco, hoje: string): Importacao {
  const r = nadaAinda();
  const existentes = new Map<string, V>();
  if (cad.iguais) for (const x of b[cad.c] as V[]) for (const k of cad.iguais(x)) if (!existentes.has(k)) existentes.set(k, x);
  const quantos = new Map<string, number>();
  if (cad.repete) for (const x of b[cad.c] as V[]) quantos.set(cad.repete(x), (quantos.get(cad.repete(x)) ?? 0) + 1);
  const clientes = clientesDaPlanilha(b, hoje, r);
  const forn = new Map(b.fornecedores.map((f) => [semAcento(f.nome), f.id]));
  for (const { n, v } of linhas) {
    const dados: V = {};
    let erro = "";
    for (const c of cad.campos) {
      const veio = c.id in v && v[c.id] !== "";
      if (c.t === "fornecedor") {
        if (veio) dados[c.id] = forn.get(semAcento(v[c.id])) ?? "";
        continue;
      }
      if (c.t === "cliente") {
        if (!veio) erro ||= "Falta o cliente.";
        else if (!erro) dados[c.id] = clientes.pegar({ nome: v[c.id] });
        continue;
      }
      const x = converter(c, c.t === "sim" && !veio && c.padrao === true ? true : c.id === "aniversario" ? diaMes(v[c.id]) : v[c.id]);
      if (x.erro) erro ||= x.erro;
      else if (veio || c.falta || c.t !== "data") dados[c.id] = x.v;
      if (!veio && !c.falta) dados[`_${c.id}`] = true; // coluna vazia não apaga o que já existe
    }
    if (erro) {
      r.erros.push({ linha: n, motivo: erro });
      continue;
    }
    const limpos = Object.fromEntries(Object.entries(dados).filter(([k]) => !k.startsWith("_")));
    const igual = cad.repete?.(limpos);
    if (igual && quantos.get(igual)) {
      quantos.set(igual, quantos.get(igual)! - 1);
      r.repetidos++;
      continue;
    }
    const ja = cad.iguais?.(limpos).map((k) => existentes.get(k)).find(Boolean);
    if (ja) {
      const muda = Object.fromEntries(Object.entries(limpos).filter(([k]) => !dados[`_${k}`]));
      r.mudancas.push({ c: cad.c, op: "alterar", id: chaveDoItem(cad.c, ja), dados: muda });
      r.atualizados++;
    } else {
      const x = cad.nascer(limpos, hoje, { ...b, produtos: cad.c === "produtos" ? ({ length: b.produtos.length + r.novos } as Produto[]) : b.produtos });
      const id = cad.c === "buscas" || cad.c === "site" ? chaveDoItem(cad.c, x) : novoId(cad.c[0]);
      if (cad.c !== "buscas" && cad.c !== "site") x.id = id;
      r.mudancas.push({ c: cad.c, op: "criar", id, dados: x }, ...(cad.junto?.(x, hoje) ?? []));
      for (const k of cad.iguais?.(x) ?? []) existentes.set(k, x);
      r.novos++;
    }
  }
  clientes.fim();
  return r;
}
const diaMes = (t?: string) => {
  if (!t) return "";
  const d = lerData(t);
  if (d) return d.slice(5);
  const m = t.match(/^(\d{1,2})[/-](\d{1,2})$/);
  return m ? `${m[2].padStart(2, "0")}-${m[1].padStart(2, "0")}` : "";
};

/** Começo do código dos pedidos importados: eles não baixaram estoque, então cancelar também não devolve. */
export const DE_PLANILHA = "imp";

export const CAMPOS_PEDIDO: Campo[] = [
  { id: "numero", r: "Número do pedido", t: "numero", falta: true, nomes: ["pedido", "número", "order", "nº", "nº do pedido", "id do pedido", "name"] },
  { id: "data", r: "Data", t: "data", falta: true, nomes: ["data do pedido", "criado em", "data da compra", "created at"] },
  { id: "cliente", r: "Cliente", t: "texto", falta: true, nomes: ["nome", "comprador", "nome do cliente", "nome do comprador", "billing name"] },
  { id: "telefone", r: "Telefone", t: "texto", nomes: ["celular", "whatsapp", "phone"] },
  { id: "email", r: "E-mail", t: "texto", nomes: ["email"] },
  { id: "cidade", r: "Cidade", t: "texto", nomes: ["cidade de entrega", "shipping city"] },
  { id: "produto", r: "Produto", t: "texto", nomes: ["item", "nome do produto", "descrição", "lineitem name"] },
  { id: "sku", r: "Código (SKU)", t: "texto", nomes: ["sku", "código", "lineitem sku"] },
  { id: "quantidade", r: "Quantidade", t: "numero", nomes: ["qtd", "quantidade comprada", "lineitem quantity"] },
  { id: "preco", r: "Preço unitário", t: "dinheiro", nomes: ["preço", "valor unitário", "valor do produto", "lineitem price"] },
  { id: "desconto", r: "Desconto", t: "dinheiro", nomes: ["valor do desconto", "discount amount"] },
  { id: "frete", r: "Frete", t: "dinheiro", nomes: ["valor do frete", "shipping", "custo de envio"] },
  { id: "total", r: "Total", t: "dinheiro", nomes: ["valor total", "total do pedido", "valor"] },
  { id: "status", r: "Situação", t: "texto", nomes: ["status", "status do pedido", "estado do pedido", "financial status"] },
  { id: "pagamento", r: "Pagamento", t: "texto", nomes: ["forma de pagamento", "meio de pagamento", "payment method"] },
  { id: "canal", r: "Canal", t: "texto", nomes: ["origem", "canal de venda"] },
];
const primeiro = <T,>(t: string, regras: [RegExp, T][], outro: T) => regras.find(([r]) => r.test(semAcento(t)))?.[1] ?? outro;

/** Uma linha por item: as linhas com o mesmo número viram um pedido só. Não mexe no estoque nem no caixa. */
export function importarPedidos(linhas: Linha[], b: Banco, hoje: string): Importacao {
  const r = nadaAinda();
  const clientes = clientesDaPlanilha(b, hoje, r);
  const jaTem = new Set(b.pedidos.map((p) => p.numero));
  const produtos = new Map<string, Produto>();
  for (const p of b.produtos) for (const k of [...CADASTROS.produtos.iguais!(p), `nome:${semAcento(p.nome)}`]) produtos.set(k, p);
  const grupos = new Map<string, Linha[]>();
  for (const l of linhas) {
    const num = so(l.v.numero);
    if (!num) {
      r.erros.push({ linha: l.n, motivo: "Falta o número do pedido." });
      continue;
    }
    grupos.set(num, [...(grupos.get(num) ?? []), l]);
  }
  let semCadastro = 0;
  const n = (t?: string) => (t ? lerNumero(t) ?? 0 : 0);
  for (const [num, ls] of grupos) {
    const c = (k: string) => ls.map((l) => l.v[k]).find(Boolean) ?? "";
    const data = lerData(c("data"));
    if (!data || !c("cliente")) {
      r.erros.push({ linha: ls[0].n, motivo: !data ? `Data do pedido ${num} não reconhecida.` : `Falta o cliente do pedido ${num}.` });
      continue;
    }
    const numero = Number(num.slice(-12));
    if (jaTem.has(numero)) {
      r.repetidos++;
      continue;
    }
    jaTem.add(numero);
    const itens = ls
      .filter((l) => l.v.produto || l.v.sku)
      .map((l) => {
        const nome = l.v.produto || l.v.sku;
        let p = produtos.get(`sku:${semAcento(l.v.sku ?? "")}`) ?? produtos.get(`nome:${semAcento(nome)}`);
        const quantidade = n(l.v.quantidade) || 1;
        const preco = n(l.v.preco) || (ls.length === 1 ? n(l.v.total) / quantidade : 0);
        if (!p) {
          const id = novoId("p");
          p = { ...CADASTROS.produtos.nascer({ nome, sku: l.v.sku ?? "", ean: "", categoria: "", preco, custo: 0, minimo: 0, fornecedorId: "", ncm: "", ativo: true }, hoje, { ...b, produtos: { length: b.produtos.length + semCadastro } as Produto[] }), id } as Produto;
          r.mudancas.push({ c: "produtos", op: "criar", id, dados: p as unknown as Record<string, unknown> });
          for (const k of [...CADASTROS.produtos.iguais!(p), `nome:${semAcento(nome)}`]) produtos.set(k, p);
          semCadastro++;
        }
        return { produtoId: p.id, quantidade, preco: Math.round(preco * 100) / 100, custo: p.custo };
      });
    const desconto = Math.abs(n(c("desconto")));
    const frete = n(c("frete"));
    const soma = itens.reduce((t, i) => t + i.preco * i.quantidade, 0);
    const total = n(c("total")) || Math.max(0, soma - desconto + frete);
    const id = novoId(DE_PLANILHA);
    const p: Pedido = {
      id, numero, data, hora: Number(c("data").match(/\s(\d{1,2}):\d\d/)?.[1] ?? 12),
      clienteId: clientes.pegar({ nome: c("cliente"), telefone: c("telefone"), email: c("email"), cidade: c("cidade"), origem: "Loja virtual" }),
      canal: primeiro(c("canal"), [[/whats/, "whatsapp"], [/insta/, "instagram"], [/mercado|shopee|amazon|magalu|market/, "marketplace"], [/fisic|balcao|^loja$/, "loja"]], "site"),
      itens, subtotal: Math.round((soma || total - frete + desconto) * 100) / 100, desconto, frete, total: Math.round(total * 100) / 100,
      status: primeiro(c("status"), [[/cancel|estorn|devolv|refund|void/, "cancelado"], [/entreg|conclu|finaliz|fulfilled/, "entregue"], [/envi|transit|despach|transport/, "enviado"], [/separ|prepar|embal/, "separando"], [/pag[oa]|aprov|paid/, "pago"], [/pend|aguard|abert/, "aguardando"]], data < somarDias(hoje, -15) ? "entregue" : "pago"),
      pagamento: primeiro(c("pagamento"), [[/pix/, "pix"], [/boleto/, "boleto"], [/dinheiro|especie/, "dinheiro"]], "cartao"),
      cidade: c("cidade"),
    };
    r.mudancas.push({ c: "pedidos", op: "criar", id, dados: p as unknown as Record<string, unknown> });
    r.novos++;
  }
  clientes.fim();
  if (semCadastro) r.notas.push(`${semCadastro} ${semCadastro === 1 ? "produto novo entra" : "produtos novos entram"} no catálogo sem custo: preencha o custo para o lucro sair certo.`);
  r.notas.push("Pedidos de planilha contam nas vendas e no lucro, mas não mexem no estoque nem no caixa.");
  return r;
}

export const CAMPOS_ANUNCIO: Campo[] = [
  { id: "campanha", r: "Campanha", t: "texto", falta: true, nomes: ["nome da campanha", "campaign name", "campaign"] },
  { id: "data", r: "Dia", t: "data", falta: true, nomes: ["data", "início dos relatórios", "day"] },
  { id: "gasto", r: "Valor investido", t: "dinheiro", falta: true, nomes: ["valor usado (BRL)", "valor gasto", "valor usado", "custo", "amount spent"] },
  { id: "impressoes", r: "Impressões", t: "numero", nomes: ["impr.", "impr"] },
  { id: "alcance", r: "Alcance", t: "numero" },
  { id: "cliques", r: "Cliques", t: "numero", nomes: ["cliques no link", "cliques (todos)", "clicks"] },
  { id: "conversas", r: "Conversas", t: "numero", nomes: ["conversas por mensagem iniciadas", "conversas iniciadas"] },
  { id: "carrinhos", r: "Carrinhos", t: "numero", nomes: ["adições ao carrinho", "adicionar ao carrinho"] },
  { id: "compras", r: "Compras", t: "numero", nomes: ["conversões", "compras no site", "purchases", "resultados"] },
  { id: "receita", r: "Valor das vendas", t: "dinheiro", nomes: ["valor de conversão da compra", "valor de conversão de compras", "valor de conversão", "valor conv.", "receita"] },
  { id: "frequencia", r: "Frequência", t: "numero" },
];

/** Relatório por dia do Gerenciador de Anúncios ou do Google Ads. O dia que já existe é trocado pelo da planilha. */
export function importarAnuncios(linhas: Linha[], b: Banco, hoje: string, plataforma: Campanha["plataforma"]): Importacao {
  const r = nadaAinda();
  const n = (t?: string) => (t ? lerNumero(t) ?? 0 : 0);
  const grupos = new Map<string, { nome: string; dias: Map<string, MetricaDia>; freq: number }>();
  for (const { n: linha, v } of linhas) {
    if (!v.campanha || /^total/i.test(v.campanha)) continue;
    const data = lerData(v.data ?? "");
    if (!data) {
      r.erros.push({ linha, motivo: "Dia não reconhecido. Exporte o relatório com a divisão por dia." });
      continue;
    }
    const g = grupos.get(semAcento(v.campanha)) ?? { nome: v.campanha, dias: new Map(), freq: 0 };
    const d = g.dias.get(data) ?? { data, gasto: 0, impressoes: 0, alcance: 0, cliques: 0, conversas: 0, carrinhos: 0, compras: 0, receita: 0 };
    for (const k of ["gasto", "impressoes", "alcance", "cliques", "conversas", "carrinhos", "compras", "receita"] as const) d[k] = Math.round((d[k] + n(v[k])) * 100) / 100;
    g.dias.set(data, d);
    g.freq = n(v.frequencia) || g.freq;
    grupos.set(semAcento(v.campanha), g);
  }
  for (const [k, g] of grupos) {
    const ja = b.campanhas.find((c) => semAcento(c.nome) === k && c.plataforma === plataforma);
    const novos = [...g.dias.values()];
    const dias = [...(ja?.dias.filter((d) => !g.dias.has(d.data)) ?? []), ...novos].sort((a, z) => (a.data < z.data ? -1 : 1)).slice(-800);
    const imp = novos.reduce((t, d) => t + d.impressoes, 0);
    const alc = novos.reduce((t, d) => t + d.alcance, 0);
    const frequencia = Math.round((g.freq || (alc ? imp / alc : 0)) * 100) / 100;
    if (ja) {
      r.mudancas.push({ c: "campanhas", op: "alterar", id: ja.id, dados: { dias, frequencia: frequencia || ja.frequencia } });
      r.atualizados++;
    } else {
      const id = novoId("cp");
      const semana = novos.filter((d) => d.data >= somarDias(hoje, -7));
      r.mudancas.push({
        c: "campanhas", op: "criar", id,
        dados: { id, nome: g.nome, plataforma, dias, frequencia, inicio: dias[0].data, criativos: 0, publico: "", status: semana.length ? "ativa" : "pausada", orcamentoDia: semana.length ? Math.round(semana.reduce((t, d) => t + d.gasto, 0) / semana.length) : 0, objetivo: primeiro(g.nome, [[/remarket|retarget|rmkt/, "remarketing"], [/conversa|whats|mensagem/, "conversas"], [/shopping|pmax|performance max/, "shopping"], [/pesquisa|search|institucional|marca/, "pesquisa"], [/alcance|reconhec/, "alcance"]], "vendas") },
      });
      r.novos++;
    }
  }
  return r;
}

/** O que sai na planilha baixada: as mesmas colunas que a importação entende. */
export function planilhaDe(cad: Cadastro, b: Banco): (string | number)[][] {
  const mostra = (c: Campo, v: any): string | number => {
    if (v === undefined || v === null) return "";
    if (c.t === "sim") return v ? "sim" : "não";
    if (c.t === "data") return v ? v.split("-").reverse().join("/") : "";
    if (c.t === "numero" || c.t === "dinheiro") return String(v).replace(".", ",");
    if (c.t === "opcoes") return c.op!.find(([k]) => k === v)?.[1] ?? v;
    if (c.t === "lista") return v.join(", ");
    if (c.t === "cliente") return cliente(b, v)?.nome ?? "";
    if (c.t === "fornecedor") return b.fornecedores.find((f) => f.id === v)?.nome ?? "";
    return v;
  };
  return [cad.campos.map((c) => c.r), ...(b[cad.c] as V[]).map((x) => cad.campos.map((c) => mostra(c, x[c.id])))];
}
