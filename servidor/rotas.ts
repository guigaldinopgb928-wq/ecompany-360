import { equipeEcompany } from "../src/nucleo/acesso.js";
import { sql } from "./base/banco.js";
import { exigirLogin, rotasDeConta, type Usuario } from "./base/contas.js";
import { Erro, corpoJson, exigirMesmaOrigem, json, responderErro, texto } from "./base/http.js";
import { ajustarLoja, criarLoja, decidir, guardarPreferencia, lerLoja, lojaDe, lojasDe, mudar, pessoa, registrar, resumos } from "./dados.js";
import { listarUsuarios, novaSenha, salvarUsuario } from "./usuarios.js";

export async function atender(req: Request): Promise<Response> {
  try {
    const url = new URL(req.url);
    const rota = (url.searchParams.get("rota") ?? url.pathname.replace(/^\/api\/?/, "")).replace(/\/+$/, "");
    const conta = await rotasDeConta(rota, req);
    if (conta) return conta;
    const u = await exigirLogin(req);
    if (u.trocarSenha) throw new Erro(403, "Crie a sua senha antes de continuar.", "trocar-senha");
    if (req.method !== "GET") exigirMesmaOrigem(req);
    return (await doPainel(rota, req, url, u)) ?? json({ erro: "Não existe." }, 404);
  } catch (e) {
    return responderErro(e);
  }
}

const soAdmin = (u: Usuario) => {
  if (u.papel !== "admin") throw new Erro(403, "Só o administrador da E-Company faz isso.");
};

async function doPainel(rota: string, req: Request, url: URL, conta: Usuario): Promise<Response | null> {
  const u = pessoa(conta);
  if (req.method === "GET") {
    if (rota === "inicio") {
      const lojas = await lojasDe(u);
      return json({ usuario: u, email: conta.email, lojas, resumos: equipeEcompany(u) ? await resumos(lojas) : {} });
    }
    if (rota === "loja") return json(await lerLoja(u, url.searchParams.get("id"), url.searchParams.get("depois") ?? "", url.searchParams.get("desde") ?? ""));
    if (rota === "usuarios") {
      soAdmin(conta);
      return json({ usuarios: await listarUsuarios() });
    }
    if (rota === "registro") {
      soAdmin(conta);
      return json({ registros: await sql(`select id, quando, usuario, coalesce(loja_id, '') as loja, acao, modulo from registro order by quando desc limit 400`) });
    }
    return null;
  }
  if (req.method !== "POST") return null;
  const c = await corpoJson(req, 2_500_000);
  switch (rota) {
    case "mudar":
      return json({ ok: true, ...(await mudar(u, c.loja, c.mudancas)) });
    case "registrar": {
      const loja = await lojaDe(u, c.loja);
      await registrar(u, loja.id, c.acao, c.modulo);
      return json({ ok: true });
    }
    case "decidir":
      await decidir(u, c);
      return json({ ok: true });
    case "preferencia":
      await guardarPreferencia(u, c);
      return json({ ok: true });
    case "ajustar-loja":
      return json({ loja: await ajustarLoja(u, c.loja, c.dados) });
    case "criar-loja": {
      soAdmin(conta);
      const loja = await criarLoja(c);
      await registrar(u, loja.id, `Cadastrou a loja ${loja.nome}`, "ec-clientes");
      return json({ loja });
    }
    case "apagar-loja": {
      soAdmin(conta);
      const loja = await lojaDe(u, c.loja);
      if (texto(c.nome, 80) !== loja.nome) throw new Erro(400, "Escreva o nome da loja igual ao cadastro para confirmar.");
      await sql("delete from loja where id = $1", [loja.id]);
      await registrar(u, null, `Apagou a loja ${loja.nome} e todos os dados dela`, "ec-clientes");
      return json({ ok: true });
    }
    case "usuario": {
      soAdmin(conta);
      const r = await salvarUsuario(conta, c);
      await registrar(u, null, `${c.id ? "Alterou" : "Criou"} o acesso de ${texto(c.nome, 80)}`, "ec-acesso");
      return json(r);
    }
    case "nova-senha": {
      soAdmin(conta);
      const r = await novaSenha(conta, c);
      await registrar(u, null, "Gerou uma senha provisória nova", "ec-acesso");
      return json(r);
    }
  }
  return null;
}
