// Conexão com o banco. Na nuvem é o Postgres do Neon (DATABASE_URL); no computador de quem
// desenvolve e nos testes é o PGlite, um Postgres que roda dentro do Node, sem instalar nada.

import process from "node:process";

export type Linha = Record<string, any>;
export type Sql = (texto: string, valores?: unknown[]) => Promise<Linha[]>;
interface Banco {
  sql: Sql;
  transacao<T>(f: (sql: Sql) => Promise<T>): Promise<T>;
}

let aberto: Promise<Banco> | null = null;
let esquema: string[] = [];

/** Cada sistema informa as suas tabelas uma vez, antes do primeiro uso. */
export function definirEsquema(comandos: string[]) {
  esquema = comandos;
}

async function abrir(): Promise<Banco> {
  let b: Banco;
  const url = process.env.DATABASE_URL;
  if (url) {
    const { default: pg } = await import("pg");
    const pool = new pg.Pool({ connectionString: url, max: 5, idleTimeoutMillis: 10_000, connectionTimeoutMillis: 10_000 });
    pool.on("error", () => {}); // conexão ociosa derrubada pelo banco: a próxima consulta abre outra
    try {
      const { attachDatabasePool } = await import("@vercel/functions");
      attachDatabasePool(pool);
    } catch {
      /* fora da Vercel não faz falta */
    }
    b = {
      sql: async (t, v = []) => (await pool.query(t, v as any[])).rows,
      async transacao(f) {
        const c = await pool.connect();
        try {
          await c.query("begin");
          const r = await f(async (t, v = []) => (await c.query(t, v as any[])).rows);
          await c.query("commit");
          return r;
        } catch (e) {
          await c.query("rollback").catch(() => {});
          throw e;
        } finally {
          c.release();
        }
      },
    };
  } else if (process.env.BANCO_LOCAL && !process.env.VERCEL) {
    const pacote = "@electric-sql/pglite"; // nome em variável: a Vercel não leva o pacote de teste para a nuvem
    const { PGlite } = await import(pacote);
    const db = await PGlite.create(process.env.BANCO_LOCAL === "memoria" ? undefined : process.env.BANCO_LOCAL);
    b = {
      sql: async (t, v = []) => (await db.query(t, v)).rows,
      transacao: (f) => db.transaction((tx: any) => f(async (t, v = []) => (await tx.query(t, v)).rows)) as Promise<any>,
    };
  } else {
    throw new Error("banco-desligado");
  }
  // as tabelas nascem sozinhas no primeiro acesso; a trava evita duas funções criando ao mesmo tempo
  await b.transacao(async (q) => {
    await q("select pg_advisory_xact_lock(3602026)");
    for (const comando of esquema) await q(comando);
  });
  return b;
}

function banco() {
  aberto ??= abrir().catch((e) => {
    aberto = null;
    throw e;
  });
  return aberto;
}

export const sql: Sql = async (texto, valores) => (await banco()).sql(texto, valores);
export const transacao = async <T,>(f: (sql: Sql) => Promise<T>): Promise<T> => (await banco()).transacao(f);

export const ESQUEMA_CONTAS = [
  `create table if not exists usuario (
    id text primary key, nome text not null, email text not null unique, senha text not null,
    papel text not null default 'admin', cargo text not null default '', lojas text[] not null default '{}', ativo boolean not null default true,
    trocar_senha boolean not null default false, criado_em timestamptz not null default now(), ultimo_acesso timestamptz)`,
  `create table if not exists sessao (
    token text primary key, usuario_id text not null references usuario on delete cascade,
    criada_em timestamptz not null default now(), expira_em timestamptz not null)`,
  `create table if not exists tentativa (chave text not null, quando timestamptz not null default now())`,
  `create index if not exists tentativa_chave on tentativa (chave, quando)`,
];
