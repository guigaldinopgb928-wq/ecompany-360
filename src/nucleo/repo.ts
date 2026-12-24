// Repositório da demonstração: o banco de cada loja nasce da semente e recebe por cima
// as alterações feitas na tela (guardadas neste navegador como uma lista de mudanças).
// A troca por um banco de verdade acontece aqui: as telas só conhecem obter/criar/alterar/remover.

import { hojeISO } from "./base";
import { gerarBanco, lojasDemo } from "./semente";
import type { Banco, Colecao, Loja, Registro } from "./tipos";

const PREFIXO = "e360:v1:";

type Mudanca = { c: Colecao; op: "criar" | "alterar" | "remover"; id: string; dados?: Record<string, unknown> };

const cache = new Map<string, Banco>();
let versao = 0;
const ouvintes = new Set<() => void>();

function ler<T>(chave: string, padrao: T): T {
  try {
    const t = localStorage.getItem(PREFIXO + chave);
    return t ? (JSON.parse(t) as T) : padrao;
  } catch {
    return padrao;
  }
}
function gravar(chave: string, valor: unknown) {
  try {
    localStorage.setItem(PREFIXO + chave, JSON.stringify(valor));
  } catch {
    /* sem espaço: a demonstração segue em memória */
  }
}

export function chaveDe(c: Colecao, item: any): string {
  if (c === "cupons") return item.codigo;
  if (c === "buscas") return item.termo;
  if (c === "site") return `${item.data}:${item.dispositivo}`;
  return item.id;
}

function aplicar(b: Banco, m: Mudanca) {
  const lista = b[m.c] as any[];
  const i = lista.findIndex((x) => chaveDe(m.c, x) === m.id);
  if (m.op === "criar") {
    if (i < 0) lista.unshift({ ...m.dados });
  } else if (m.op === "alterar") {
    if (i >= 0) lista[i] = { ...lista[i], ...m.dados };
  } else if (i >= 0) lista.splice(i, 1);
}

export function lojas(): Loja[] {
  const ajustes = ler<Record<string, Partial<Loja>>>("lojas", {});
  return lojasDemo().map((l) => ({ ...l, ...(ajustes[l.id] ?? {}) }));
}

export function banco(lojaId: string): Banco {
  const ja = cache.get(lojaId);
  if (ja) return ja;
  const b = gerarBanco(lojaId, hojeISO());
  for (const m of ler<Mudanca[]>(`${lojaId}:mudancas`, [])) aplicar(b, m);
  b.loja = lojas().find((l) => l.id === lojaId) ?? b.loja;
  cache.set(lojaId, b);
  return b;
}

function avisar() {
  versao++;
  for (const f of ouvintes) f();
}

export function mudar(lojaId: string, mudancas: Mudanca | Mudanca[]) {
  const lista = Array.isArray(mudancas) ? mudancas : [mudancas];
  // o banco e cada coleção alterada viram objetos novos: as telas e os cálculos
  // guardados percebem a mudança pela identidade, sem comparar conteúdo
  const antigo = banco(lojaId);
  const b: Banco = { ...antigo };
  for (const c of new Set(lista.map((m) => m.c))) (b as any)[c] = [...(antigo[c] as any[])];
  for (const m of lista) aplicar(b, m);
  cache.set(lojaId, b);
  const guardadas = ler<Mudanca[]>(`${lojaId}:mudancas`, []);
  gravar(`${lojaId}:mudancas`, [...guardadas, ...lista].slice(-3000));
  avisar();
}

export const criar = (lojaId: string, c: Colecao, dados: any) => mudar(lojaId, { c, op: "criar", id: chaveDe(c, dados), dados });
export const alterar = (lojaId: string, c: Colecao, id: string, dados: Record<string, unknown>) => mudar(lojaId, { c, op: "alterar", id, dados });
export const remover = (lojaId: string, c: Colecao, id: string) => mudar(lojaId, { c, op: "remover", id });

export function ajustarLoja(lojaId: string, dados: Partial<Loja>) {
  const ajustes = ler<Record<string, Partial<Loja>>>("lojas", {});
  ajustes[lojaId] = { ...(ajustes[lojaId] ?? {}), ...dados };
  gravar("lojas", ajustes);
  const b = cache.get(lojaId);
  if (b) cache.set(lojaId, { ...b, loja: { ...b.loja, ...dados } });
  avisar();
}

// ---------- decisões sobre tarefas sugeridas (aprovar, recusar) ----------

export type Decisao = { status: "aprovada" | "recusada" | "adiada"; quando: string; por: string };

export function decisoes(lojaId: string): Record<string, Decisao> {
  return ler(`${lojaId}:decisoes`, {});
}
export function decidir(lojaId: string, tarefaId: string, d: Decisao) {
  gravar(`${lojaId}:decisoes`, { ...decisoes(lojaId), [tarefaId]: d });
  avisar();
}

// ---------- preferências pequenas (automações ligadas, ajustes da tela) ----------

export function preferencia<T>(chave: string, padrao: T): T {
  return ler(`pref:${chave}`, padrao);
}
export function definirPreferencia(chave: string, valor: unknown) {
  gravar(`pref:${chave}`, valor);
  avisar();
}

// ---------- registro de tudo o que foi feito ----------

export function registros(): Registro[] {
  return ler<Registro[]>("registro", []);
}
export function registrar(r: Omit<Registro, "id" | "quando">) {
  const lista = registros();
  lista.unshift({ ...r, id: `r${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`, quando: new Date().toISOString() });
  gravar("registro", lista.slice(0, 400));
  avisar();
}

// ---------- sessão ----------

export type Sessao = { usuarioId: string; lojaId: string } | null;
export function sessao(): Sessao {
  return ler<Sessao>("sessao", null);
}
export function definirSessao(s: Sessao) {
  gravar("sessao", s);
  avisar();
}

/** Volta a demonstração ao estado original. */
export function zerarDemonstracao() {
  const apagar: string[] = [];
  for (let i = 0; i < localStorage.length; i++) {
    const k = localStorage.key(i);
    if (k && k.startsWith(PREFIXO) && k !== PREFIXO + "sessao") apagar.push(k);
  }
  for (const k of apagar) localStorage.removeItem(k);
  cache.clear();
  avisar();
}

export function assinar(f: () => void) {
  ouvintes.add(f);
  return () => ouvintes.delete(f);
}
export const versaoAtual = () => versao;
