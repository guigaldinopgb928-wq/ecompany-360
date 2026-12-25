import { beforeAll, describe, expect, it } from "vitest";
import { Alguem, SENHA, admin, novaLoja, novaPessoa, preparar, sql } from "./apoio";

const produto = (id: string, mais = {}) => ({ c: "produtos", op: "criar", id, dados: { nome: `Produto ${id}`, sku: id, preco: 100, custo: 40, estoque: 10, ativo: true, ...mais } });
const cliente = (id: string) => ({ c: "clientes", op: "criar", id, dados: { nome: "Ana Lima", telefone: "15999990000", email: "ana@cliente.com", criadoEm: "2026-12-01" } });
const pedido = (id: string, numero: number, mais = {}) => ({ c: "pedidos", op: "criar", id, dados: { numero, clienteId: "c1", data: "2026-12-20", hora: 10, canal: "loja", itens: [{ produtoId: "p1", quantidade: 2, preco: 100, custo: 40 }], subtotal: 200, desconto: 0, frete: 0, total: 200, status: "pago", pagamento: "pix", cidade: "Sorocaba", ...mais } });

let A: any, B: any;
let donoA: Alguem, donoB: Alguem;
beforeAll(async () => {
  await preparar();
  A = await novaLoja("Loja A", "master");
  B = await novaLoja("Loja B", "loja");
  donoA = await novaPessoa("dono", [A.id]);
  donoB = await novaPessoa("dono", [B.id]);
  await admin.post("mudar", { loja: A.id, mudancas: [produto("p1"), cliente("c1"), pedido("d1", 1001), { c: "lancamentos", op: "criar", id: "l1", dados: { tipo: "saida", categoria: "Ocupação", descricao: "Aluguel", valor: 3000, vencimento: "2026-12-28" } }] });
});

describe("entrada e contas", () => {
  it("a primeira conta só nasce com o código certo e uma única vez", async () => {
    const x = new Alguem("10.9.0.1");
    expect((await x.get("eu")).j).toEqual({ usuario: null, primeiroAcesso: false });
    expect((await x.post("primeiro-acesso", { codigo: "codigo-de-teste", nome: "Invasor", email: "x@x.com", senha: SENHA })).status).toBe(403);
  });
  it("nada abre sem login", async () => {
    const x = new Alguem("10.9.0.2");
    for (const r of ["inicio", `loja?id=${A.id}`, "usuarios", "registro"]) expect((await x.get(r)).status).toBe(401);
    for (const r of ["mudar", "criar-loja", "usuario", "ajustar-loja", "apagar-loja"]) expect((await x.post(r, { loja: A.id })).status).toBe(401);
  });
  it("com a senha provisória, a pessoa só consegue trocar a senha", async () => {
    const r = await admin.post("usuario", { nome: "Novo", email: "novo@teste.com", papel: "estoque", lojas: [A.id] });
    const p = new Alguem("10.9.0.3");
    expect((await p.post("entrar", { email: "novo@teste.com", senha: r.j.senha })).j.usuario.trocarSenha).toBe(true);
    expect((await p.get("inicio")).j.codigo).toBe("trocar-senha");
    expect((await p.post("mudar", { loja: A.id, mudancas: [produto("z")] })).status).toBe(403);
    expect((await p.post("senha", { atual: r.j.senha, nova: "curta" })).status).toBe(400);
    expect((await p.post("senha", { atual: r.j.senha, nova: SENHA })).status).toBe(200);
    expect((await p.get("inicio")).status).toBe(200);
  });
  it("desligar uma pessoa derruba a sessão dela na hora", async () => {
    const p = await novaPessoa("gerente", [A.id]);
    expect((await p.get("inicio")).status).toBe(200);
    await admin.post("usuario", { id: p.id, nome: "Fora", email: p.email, papel: "gerente", lojas: [A.id], ativo: false });
    expect((await p.get("inicio")).status).toBe(401);
    expect((await new Alguem("10.9.0.4").post("entrar", { email: p.email, senha: SENHA })).status).toBe(401);
  });
  it("só o administrador mexe em pessoas, lojas e planos", async () => {
    for (const p of [donoA, await novaPessoa("especialista", [A.id])]) {
      expect((await p.get("usuarios")).status).toBe(403);
      expect((await p.get("registro")).status).toBe(403);
      expect((await p.post("usuario", { nome: "Eu", email: "eu@teste.com", papel: "admin" })).status).toBe(403);
      expect((await p.post("criar-loja", { nome: "Outra" })).status).toBe(403);
      expect((await p.post("apagar-loja", { loja: A.id, nome: "Loja A" })).status).toBe(403);
      expect((await p.post("ajustar-loja", { loja: A.id, dados: { plano: "master" } })).status).toBe(403);
      expect((await p.post("ajustar-loja", { loja: A.id, dados: { extras: ["garimpo"], metaMensal: 1 } })).status).toBe(403);
    }
    expect((await admin.post("usuario", { id: (await admin.get("inicio")).j.usuario.id, nome: "Eu", email: "admin@teste.com", papel: "dono", lojas: [A.id] })).status).toBe(400);
  });
  it("outra origem não grava, mesmo com a sessão", async () => {
    expect((await admin.pede("POST", "criar-loja", { nome: "X" }, { origin: "https://outro.site" })).status).toBe(403);
  });
});

describe("cada um na sua loja", () => {
  it("quem é de uma loja não lê nem grava na outra", async () => {
    expect((await donoB.get(`loja?id=${A.id}`)).status).toBe(404);
    expect((await donoB.get("loja?id=nao-existe")).status).toBe(404);
    expect((await donoB.post("mudar", { loja: A.id, mudancas: [produto("invadiu")] })).status).toBe(404);
    expect((await donoB.post("registrar", { loja: A.id, acao: "x" })).status).toBe(404);
    expect((await donoB.post("ajustar-loja", { loja: A.id, dados: { metaMensal: 1 } })).status).toBe(404);
    expect((await donoB.get("inicio")).j.lojas.map((l: any) => l.id)).toEqual([B.id]);
    expect((await donoB.loja(B.id)).d.produtos).toBeUndefined();
  });
  it("o mesmo código de registro em duas lojas não se mistura", async () => {
    await donoB.post("mudar", { loja: B.id, mudancas: [produto("p1", { nome: "Da loja B" })] });
    await donoB.post("mudar", { loja: B.id, mudancas: [{ c: "produtos", op: "alterar", id: "p1", dados: { preco: 5 } }, { c: "produtos", op: "alterar", id: "p1", soma: { estoque: -3 } }] });
    const a = (await donoA.loja(A.id)).d.produtos.find((p) => p.id === "p1");
    expect([a.nome, a.preco, a.estoque]).toEqual(["Produto p1", 100, 10]);
    await donoB.post("mudar", { loja: B.id, mudancas: [{ c: "produtos", op: "remover", id: "p1" }] });
    expect((await donoA.loja(A.id)).d.produtos.some((p) => p.id === "p1")).toBe(true);
  });
  it("o especialista vê só as lojas que atende", async () => {
    const e = await novaPessoa("especialista", [B.id]);
    expect((await e.get(`loja?id=${A.id}`)).status).toBe(404);
    expect((await e.get(`loja?id=${B.id}`)).status).toBe(200);
  });
});

describe("plano e cargo", () => {
  it("a loja nova já vem com a régua, os avisos e os e-mails", async () => {
    const { d } = await donoA.loja(A.id);
    expect([d.etapasCobranca.length, d.avisos.length, d.automacoesEmail.length]).toEqual([4, 4, 5]);
  });
  it("o que está fora do plano não sai do servidor nem aceita gravação", async () => {
    await admin.post("mudar", { loja: B.id, mudancas: [{ c: "leads", op: "criar", id: "x1", dados: { nome: "Lead" } }] });
    const { d } = await donoB.loja(B.id);
    expect(d.leads ?? d.etapasCobranca ?? d.cupons).toBeUndefined();
    expect((await donoB.post("mudar", { loja: B.id, mudancas: [{ c: "leads", op: "criar", id: "x2", dados: { nome: "Lead" } }] })).status).toBe(403);
    await admin.post("ajustar-loja", { loja: B.id, dados: { extras: ["leads"] } });
    expect((await donoB.loja(B.id)).d.leads).toHaveLength(1);
  });
  it("o estoque separa pedido sem ver telefone, e-mail, caixa ou venda", async () => {
    const p = await novaPessoa("estoque", [A.id]);
    const { d } = await p.loja(A.id);
    expect(d.pedidos).toHaveLength(1);
    expect(d.clientes[0]).toMatchObject({ nome: "Ana Lima", telefone: "", email: "" });
    expect(d.lancamentos ?? d.leads ?? d.campanhas ?? d.mensagens).toBeUndefined();
    const muda = (m: unknown) => p.post("mudar", { loja: A.id, mudancas: [m] }).then((r) => r.status);
    expect(await muda({ c: "pedidos", op: "alterar", id: "d1", dados: { status: "separando" } })).toBe(200);
    expect(await muda({ c: "clientes", op: "alterar", id: "c1", dados: { nome: "Outro" } })).toBe(403);
    expect(await muda({ c: "lancamentos", op: "remover", id: "l1" })).toBe(403);
  });
  it("o contador consulta e não altera", async () => {
    const p = await novaPessoa("contador", [A.id]);
    const { d } = await p.loja(A.id);
    expect(d.lancamentos).toHaveLength(1);
    expect(d.clientes).toBeUndefined();
    expect((await p.post("mudar", { loja: A.id, mudancas: [{ c: "lancamentos", op: "alterar", id: "l1", dados: { valor: 1 } }] })).status).toBe(403);
    expect((await p.post("ajustar-loja", { loja: A.id, dados: { saldoAjuste: 1 } })).status).toBe(403);
  });
  it("o atendimento lança a venda, dá baixa no estoque e registra a entrada, e nada além disso", async () => {
    const p = await novaPessoa("atendimento", [A.id]);
    const muda = (...m: unknown[]) => p.post("mudar", { loja: A.id, mudancas: m }).then((r) => r.status);
    expect(await muda(pedido("d2", 1002), { c: "produtos", op: "alterar", id: "p1", soma: { estoque: -2 } }, { c: "lancamentos", op: "criar", id: "l2", dados: { tipo: "entrada", categoria: "Vendas", descricao: "Pedido 1002", valor: 200, vencimento: "2026-12-20" } })).toBe(200);
    expect(await muda({ c: "produtos", op: "alterar", id: "p1", dados: { preco: 1 }, soma: { estoque: -1 } })).toBe(403);
    expect(await muda({ c: "lancamentos", op: "criar", id: "l3", dados: { tipo: "saida", valor: 5 } })).toBe(403);
    expect((await admin.loja(A.id)).d.produtos.find((x) => x.id === "p1").estoque).toBe(8);
  });
  it("o dono ajusta meta e saldo, e as decisões e preferências seguem o cargo", async () => {
    expect((await donoA.post("ajustar-loja", { loja: A.id, dados: { metaMensal: 90000, saldoAjuste: 1500 } })).j.loja).toMatchObject({ metaMensal: 90000, saldoAjuste: 1500, plano: "master" });
    const est = await novaPessoa("estoque", [A.id]);
    expect((await est.post("decidir", { loja: A.id, id: "cobrar-1", status: "aprovada", modulo: "cobranca" })).status).toBe(403);
    expect((await est.post("preferencia", { loja: A.id, chave: "auto", valor: { avisos: false } })).status).toBe(403);
    expect((await donoA.post("decidir", { loja: A.id, id: "cobrar-1", status: "aprovada", modulo: "cobranca" })).status).toBe(200);
    expect((await donoA.post("preferencia", { loja: A.id, chave: "auto", valor: { avisos: false } })).status).toBe(200);
    expect((await donoA.post("preferencia", { loja: A.id, chave: "implantacao", valor: { d1: true } })).status).toBe(403);
    const { cab } = await donoA.loja(A.id);
    expect(cab.decisoes["cobrar-1"].status).toBe("aprovada");
    expect(cab.preferencias.auto).toEqual({ avisos: false });
  });
});

describe("gravação", () => {
  it("recusa tipo errado e descarta campo desconhecido", async () => {
    const muda = (m: unknown) => donoA.post("mudar", { loja: A.id, mudancas: [m] });
    expect((await muda({ c: "produtos", op: "alterar", id: "p1", dados: { preco: "caro" } })).status).toBe(400);
    expect((await muda({ c: "pedidos", op: "criar", id: "d9", dados: { itens: "nada" } })).status).toBe(400);
    expect((await muda({ c: "lancamentos", op: "criar", id: "l9", dados: { vencimento: "amanhã" } })).status).toBe(400);
    expect((await muda({ c: "loja", op: "alterar", id: "x", dados: {} })).status).toBe(400);
    expect((await muda({ c: "produtos", op: "alterar", id: "p1", soma: { preco: 5 } })).status).toBe(400);
    expect((await muda(produto("p7", { segredo: "x", loja_id: B.id }))).status).toBe(200);
    const p7 = (await donoA.loja(A.id)).d.produtos.find((p) => p.id === "p7");
    expect(p7).toMatchObject({ classe: "padrao", minimo: 0, id: "p7" });
    expect(p7.segredo ?? p7.loja_id).toBeUndefined();
  });
  it("um item recusado não deixa gravar a metade", async () => {
    const r = await donoB.post("mudar", { loja: B.id, mudancas: [produto("meio"), { c: "cupons", op: "criar", id: "X10", dados: { codigo: "X10" } }] });
    expect(r.status).toBe(403);
    expect(((await donoB.loja(B.id)).d.produtos ?? []).some((p) => p.id === "meio")).toBe(false);
  });
  it("dois pedidos com o mesmo número: o segundo recebe o próximo", async () => {
    const [x, y] = await Promise.all([donoA.post("mudar", { loja: A.id, mudancas: [pedido("e1", 1500)] }), donoA.post("mudar", { loja: A.id, mudancas: [pedido("e2", 1500)] })]);
    expect([...x.j.trocas, ...y.j.trocas]).toHaveLength(1);
    const ns = (await donoA.loja(A.id)).d.pedidos.map((p) => p.numero);
    expect(new Set(ns).size).toBe(ns.length);
  });
  it("apagar um campo opcional (reabrir uma conta paga) funciona", async () => {
    await donoA.post("mudar", { loja: A.id, mudancas: [{ c: "lancamentos", op: "alterar", id: "l1", dados: { pagoEm: "2026-12-24" } }] });
    await donoA.post("mudar", { loja: A.id, mudancas: [{ c: "lancamentos", op: "alterar", id: "l1", dados: { pagoEm: null } }] });
    expect((await donoA.loja(A.id)).d.lancamentos.find((l) => l.id === "l1").pagoEm).toBeUndefined();
  });
  it("base grande chega inteira, em partes", async () => {
    const G = await novaLoja("Grande", "master");
    for (let k = 0; k < 5; k++) expect((await admin.post("mudar", { loja: G.id, mudancas: Array.from({ length: 1000 }, (_, i) => cliente(`c${k}-${i}`)) })).status).toBe(200);
    expect((await admin.loja(G.id)).d.clientes).toHaveLength(5000);
  });
  it("a atualização traz só o que mudou e o que foi apagado", async () => {
    const { cab } = await donoA.loja(A.id);
    await sql("update item set atualizado_em = now() - interval '1 hour' where loja_id = $1", [A.id]);
    await donoA.post("mudar", { loja: A.id, mudancas: [{ c: "produtos", op: "alterar", id: "p1", dados: { preco: 111 } }, { c: "produtos", op: "remover", id: "p7" }] });
    const { j } = await donoA.get(`loja?id=${A.id}&desde=${encodeURIComponent(cab.agora)}`);
    expect(j.itens.map((i: any) => i[1])).toEqual(["p1"]);
    expect(j.apagados).toContainEqual({ colecao: "produtos", id: "p7" });
  });
  it("apagar a loja pede o nome certo e leva todos os dados", async () => {
    const X = await novaLoja("Temporária", "loja");
    await admin.post("mudar", { loja: X.id, mudancas: [produto("p1")] });
    expect((await admin.post("apagar-loja", { loja: X.id, nome: "outra" })).status).toBe(400);
    expect((await admin.post("apagar-loja", { loja: X.id, nome: "Temporária" })).status).toBe(200);
    expect(await sql("select 1 from item where loja_id = $1", [X.id])).toHaveLength(0);
  });
  it("o registro guarda quem fez pelo login, não pelo que a tela diz", async () => {
    await donoA.post("registrar", { loja: A.id, acao: "Mudou o preço", modulo: "produtos", usuario: "Outra pessoa" });
    const r = (await admin.get("registro")).j.registros.find((x: any) => x.acao === "Mudou o preço");
    expect(r).toMatchObject({ loja: A.id, usuario: "Pessoa 1" });
  });
});
