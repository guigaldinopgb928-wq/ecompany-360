// Onde as telas leem e gravam. Há dois modos, com as mesmas funções:
//  - demonstração: o banco de cada loja nasce da semente e as alterações ficam neste navegador;
//  - sistema de verdade (com login): os dados vêm do servidor e voltam para ele (remoto.ts).

import { hojeISO, usarDataReal } from "./base";
import type { Mudanca } from "./regras";
import * as remoto from "./remoto";
import { gerarBanco, lojasDemo } from "./semente";
import type { Banco, Colecao, Loja, Registro } from "./tipos";

const PREFIXO = "e360:v1:";

/** Está no sistema de verdade (com login)? */
export const real = () => remoto.estado() !== null;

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
    if (i < 0) m.c === "pedidos" ? lista.push({ ...m.dados }) : lista.unshift({ ...m.dados }); // pedido segue a ordem das datas
  } else if (m.op === "alterar") {
    if (i < 0) return;
    const novo = { ...lista[i], ...m.dados };
    for (const [k, v] of Object.entries(m.soma ?? {})) novo[k] = Math.max(0, (Number(novo[k]) || 0) + v);
    lista[i] = novo;
  } else if (i >= 0) lista.splice(i, 1);
}

export function lojas(): Loja[] {
  const r = remoto.estado();
  if (r) return r.lojas;
  const ajustes = ler<Record<string, Partial<Loja>>>("lojas", {});
  return lojasDemo().map((l) => ({ ...l, ...(ajustes[l.id] ?? {}) }));
}

export function banco(lojaId: string): Banco {
  if (real()) return remoto.bancoDe(lojaId);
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
remoto.definirOuvinte(() => {
  usarDataReal(real());
  avisar();
});

/** Devolve se foi salvo: na demonstração, sempre; no sistema de verdade, depois da resposta do servidor. */
export function mudar(lojaId: string, mudancas: Mudanca | Mudanca[]): Promise<boolean> {
  const lista = Array.isArray(mudancas) ? mudancas : [mudancas];
  if (!lista.length) return Promise.resolve(true);
  // o banco e cada coleção alterada viram objetos novos: as telas e os cálculos
  // guardados percebem a mudança pela identidade, sem comparar conteúdo
  const antigo = banco(lojaId);
  const b: Banco = { ...antigo };
  for (const c of new Set(lista.map((m) => m.c))) (b as any)[c] = [...(antigo[c] as any[])];
  for (const m of lista) aplicar(b, m);
  if (real()) {
    remoto.porBanco(lojaId, b);
    avisar();
    return remoto.gravar(lojaId, lista);
  }
  cache.set(lojaId, b);
  const guardadas = ler<Mudanca[]>(`${lojaId}:mudancas`, []);
  gravar(`${lojaId}:mudancas`, [...guardadas, ...lista].slice(-3000));
  avisar();
  return Promise.resolve(true);
}

export const criar = (lojaId: string, c: Colecao, dados: any) => mudar(lojaId, { c, op: "criar", id: chaveDe(c, dados), dados });
export const alterar = (lojaId: string, c: Colecao, id: string, dados: Record<string, unknown>) => mudar(lojaId, { c, op: "alterar", id, dados });
export const remover = (lojaId: string, c: Colecao, id: string) => mudar(lojaId, { c, op: "remover", id });

export function ajustarLoja(lojaId: string, dados: Partial<Loja>) {
  const r = remoto.estado();
  if (r) {
    r.lojas = r.lojas.map((l) => (l.id === lojaId ? { ...l, ...dados } : l));
    const aberto = r.bancos.get(lojaId);
    if (aberto) r.bancos.set(lojaId, { ...aberto, loja: { ...aberto.loja, ...dados } });
    avisar();
    void remoto.enviar("ajustar-loja", { loja: lojaId, dados });
    return;
  }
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
  const r = remoto.estado();
  if (r) return r.decisoes;
  return ler(`${lojaId}:decisoes`, {});
}
export function decidir(lojaId: string, tarefaId: string, d: Decisao, modulo = "hoje") {
  const r = remoto.estado();
  if (r) {
    r.decisoes = { ...r.decisoes, [tarefaId]: d };
    avisar();
    void remoto.enviar("decidir", { loja: lojaId, id: tarefaId, status: d.status, modulo });
    return;
  }
  gravar(`${lojaId}:decisoes`, { ...decisoes(lojaId), [tarefaId]: d });
  avisar();
}

// ---------- preferências pequenas (automações ligadas, ajustes da tela) ----------

/** "auto:loja" é da loja e fica no servidor; sem loja no nome ("periodo") é só deste navegador. */
export function preferencia<T>(chave: string, padrao: T): T {
  const r = remoto.estado();
  const [nome, loja] = chave.split(":");
  if (r && loja) return (r.aberta === loja ? (r.preferencias[nome] as T) : undefined) ?? padrao;
  return ler(`pref:${chave}`, padrao);
}
export function definirPreferencia(chave: string, valor: unknown) {
  const r = remoto.estado();
  const [nome, loja] = chave.split(":");
  if (r && loja) {
    if (r.aberta === loja) r.preferencias = { ...r.preferencias, [nome]: valor };
    avisar();
    void remoto.enviar("preferencia", { loja, chave: nome, valor });
    return;
  }
  gravar(`pref:${chave}`, valor);
  avisar();
}

// ---------- registro de tudo o que foi feito ----------

export function registros(): Registro[] {
  const r = remoto.estado();
  if (r) return r.registros;
  return ler<Registro[]>("registro", []);
}
export function registrar(r: Omit<Registro, "id" | "quando">) {
  if (real()) return void remoto.enviar("registrar", { loja: r.loja, acao: r.acao, modulo: r.modulo });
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
