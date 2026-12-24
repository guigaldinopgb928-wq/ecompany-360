import { describe, expect, test } from "vitest";
import { ALIQUOTAS, cbsEfetiva2027, custoLiquido, simular } from "../src/nucleo/impostos";

const mix = { padrao: 1, reduzida60: 0, zero: 0, seletivo: 0 };
const base = { faturamentoMes: 100000, mix, comprasMes: 40000, parteComprasSimples: 0, despesasComCredito: 10000, creditoFornecedorSimples: 0.012 };

describe("reforma tributária", () => {
  test("CBS de 2027 é a referência menos 0,1 ponto", () => {
    expect(cbsEfetiva2027()).toBeCloseTo(ALIQUOTAS.cbsReferencia2027 - 0.001, 6);
    expect(cbsEfetiva2027()).toBeCloseTo(0.104, 6);
  });

  test("Lucro Presumido: hoje 3,65% sem crédito; em 2027 CBS sobre o valor agregado", () => {
    const r = simular({ ...base, regime: "presumido" });
    expect(r.hoje).toBeCloseTo(3650, 0);
    expect(r.debitoCbs).toBeCloseTo(100000 * 0.104, 0);
    expect(r.creditoCbs).toBeCloseTo((40000 + 10000) * 0.104, 0);
    expect(r.cbs).toBeCloseTo(50000 * 0.104, 0);
    expect(r.marco2027).toBeCloseTo(r.cbs + r.ibs, 6);
  });

  test("comprar de fornecedor do Simples dá menos crédito", () => {
    const regular = simular({ ...base, regime: "real" });
    const simples = simular({ ...base, regime: "real", parteComprasSimples: 1 });
    expect(simples.creditoCbs).toBeLessThan(regular.creditoCbs);
    expect(custoLiquido(100, "simples", "padrao").liquido).toBeGreaterThan(custoLiquido(100, "regular", "padrao").liquido);
  });

  test("no Simples a conta não muda em 2027", () => {
    const r = simular({ ...base, regime: "simples" });
    expect(r.diferenca).toBe(0);
  });

  test("produto de alíquota zero não gera débito", () => {
    const r = simular({ ...base, regime: "presumido", mix: { padrao: 0, reduzida60: 0, zero: 1, seletivo: 0 } });
    expect(r.debitoCbs).toBe(0);
    expect(r.hoje).toBe(0);
  });
});
