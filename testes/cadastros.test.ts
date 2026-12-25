// Cadastro e planilhas da loja de verdade: o que entra, o que é repetido e o que é recusado com motivo.
import { describe, expect, it } from "vitest";
import { dre, saldoHoje, saldoProjetado } from "../src/nucleo/calculos";
import { CADASTROS, CAMPOS_ANUNCIO, CAMPOS_PEDIDO, importarAnuncios, importarCadastro, importarPedidos } from "../src/nucleo/cadastros";
import { acharCabecalho, lerCsv, lerData, lerNumero, ligarColunas, numeroWhats } from "../src/nucleo/planilha";
import { podeMudar, type Mudanca } from "../src/nucleo/regras";
import { responderLocal, SUGESTOES } from "../src/nucleo/assistente";
import { tarefasDoDia, trabalhoDasAutomacoes } from "../src/nucleo/tarefas";
import type { Usuario } from "../src/nucleo/acesso";
import type { Banco, Loja } from "../src/nucleo/tipos";

const HOJE = "2026-12-25";
const loja: Loja = { id: "l1", nome: "Loja de Teste", segmento: "", cidade: "", plano: "master", regime: "simples", cor: "#2440ff", desde: HOJE, responsavel: "", extras: [], desligados: [], metaMensal: 0, custoFixoMensal: 0, ficticia: false };
const vazio = (): Banco => ({
  loja, fornecedores: [], produtos: [], movimentos: [], notas: [], clientes: [], pedidos: [], site: [], buscas: [], campanhas: [], pixels: [], lancamentos: [], cobrancas: [], etapasCobranca: [], mensagens: [], automacoesEmail: [], cupons: [], avaliacoes: [], avisos: [], leads: [], prospeccao: [], conversas: [], conteudos: [], agenda: [],
  publico: { genero: [], idade: [], cidades: [], posicionamentos: [] },
});
/** Aplica as mudanças como o servidor faria, para conferir a segunda importação. */
function aplicar(b: Banco, ms: Mudanca[]) {
  for (const m of ms) {
    const l = (b as any)[m.c] as any[];
    if (m.op === "criar") l.push(m.dados);
    else if (m.op === "alterar") Object.assign(l.find((x) => x.id === m.id) ?? {}, m.dados);
  }
  return b;
}
function ler(campos: any, texto: string) {
  const l = lerCsv(texto);
  const h = acharCabecalho(l, campos);
  const mapa = ligarColunas(l[h], campos);
  return l.slice(h + 1).map((x, i) => ({ n: h + 2 + i, v: Object.fromEntries(Object.entries(mapa).map(([k, c]) => [k, x[c as number] ?? ""])) }));
}

describe("leitura", () => {
  it("entende número e data do jeito que a planilha brasileira escreve", () => {
    expect(["R$ 1.234,56", "1234.56", "1.234", "12,5%", "(10,00)", "abc"].map(lerNumero)).toEqual([1234.56, 1234.56, 1234, 12.5, -10, null]);
    expect(["24/12/2026", "24/12/26 10:33", "2026-12-24T10:00", "31/02/2026", "ontem"].map(lerData)).toEqual(["2026-12-24", "2026-12-24", "2026-12-24", null, null]);
  });
  it("telefone vira endereço de WhatsApp, ou nada quando não serve", () => {
    expect(["(11) 98888-7777", "+55 11 98888-7777", "011 98888 7777", "8888-7777", ""].map(numeroWhats)).toEqual(["5511988887777", "5511988887777", "5511988887777", "", ""]);
  });
  it("acha o cabeçalho com título em cima, separador ponto e vírgula e aspas", () => {
    const l = ler(CADASTROS.produtos.campos, 'Relatório de produtos;;\n\nProduto;Preço de venda;Estoque\n"Vaso; grande";"1.299,90";3\n');
    expect(l[0].v).toMatchObject({ nome: "Vaso; grande", estoque: "3" });
  });
});

describe("importar cadastro", () => {
  const csv = "Nome;Celular;E-mail\nAna Lima;(11) 98888-0001;ana@teste.com\nBia Reis;(11) 98888-0002;\nAna Lima;11988880001;\n;11 98888-0003;\n";
  it("a mesma pessoa duas vezes na planilha entra uma vez só, e linha sem nome é recusada com motivo", () => {
    const b = vazio();
    const r = importarCadastro(CADASTROS.clientes, ler(CADASTROS.clientes.campos, csv), b, HOJE);
    aplicar(b, r.mudancas);
    expect(b.clientes.map((c) => c.nome)).toEqual(["Ana Lima", "Bia Reis"]);
    expect(b.clientes[0].email).toBe("ana@teste.com");
    expect(b.clientes.every((c) => !c.aceiteWhatsapp)).toBe(true);
    expect(r.erros).toHaveLength(1);
    const de_novo = importarCadastro(CADASTROS.clientes, ler(CADASTROS.clientes.campos, csv), b, HOJE);
    expect(de_novo.novos).toBe(0);
  });
  it("contas iguais no mesmo arquivo valem as duas, mas o arquivo de novo não duplica", () => {
    const contas = "Tipo;Descrição;Valor;Vencimento\nSaída;Aluguel;1.500,00;05/01/2027\nSaída;Motoboy;30,00;26/12/2026\nSaída;Motoboy;30,00;26/12/2026\n";
    const b = vazio();
    const ls = ler(CADASTROS.lancamentos.campos, contas);
    aplicar(b, importarCadastro(CADASTROS.lancamentos, ls, b, HOJE).mudancas);
    expect(b.lancamentos).toHaveLength(3);
    const r = importarCadastro(CADASTROS.lancamentos, ls, b, HOJE);
    expect([r.novos, r.repetidos]).toEqual([0, 3]);
  });
});

describe("importar pedidos", () => {
  const csv = "Pedido;Data;Cliente;Telefone;Produto;Qtd;Preço;Frete;Total;Status;Forma de pagamento\n5001;20/12/2026;Ana Lima;11988880001;Vaso;2;50,00;10,00;110,00;Entregue;Pix\n5001;20/12/2026;Ana Lima;11988880001;Prato;1;0,00;;;Entregue;Pix\n5002;21/12/2026;Bia Reis;;Vaso;1;50,00;0;50,00;Cancelado;Boleto\n5003;amanhã;Caio;;Vaso;1;50,00;0;50,00;Pago;Pix\n";
  const b = vazio();
  const r = importarPedidos(ler(CAMPOS_PEDIDO, csv), b, HOJE);
  aplicar(b, r.mudancas);
  it("junta os itens do mesmo pedido e cria cliente e produto que faltavam", () => {
    expect(b.pedidos.map((p) => [p.numero, p.itens.length, p.total, p.status, p.pagamento])).toEqual([[5001, 2, 110, "entregue", "pix"], [5002, 1, 50, "cancelado", "boleto"]]);
    expect(b.clientes).toHaveLength(2);
    expect(b.produtos.map((p) => p.nome).sort()).toEqual(["Prato", "Vaso"]);
    expect(r.erros).toEqual([{ linha: 5, motivo: "Data do pedido 5003 não reconhecida." }]);
  });
  it("não mexe no estoque nem no caixa, e importar de novo não duplica", () => {
    expect([b.movimentos.length, b.lancamentos.length]).toEqual([0, 0]);
    expect(importarPedidos(ler(CAMPOS_PEDIDO, csv), b, HOJE).novos).toBe(0);
  });
});

describe("importar anúncios", () => {
  it("soma as linhas do mesmo dia e troca o dia repetido na semana seguinte", () => {
    const b = vazio();
    const a = "Nome da campanha;Dia;Valor usado (BRL);Impressões;Compras;Valor de conversão da compra\nVendas;23/12/2026;100,00;5.000;2;400,00\nVendas;24/12/2026;50,00;2.000;1;150,00\n";
    aplicar(b, importarAnuncios(ler(CAMPOS_ANUNCIO, a), b, HOJE, "meta").mudancas);
    expect(b.campanhas).toHaveLength(1);
    aplicar(b, importarAnuncios(ler(CAMPOS_ANUNCIO, a.replace("50,00;2.000", "60,00;2.500")), b, HOJE, "meta").mudancas);
    expect(b.campanhas[0].dias.map((d) => [d.data, d.gasto, d.impressoes])).toEqual([["2026-12-23", 100, 5000], ["2026-12-24", 60, 2500]]);
  });
});

describe("caixa da loja de verdade", () => {
  it("o saldo é o ajuste mais o que foi pago e recebido, e conta vencida entra na previsão de hoje", () => {
    const b = vazio();
    b.loja = { ...loja, saldoAjuste: 1000 };
    const l = (id: string, tipo: "entrada" | "saida", valor: number, vencimento: string, pagoEm?: string) => ({ id, tipo, valor, vencimento, pagoEm, categoria: "Outros", descricao: id });
    b.lancamentos = [l("a", "entrada", 500, "2026-12-20", "2026-12-20"), l("b", "saida", 200, "2026-12-22", "2026-12-22"), l("c", "saida", 100, "2026-12-10"), l("d", "entrada", 50, "2026-12-27")] as Banco["lancamentos"];
    expect(saldoHoje(b, HOJE)).toBe(1300);
    const s = saldoProjetado(b, HOJE, 5);
    expect([s[0].valor, s[2].valor]).toEqual([1200, 1250]);
  });
});

describe("loja vazia", () => {
  it("tarefas, DRE e todas as perguntas prontas respondem sem número quebrado", () => {
    const b = vazio();
    expect(tarefasDoDia(b, HOJE).map((t) => t.modulo)).toEqual(["impostos"]);
    expect(() => trabalhoDasAutomacoes(b, HOJE)).not.toThrow();
    expect(dre(b, "2026-12").bruta).toBe(0);
    for (const p of SUGESTOES) {
      const t = JSON.stringify(responderLocal(p, b, HOJE));
      expect(t, p).not.toMatch(/NaN|Infinity|undefined|null|demonstra/i);
    }
  });
});

describe("quem pode mudar o quê", () => {
  const u = (papel: string) => ({ id: "u", nome: "U", papel, cargo: "", lojaId: "l1", ficticio: false }) as unknown as Usuario;
  const m = (c: string, op: string, id: string, dados?: Record<string, unknown>, soma?: Record<string, number>) => ({ c, op, id, dados, soma }) as Mudanca;
  it("quem atende confirma o pagamento e cancela o que nasceu do pedido, e só isso", () => {
    const a = u("atendimento");
    expect(podeMudar(a, loja, m("lancamentos", "alterar", "l-dabc", { pagoEm: HOJE }))).toBe(true);
    expect(podeMudar(a, loja, m("lancamentos", "remover", "l-dabc"))).toBe(true);
    expect(podeMudar(a, loja, m("lancamentos", "alterar", "l-dabc", { valor: 1 }))).toBe(false);
    expect(podeMudar(a, loja, m("lancamentos", "remover", "l123"))).toBe(false);
    expect(podeMudar(a, loja, m("lancamentos", "criar", "x", { tipo: "saida" }))).toBe(false);
  });
  it("o contador não altera nada", () => {
    for (const c of ["clientes", "pedidos", "lancamentos", "mensagens"]) expect(podeMudar(u("contador"), loja, m(c, "alterar", "x", { aceiteWhatsapp: false }))).toBe(false);
  });
});
