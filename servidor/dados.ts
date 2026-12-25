// Os dados das lojas. Cada registro é um documento JSON preso a uma loja: toda consulta leva o código da
// loja, e o código da loja só chega aqui depois de conferido com o acesso da pessoa (lojaDe).

import { PLANOS, acesso, podeVerLoja, type Usuario as Pessoa } from "../src/nucleo/acesso.js";
import { AVISOS, EMAILS, ETAPAS_COBRANCA } from "../src/nucleo/modelos.js";
import { COLECOES, ErroDado, limparDados, podeLer, podeMudar, somaValida, veContato, type Mudanca } from "../src/nucleo/regras.js";
import type { Colecao, Loja } from "../src/nucleo/tipos.js";
import { ESQUEMA_CONTAS, definirEsquema, sql, transacao, type Sql } from "./base/banco.js";
import type { Usuario } from "./base/contas.js";
import { Erro, texto } from "./base/http.js";
import { novoId } from "./base/seguranca.js";

definirEsquema([
  ...ESQUEMA_CONTAS,
  `create table if not exists loja (id text primary key, dados jsonb not null, criada_em timestamptz not null default now(), atualizada_em timestamptz not null default now())`,
  `create table if not exists item (
    loja_id text not null references loja on delete cascade, colecao text not null, id text not null, dados jsonb not null,
    criado_em timestamptz not null default now(), atualizado_em timestamptz not null default now(), primary key (loja_id, colecao, id))`,
  `create index if not exists item_mudou on item (loja_id, atualizado_em)`,
  `create table if not exists apagado (loja_id text not null references loja on delete cascade, colecao text not null, id text not null, quando timestamptz not null default now())`,
  `create index if not exists apagado_quando on apagado (loja_id, quando)`,
  `create table if not exists decisao (loja_id text not null references loja on delete cascade, id text not null, status text not null, por text not null, quando timestamptz not null default now(), primary key (loja_id, id))`,
  `create table if not exists preferencia (loja_id text not null references loja on delete cascade, chave text not null, valor jsonb not null, primary key (loja_id, chave))`,
  `create table if not exists registro (id text primary key, quando timestamptz not null default now(), loja_id text, usuario text not null, acao text not null, modulo text not null)`,
  `create index if not exists registro_quando on registro (quando)`,
]);

/** A conta do banco no formato que a regra de acesso entende. */
export const pessoa = (u: Usuario): Pessoa =>
  u.papel === "especialista" || u.papel === "admin"
    ? { id: u.id, nome: u.nome, papel: u.papel as Pessoa["papel"], cargo: u.cargo, lojas: u.lojas, ficticio: false }
    : { id: u.id, nome: u.nome, papel: u.papel as Pessoa["papel"], cargo: u.cargo, lojaId: u.lojas[0], ficticio: false };

const hojeBrasil = () => new Date(Date.now() - 3 * 3600_000).toISOString().slice(0, 10);

// ---------- lojas ----------

export async function lojasDe(u: Pessoa): Promise<Loja[]> {
  const l = u.papel === "admin" ? await sql("select dados from loja order by criada_em") : await sql("select dados from loja where id = any($1) order by criada_em", [u.lojas ?? (u.lojaId ? [u.lojaId] : [])]);
  return l.map((x) => x.dados as Loja).filter((x) => podeVerLoja(u, x));
}
/** A loja pedida, só se a pessoa puder vê-la. Loja que não existe e loja de outra pessoa dão a mesma resposta. */
export async function lojaDe(u: Pessoa, id: unknown, q: Sql = sql): Promise<Loja> {
  const [l] = await q("select dados from loja where id = $1", [texto(id, 60)]);
  if (!l || !podeVerLoja(u, l.dados)) throw new Erro(404, "Loja não encontrada.");
  return l.dados as Loja;
}

const lista = (v: unknown) => (Array.isArray(v) ? v.filter((x) => typeof x === "string").slice(0, 60) : []);
const num = (v: unknown) => (typeof v === "number" && Number.isFinite(v) && Math.abs(v) < 1e10 ? v : 0);
function conferirLoja(d: any): Partial<Loja> {
  const r: Partial<Loja> = {};
  if ("nome" in d) {
    r.nome = texto(d.nome, 80);
    if (!r.nome) throw new Erro(400, "Falta o nome da loja.");
  }
  for (const k of ["segmento", "cidade", "responsavel"] as const) if (k in d) r[k] = texto(d[k], 80);
  if ("plano" in d) r.plano = d.plano in PLANOS ? d.plano : "loja";
  if ("regime" in d) r.regime = ["simples", "presumido", "real"].includes(d.regime) ? d.regime : "simples";
  if ("cor" in d) r.cor = /^#[0-9a-f]{6}$/i.test(d.cor) ? d.cor : "#0b1c43";
  if ("desde" in d) r.desde = /^\d{4}-\d\d-\d\d$/.test(d.desde) ? d.desde : hojeBrasil();
  for (const k of ["extras", "desligados"] as const) if (k in d) r[k] = lista(d[k]);
  for (const k of ["metaMensal", "custoFixoMensal", "saldoAjuste"] as const) if (k in d) r[k] = num(d[k]);
  return r;
}
export async function criarLoja(d: any): Promise<Loja> {
  const c = conferirLoja({ segmento: "", cidade: "", responsavel: "", plano: "loja", regime: "simples", cor: "", desde: "", extras: [], desligados: [], metaMensal: 0, custoFixoMensal: 0, ...d, nome: d?.nome });
  const loja = { ...c, id: novoId("l"), ficticia: false } as Loja;
  await transacao(async (q) => {
    await q("insert into loja (id, dados) values ($1, $2::jsonb)", [loja.id, JSON.stringify(loja)]);
    for (const [col, itens] of [["etapasCobranca", ETAPAS_COBRANCA], ["avisos", AVISOS], ["automacoesEmail", EMAILS]] as const)
      for (const x of itens) await q("insert into item (loja_id, colecao, id, dados) values ($1, $2, $3, $4::jsonb)", [loja.id, col, x.id, JSON.stringify(x)]);
  });
  return loja;
}
/** O administrador muda tudo. Quem edita o financeiro ou o lucro da própria loja muda só a meta, o custo fixo, o saldo e o regime. */
export async function ajustarLoja(u: Pessoa, id: unknown, dados: unknown) {
  const loja = await lojaDe(u, id);
  if (!dados || typeof dados !== "object") throw new Erro(400, "Pedido inválido.");
  const livres = ["metaMensal", "custoFixoMensal", "saldoAjuste", "regime"];
  if (u.papel !== "admin") {
    const cuida = ["financeiro", "lucro"].some((m) => acesso(u, loja, m) === "editar");
    if (!cuida || Object.keys(dados).some((k) => !livres.includes(k))) throw new Erro(403, "Só a E-Company muda isso.");
  }
  const novo = conferirLoja(dados);
  const [l] = await sql("update loja set dados = dados || $2::jsonb, atualizada_em = now() where id = $1 returning dados", [loja.id, JSON.stringify(novo)]);
  return l.dados as Loja;
}

/** Venda dos últimos 30 dias de cada loja, para a lista de clientes da E-Company. */
export async function resumos(lojas: Loja[]) {
  const de = new Date(Date.now() - 3 * 3600_000 - 29 * 86400_000).toISOString().slice(0, 10);
  const l = await sql("select loja_id, count(*)::int as pedidos, sum((dados->>'total')::numeric)::float8 as total from item where colecao = 'pedidos' and loja_id = any($1) and dados->>'data' >= $2 and dados->>'status' <> 'cancelado' group by loja_id", [lojas.map((x) => x.id), de]);
  return Object.fromEntries(l.map((x) => [x.loja_id, { faturamento: x.total, pedidos: x.pedidos }]));
}

// ---------- leitura ----------

const POR_PARTE = 2500;
const BYTES = 3_000_000; // a resposta de uma função na Vercel vai até 4,5 MB

/** Devolve a loja em partes: a tela pede de novo com `depois` enquanto vier `proximo`. */
export async function lerLoja(u: Pessoa, id: unknown, depois = "", desde = "") {
  const loja = await lojaDe(u, id);
  const visiveis = COLECOES.filter((c) => podeLer(u, loja, c));
  const contato = veContato(u, loja);
  const recente = desde && !Number.isNaN(Date.parse(desde)) ? desde : null;
  const [col = "", iid = ""] = depois ? (JSON.parse(Buffer.from(depois, "base64url").toString() || "[]") as string[]) : [];
  const [{ agora }] = await sql("select (now() - interval '2 seconds') as agora"); // folga para gravação em andamento
  const linhas = await sql(
    `select colecao, id, dados, extract(epoch from criado_em)::float8 as em from item
     where loja_id = $1 and colecao = any($2) and (colecao, id) > ($3, $4) ${recente ? "and atualizado_em > $5::timestamptz" : ""}
     order by colecao, id limit ${POR_PARTE}`,
    [loja.id, visiveis, col, iid, ...(recente ? [recente] : [])],
  );
  const itens: unknown[] = [];
  let bytes = 0;
  let ultimo: string[] | null = null;
  for (const l of linhas) {
    const dados = l.colecao === "clientes" && !contato ? { ...l.dados, telefone: "", email: "", aniversario: undefined, tags: [] } : l.dados;
    bytes += JSON.stringify(dados).length;
    if (itens.length && bytes > BYTES) break;
    itens.push([l.colecao, l.id, dados, l.em]);
    ultimo = [l.colecao, l.id];
  }
  const proximo = ultimo && (itens.length < linhas.length || linhas.length === POR_PARTE) ? Buffer.from(JSON.stringify(ultimo)).toString("base64url") : null;
  const r: Record<string, unknown> = { loja, itens, proximo, agora: new Date(agora).toISOString(), acesso: assinaturaDe(u, loja) };
  if (!depois) {
    r.decisoes = Object.fromEntries((await sql("select id, status, por, quando from decisao where loja_id = $1 and quando > now() - interval '60 days'", [loja.id])).map((d) => [d.id, { status: d.status, por: d.por, quando: d.quando }]));
    r.preferencias = Object.fromEntries((await sql("select chave, valor from preferencia where loja_id = $1", [loja.id])).map((p) => [p.chave, p.valor]));
    r.apagados = recente ? await sql("select colecao, id from apagado where loja_id = $1 and quando > $2::timestamptz and colecao = any($3)", [loja.id, recente, visiveis]) : [];
  }
  return r;
}
/** Muda quando o plano, as áreas ou o cargo mudam: a tela recarrega tudo em vez de só o que é novo. */
const assinaturaDe = (u: Pessoa, l: Loja) => [u.papel, l.plano, ...[...l.extras].sort(), "-", ...[...l.desligados].sort()].join(",");

// ---------- gravação ----------

const ID = /^[^\u0000-\u001f]{1,160}$/;

export async function mudar(u: Pessoa, lojaId: unknown, entrada: unknown) {
  const loja = await lojaDe(u, lojaId);
  if (!Array.isArray(entrada) || !entrada.length || entrada.length > 1200) throw new Erro(400, "Pedido inválido.");
  const hoje = hojeBrasil();
  const lista: Mudanca[] = entrada.map((m: any) => {
    if (!m || !COLECOES.includes(m.c) || !["criar", "alterar", "remover"].includes(m.op) || typeof m.id !== "string" || !ID.test(m.id)) throw new Erro(400, "Pedido inválido.");
    if (m.soma !== undefined && (m.op !== "alterar" || !somaValida(m.c, m.soma))) throw new Erro(400, "Pedido inválido.");
    const x: Mudanca = { c: m.c, op: m.op, id: m.id, soma: m.soma };
    if (m.op !== "remover") {
      if (m.dados !== undefined && (typeof m.dados !== "object" || m.dados === null || Array.isArray(m.dados))) throw new Erro(400, "Pedido inválido.");
      try {
        x.dados = limparDados(m.c, m.dados ?? {}, m.op === "criar", hoje);
      } catch (e) {
        throw e instanceof ErroDado ? new Erro(400, e.message) : e;
      }
      if (JSON.stringify(x.dados).length > 400_000) throw new Erro(413, "Registro grande demais.");
    }
    if (!podeMudar(u, loja, x)) throw new Erro(403, "O seu acesso não permite essa alteração.");
    return x;
  });
  return transacao((q) => aplicar(q, loja.id, lista));
}

const comId = (c: Colecao, id: string, d: Record<string, unknown>) => (c === "cupons" || c === "buscas" || c === "site" ? d : { ...d, id });

async function aplicar(q: Sql, loja: string, mudancas: Mudanca[]) {
  const trocas: { c: Colecao; id: string; dados: Record<string, unknown> }[] = [];
  let numeros: Set<number> | null = null;
  for (const m of mudancas) {
    if (m.op === "remover") {
      const r = await q("delete from item where loja_id = $1 and colecao = $2 and id = $3 returning id", [loja, m.c, m.id]);
      if (r.length) await q("insert into apagado (loja_id, colecao, id) values ($1, $2, $3)", [loja, m.c, m.id]);
    } else if (m.op === "criar") {
      const d = comId(m.c, m.id, m.dados!);
      if (m.c === "pedidos") {
        // duas pessoas lançando pedido ao mesmo tempo: o segundo recebe o próximo número livre
        if (!numeros) {
          await q("select pg_advisory_xact_lock(hashtext($1))", [`pedido:${loja}`]);
          numeros = new Set((await q("select (dados->>'numero')::float8 as n from item where loja_id = $1 and colecao = 'pedidos' and id <> $2", [loja, m.id])).map((x) => x.n));
        }
        if (!d.numero || numeros.has(d.numero as number)) {
          d.numero = [...numeros].reduce((a, z) => Math.max(a, z), 1000) + 1;
          trocas.push({ c: m.c, id: m.id, dados: { numero: d.numero } });
        }
        numeros.add(d.numero as number);
      }
      await q("insert into item (loja_id, colecao, id, dados) values ($1, $2, $3, $4::jsonb) on conflict do nothing", [loja, m.c, m.id, JSON.stringify(d)]);
    } else {
      if (Object.keys(m.dados ?? {}).length) await q("update item set dados = jsonb_strip_nulls(dados || $4::jsonb), atualizado_em = now() where loja_id = $1 and colecao = $2 and id = $3", [loja, m.c, m.id, JSON.stringify(m.dados)]);
      for (const [k, v] of Object.entries(m.soma ?? {}))
        await q("update item set dados = dados || jsonb_build_object($4::text, greatest(0, coalesce((dados->>$4::text)::numeric, 0) + $5::numeric)), atualizado_em = now() where loja_id = $1 and colecao = $2 and id = $3", [loja, m.c, m.id, k, v]);
    }
  }
  return { trocas };
}

// ---------- decisões, preferências e registro ----------

export async function decidir(u: Pessoa, c: any) {
  const loja = await lojaDe(u, c.loja);
  if (!["aprovada", "recusada", "adiada"].includes(c.status) || !texto(c.id, 160)) throw new Erro(400, "Pedido inválido.");
  if (acesso(u, loja, texto(c.modulo, 40)) !== "editar") throw new Erro(403, "O seu acesso não permite decidir isso.");
  await sql("insert into decisao (loja_id, id, status, por) values ($1, $2, $3, $4) on conflict (loja_id, id) do update set status = excluded.status, por = excluded.por, quando = now()", [loja.id, texto(c.id, 160), c.status, u.nome]);
}
const DONO_DA_CHAVE: Record<string, string> = { auto: "automacoes", implantacao: "ec-implantacao", reforma: "impostos" };
export async function guardarPreferencia(u: Pessoa, c: any) {
  const loja = await lojaDe(u, c.loja);
  const modulo = DONO_DA_CHAVE[texto(c.chave, 40)];
  if (!modulo || !c.valor || typeof c.valor !== "object" || JSON.stringify(c.valor).length > 20_000) throw new Erro(400, "Pedido inválido.");
  if (acesso(u, loja, modulo) !== "editar") throw new Erro(403, "O seu acesso não permite essa alteração.");
  await sql("insert into preferencia (loja_id, chave, valor) values ($1, $2, $3::jsonb) on conflict (loja_id, chave) do update set valor = excluded.valor", [loja.id, c.chave, JSON.stringify(c.valor)]);
}
export async function registrar(u: Pessoa, lojaId: string | null, acao: unknown, modulo: unknown) {
  const a = texto(acao, 400);
  if (a) await sql("insert into registro (id, loja_id, usuario, acao, modulo) values ($1, $2, $3, $4, $5)", [novoId("r"), lojaId, u.nome, a, texto(modulo, 40)]);
}
