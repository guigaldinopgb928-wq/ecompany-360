import { useMemo, useState } from "react";
import { useApp } from "../Contexto";
import { arred, dataCurta, dataMedia, numero, pct, reais, reais0, relativo, semAcento, soma, somarDias } from "../nucleo/base";
import { cliente, fichasEstoque, NOME_CANAL, periodo, rankingProdutos } from "../nucleo/calculos";
import { CLASSES, custoLiquido } from "../nucleo/impostos";
import { conferir, ErroNota, lerNfe, notaExemplo, type Conferencia, type NotaLida } from "../nucleo/nfe";
import * as repo from "../nucleo/repo";
import type { Pedido, Produto, StatusPedido } from "../nucleo/tipos";
import { Aviso, Busca, Cabecalho, Cartao, Etq, Gaveta, Kpi, Segmentos, Tabela, type Tom } from "../ui/Comuns";
import { Icone } from "../ui/Icone";

export const STATUS_PEDIDO: Record<StatusPedido, { nome: string; tom: Tom }> = {
  aguardando: { nome: "Aguardando pagamento", tom: "atencao" },
  pago: { nome: "Pago", tom: "azul" },
  separando: { nome: "Separando", tom: "azul" },
  enviado: { nome: "Enviado", tom: "" },
  entregue: { nome: "Entregue", tom: "bom" },
  cancelado: { nome: "Cancelado", tom: "ruim" },
};
const PROXIMO: Partial<Record<StatusPedido, StatusPedido>> = { aguardando: "pago", pago: "separando", separando: "enviado", enviado: "entregue" };

export function Pedidos() {
  const { b, hoje, edita, avisar, registrar, loja, pode } = useApp();
  const [filtro, setFiltro] = useState<"abertos" | "hoje" | "todos">("abertos");
  const [q, setQ] = useState("");
  const [aberto, setAberto] = useState<Pedido | null>(null);
  const linhas = useMemo(() => {
    let l = b.pedidos.filter((p) => p.data >= somarDias(hoje, -60));
    if (filtro === "abertos") l = l.filter((p) => ["aguardando", "pago", "separando", "enviado"].includes(p.status));
    if (filtro === "hoje") l = l.filter((p) => p.data === hoje);
    if (q) {
      const t = semAcento(q);
      l = l.filter((p) => String(p.numero).includes(t) || semAcento(cliente(b, p.clienteId)?.nome ?? "").includes(t));
    }
    return [...l].reverse();
  }, [b.pedidos, filtro, q, hoje, b]);
  const cont = (s: StatusPedido) => b.pedidos.filter((p) => p.status === s).length;
  const avancar = (p: Pedido) => {
    const prox = PROXIMO[p.status];
    if (!prox) return;
    repo.alterar(loja.id, "pedidos", p.id, { status: prox });
    registrar(`Pedido #${p.numero}: ${STATUS_PEDIDO[p.status].nome} → ${STATUS_PEDIDO[prox].nome}`, "pedidos");
    const aviso = b.avisos.find((a) => a.ativo && (a.id === prox || (prox === "entregue" && a.id === "entregue")));
    avisar(`Pedido #${p.numero} agora está "${STATUS_PEDIDO[prox].nome}".${aviso && pode("avisos") !== "fora-do-plano" ? " O aviso automático para o cliente foi preparado." : ""}`);
    setAberto({ ...p, status: prox });
  };
  return (
    <>
      <Cabecalho titulo="Pedidos" frase="Loja física, site, WhatsApp, Instagram e marketplace numa fila só. Avançar o status dispara o aviso para o cliente." />
      <div className="grade g4 kpis">
        <Cartao><Kpi rotulo="Aguardando pagamento" valor={cont("aguardando")} /></Cartao>
        <Cartao><Kpi rotulo="Para separar" valor={cont("pago")} /></Cartao>
        <Cartao><Kpi rotulo="Em separação" valor={cont("separando")} /></Cartao>
        <Cartao><Kpi rotulo="A caminho" valor={cont("enviado")} /></Cartao>
      </div>
      <Cartao className="mt" titulo="Pedidos dos últimos 60 dias" acoes={<div style={{ display: "flex", gap: 10, flexWrap: "wrap" }}><Busca valor={q} mudar={setQ} rotulo="Número ou cliente" /><Segmentos rotulo="Filtro" valor={filtro} mudar={setFiltro} opcoes={[{ v: "abertos", r: "Em andamento" }, { v: "hoje", r: "Hoje" }, { v: "todos", r: "Todos" }]} /></div>}>
        <Tabela
          linhas={linhas}
          chave={(p) => p.id}
          clicar={setAberto}
          colunas={[
            { id: "n", rotulo: "Pedido", valor: (p) => p.numero, render: (p) => <b>#{p.numero}</b> },
            { id: "d", rotulo: "Data", valor: (p) => p.data + String(p.hora).padStart(2, "0"), render: (p) => <span className="fraco">{dataCurta(p.data)}, {p.hora}h</span> },
            { id: "c", rotulo: "Cliente", valor: (p) => cliente(b, p.clienteId)?.nome ?? "", render: (p) => cliente(b, p.clienteId)?.nome },
            { id: "canal", rotulo: "Canal", valor: (p) => p.canal, render: (p) => NOME_CANAL[p.canal] },
            { id: "s", rotulo: "Status", valor: (p) => p.status, render: (p) => <Etq tom={STATUS_PEDIDO[p.status].tom}>{STATUS_PEDIDO[p.status].nome}</Etq> },
            { id: "t", rotulo: "Total", dir: true, valor: (p) => p.total, render: (p) => reais(p.total) },
          ]}
        />
      </Cartao>
      {aberto && (
        <Gaveta
          titulo={`Pedido #${aberto.numero}`}
          sub={`${dataMedia(aberto.data)} às ${aberto.hora}h · ${NOME_CANAL[aberto.canal]} · ${aberto.pagamento === "cartao" ? "cartão" : aberto.pagamento}`}
          fechar={() => setAberto(null)}
          pe={PROXIMO[aberto.status] && edita("pedidos") ? <button className="btn menta" onClick={() => avancar(aberto)}>Marcar como {STATUS_PEDIDO[PROXIMO[aberto.status]!].nome.toLowerCase()}</button> : undefined}
        >
          <div style={{ display: "flex", gap: 8 }}>
            <Etq tom={STATUS_PEDIDO[aberto.status].tom}>{STATUS_PEDIDO[aberto.status].nome}</Etq>
            {aberto.cupom && <Etq tom="azul" icone="cupom">{aberto.cupom}</Etq>}
          </div>
          <div>
            <b>{cliente(b, aberto.clienteId)?.nome}</b>
            <p className="sub">{cliente(b, aberto.clienteId)?.telefone} · {aberto.cidade}</p>
          </div>
          <ul className="lista-linhas">
            {aberto.itens.map((i) => {
              const p = b.produtos.find((x) => x.id === i.produtoId);
              return (
                <li key={i.produtoId}>
                  <span className="cresce"><b>{p?.nome}</b><span>{i.quantidade} × {reais(i.preco)}</span></span>
                  <b className="num">{reais(i.preco * i.quantidade)}</b>
                </li>
              );
            })}
          </ul>
          <ul className="lista-linhas">
            <li><span className="cresce">Produtos</span><span className="num">{reais(aberto.subtotal)}</span></li>
            {aberto.desconto > 0 && <li><span className="cresce">Desconto</span><span className="num">− {reais(aberto.desconto)}</span></li>}
            <li><span className="cresce">Frete</span><span className="num">{aberto.frete ? reais(aberto.frete) : "grátis"}</span></li>
            <li><span className="cresce"><b>Total</b></span><b className="num">{reais(aberto.total)}</b></li>
          </ul>
        </Gaveta>
      )}
    </>
  );
}

export function Produtos() {
  const { b, hoje, edita, avisar, registrar, loja } = useApp();
  const [q, setQ] = useState("");
  const [cat, setCat] = useState("todas");
  const [aberto, setAberto] = useState<Produto | null>(null);
  const est = useMemo(() => new Map(fichasEstoque(b, hoje).map((f) => [f.produto.id, f])), [b, hoje]);
  const vend = useMemo(() => new Map(rankingProdutos(b, periodo(hoje, 30)).map((r) => [r.produto.id, r])), [b, hoje]);
  const cats = [...new Set(b.produtos.map((p) => p.categoria))];
  const linhas = b.produtos.filter((p) => (cat === "todas" || p.categoria === cat) && (!q || semAcento(p.nome + p.sku).includes(semAcento(q))));
  const margem = (p: Produto) => (p.preco ? 1 - p.custo / p.preco : 0);
  return (
    <>
      <Cabecalho titulo="Produtos" frase="Preço, custo, margem, estoque e a classe de imposto de cada item. A mesma base alimenta o site, o WhatsApp e o caixa." />
      <div className="grade g4 kpis">
        <Cartao><Kpi rotulo="Produtos ativos" valor={b.produtos.filter((p) => p.ativo).length} /></Cartao>
        <Cartao><Kpi rotulo="Margem média" valor={pct(soma(b.produtos, margem) / b.produtos.length, 0)} det="sobre o preço de venda" /></Cartao>
        <Cartao><Kpi rotulo="Valor em estoque" valor={reais0(soma(b.produtos, (p) => p.estoque * p.custo))} det="a preço de custo" /></Cartao>
        <Cartao><Kpi rotulo="Classe de imposto a conferir" valor={b.produtos.filter((p) => !p.classeConferida).length} det="para a reforma de 2027" /></Cartao>
      </div>
      <Cartao className="mt" titulo="Catálogo" acoes={<div style={{ display: "flex", gap: 10, flexWrap: "wrap" }}><Busca valor={q} mudar={setQ} rotulo="Nome ou código" /><select className="sel" style={{ width: "auto", borderRadius: 99 }} value={cat} onChange={(e) => setCat(e.target.value)} aria-label="Categoria"><option value="todas">Todas as categorias</option>{cats.map((c) => <option key={c}>{c}</option>)}</select></div>}>
        <Tabela
          linhas={linhas}
          chave={(p) => p.id}
          clicar={setAberto}
          ordemInicial={{ id: "v", desc: true }}
          colunas={[
            { id: "nome", rotulo: "Produto", valor: (p) => p.nome, render: (p) => <span><b>{p.nome}</b><br /><span className="fraco">{p.sku} · {p.categoria}</span></span> },
            { id: "preco", rotulo: "Preço", dir: true, valor: (p) => p.preco, render: (p) => reais(p.preco) },
            { id: "m", rotulo: "Margem", dir: true, valor: margem, render: (p) => pct(margem(p), 0) },
            { id: "v", rotulo: "Vendidos 30d", dir: true, valor: (p) => vend.get(p.id)?.quantidade ?? 0, render: (p) => numero(vend.get(p.id)?.quantidade ?? 0) },
            { id: "e", rotulo: "Estoque", dir: true, valor: (p) => p.estoque, render: (p) => { const f = est.get(p.id)!; return <span style={{ display: "inline-flex", gap: 8, alignItems: "center" }}>{numero(p.estoque)}{f.situacao !== "ok" && f.situacao !== "excesso" && <Etq tom={f.situacao === "zerado" ? "ruim" : "atencao"}>{f.situacao}</Etq>}</span>; } },
            { id: "c", rotulo: "Imposto (2027)", valor: (p) => p.classe, render: (p) => <Etq tom={p.classeConferida ? "" : "atencao"}>{CLASSES[p.classe].nome}{p.classeConferida ? "" : " · conferir"}</Etq> },
          ]}
        />
      </Cartao>
      {aberto && <ProdutoGaveta p={aberto} fechar={() => setAberto(null)} salvar={(d) => { repo.alterar(loja.id, "produtos", aberto.id, d); registrar(`Alterou o produto ${aberto.nome}`, "produtos"); avisar("Produto salvo."); setAberto(null); }} podeEditar={edita("produtos")} />}
    </>
  );
}

function ProdutoGaveta({ p, fechar, salvar, podeEditar }: { p: Produto; fechar: () => void; salvar: (d: Partial<Produto>) => void; podeEditar: boolean }) {
  const { b } = useApp();
  const [preco, setPreco] = useState(String(p.preco));
  const [custo, setCusto] = useState(String(p.custo));
  const [minimo, setMinimo] = useState(String(p.minimo));
  const [classe, setClasse] = useState(p.classe);
  const forn = b.fornecedores.find((f) => f.id === p.fornecedorId);
  const pr = Number(preco.replace(",", ".")) || 0;
  const cu = Number(custo.replace(",", ".")) || 0;
  const liq = forn ? custoLiquido(cu, forn.regime, classe) : null;
  return (
    <Gaveta titulo={p.nome} sub={`${p.sku} · EAN ${p.ean} · NCM ${p.ncm}`} fechar={fechar} pe={podeEditar ? <button className="btn menta" onClick={() => salvar({ preco: arred(pr), custo: arred(cu), minimo: Number(minimo) || 0, classe, classeConferida: true })}>Salvar</button> : undefined}>
      <div className="grade-campos">
        <label className="campo">Preço de venda<input inputMode="decimal" value={preco} onChange={(e) => setPreco(e.target.value)} disabled={!podeEditar} /></label>
        <label className="campo">Custo<input inputMode="decimal" value={custo} onChange={(e) => setCusto(e.target.value)} disabled={!podeEditar} /></label>
        <label className="campo">Estoque mínimo<input inputMode="numeric" value={minimo} onChange={(e) => setMinimo(e.target.value)} disabled={!podeEditar} /></label>
      </div>
      <Cartao>
        <Kpi rotulo="Margem sobre o preço" valor={pct(pr ? 1 - cu / pr : 0, 1)} det={`Lucro bruto de ${reais(pr - cu)} por unidade, antes de impostos, taxas e frete.`} />
      </Cartao>
      <label className="campo">
        Classe de imposto na reforma
        <select value={classe} onChange={(e) => setClasse(e.target.value as Produto["classe"])} disabled={!podeEditar}>
          {Object.entries(CLASSES).map(([k, c]) => <option key={k} value={k}>{c.nome}</option>)}
        </select>
        <small>{CLASSES[classe].frase} Salvar marca a classe como conferida: confirme a NCM com o contador.</small>
      </label>
      {forn && liq && (
        <Aviso>
          Comprado de <b>{forn.nome}</b> ({forn.regime === "simples" ? "Simples Nacional" : "regime regular"}). A partir de março de 2027, cada unidade gera cerca de {reais(liq.credito)} de crédito de CBS: o custo líquido fica em {reais(liq.liquido)}.
        </Aviso>
      )}
    </Gaveta>
  );
}

const SITUACAO: Record<string, { nome: string; tom: Tom }> = { zerado: { nome: "Zerado", tom: "ruim" }, acabando: { nome: "Acaba antes da entrega", tom: "ruim" }, baixo: { nome: "Abaixo do mínimo", tom: "atencao" }, ok: { nome: "Ok", tom: "bom" }, excesso: { nome: "Estoque alto", tom: "" } };

export function Estoque() {
  const { b, hoje, edita, loja, avisar, registrar } = useApp();
  const [filtro, setFiltro] = useState<"repor" | "parados" | "todos">("repor");
  const [mov, setMov] = useState(false);
  const f = useMemo(() => fichasEstoque(b, hoje), [b, hoje]);
  const repor = f.filter((x) => x.situacao === "zerado" || x.situacao === "acabando" || x.situacao === "baixo");
  const parados = f.filter((x) => x.parado);
  const linhas = filtro === "repor" ? repor : filtro === "parados" ? parados : f;
  const forn = new Map(b.fornecedores.map((x) => [x.id, x]));
  const coberturaMedia = soma(f.filter((x) => x.vendaDia > 0), (x) => Math.min(x.cobertura, 180)) / Math.max(1, f.filter((x) => x.vendaDia > 0).length);
  return (
    <>
      <Cabecalho titulo="Estoque" frase="O que entrou, o que saiu e o que vai faltar. A sugestão de compra olha a venda dos últimos 30 dias e o prazo de cada fornecedor." acoes={edita("estoque") && <button className="btn" onClick={() => setMov(true)}><Icone nome="mais" className="p" />Lançar entrada ou saída</button>} />
      <div className="grade g4 kpis">
        <Cartao><Kpi rotulo="Valor em estoque" valor={reais0(soma(f, (x) => x.produto.estoque * x.produto.custo))} det="a preço de custo" /></Cartao>
        <Cartao><Kpi rotulo="Para repor" valor={repor.length} det={`${f.filter((x) => x.situacao === "zerado").length} zerados`} /></Cartao>
        <Cartao><Kpi rotulo="Sem venda há 45 dias" valor={parados.length} det={reais0(soma(parados, (x) => x.produto.estoque * x.produto.custo)) + " em custo"} /></Cartao>
        <Cartao><Kpi rotulo="Cobertura média" valor={`${Math.round(coberturaMedia)} dias`} det="quanto o estoque dura no ritmo atual" /></Cartao>
      </div>
      <div className="grade g-2-1 mt">
        <Cartao titulo="Produtos" acoes={<Segmentos rotulo="Filtro" valor={filtro} mudar={setFiltro} opcoes={[{ v: "repor", r: `Repor (${repor.length})` }, { v: "parados", r: `Parados (${parados.length})` }, { v: "todos", r: "Todos" }]} />}>
          <Tabela
            linhas={linhas}
            chave={(x) => x.produto.id}
            ordemInicial={{ id: "cob", desc: false }}
            colunas={[
              { id: "p", rotulo: "Produto", valor: (x) => x.produto.nome, render: (x) => <span><b>{x.produto.nome}</b><br /><span className="fraco">{forn.get(x.produto.fornecedorId)?.nome} · entrega em {forn.get(x.produto.fornecedorId)?.prazoDias} dias</span></span> },
              { id: "e", rotulo: "Estoque", dir: true, valor: (x) => x.produto.estoque, render: (x) => numero(x.produto.estoque) },
              { id: "vd", rotulo: "Venda/dia", dir: true, valor: (x) => x.vendaDia, render: (x) => x.vendaDia.toLocaleString("pt-BR", { maximumFractionDigits: 1 }) },
              { id: "cob", rotulo: "Dura", dir: true, valor: (x) => x.cobertura, render: (x) => (x.cobertura >= 999 ? "—" : `${Math.round(x.cobertura)} dias`) },
              { id: "s", rotulo: "Situação", valor: (x) => x.situacao, render: (x) => <Etq tom={SITUACAO[x.situacao].tom}>{x.parado ? "Parado" : SITUACAO[x.situacao].nome}</Etq> },
              { id: "sug", rotulo: "Comprar", dir: true, valor: (x) => x.sugestao, render: (x) => (x.sugestao ? <b>{numero(x.sugestao)} un</b> : "—") },
            ]}
          />
        </Cartao>
        <Cartao titulo="Últimas movimentações">
          <ul className="lista-linhas">
            {b.movimentos.slice(0, 14).map((m) => {
              const p = b.produtos.find((x) => x.id === m.produtoId);
              return (
                <li key={m.id}>
                  <Etq tom={m.tipo === "entrada" ? "bom" : m.tipo === "saida" ? "" : "atencao"}>{m.tipo === "entrada" ? "+" : m.tipo === "saida" ? "−" : "±"}{m.quantidade}</Etq>
                  <span className="cresce"><b style={{ fontSize: 13.5 }}>{p?.nome}</b><span>{m.origem === "venda" ? `Venda ${m.ref}` : m.origem === "nota" ? m.ref : "Lançamento manual"} · {relativo(m.data, hoje)}</span></span>
                </li>
              );
            })}
          </ul>
        </Cartao>
      </div>
      {mov && <MovimentoGaveta fechar={() => setMov(false)} salvar={(produtoId, tipo, q) => {
        const p = b.produtos.find((x) => x.id === produtoId)!;
        const novo = tipo === "entrada" ? p.estoque + q : Math.max(0, p.estoque - q);
        repo.mudar(loja.id, [
          { c: "movimentos", op: "criar", id: `mv-m${Date.now()}`, dados: { id: `mv-m${Date.now()}`, produtoId, data: hoje, tipo, quantidade: q, origem: "manual" } },
          { c: "produtos", op: "alterar", id: produtoId, dados: { estoque: novo } },
        ]);
        registrar(`${tipo === "entrada" ? "Entrada" : "Saída"} manual de ${q} un de ${p.nome}`, "estoque");
        avisar(`${p.nome}: estoque agora é ${novo}.`);
        setMov(false);
      }} />}
    </>
  );
}

function MovimentoGaveta({ fechar, salvar }: { fechar: () => void; salvar: (produtoId: string, tipo: "entrada" | "saida", q: number) => void }) {
  const { b } = useApp();
  const [produtoId, setProduto] = useState(b.produtos[0].id);
  const [tipo, setTipo] = useState<"entrada" | "saida">("entrada");
  const [q, setQ] = useState("1");
  return (
    <Gaveta titulo="Lançar movimentação" sub="Para ajustes, perdas, brindes ou mercadoria que chegou sem nota." fechar={fechar} pe={<button className="btn menta" disabled={!(Number(q) > 0)} onClick={() => salvar(produtoId, tipo, Math.round(Number(q)))}>Lançar</button>}>
      <label className="campo">Produto<select value={produtoId} onChange={(e) => setProduto(e.target.value)}>{b.produtos.map((p) => <option key={p.id} value={p.id}>{p.nome} (estoque {p.estoque})</option>)}</select></label>
      <Segmentos rotulo="Tipo" valor={tipo} mudar={setTipo} opcoes={[{ v: "entrada", r: "Entrada" }, { v: "saida", r: "Saída" }]} />
      <label className="campo">Quantidade<input inputMode="numeric" value={q} onChange={(e) => setQ(e.target.value.replace(/\D/g, ""))} /></label>
    </Gaveta>
  );
}

export function Notas() {
  const { b, hoje, edita, loja, avisar, registrar } = useApp();
  const [lida, setLida] = useState<{ nota: NotaLida; conf: Conferencia[] } | null>(null);
  const [erro, setErro] = useState("");
  const [arrastando, setArrastando] = useState(false);
  const abrirTexto = (xml: string) => {
    try {
      const nota = lerNfe(xml);
      setErro("");
      setLida({ nota, conf: conferir(nota, b.produtos) });
    } catch (e) {
      setErro(e instanceof ErroNota ? e.message : "Não consegui ler este arquivo.");
    }
  };
  const abrirArquivo = async (f?: File | null) => {
    if (!f) return;
    if (f.size > 2 * 1024 * 1024) return setErro("O arquivo passa de 2 MB.");
    abrirTexto(await f.text());
  };
  const exemplo = () => {
    const forn = b.fornecedores[0];
    abrirTexto(notaExemplo(b.produtos.filter((p) => p.fornecedorId === forn.id), forn, hoje));
  };
  const lancar = () => {
    if (!lida) return;
    const id = `nf-imp${Date.now()}`;
    const mud: Parameters<typeof repo.mudar>[1] = [];
    for (const c of lida.conf) {
      if (!c.produto) continue;
      mud.push({ c: "produtos", op: "alterar", id: c.produto.id, dados: { estoque: c.produto.estoque + c.item.quantidade, custo: c.item.valorUnit } });
      mud.push({ c: "movimentos", op: "criar", id: `${id}-${c.produto.id}`, dados: { id: `${id}-${c.produto.id}`, produtoId: c.produto.id, data: hoje, tipo: "entrada", quantidade: c.item.quantidade, origem: "nota", ref: `NF ${lida.nota.numero}`, custoUnit: c.item.valorUnit } });
    }
    const forn = b.fornecedores.find((f) => semAcento(lida.nota.emitente.nome).includes(semAcento(f.nome).slice(0, 10)));
    mud.push({ c: "notas", op: "criar", id, dados: { id, numero: lida.nota.numero, serie: lida.nota.serie, chave: lida.nota.chave, fornecedorId: forn?.id ?? "", emitente: lida.nota.emitente.nome, data: lida.nota.emissao || hoje, valor: lida.nota.valor, frete: lida.nota.frete, itens: lida.conf.map((c) => ({ ...c.item, produtoId: c.produto?.id })), status: "lancada", vencimento: somarDias(hoje, 28), ibs: lida.nota.ibs, cbs: lida.nota.cbs } });
    repo.mudar(loja.id, mud);
    registrar(`Lançou a NF ${lida.nota.numero} (${reais(lida.nota.valor)}) no estoque`, "notas");
    avisar(`Nota ${lida.nota.numero} lançada: ${lida.conf.filter((c) => c.produto).length} produtos com estoque e custo atualizados.`);
    setLida(null);
  };
  const confirmarImportada = (id: string) => {
    const n = b.notas.find((x) => x.id === id)!;
    const mud: Parameters<typeof repo.mudar>[1] = [{ c: "notas", op: "alterar", id, dados: { status: "lancada" } }];
    for (const i of n.itens) {
      const p = b.produtos.find((x) => x.id === i.produtoId);
      if (!p) continue;
      mud.push({ c: "produtos", op: "alterar", id: p.id, dados: { estoque: p.estoque + i.quantidade, custo: i.valorUnit } });
      mud.push({ c: "movimentos", op: "criar", id: `${id}-${p.id}`, dados: { id: `${id}-${p.id}`, produtoId: p.id, data: hoje, tipo: "entrada", quantidade: i.quantidade, origem: "nota", ref: `NF ${n.numero}`, custoUnit: i.valorUnit } });
    }
    repo.mudar(loja.id, mud);
    registrar(`Conferiu e lançou a NF ${n.numero}`, "notas");
    avisar(`NF ${n.numero} conferida e lançada no estoque.`);
  };
  return (
    <>
      <Cabecalho titulo="Notas fiscais" frase="Solte o XML da NF-e do fornecedor: o sistema acha cada produto pelo código de barras, mostra o que mudou de custo e lança no estoque depois da sua conferência." />
      {edita("notas") && (
        <div
          className="cartao"
          onDragOver={(e) => (e.preventDefault(), setArrastando(true))}
          onDragLeave={() => setArrastando(false)}
          onDrop={(e) => (e.preventDefault(), setArrastando(false), abrirArquivo(e.dataTransfer.files[0]))}
          style={{ borderStyle: "dashed", borderWidth: 2, borderColor: arrastando ? "var(--blue-2)" : "var(--line-2)", textAlign: "center", padding: 28 }}
        >
          <Icone nome="upload" />
          <p style={{ marginTop: 8, fontWeight: 600 }}>Arraste o XML da nota aqui</p>
          <p className="sub">O arquivo é lido no seu navegador e não sai do computador.</p>
          <div style={{ display: "flex", gap: 10, justifyContent: "center", marginTop: 14, flexWrap: "wrap" }}>
            <label className="btn">
              Escolher arquivo
              <input type="file" accept=".xml,text/xml,application/xml" className="oculto" onChange={(e) => abrirArquivo(e.target.files?.[0])} />
            </label>
            <button className="btn claro" onClick={exemplo}>Testar com uma nota de exemplo</button>
          </div>
          {erro && <p style={{ color: "var(--bad)", marginTop: 12 }} role="alert">{erro}</p>}
        </div>
      )}
      {b.notas.filter((n) => n.status === "importada").length > 0 && (
        <Cartao className="mt" titulo="Chegaram e esperam conferência" sub="Baixadas automaticamente pela chave de acesso. Conferir lança no estoque.">
          <ul className="lista-linhas">
            {b.notas.filter((n) => n.status === "importada").map((n) => {
              const sub = n.itens.find((i) => { const p = b.produtos.find((x) => x.id === i.produtoId); return p && i.valorUnit > p.custo * 1.03; });
              return (
                <li key={n.id}>
                  <Icone nome="nota" />
                  <span className="cresce"><b>{n.emitente} · NF {n.numero}</b><span>{dataCurta(n.data)} · {n.itens.length} itens · {reais(n.valor)}{sub ? ` · ${sub.descricao.toLowerCase()} veio mais caro` : ""}</span></span>
                  {sub && <Etq tom="atencao">custo subiu</Etq>}
                  {edita("notas") && <button className="btn menta pq" onClick={() => confirmarImportada(n.id)}>Conferir e lançar</button>}
                </li>
              );
            })}
          </ul>
        </Cartao>
      )}
      <Cartao className="mt" titulo="Notas lançadas">
        <Tabela
          linhas={b.notas.filter((n) => n.status === "lancada")}
          chave={(n) => n.id}
          colunas={[
            { id: "n", rotulo: "Nota", valor: (n) => n.numero, render: (n) => <b>NF {n.numero}</b> },
            { id: "e", rotulo: "Fornecedor", valor: (n) => n.emitente, render: (n) => n.emitente },
            { id: "d", rotulo: "Emissão", valor: (n) => n.data, render: (n) => dataCurta(n.data) },
            { id: "i", rotulo: "Itens", dir: true, valor: (n) => n.itens.length, render: (n) => n.itens.length },
            { id: "v", rotulo: "Valor", dir: true, valor: (n) => n.valor, render: (n) => reais(n.valor) },
            { id: "vc", rotulo: "Vence", valor: (n) => n.vencimento, render: (n) => <span className="fraco">{dataCurta(n.vencimento)}</span> },
          ]}
        />
      </Cartao>
      {lida && (
        <Gaveta titulo={`NF ${lida.nota.numero}`} sub={`${lida.nota.emitente.nome} · ${lida.nota.emissao ? dataMedia(lida.nota.emissao) : ""} · ${reais(lida.nota.valor)}`} fechar={() => setLida(null)} pe={<button className="btn menta" onClick={lancar}>Lançar {lida.conf.filter((c) => c.produto).length} produtos no estoque</button>}>
          {(lida.nota.ibs || lida.nota.cbs) && <Aviso>Nota já vem com IBS ({reais(lida.nota.ibs ?? 0)}) e CBS ({reais(lida.nota.cbs ?? 0)}) destacados, no layout da reforma.</Aviso>}
          <ul className="lista-linhas">
            {lida.conf.map((c, i) => (
              <li key={i} style={{ alignItems: "flex-start" }}>
                <span className="cresce">
                  <b>{c.produto?.nome ?? c.item.descricao}</b>
                  <span>{c.item.quantidade} {c.item.unidade} × {reais(c.item.valorUnit)} · {c.como === "ean" ? "achado pelo código de barras" : c.como === "descricao" ? "achado pela descrição: confira" : "produto novo, não cadastrado"}</span>
                </span>
                {c.variacao !== undefined && Math.abs(c.variacao) > 0.02 ? <Etq tom={c.variacao > 0 ? "atencao" : "bom"}>{c.variacao > 0 ? "+" : ""}{pct(c.variacao, 1)} no custo</Etq> : c.produto ? <Etq tom="bom" icone="check">ok</Etq> : <Etq tom="ruim">cadastrar</Etq>}
              </li>
            ))}
          </ul>
          <p className="sub">Produto novo não entra no estoque até ser cadastrado. O custo dos demais passa a ser o desta nota.</p>
        </Gaveta>
      )}
    </>
  );
}

export function Fornecedores() {
  const { b, hoje } = useApp();
  const p365 = periodo(hoje, 365);
  const compras = new Map<string, number>();
  for (const n of b.notas) compras.set(n.fornecedorId, (compras.get(n.fornecedorId) ?? 0) + n.valor);
  const giro = rankingProdutos(b, p365);
  return (
    <>
      <Cabecalho titulo="Fornecedores" frase="Prazo, pedido mínimo, regime tributário e quanto a loja compra de cada um. A partir de março de 2027, o regime do fornecedor muda o seu custo de verdade." />
      <div className="grade g3">
        {b.fornecedores.map((f) => {
          const prods = b.produtos.filter((p) => p.fornecedorId === f.id);
          const vend = soma(giro.filter((g) => g.produto.fornecedorId === f.id), (g) => g.receita);
          return (
            <Cartao key={f.id} titulo={f.nome} sub={`${f.cidade} (${f.uf}) · CNPJ ${f.cnpj}`} acoes={<Etq tom={f.regime === "regular" ? "bom" : "atencao"}>{f.regime === "regular" ? "Regime regular" : "Simples Nacional"}</Etq>}>
              <ul className="lista-linhas">
                <li><span className="cresce">Entrega</span><b>{f.prazoDias} dias</b></li>
                <li><span className="cresce">Pedido mínimo</span><b className="num">{reais0(f.pedidoMinimo)}</b></li>
                <li><span className="cresce">Comprado (90 dias)</span><b className="num">{reais0(compras.get(f.id) ?? 0)}</b></li>
                <li><span className="cresce">Venda dos produtos dele (12 meses)</span><b className="num">{reais0(vend)}</b></li>
                <li><span className="cresce">Produtos</span><b>{prods.length}</b></li>
                <li><span className="cresce">Crédito de CBS a partir de 2027</span><b>{f.regime === "regular" ? "integral" : "reduzido"}</b></li>
              </ul>
              <p className="sub" style={{ marginTop: 8 }}>Contato: {f.contato} · nota {f.avaliacao.toLocaleString("pt-BR")} de 5</p>
            </Cartao>
          );
        })}
      </div>
    </>
  );
}
