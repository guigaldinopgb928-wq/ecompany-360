// Contas e sessões. A senha é guardada com scrypt; a sessão é um código aleatório num cookie que o
// JavaScript da página não consegue ler, e no banco fica só o resumo desse código.

import process from "node:process";
import { sql, transacao } from "./banco.js";
import { Erro, corpoJson, exigirMesmaOrigem, ipDe, json, texto } from "./http.js";
import { conferirSenha, guardarSenha, iguais, novoId, novoToken, resumo } from "./seguranca.js";

export type Usuario = { id: string; nome: string; email: string; papel: string; cargo: string; lojas: string[]; trocarSenha: boolean };

const COOKIE = "__Host-sessao";
const DIAS = 30;
export const deLinha = (l: any): Usuario => ({ id: l.id, nome: l.nome, email: l.email, papel: l.papel, cargo: l.cargo, lojas: l.lojas ?? [], trocarSenha: l.trocar_senha });

const cookie = (valor: string, segundos: number) => `${COOKIE}=${valor}; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age=${segundos}`;
const lerCookie = (req: Request) => (req.headers.get("cookie") ?? "").split(/;\s*/).find((c) => c.startsWith(COOKIE + "="))?.slice(COOKIE.length + 1);

/** No máximo `max` tentativas por chave dentro da janela. */
export async function limitar(chave: string, max: number, minutos: number) {
  await sql("delete from tentativa where quando < now() - interval '1 day'");
  const [{ n }] = await sql("select count(*)::int as n from tentativa where chave = $1 and quando > now() - make_interval(mins => $2::int)", [chave, minutos]);
  if (n >= max) throw new Erro(429, "Muitas tentativas. Espere alguns minutos e tente de novo.");
  await sql("insert into tentativa (chave) values ($1)", [chave]);
}

export function validarSenha(s: unknown) {
  if (typeof s !== "string" || s.length < 10) throw new Erro(400, "A senha precisa ter pelo menos 10 caracteres.");
  if (s.length > 200) throw new Erro(400, "Senha longa demais.");
  if (/^(.)\1+$/.test(s) || /^(0?123456789|1234567890|qwertyuiop|senha12345|ecompany\d*)$/i.test(s)) throw new Erro(400, "Essa senha é fácil de adivinhar. Escolha outra.");
  return s;
}
export function validarEmail(e: unknown) {
  const v = texto(e, 200).toLowerCase();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(v)) throw new Erro(400, "Confira o e-mail.");
  return v;
}

async function abrirSessao(usuarioId: string) {
  const t = novoToken();
  await sql("delete from sessao where expira_em < now()");
  await sql("insert into sessao (token, usuario_id, expira_em) values ($1, $2, now() + make_interval(days => $3::int))", [resumo(t), usuarioId, DIAS]);
  await sql("update usuario set ultimo_acesso = now() where id = $1", [usuarioId]);
  return { "set-cookie": cookie(t, DIAS * 86400) };
}

export async function quemE(req: Request): Promise<Usuario | null> {
  const t = lerCookie(req);
  if (!t) return null;
  const [l] = await sql("select u.* from sessao s join usuario u on u.id = s.usuario_id where s.token = $1 and s.expira_em > now() and u.ativo", [resumo(t)]);
  return l ? deLinha(l) : null;
}
export async function exigirLogin(req: Request) {
  const u = await quemE(req);
  if (!u) throw new Erro(401, "Entre com a sua conta.", "sem-login");
  return u;
}

/** Rotas de conta comuns aos dois sistemas. Devolve null quando a rota não é daqui. */
export async function rotasDeConta(rota: string, req: Request): Promise<Response | null> {
  if (rota === "eu" && req.method === "GET") {
    const u = await quemE(req);
    const [{ n }] = await sql("select count(*)::int as n from usuario");
    return json({ usuario: u, primeiroAcesso: n === 0 });
  }
  if (req.method !== "POST" || !["entrar", "sair", "primeiro-acesso", "senha"].includes(rota)) return null;
  exigirMesmaOrigem(req);

  if (rota === "sair") {
    const t = lerCookie(req);
    if (t) await sql("delete from sessao where token = $1", [resumo(t)]);
    return json({ ok: true }, 200, { "set-cookie": cookie("", 0) });
  }

  const c = await corpoJson(req, 4000);
  if (rota === "entrar") {
    const email = validarEmail(c.email);
    await limitar(`entrar:${resumo(email)}`, 10, 15);
    await limitar(`entrar-ip:${resumo(ipDe(req))}`, 40, 15);
    const [l] = await sql("select * from usuario where email = $1 and ativo", [email]);
    // confere uma senha qualquer mesmo sem conta, para o tempo de resposta não revelar quem existe
    const ok = await conferirSenha(typeof c.senha === "string" ? c.senha.slice(0, 200) : "", l?.senha ?? "s1$AAAAAAAAAAAAAAAAAAAAAA$AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA");
    if (!l || !ok) throw new Erro(401, "E-mail ou senha não conferem.");
    return json({ usuario: deLinha(l) }, 200, await abrirSessao(l.id));
  }

  if (rota === "primeiro-acesso") {
    // cria a conta do dono uma única vez, com o código que só ele recebeu
    await limitar(`primeiro:${resumo(ipDe(req))}`, 12, 60);
    const senha = validarSenha(c.senha);
    const email = validarEmail(c.email);
    const nome = texto(c.nome, 80);
    if (!nome) throw new Erro(400, "Falta o seu nome.");
    const guardada = await guardarSenha(senha);
    const id = await transacao(async (q) => {
      await q("select pg_advisory_xact_lock(3602027)");
      const [{ n }] = await q("select count(*)::int as n from usuario");
      // com conta já criada, só um código de recuperação novo (posto na Vercel) troca a senha do dono
      const codigo = n === 0 ? process.env.CODIGO_PRIMEIRO_ACESSO : process.env.CODIGO_RECUPERAR;
      if (!codigo || !iguais(texto(c.codigo, 200), codigo)) throw new Erro(403, n === 0 ? "O código de acesso não confere." : "A conta já foi criada. Entre com o seu e-mail e senha.");
      if (n > 0) {
        const [dono] = await q("update usuario set senha = $1 where id = (select id from usuario where papel = 'admin' and email = $2) returning id", [guardada, email]);
        if (!dono) throw new Erro(403, "Esse e-mail não é o do administrador.");
        await q("delete from sessao where usuario_id = $1", [dono.id]);
        return dono.id as string;
      }
      const novo = novoId("u");
      await q("insert into usuario (id, nome, email, senha, papel) values ($1, $2, $3, $4, 'admin')", [novo, nome, email, guardada]);
      return novo;
    });
    const [l] = await sql("select * from usuario where id = $1", [id]);
    return json({ usuario: deLinha(l) }, 200, await abrirSessao(id));
  }

  // trocar a própria senha: derruba as outras sessões
  const u = await exigirLogin(req);
  await limitar(`senha:${u.id}`, 10, 15);
  const nova = validarSenha(c.nova);
  const [l] = await sql("select senha from usuario where id = $1", [u.id]);
  if (!(await conferirSenha(typeof c.atual === "string" ? c.atual.slice(0, 200) : "", l.senha))) throw new Erro(400, "A senha atual não confere.");
  await sql("update usuario set senha = $1, trocar_senha = false where id = $2", [await guardarSenha(nova), u.id]);
  await sql("delete from sessao where usuario_id = $1", [u.id]);
  return json({ ok: true }, 200, await abrirSessao(u.id));
}
