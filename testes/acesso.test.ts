import { describe, expect, test } from "vitest";
import { acesso, MODULOS, planoLibera, PLANOS } from "../src/nucleo/acesso";
import { lojas } from "../src/nucleo/repo";
import { USUARIOS } from "../src/nucleo/usuarios";

const loja = (id: string) => lojas().find((l) => l.id === id)!;
const usuario = (id: string) => USUARIOS.find((u) => u.id === id)!;

describe("acesso por plano e por cargo", () => {
  test("o administrador da E-Company vê e altera tudo, até fora do plano", () => {
    const g = usuario("u-guilherme");
    for (const l of lojas()) for (const m of MODULOS) expect(acesso(g, l, m.id)).toBe("editar");
  });

  test("loja no plano Gestão da loja não abre anúncios nem impostos", () => {
    const a = usuario("u-antonio");
    const l = loja("emporio-serra");
    expect(acesso(a, l, "estoque")).toBe("editar");
    expect(acesso(a, l, "anuncios")).toBe("fora-do-plano");
    expect(acesso(a, l, "impostos")).toBe("fora-do-plano");
  });

  test("os planos somam: cada um libera tudo o do anterior", () => {
    const base = loja("casa-lume");
    const liberados = (["loja", "ecom", "performance", "master"] as const).map((p) => new Set(MODULOS.filter((m) => planoLibera({ ...base, plano: p, extras: [], desligados: [] }, m)).map((m) => m.id)));
    for (let i = 1; i < liberados.length; i++) for (const id of liberados[i - 1]) expect(liberados[i].has(id)).toBe(true);
    expect(PLANOS.master.nivel).toBe(4);
  });

  test("área ligada a mais e área desligada valem só para a loja ajustada", () => {
    const l = { ...loja("emporio-serra"), extras: ["vendas"], desligados: ["fornecedores"] };
    const a = usuario("u-antonio");
    expect(acesso(a, l, "vendas")).toBe("editar");
    expect(acesso(a, l, "fornecedores")).toBe("fora-do-plano");
    expect(acesso(a, loja("emporio-serra"), "vendas")).toBe("fora-do-plano");
  });

  test("cargos da equipe da loja só veem o próprio trabalho", () => {
    const l = loja("casa-lume");
    expect(acesso(usuario("u-pedro"), l, "estoque")).toBe("editar");
    expect(acesso(usuario("u-pedro"), l, "financeiro")).toBe("sem-permissao");
    expect(acesso(usuario("u-julia"), l, "atendimento")).toBe("editar");
    expect(acesso(usuario("u-julia"), l, "lucro")).toBe("sem-permissao");
    expect(acesso(usuario("u-contador"), l, "impostos")).not.toBe("sem-permissao");
    expect(acesso(usuario("u-contador"), l, "clientes")).toBe("sem-permissao");
  });

  test("ninguém de fora vê a loja de outro cliente nem as telas internas", () => {
    const marina = usuario("u-marina");
    expect(acesso(marina, loja("kairo"), "hoje")).toBe("sem-permissao");
    expect(acesso(marina, loja("casa-lume"), "ec-clientes")).toBe("sem-permissao");
    expect(acesso(usuario("u-especialista"), loja("emporio-serra"), "hoje")).toBe("sem-permissao");
  });
});
