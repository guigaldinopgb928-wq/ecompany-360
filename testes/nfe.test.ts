// @vitest-environment happy-dom
import { describe, expect, test } from "vitest";
import { conferir, ErroNota, lerNfe, notaExemplo } from "../src/nucleo/nfe";
import { gerarBanco } from "../src/nucleo/semente";

const b = gerarBanco("casa-lume", "2026-12-23");

describe("leitura da NF-e", () => {
  test("lê a nota de exemplo e confere os itens com o catálogo", () => {
    const xml = notaExemplo(b.produtos, { nome: "Fornecedor", uf: "SP" }, "2026-12-23");
    const n = lerNfe(xml);
    expect(n.numero).toBe("99999");
    expect(n.itens).toHaveLength(5);
    expect(n.emissao).toBe("2026-12-23");
    const c = conferir(n, b.produtos);
    expect(c.filter((x) => x.como === "ean")).toHaveLength(4);
    expect(c.find((x) => x.item.descricao.includes("PRODUTO NOVO"))?.como).toBe("nenhum");
    // o primeiro item veio 7% mais caro: a conferência avisa
    expect(c[0].variacao).toBeGreaterThan(0.05);
  });

  test("recusa XML com DOCTYPE ou ENTITY (ataque de entidade)", () => {
    expect(() => lerNfe('<?xml version="1.0"?><!DOCTYPE x [<!ENTITY a "b">]><x>&a;</x>')).toThrow(ErroNota);
  });

  test("recusa arquivo que não é NF-e", () => {
    expect(() => lerNfe("<html><body>DANFE</body></html>")).toThrow(/infNFe/);
    expect(() => lerNfe("isto não é xml <")).toThrow(ErroNota);
  });
});
