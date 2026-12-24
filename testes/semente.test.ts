import { describe, expect, it } from "vitest";
import { gerarBanco, lojasDemo } from "../src/nucleo/semente";

describe("banco de demonstração", () => {
  for (const loja of lojasDemo()) {
    it(`gera ${loja.nome} rápido, igual a cada vez e terminando hoje`, () => {
      const t = performance.now();
      const a = gerarBanco(loja.id, "2026-12-23");
      const ms = performance.now() - t;
      const b = gerarBanco(loja.id, "2026-12-23");
      expect(JSON.stringify(a.pedidos.slice(0, 50))).toBe(JSON.stringify(b.pedidos.slice(0, 50)));
      expect(a.pedidos.at(-1)!.data).toBe("2026-12-23");
      expect(a.produtos.length).toBeGreaterThan(20);
      expect(a.pedidos.every((p) => p.total > 0 && p.itens.length > 0)).toBe(true);
      expect(a.clientes.every((c) => c.email.endsWith("@exemplo.com"))).toBe(true);
      const fat30 = a.pedidos.filter((p) => p.data > "2026-11-23" && p.status !== "cancelado").reduce((t, p) => t + p.total, 0);
      console.log(loja.nome, { ms: Math.round(ms), pedidos: a.pedidos.length, clientes: a.clientes.length, produtos: a.produtos.length, fat30: Math.round(fat30), notas: a.notas.length, lanc: a.lancamentos.length, mov: a.movimentos.length, camp: a.campanhas.length, cobr: a.cobrancas.filter(c=>c.status!=="paga").length, aval: a.avaliacoes.length, json: Math.round(JSON.stringify(a).length / 1024) + "KB" });
      expect(ms).toBeLessThan(1500);
    });
  }
});
