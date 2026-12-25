// Sobe a API inteira em memória, com um Postgres de verdade (PGlite). Nenhum teste fala com a internet.
import process from "node:process";

Object.assign(process.env, { BANCO_LOCAL: "memoria", CHAVE_CIFRA: "x".repeat(40), CODIGO_PRIMEIRO_ACESSO: "codigo-de-teste" });
delete process.env.DATABASE_URL;
export const { atender } = await import("../servidor/rotas.js");
export const { sql } = await import("../servidor/base/banco.js");
const O = "https://painel.teste";

export class Alguem {
  cookie = "";
  constructor(public ip = "10.1.1.1") {}
  async pede(metodo: string, rota: string, corpo?: unknown, extra: Record<string, string> = {}) {
    const r = await atender(new Request(`${O}/api/${rota}`, { method: metodo, headers: { host: "painel.teste", "x-forwarded-for": this.ip, cookie: this.cookie, ...(metodo === "POST" ? { origin: O, "content-type": "application/json" } : {}), ...extra }, body: metodo === "POST" ? JSON.stringify(corpo ?? {}) : undefined }));
    const c = r.headers.get("set-cookie");
    if (c) this.cookie = c.split(";")[0];
    return { status: r.status, j: (await r.json()) as any, cookie: c };
  }
  get = (rota: string) => this.pede("GET", rota);
  post = (rota: string, corpo?: unknown) => this.pede("POST", rota, corpo);
  /** Lê a loja inteira, parte por parte, e agrupa por coleção. */
  async loja(id: string) {
    const d: Record<string, any[]> = {};
    let depois = "";
    let cab: any;
    do {
      const { status, j } = await this.get(`loja?id=${id}&depois=${depois}`);
      if (status !== 200) return { status, d, cab: j };
      cab ??= j;
      for (const [c, , x] of j.itens) (d[c] ??= []).push(x);
      depois = j.proximo ?? "";
    } while (depois);
    return { status: 200, d, cab };
  }
}

export const admin = new Alguem();
export const SENHA = "uma-senha-bem-boa-1";
export async function preparar() {
  await admin.post("primeiro-acesso", { codigo: "codigo-de-teste", nome: "Dona da Agência", email: "admin@teste.com", senha: SENHA });
}
export async function novaLoja(nome: string, plano: string, mais = {}) {
  return (await admin.post("criar-loja", { nome, plano, ...mais })).j.loja;
}
let n = 0;
/** Cria a conta pelo administrador, entra com a senha provisória e troca por uma própria. */
export async function novaPessoa(papel: string, lojas: string[]) {
  const email = `p${++n}@teste.com`;
  const r = await admin.post("usuario", { nome: `Pessoa ${n}`, email, papel, cargo: "", lojas });
  if (r.status !== 200) throw new Error(r.j.erro);
  const p = new Alguem(`10.2.0.${n}`);
  await p.post("entrar", { email, senha: r.j.senha });
  await p.post("senha", { atual: r.j.senha, nova: SENHA });
  return Object.assign(p, { email, id: r.j.id as string, provisoria: r.j.senha as string });
}
