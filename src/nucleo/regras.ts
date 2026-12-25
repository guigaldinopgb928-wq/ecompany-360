// As regras de dados que valem dos dois lados. A tela usa para esconder botão; o servidor usa para barrar.
//  - LEITURA: em quais áreas cada coleção aparece (basta a pessoa ver uma delas para receber os dados);
//  - ESCRITA: em quais áreas ela pode ser alterada;
//  - CAMPOS: o formato de cada coleção. Campo desconhecido é descartado e tipo errado é recusado.

import { acesso, type Usuario } from "./acesso.js";
import type { Colecao, Loja } from "./tipos.js";

export type Mudanca = {
  c: Colecao;
  op: "criar" | "alterar" | "remover";
  id: string;
  dados?: Record<string, unknown>;
  /** soma em cima do valor que estiver gravado: duas pessoas mexendo no estoque não apagam a conta uma da outra */
  soma?: Record<string, number>;
};

export const LEITURA: Record<Colecao, string[]> = {
  fornecedores: ["fornecedores", "produtos", "estoque", "notas", "garimpo", "impostos"],
  produtos: ["produtos", "estoque", "notas", "pedidos", "vendas", "lucro", "impostos", "garimpo", "conteudo", "atendimento"],
  movimentos: ["estoque"],
  notas: ["notas", "fornecedores", "impostos"],
  clientes: ["clientes", "pedidos", "cobranca", "reativacao", "avaliacoes", "agenda", "atendimento", "whatsapp", "email"],
  pedidos: ["pedidos", "vendas", "relatorio", "clientes", "lucro", "impostos", "anuncios", "estoque", "reativacao", "avaliacoes", "garimpo", "atendimento"],
  site: ["funil", "relatorio", "garimpo"],
  buscas: ["funil", "garimpo"],
  campanhas: ["anuncios", "relatorio", "lucro"],
  pixels: ["rastreamento"],
  lancamentos: ["financeiro", "lucro"],
  cobrancas: ["cobranca", "financeiro"],
  etapasCobranca: ["cobranca"],
  mensagens: ["whatsapp", "email", "reativacao"],
  automacoesEmail: ["email", "automacoes"],
  cupons: ["cupons", "whatsapp", "email", "pedidos"],
  avaliacoes: ["avaliacoes", "relatorio"],
  avisos: ["avisos", "automacoes", "pedidos"],
  leads: ["leads"],
  prospeccao: ["prospeccao"],
  conversas: ["atendimento"],
  conteudos: ["conteudo"],
  agenda: ["agenda"],
};
export const COLECOES = Object.keys(LEITURA) as Colecao[];

/** Quem cria e quem altera. Quando o registro nasce em outra área (cliente novo no meio do pedido), ela entra em `criar`. */
export const ESCRITA: Record<Colecao, { editar: string[]; criar?: string[] }> = {
  fornecedores: { editar: ["fornecedores"], criar: ["notas"] },
  produtos: { editar: ["produtos", "estoque", "notas"], criar: ["pedidos"] },
  movimentos: { editar: ["estoque"], criar: ["notas", "produtos", "pedidos"] },
  notas: { editar: ["notas"] },
  clientes: { editar: ["clientes"], criar: ["pedidos", "agenda", "cobranca", "atendimento"] },
  pedidos: { editar: ["pedidos"] },
  site: { editar: ["funil"] },
  buscas: { editar: ["funil", "garimpo"] },
  campanhas: { editar: ["anuncios"] },
  pixels: { editar: ["rastreamento"] },
  lancamentos: { editar: ["financeiro"], criar: ["pedidos", "cobranca"] },
  cobrancas: { editar: ["cobranca"], criar: ["pedidos"] },
  etapasCobranca: { editar: ["cobranca"] },
  mensagens: { editar: ["whatsapp", "email", "reativacao"] },
  automacoesEmail: { editar: ["email"] },
  cupons: { editar: ["cupons"] },
  avaliacoes: { editar: ["avaliacoes"] },
  avisos: { editar: ["avisos"] },
  leads: { editar: ["leads"] },
  prospeccao: { editar: ["prospeccao"] },
  conversas: { editar: ["atendimento"] },
  conteudos: { editar: ["conteudo"] },
  agenda: { editar: ["agenda"] },
};
/** Campos que aceitam soma e, além da área da coleção, quais áreas podem somar. */
const SOMA: Partial<Record<Colecao, Record<string, string[]>>> = {
  produtos: { estoque: ["pedidos"] },
  cupons: { usos: ["pedidos"], receita: ["pedidos"], descontoDado: ["pedidos"] },
  mensagens: { enviados: [] },
};

/** Registros criados junto com um pedido (o código deles é o do pedido com este começo) e o que muda neles fora da área dona. */
const DO_PEDIDO: Partial<Record<Colecao, { comeco: string; campos: string[] }>> = {
  lancamentos: { comeco: "l-d", campos: ["pagoEm"] },
  cobrancas: { comeco: "b-d", campos: ["status", "pagoEm"] },
};

const tem = (u: Usuario, l: Loja, modulos: string[], nivel: "ver" | "editar") =>
  modulos.some((m) => {
    const a = acesso(u, l, m);
    return a === "editar" || (nivel === "ver" && a === "ver");
  });

export const podeLer = (u: Usuario, l: Loja, c: Colecao) => tem(u, l, LEITURA[c], "ver");

/** Telefone e e-mail só vão para cargos que cuidam de cliente. Quem separa pedido vê só o nome. */
export const veContato = (u: Usuario, l: Loja) => acesso(u, l, "clientes") !== "sem-permissao";

export function podeMudar(u: Usuario, l: Loja, m: Mudanca) {
  const e = ESCRITA[m.c];
  if (!e) return false;
  if (tem(u, l, e.editar, "editar")) return true;
  // quem manda mensagem registra na hora o "não quero mais receber"
  if (m.c === "clientes" && m.op === "alterar" && !m.soma && Object.entries(m.dados ?? {}).every(([k, v]) => (k === "aceiteWhatsapp" || k === "aceiteEmail") && v === false)) return tem(u, l, ["clientes", "whatsapp", "email", "reativacao", "atendimento"], "editar");
  // a entrada e o boleto que nasceram de um pedido acompanham o pedido: quem cuida dele confirma o pagamento ou cancela
  const junto = DO_PEDIDO[m.c];
  if (junto && m.id.startsWith(junto.comeco) && (m.op === "remover" || (m.op === "alterar" && !m.soma && Object.keys(m.dados ?? {}).every((k) => junto.campos.includes(k))))) return tem(u, l, m.op === "remover" ? ["pedidos"] : ["pedidos", "cobranca"], "editar");
  if (m.op === "criar") {
    // fora do financeiro só nasce entrada de venda ou de cobrança, nunca uma despesa
    if (m.c === "lancamentos" && m.dados?.tipo !== "entrada") return false;
    return tem(u, l, e.criar ?? [], "editar");
  }
  if (m.op === "alterar" && m.soma && !Object.keys(m.dados ?? {}).length) return Object.keys(m.soma).every((k) => tem(u, l, SOMA[m.c]?.[k] ?? [], "editar"));
  return false;
}

// ---------- formato de cada coleção ----------
// t texto · T texto longo · n número · b sim/não · d data · l lista de textos · a|b|c opções · {…} lista de itens · ? pode faltar

const CAMPOS: Record<Colecao, string> = {
  fornecedores: "nome:t cidade:t uf:t cnpj:t regime:regular|simples categorias:l prazoDias:n pedidoMinimo:n avaliacao:n contato:t",
  produtos: "sku:t ean:t nome:t categoria:t ncm:t classe:padrao|reduzida60|zero|seletivo classeConferida:b preco:n custo:n estoque:n minimo:n fornecedorId:t popularidade:n criadoEm:d ativo:b",
  movimentos: "produtoId:t data:d tipo:entrada|saida|ajuste quantidade:n origem:manual|nota|venda|devolucao ref?:t custoUnit?:n",
  notas: "numero:t serie:t chave:t fornecedorId:t emitente:t data:d valor:n frete:n itens:{codigo:t,ean:t,descricao:t,ncm:t,quantidade:n,unidade:t,valorUnit:n,total:n,produtoId?:t,ibs?:n,cbs?:n} status:lancada|conferir|importada vencimento:d ibs?:n cbs?:n",
  clientes: "nome:t telefone:t email:t cidade:t origem:t criadoEm:d aceiteWhatsapp:b aceiteEmail:b tipo:consumidor|empresa tags:l aniversario?:t",
  pedidos: "numero:n clienteId:t data:d hora:n canal:loja|site|whatsapp|instagram|marketplace itens:{produtoId:t,quantidade:n,preco:n,custo:n} subtotal:n desconto:n frete:n total:n status:aguardando|pago|separando|enviado|entregue|cancelado pagamento:pix|cartao|boleto|dinheiro cupom?:t campanhaId?:t cidade:t",
  site: "data:d dispositivo:celular|computador visitas:n produto:n carrinho:n checkout:n compras:n",
  buscas: "termo:t buscas:n resultados:n ultima:d",
  campanhas: "plataforma:meta|google nome:t objetivo:vendas|conversas|remarketing|alcance|pesquisa|shopping status:ativa|pausada|encerrada orcamentoDia:n inicio:d dias:{data:d,gasto:n,impressoes:n,alcance:n,cliques:n,conversas:n,carrinhos:n,compras:n,receita:n} frequencia:n publico:t criativos:n",
  pixels: "nome:t plataforma:meta|ga4|google-ads|tiktok identificador:t status:ok|atencao|parado ultimoEvento:t qualidade?:n eventos:{nome:t,site:n,plataforma:n} problemas:l",
  lancamentos: "tipo:saida|entrada categoria:t descricao:t valor:n vencimento:d pagoEm?:d recorrente?:b ref?:t",
  cobrancas: "clienteId:t descricao:t valor:n vencimento:d status:aberta|paga|negociando|cancelada pagoEm?:d etapas:l",
  etapasCobranca: "dias:n canal:whatsapp|email titulo:t texto:T ativa:b",
  mensagens: "canal:whatsapp|email nome:t segmento:t texto:T assunto?:t status:rascunho|agendada|enviada data:d enviados:n abertos:n cliques:n respostas:n vendas:n receita:n descadastros:n cupom?:t grupo?:t feitos?:l",
  automacoesEmail: "nome:t gatilho:t ativa:b enviados30:n receita30:n abertura:n",
  cupons: "codigo:t tipo:percentual|valor|frete valor:n minimo:n validade:d limite:n usos:n receita:n descontoDado:n ativo:b campanha?:t",
  avaliacoes: "pedidoId:t clienteId:t pedidoEm:d enviadaEm:d status:aguardando|respondida|sem-resposta nota?:n comentario?:T resolvida?:b noGoogle?:b",
  avisos: "evento:t titulo:t texto:T ativo:b enviados30:n canal:whatsapp|email",
  leads: "nome:t empresa?:t telefone:t origem:t texto:T etapa:novo|conversando|orcamento|negociacao|ganho|perdido valor:n criadoEm:d ultimoContato:d proximoContato?:d followups:n motivo?:t",
  prospeccao: "nome:t categoria:t cidade:t bairro:t nota:n avaliacoes:n temSite:b instagram:b status:nova|abordada|respondeu|reuniao|cliente|descartada busca:t telefone?:t",
  conversas: "clienteId?:t nome:t canal:whatsapp|instagram|site status:aberta|aguardando|resolvida responsavel:equipe|ia assunto:t data:d naoLida:b mensagens:{autor:t,texto:T,hora:t}",
  conteudos: "formato:post|carrossel|reels|story tema:t gancho:T data:d status:ideia|produzindo|pronto|publicado produtoId?:t slides?:{titulo:t,texto:T} alcance?:n",
  agenda: "tipo:t clienteId:t data:d hora:t duracao:n status:marcado|confirmado|feito|faltou|remarcar lembrete:b",
};

type Campo = { nome: string; opcional: boolean; tipo: string };
const lerCampos = (s: string, separador: RegExp): Campo[] =>
  s.split(separador).map((x) => {
    const i = x.indexOf(":");
    const nome = x.slice(0, i);
    return { nome: nome.replace("?", ""), opcional: nome.endsWith("?"), tipo: x.slice(i + 1) };
  });
const formato = Object.fromEntries(COLECOES.map((c) => [c, lerCampos(CAMPOS[c], / (?![^{]*\})/)])) as Record<Colecao, Campo[]>;

const DATA = /^\d{4}-(0[1-9]|1[0-2])-(0[1-9]|[12]\d|3[01])$/;
export class ErroDado extends Error {}
const recusa = (campo: string): never => {
  throw new ErroDado(`O campo "${campo}" veio com um valor que não dá para guardar.`);
};
// letras de controle não têm uso em cadastro e quebram planilha e mensagem
const texto = (v: string, max: number) => v.replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/g, "").slice(0, max);

function valor(campo: string, tipo: string, v: unknown): unknown {
  if (tipo === "t" || tipo === "T") return typeof v === "string" ? texto(v, tipo === "T" ? 4000 : 400) : typeof v === "number" ? String(v) : recusa(campo);
  if (tipo === "n") return typeof v === "number" && Number.isFinite(v) && Math.abs(v) < 1e12 ? v : recusa(campo);
  if (tipo === "b") return typeof v === "boolean" ? v : recusa(campo);
  if (tipo === "d") return typeof v === "string" && DATA.test(v.slice(0, 10)) ? v.slice(0, 10) : recusa(campo);
  if (tipo === "l") return Array.isArray(v) && v.length <= 2000 && v.every((x) => typeof x === "string") ? v.map((x) => texto(x, 400)) : recusa(campo);
  if (tipo.startsWith("{")) {
    if (!Array.isArray(v) || v.length > 3000) return recusa(campo);
    const itens = lerCampos(tipo.slice(1, -1), /,/);
    return v.map((x) => (x && typeof x === "object" ? conferir(itens, x as Record<string, unknown>, true) : recusa(campo)));
  }
  return tipo.split("|").includes(v as string) ? v : recusa(campo);
}
const padrao = (tipo: string): unknown => (tipo === "t" || tipo === "T" ? "" : tipo === "n" ? 0 : tipo === "b" ? false : tipo === "l" || tipo.startsWith("{") ? [] : tipo.split("|")[0]);

function conferir(campos: Campo[], dados: Record<string, unknown>, inteiro: boolean, hoje = "2026-01-01") {
  const r: Record<string, unknown> = {};
  for (const c of campos) {
    const v = dados[c.nome];
    if (v === undefined || v === null) {
      if (inteiro) {
        if (!c.opcional) r[c.nome] = c.tipo === "d" ? hoje : padrao(c.tipo);
      } else if (v === null) r[c.nome] = c.opcional ? null : recusa(c.nome); // null apaga o campo, e só o que pode faltar
    } else r[c.nome] = valor(c.nome, c.tipo, v);
  }
  return r;
}

/** Confere e limpa um registro antes de guardar. */
export function limparDados(c: Colecao, dados: Record<string, unknown>, criando: boolean, hoje: string) {
  return conferir(formato[c], dados, criando, hoje);
}
export function somaValida(c: Colecao, s: unknown): s is Record<string, number> {
  return !!s && typeof s === "object" && Object.entries(s).every(([k, v]) => !!SOMA[c]?.[k] && typeof v === "number" && Number.isFinite(v) && Math.abs(v) < 1e9);
}
