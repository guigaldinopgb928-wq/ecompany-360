// Conversa com o servidor e a cópia em memória da loja aberta (sistema de verdade).
// A mudança aparece na hora e vai para o servidor em seguida; se ele recusar, a tela volta ao que está gravado.

import type { Usuario } from "./acesso";
import { bancoVazio } from "./modelos";
import type { Mudanca } from "./regras";
import type { Decisao } from "./repo";
import type { Banco, Colecao, Loja, Registro } from "./tipos";

export class ErroApi extends Error {
  constructor(
    m: string,
    public status: number,
    public codigo?: string,
  ) {
    super(m);
  }
}
let aoFalhar: (m: string) => void = () => {};
let aoSair: () => void = () => {};
export const definirAvisos = (falha: (m: string) => void, saiu: () => void) => {
  aoFalhar = falha;
  aoSair = saiu;
};
export async function api<T = any>(rota: string, corpo?: unknown): Promise<T> {
  let r: Response;
  try {
    r = await fetch(`/api/${rota}`, corpo === undefined ? { credentials: "same-origin" } : { method: "POST", credentials: "same-origin", headers: { "content-type": "application/json" }, body: JSON.stringify(corpo) });
  } catch {
    throw new ErroApi("Sem conexão com a internet.", 0);
  }
  const j = await r.json().catch(() => ({}));
  if (!r.ok) {
    if (j.codigo === "sem-login") aoSair();
    throw new ErroApi(j.erro ?? "O servidor não respondeu direito. Tente de novo.", r.status, j.codigo);
  }
  return j as T;
}

export type Resumo = { faturamento: number; pedidos: number };
export type Pessoa = { id: string; nome: string; email: string; papel: Usuario["papel"]; cargo: string; lojas: string[]; ativo: boolean; provisoria: boolean; ultimoAcesso: string | null };
type Estado = {
  usuario: Usuario;
  email: string;
  lojas: Loja[];
  resumos: Record<string, Resumo>;
  bancos: Map<string, Banco>;
  decisoes: Record<string, Decisao>;
  preferencias: Record<string, unknown>;
  registros: Registro[];
  pessoas: Pessoa[];
  aberta: string;
  marco: string;
  acesso: string;
};
let E: Estado | null = null;
export const estado = () => E;
let avisar: () => void = () => {};
export const definirOuvinte = (f: () => void) => (avisar = f);

const vazios = new Map<string, Banco>();
export function bancoDe(lojaId: string): Banco {
  const b = E?.bancos.get(lojaId);
  if (b) return b;
  const l = E!.lojas.find((x) => x.id === lojaId)!;
  const v = vazios.get(lojaId);
  if (v && v.loja === l) return v;
  const novo = bancoVazio(l);
  vazios.set(lojaId, novo);
  return novo;
}

export async function entrar() {
  const t = await api("inicio");
  E = { usuario: t.usuario, email: t.email, lojas: t.lojas, resumos: t.resumos, bancos: new Map(), decisoes: {}, preferencias: {}, registros: [], pessoas: [], aberta: "", marco: "", acesso: "" };
  avisar();
}
export function esquecer() {
  E = null;
  vazios.clear();
  avisar();
}

type Item = [Colecao, string, any, number];
/** Pedidos do mais antigo para o mais novo (é como os cálculos leem); o resto, do mais novo para o mais antigo. */
const ordemPedidos = (l: Banco["pedidos"]) => l.sort((a, z) => (a.data !== z.data ? (a.data < z.data ? -1 : 1) : a.hora - z.hora || a.numero - z.numero));

export async function abrirLoja(id: string) {
  if (!E) return;
  const eu = E;
  const itens: Item[] = [];
  let depois = "";
  let cab: any;
  do {
    const t = await api(`loja?id=${encodeURIComponent(id)}&depois=${depois}`);
    cab ??= t;
    itens.push(...t.itens);
    depois = t.proximo ?? "";
  } while (depois);
  if (E !== eu) return; // saiu ou trocou de conta no meio do caminho
  const b = bancoVazio(cab.loja);
  itens.sort((a, z) => z[3] - a[3] || (a[1] < z[1] ? 1 : -1));
  for (const [c, , dados] of itens) (b[c] as any[]).push(dados);
  ordemPedidos(b.pedidos);
  E.bancos = new Map([[id, b]]); // só a loja aberta fica na memória
  E.lojas = E.lojas.map((l) => (l.id === id ? cab.loja : l));
  E.decisoes = cab.decisoes;
  E.preferencias = cab.preferencias;
  E.aberta = id;
  E.marco = cab.agora;
  E.acesso = cab.acesso;
  avisar();
}

const chave = (c: Colecao, x: any): string => (c === "cupons" ? x.codigo : c === "buscas" ? x.termo : c === "site" ? `${x.data}:${x.dispositivo}` : x.id);

let fila: Promise<unknown> = Promise.resolve();
let pendentes = 0;
export const salvando = () => pendentes > 0;

/** Busca só o que mudou desde a última leitura. Não roda com gravação em andamento. */
export async function atualizar() {
  if (!E?.aberta || pendentes) return;
  const eu = E;
  const id = E.aberta;
  const t = await api(`loja?id=${encodeURIComponent(id)}&desde=${encodeURIComponent(E.marco)}`);
  if (pendentes || E !== eu || E.aberta !== id) return;
  if (t.proximo || t.acesso !== E.acesso) return abrirLoja(id); // muita novidade, ou o plano e o cargo mudaram
  E.marco = t.agora;
  const antigo = E.bancos.get(id)!;
  let b = antigo;
  for (const [c, k, dados] of t.itens as Item[]) {
    const l = b[c] as any[];
    const i = l.findIndex((x) => chave(c, x) === k);
    if (i >= 0 && JSON.stringify(l[i]) === JSON.stringify(dados)) continue;
    const nova = i >= 0 ? l.map((x, n) => (n === i ? dados : x)) : [dados, ...l];
    b = { ...b, [c]: c === "pedidos" ? ordemPedidos(nova) : nova };
  }
  for (const a of t.apagados as { colecao: Colecao; id: string }[]) {
    const l = b[a.colecao] as any[];
    if (l.some((x) => chave(a.colecao, x) === a.id)) b = { ...b, [a.colecao]: l.filter((x) => chave(a.colecao, x) !== a.id) };
  }
  if (JSON.stringify(t.loja) !== JSON.stringify(b.loja)) {
    b = { ...b, loja: t.loja };
    E.lojas = E.lojas.map((l) => (l.id === id ? t.loja : l));
  }
  const decisoesMudaram = JSON.stringify(t.decisoes) !== JSON.stringify(E.decisoes) || JSON.stringify(t.preferencias) !== JSON.stringify(E.preferencias);
  E.decisoes = t.decisoes;
  E.preferencias = t.preferencias;
  if (b !== antigo) E.bancos.set(id, b);
  if (b !== antigo || decisoesMudaram) avisar();
}

/** Põe uma gravação na fila. Se falhar, avisa e recarrega a loja do servidor. */
export function enviar<T = any>(rota: string, corpo: unknown): Promise<T | undefined> {
  const eu = E;
  pendentes++;
  const vai = fila.then(async () => {
    try {
      return await api<T>(rota, corpo);
    } catch (e) {
      if (E === eu && eu) {
        aoFalhar(`${(e as Error).message} A última alteração não foi salva.`);
        if (eu.aberta && (e as ErroApi).status) await abrirLoja(eu.aberta).catch(() => {});
      }
      return undefined;
    } finally {
      pendentes--;
      if (!pendentes) avisar();
    }
  });
  fila = vai;
  return vai;
}

export function gravar(lojaId: string, lista: Mudanca[]) {
  // campo esvaziado na tela vira null: é o jeito de o servidor saber que é para apagar
  const mudancas = lista.map((m) => (m.op === "alterar" && m.dados ? { ...m, dados: Object.fromEntries(Object.entries(m.dados).map(([k, v]) => [k, v === undefined ? null : v])) } : m));
  return enviar<{ trocas: { c: Colecao; id: string; dados: any }[] }>("mudar", { loja: lojaId, mudancas }).then((r) => {
    const b = E?.bancos.get(lojaId);
    if (!r || !b || !E) return Boolean(r);
    for (const t of r.trocas ?? []) E.bancos.set(lojaId, { ...E.bancos.get(lojaId)!, [t.c]: (E.bancos.get(lojaId)![t.c] as any[]).map((x) => (chave(t.c, x) === t.id ? { ...x, ...t.dados } : x)) });
    if (r.trocas?.length) avisar();
    return true;
  });
}
export const porBanco = (lojaId: string, b: Banco) => {
  if (b.pedidos !== E?.bancos.get(lojaId)?.pedidos) b.pedidos = ordemPedidos([...b.pedidos]);
  E?.bancos.set(lojaId, b);
};

// ---------- administração ----------

export async function criarLoja(d: Partial<Loja>) {
  const { loja } = await api<{ loja: Loja }>("criar-loja", d);
  E!.lojas = [...E!.lojas, loja];
  avisar();
  return loja;
}
export async function apagarLoja(id: string, nome: string) {
  await api("apagar-loja", { loja: id, nome });
  E!.lojas = E!.lojas.filter((l) => l.id !== id);
  E!.bancos.delete(id);
  avisar();
}
export async function carregarPessoas() {
  const t = await api("usuarios");
  if (E) E.pessoas = t.usuarios;
  avisar();
}
export async function carregarRegistro() {
  const t = await api("registro");
  if (E) E.registros = t.registros;
  avisar();
}
export async function carregarResumos() {
  const t = await api("inicio");
  if (!E) return;
  E.resumos = t.resumos;
  avisar();
}
