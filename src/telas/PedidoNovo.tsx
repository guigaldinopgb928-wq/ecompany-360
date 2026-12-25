// Pedido lançado à mão: baixa o estoque, põe o valor no caixa e soma o uso do cupom, tudo de uma vez.

import { useState } from "react";
import { useApp } from "../Contexto";
import { arred, reais, soma, somarDias } from "../nucleo/base";
import { CADASTROS } from "../nucleo/cadastros";
import { cliente, NOME_CANAL } from "../nucleo/calculos";
import { lerNumero, novoId, numeroWhats } from "../nucleo/planilha";
import type { Mudanca } from "../nucleo/regras";
import * as repo from "../nucleo/repo";
import type { Banco, Canal, Pedido, StatusPedido } from "../nucleo/tipos";
import { ehNovo, Escolher, opcoesClientes, opcoesProdutos } from "../ui/Cadastro";
import { Aviso, Gaveta } from "../ui/Comuns";
import { Icone } from "../ui/Icone";
import { STATUS_PEDIDO } from "./Loja";

const PAGAMENTO: Record<Pedido["pagamento"], string> = { pix: "Pix", dinheiro: "Dinheiro", cartao: "Cartão", boleto: "Boleto" };

/** Devolve as unidades de um pedido ao estoque (ou tira, com sentido = -1) e registra a movimentação. */
export function mexerEstoque(p: Pedido, sentido: 1 | -1, hoje: string): Mudanca[] {
  return p.itens.flatMap((i) => [
    { c: "movimentos" as const, op: "criar" as const, id: novoId("mv"), dados: { produtoId: i.produtoId, data: hoje, tipo: sentido > 0 ? "entrada" : "saida", quantidade: i.quantidade, origem: sentido > 0 ? "devolucao" : "venda", ref: `#${p.numero}` } },
    { c: "produtos" as const, op: "alterar" as const, id: i.produtoId, soma: { estoque: sentido * i.quantidade } },
  ]).map((m) => (m.op === "criar" ? { ...m, dados: { id: m.id, ...m.dados } } : m)) as Mudanca[];
}
/** O dinheiro da venda no caixa. Cartão entra previsto para 30 dias. */
export const entradaDoPedido = (p: Pedido, hoje: string, vence = p.data): Mudanca => {
  const id = `l-${p.id}`;
  return { c: "lancamentos", op: "criar", id, dados: { id, tipo: "entrada", categoria: "Vendas", descricao: `Pedido #${p.numero}`, valor: p.total, vencimento: p.pagamento === "cartao" ? somarDias(p.data, 30) : vence, pagoEm: p.pagamento === "cartao" || p.status === "aguardando" ? undefined : p.data > hoje ? hoje : p.data, ref: p.id } };
};

type Linha = { produtoId: string; q: string; preco: string };
const vazia = (): Linha => ({ produtoId: "", q: "1", preco: "" });

export function NovoPedido({ fechar }: { fechar: () => void }) {
  const { b, hoje, loja, avisar, registrar } = useApp();
  const [clienteId, setCliente] = useState("");
  const [telefone, setTelefone] = useState("");
  const [aceite, setAceite] = useState(false);
  const [itens, setItens] = useState<Linha[]>([vazia()]);
  const [canal, setCanal] = useState<Canal>("whatsapp");
  const [pagamento, setPagamento] = useState<Pedido["pagamento"]>("pix");
  const [status, setStatus] = useState<StatusPedido>("pago");
  const [data, setData] = useState(hoje);
  const [desconto, setDesconto] = useState("");
  const [frete, setFrete] = useState("");
  const [cupom, setCupom] = useState("");
  const [vence, setVence] = useState(somarDias(hoje, 3));
  const [erro, setErro] = useState("");
  const aPrazo = pagamento === "boleto" && status === "aguardando";
  // boleto nasce em aberto; nas outras formas o mais comum é já estar pago
  const trocarPagamento = (p: Pedido["pagamento"]) => {
    if (p === "boleto" && status === "pago") setStatus("aguardando");
    if (p !== "boleto" && pagamento === "boleto" && status === "aguardando") setStatus("pago");
    setPagamento(p);
  };
  const n = (t: string) => Math.max(0, lerNumero(t) ?? 0);
  const muda = (i: number, d: Partial<Linha>) => (setErro(""), setItens((l) => l.map((x, k) => (k === i ? { ...x, ...d } : x))));
  const subtotal = arred(soma(itens.filter((i) => i.produtoId), (i) => n(i.q) * n(i.preco)));
  const cup = b.cupons.find((c) => c.codigo === cupom);
  const doCupom = !cup || subtotal < cup.minimo ? 0 : cup.tipo === "percentual" ? arred((subtotal * cup.valor) / 100) : cup.tipo === "valor" ? Math.min(subtotal, cup.valor) : 0;
  const fr = cup?.tipo === "frete" && subtotal >= cup.minimo ? 0 : n(frete);
  const desc = Math.min(subtotal, arred(n(desconto) + doCupom));
  const total = arred(subtotal - desc + fr);
  const passa = itens.map((i) => ({ p: b.produtos.find((x) => x.id === i.produtoId), q: n(i.q) })).filter((x) => x.p && x.q > x.p.estoque);

  const salvar = () => {
    const usados = itens.filter((i) => i.produtoId);
    if (!clienteId) return setErro("Escolha o cliente ou escreva o nome para cadastrar.");
    if (!usados.length) return setErro("Escolha pelo menos um produto.");
    if (usados.some((i) => !(n(i.q) > 0))) return setErro("Confira as quantidades.");
    if (usados.some((i) => lerNumero(i.preco) === null)) return setErro("Confira os preços.");
    if (telefone && !numeroWhats(telefone)) return setErro("Confira o telefone: precisa do DDD e do número.");
    const mud: Mudanca[] = [];
    let cid = clienteId;
    const nome = ehNovo(clienteId);
    if (nome) {
      cid = novoId("c");
      mud.push({ c: "clientes", op: "criar", id: cid, dados: { ...CADASTROS.clientes.nascer({ nome, telefone, email: "", cidade: "", origem: NOME_CANAL[canal], tipo: "consumidor", aceiteWhatsapp: aceite, aceiteEmail: false }, hoje, b), id: cid } });
    }
    // o mesmo produto em duas linhas vira uma só
    const juntos = new Map<string, Pedido["itens"][number]>();
    for (const i of usados) {
      const chave = `${i.produtoId}|${n(i.preco)}`;
      const ja = juntos.get(chave);
      juntos.set(chave, { produtoId: i.produtoId, quantidade: (ja?.quantidade ?? 0) + n(i.q), preco: n(i.preco), custo: b.produtos.find((p) => p.id === i.produtoId)?.custo ?? 0 });
    }
    const id = novoId("d");
    const p: Pedido = {
      id, numero: Math.max(1000, ...b.pedidos.map((x) => x.numero)) + 1, clienteId: cid, data, hora: data === hoje ? new Date().getHours() : 12, canal,
      itens: [...juntos.values()], subtotal, desconto: desc, frete: fr, total, status, pagamento, cidade: cliente(b, cid)?.cidade ?? "", ...(cup && doCupom + (cup.tipo === "frete" ? 1 : 0) > 0 ? { cupom: cup.codigo } : {}),
    };
    mud.push({ c: "pedidos", op: "criar", id, dados: p as unknown as Record<string, unknown> }, ...mexerEstoque(p, -1, hoje), entradaDoPedido(p, hoje, aPrazo ? vence : data));
    if (aPrazo) mud.push({ c: "cobrancas", op: "criar", id: `b-${id}`, dados: { id: `b-${id}`, clienteId: cid, descricao: `Pedido #${p.numero}`, valor: total, vencimento: vence, status: "aberta", etapas: [] } });
    if (p.cupom) mud.push({ c: "cupons", op: "alterar", id: p.cupom, soma: { usos: 1, receita: total, descontoDado: doCupom } });
    void repo.mudar(loja.id, mud);
    registrar(`Lançou o pedido #${p.numero} (${reais(total)})`, "pedidos");
    avisar(`Pedido #${p.numero} lançado. O estoque baixou e ${reais(total)} ${status === "aguardando" || pagamento === "cartao" ? "entraram na previsão do caixa" : "entraram no caixa"}.`);
    fechar();
  };

  return (
    <Gaveta titulo="Novo pedido" fechar={fechar} pe={<><b className="num" style={{ marginRight: "auto", fontSize: 18 }}>{reais(total)}</b><button className="btn menta" onClick={salvar}>Lançar pedido</button></>}>
      <div className="campo">
        <span>Cliente</span>
        <Escolher rotulo="Cliente" valor={clienteId} mudar={(v) => (setErro(""), setCliente(v))} criar opcoes={opcoesClientes(b)} />
      </div>
      {ehNovo(clienteId) && (
        <div className="grade-campos">
          <label className="campo"><span>Telefone com DDD <small>opcional</small></span><input type="tel" value={telefone} onChange={(e) => (setErro(""), setTelefone(e.target.value))} maxLength={30} /></label>
          <label className="campo-sim" style={{ alignSelf: "end" }}><input type="checkbox" checked={aceite} onChange={(e) => setAceite(e.target.checked)} /><span>Autorizou receber novidades no WhatsApp</span></label>
        </div>
      )}
      <div style={{ display: "grid", gap: 12 }}>
        <span className="sub">Produtos</span>
        {!b.produtos.length && <p className="sub">Cadastre os produtos antes, na tela Produtos.</p>}
        {itens.map((i, k) => (
          <div key={k} className="item-pedido">
            <Escolher rotulo={`Produto ${k + 1}`} valor={i.produtoId} mudar={(v) => muda(k, { produtoId: v, preco: v ? (b.produtos.find((p) => p.id === v)?.preco ?? 0).toFixed(2).replace(".", ",") : "" })} opcoes={opcoesProdutos(b)} />
            {i.produtoId && (
              <div className="linha-item">
                <label className="campo">Quantidade<input inputMode="decimal" value={i.q} onChange={(e) => muda(k, { q: e.target.value })} maxLength={8} /></label>
                <label className="campo">Preço unitário<input inputMode="decimal" value={i.preco} onChange={(e) => muda(k, { preco: e.target.value })} maxLength={14} /></label>
                <button className="btn fantasma pq" aria-label="Tirar este produto" onClick={() => setItens((l) => (l.length > 1 ? l.filter((_, x) => x !== k) : [vazia()]))}><Icone nome="x" className="p" /></button>
              </div>
            )}
          </div>
        ))}
        {itens.every((i) => i.produtoId) && <button className="btn claro pq" style={{ justifySelf: "start" }} onClick={() => setItens((l) => [...l, vazia()])}><Icone nome="mais" className="p" />Outro produto</button>}
      </div>
      {passa.length > 0 && <Aviso amarelo icone="alerta">{passa.map((x) => `${x.p!.nome}: o estoque marca ${x.p!.estoque}`).join(". ")}. Dá para lançar assim mesmo; o estoque fica em zero.</Aviso>}
      <div className="grade-campos">
        <label className="campo">Canal<select value={canal} onChange={(e) => setCanal(e.target.value as Canal)}>{Object.entries(NOME_CANAL).map(([k, r]) => <option key={k} value={k}>{r}</option>)}</select></label>
        <label className="campo">Pagamento<select value={pagamento} onChange={(e) => trocarPagamento(e.target.value as Pedido["pagamento"])}>{Object.entries(PAGAMENTO).map(([k, r]) => <option key={k} value={k}>{r}</option>)}</select></label>
        <label className="campo">Situação<select value={status} onChange={(e) => setStatus(e.target.value as StatusPedido)}>{(["aguardando", "pago", "separando", "enviado", "entregue"] as StatusPedido[]).map((s) => <option key={s} value={s}>{STATUS_PEDIDO[s].nome}</option>)}</select></label>
        <label className="campo">Data<input type="date" value={data} max={hoje} onChange={(e) => setData(e.target.value || hoje)} /></label>
        {aPrazo && <label className="campo">Vencimento do boleto<input type="date" value={vence} onChange={(e) => setVence(e.target.value || hoje)} /><small>Entra na régua de cobrança.</small></label>}
        <label className="campo">Desconto (R$)<input inputMode="decimal" value={desconto} onChange={(e) => setDesconto(e.target.value)} placeholder="0,00" maxLength={14} /></label>
        <label className="campo">Frete (R$)<input inputMode="decimal" value={frete} onChange={(e) => setFrete(e.target.value)} placeholder="0,00" maxLength={14} /></label>
        {b.cupons.some((c) => c.ativo && c.validade >= hoje) && (
          <label className="campo">Cupom<select value={cupom} onChange={(e) => setCupom(e.target.value)}><option value="">Sem cupom</option>{b.cupons.filter((c) => c.ativo && c.validade >= hoje).map((c) => <option key={c.codigo}>{c.codigo}</option>)}</select>{cup && subtotal < cup.minimo && <small>Vale a partir de {reais(cup.minimo)}.</small>}</label>
        )}
      </div>
      <ul className="lista-linhas">
        <li><span className="cresce">Produtos</span><span className="num">{reais(subtotal)}</span></li>
        {desc > 0 && <li><span className="cresce">Desconto</span><span className="num">− {reais(desc)}</span></li>}
        <li><span className="cresce">Frete</span><span className="num">{fr ? reais(fr) : "grátis"}</span></li>
        <li><span className="cresce"><b>Total</b></span><b className="num">{reais(total)}</b></li>
      </ul>
      {erro && <p className="erro" role="alert">{erro}</p>}
    </Gaveta>
  );
}

/** Troca os campos da mensagem pelos dados do pedido. */
export function textoDoAviso(b: Banco, p: Pedido, texto: string) {
  return texto
    .replace(/\{nome\}/g, cliente(b, p.clienteId)?.nome.split(" ")[0] ?? "")
    .replace(/\{numero\}/g, String(p.numero))
    .replace(/\{loja\}/g, b.loja.nome)
    .replace(/\{valor\}/g, reais(p.total));
}
