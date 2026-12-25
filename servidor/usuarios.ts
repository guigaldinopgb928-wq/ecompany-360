// Contas das pessoas. Só o administrador da E-Company cria, altera e desliga. A senha provisória aparece
// uma vez na tela dele; no primeiro acesso a pessoa é obrigada a criar a própria.

import { PAPEIS } from "../src/nucleo/acesso.js";
import { sql, transacao } from "./base/banco.js";
import { validarEmail, type Usuario } from "./base/contas.js";
import { Erro, texto } from "./base/http.js";
import { guardarSenha, novoId, novoToken } from "./base/seguranca.js";

const paraTela = (l: any) => ({ id: l.id, nome: l.nome, email: l.email, papel: l.papel, cargo: l.cargo, lojas: l.lojas ?? [], ativo: l.ativo, provisoria: l.trocar_senha, ultimoAcesso: l.ultimo_acesso });
export const listarUsuarios = async () => (await sql("select * from usuario order by ativo desc, criado_em")).map(paraTela);

export async function salvarUsuario(eu: Usuario, c: any) {
  const id = texto(c.id, 60);
  const papel = texto(c.papel, 20);
  if (!(papel in PAPEIS)) throw new Erro(400, "Escolha o cargo no sistema.");
  const nome = texto(c.nome, 80);
  if (!nome) throw new Erro(400, "Falta o nome.");
  const email = validarEmail(c.email);
  const pedidas = Array.isArray(c.lojas) ? c.lojas.filter((x: unknown) => typeof x === "string").slice(0, 300) : [];
  const existem = papel === "admin" ? [] : (await sql("select id from loja where id = any($1)", [pedidas])).map((l) => l.id as string);
  if (papel !== "admin" && !existem.length) throw new Erro(400, "Escolha a loja desta pessoa.");
  const lojas = papel === "especialista" ? existem : existem.slice(0, 1);
  const [repetido] = await sql("select id from usuario where email = $1 and id <> $2", [email, id]);
  if (repetido) throw new Erro(409, "Já existe uma conta com esse e-mail.");

  if (!id) {
    const senha = novoToken(9);
    const novo = novoId("u");
    await sql("insert into usuario (id, nome, email, senha, papel, cargo, lojas, trocar_senha) values ($1, $2, $3, $4, $5, $6, $7, true)", [novo, nome, email, await guardarSenha(senha), papel, texto(c.cargo, 80), lojas]);
    return { id: novo, senha };
  }
  const ativo = c.ativo !== false;
  if (id === eu.id && (papel !== "admin" || !ativo)) throw new Erro(400, "Você não pode tirar o seu próprio acesso de administrador.");
  await transacao(async (q) => {
    const r = await q("update usuario set nome = $2, email = $3, papel = $4, cargo = $5, lojas = $6, ativo = $7 where id = $1 returning id", [id, nome, email, papel, texto(c.cargo, 80), lojas, ativo]);
    if (!r.length) throw new Erro(404, "Pessoa não encontrada.");
    if (!ativo) await q("delete from sessao where usuario_id = $1", [id]);
  });
  return { id };
}

export async function novaSenha(eu: Usuario, c: any) {
  const id = texto(c.id, 60);
  if (id === eu.id) throw new Erro(400, "Para a sua conta, use Trocar senha.");
  const senha = novoToken(9);
  const r = await sql("update usuario set senha = $2, trocar_senha = true where id = $1 returning id", [id, await guardarSenha(senha)]);
  if (!r.length) throw new Erro(404, "Pessoa não encontrada.");
  await sql("delete from sessao where usuario_id = $1", [id]);
  return { id, senha };
}
