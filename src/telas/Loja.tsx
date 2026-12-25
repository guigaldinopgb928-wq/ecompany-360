import { useMemo, useState, type ReactNode } from "react";
import { useApp } from "../Contexto";
import { arred, dataCurta, dataMedia, numero, pct, reais, reais0, relativo, semAcento, soma, somarDias } from "../nucleo/base";
import { CADASTROS, CAMPOS_PEDIDO, DE_PLANILHA, importarPedidos } from "../nucleo/cadastros";
import { cliente, fichasEstoque, NOME_CANAL, periodo, rankingProdutos } from "../nucleo/calculos";
import { CLASSES, custoLiquido } from "../nucleo/impostos";
import { conferir, ErroNota, lerNfe, notaExemplo, type Conferencia, type NotaLida } from "../nucleo/nfe";
import { novoId } from "../nucleo/planilha";
import type { Mudanca } from "../nucleo/regras";
import * as repo from "../nucleo/repo";
import type { Fornecedor, Pedido, Produto, StatusPedido } from "../nucleo/tipos";
import { AcoesCadastro, BotaoWhats, Escolher, FormCadastro, Importar, opcoesProdutos } from "../ui/Cadastro";
import { Aviso, baixarCsv, Busca, Cabecalho, Cartao, Etq, Gaveta, Kpi, Segmentos, Tabela, type Tom } from "../ui/Comuns";
import { Icone } from "../ui/Icone";
import { mexerEstoque, NovoPedido, textoDoAviso } from "./PedidoNovo";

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
  const { b, hoje, edita, avisar, registrar, loja, pode, real } = useApp();
  const [acao, setAcao] = useState<"novo" | "importar" | null>(null);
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
  // só o pedido lançado aqui tem entrada no caixa e baixou estoque; quem não vê o caixa manda a mudança assim mesmo
  const lancadoAqui = (p: Pedido) => !real || !p.id.startsWith(DE_PLANILHA);
  const temEntrada = (p: Pedido) => lancadoAqui(p) && (b.lancamentos.some((l) => l.id === `l-${p.id}`) || (real && pode("financeiro") === "sem-permissao"));
  const avancar = (p: Pedido) => {
    const prox = PROXIMO[p.status];
    if (!prox) return;
    const mud: Mudanca[] = [{ c: "pedidos", op: "alterar", id: p.id, dados: { status: prox } }];
    // o dinheiro previsto vira dinheiro recebido quando o pagamento é confirmado
    if (p.status === "aguardando" && p.pagamento !== "cartao" && temEntrada(p)) mud.push({ c: "lancamentos", op: "alterar", id: `l-${p.id}`, dados: { pagoEm: hoje } });
    if (p.status === "aguardando" && p.pagamento === "boleto" && lancadoAqui(p)) mud.push({ c: "cobrancas", op: "alterar", id: `b-${p.id}`, dados: { status: "paga", pagoEm: hoje } });
    void repo.mudar(loja.id, mud);
    registrar(`Pedido #${p.numero}: ${STATUS_PEDIDO[p.status].nome} → ${STATUS_PEDIDO[prox].nome}`, "pedidos");
    const aviso = b.avisos.find((a) => a.ativo && (a.id === prox || (prox === "entregue" && a.id === "entregue")));
    avisar(`Pedido #${p.numero} agora está "${STATUS_PEDIDO[prox].nome}".${real ? "" : aviso && pode("avisos") !== "fora-do-plano" ? " O aviso automático para o cliente foi preparado." : ""}`);
    setAberto({ ...p, status: prox });
  };
  const cancelar = (p: Pedido) => {
    void repo.mudar(loja.id, [
      { c: "pedidos", op: "alterar", id: p.id, dados: { status: "cancelado" } },
      ...(lancadoAqui(p) ? mexerEstoque(p, 1, hoje) : []),
      ...(temEntrada(p) ? [{ c: "lancamentos" as const, op: "remover" as const, id: `l-${p.id}` }] : []),
      ...(p.pagamento === "boleto" && lancadoAqui(p) ? [{ c: "cobrancas" as const, op: "remover" as const, id: `b-${p.id}` }] : []),
    ]);
    registrar(`Cancelou o pedido #${p.numero}`, "pedidos");
    avisar(`Pedido #${p.numero} cancelado.${lancadoAqui(p) ? " Os produtos voltaram ao estoque." : ""}`);
    setAberto({ ...p, status: "cancelado" });
  };
  const avisoDe = (p: Pedido) => b.avisos.find((a) => a.ativo && a.id === p.status);
  const contato = aberto && cliente(b, aberto.clienteId);
  return (
    <>
      <Cabecalho
        titulo="Pedidos"
        frase={real ? "Todos os canais numa fila só. Lançar um pedido baixa o estoque e entra no caixa; a cada passo, a mensagem para o cliente já vem escrita." : "Loja física, site, WhatsApp, Instagram e marketplace numa fila só. Avançar o status dispara o aviso para o cliente."}
        acoes={edita("pedidos") && <><button className="btn claro" onClick={() => setAcao("importar")}><Icone nome="upload" className="p" />Importar planilha</button><button className="btn" onClick={() => setAcao("novo")}><Icone nome="mais" className="p" />Novo pedido</button></>}
      />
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
          pe={edita("pedidos") && aberto.status !== "cancelado" ? <Cancelavel key={aberto.id} cancelar={() => cancelar(aberto)}>{PROXIMO[aberto.status] && <button className="btn menta" onClick={() => avancar(aberto)}>Marcar como {STATUS_PEDIDO[PROXIMO[aberto.status]!].nome.toLowerCase()}</button>}</Cancelavel> : undefined}
        >
          <div style={{ display: "flex", gap: 8 }}>
            <Etq tom={STATUS_PEDIDO[aberto.status].tom}>{STATUS_PEDIDO[aberto.status].nome}</Etq>
            {aberto.cupom && <Etq tom="azul" icone="cupom">{aberto.cupom}</Etq>}
          </div>
          <div>
            <b>{contato?.nome}</b>
            <p className="sub">{[contato?.telefone, aberto.cidade].filter(Boolean).join(" · ")}</p>
          </div>
          {real && avisoDe(aberto) && edita("pedidos") && (
            <div className="caixa-msg">
              <p className="sub">Mensagem para o cliente</p>
              <p>{textoDoAviso(b, aberto, avisoDe(aberto)!.texto)}</p>
              <BotaoWhats tel={contato?.telefone ?? ""} texto={textoDoAviso(b, aberto, avisoDe(aberto)!.texto)} aoAbrir={() => registrar(`Pedido #${aberto.numero}: abriu o aviso "${avisoDe(aberto)!.evento}"`, "pedidos")} />
            </div>
          )}
          <ul className="lista-linhas">
            {aberto.itens.map((i) => {
              const p = b.produtos.find((x) => x.id === i.produtoId);
              return (
                <li key={i.produtoId + i.preco}>
                  <span className="cresce"><b>{p?.nome ?? "Produto apagado"}</b><span>{i.quantidade} × {reais(i.preco)}</span></span>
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
      {acao === "novo" && <NovoPedido fechar={() => setAcao(null)} />}
      {acao === "importar" && (
        <Importar
          titulo="Importar pedidos"
          campos={CAMPOS_PEDIDO}
          modulo="pedidos"
          nome="pedidos"
          fechar={() => setAcao(null)}
          processar={(l) => importarPedidos(l, b, hoje)}
          ajuda="Exporte os pedidos da loja virtual, do marketplace ou da sua planilha em CSV. Uma linha por produto: linhas com o mesmo número viram um pedido só. Pedido que já está aqui não entra de novo. A importação traz o histórico e não mexe no estoque nem no caixa."
        />
      )}
    </>
  );
}

/** Cancelar pede um segundo toque. */
function Cancelavel({ cancelar, children }: { cancelar: () => void; children: ReactNode }) {
  const [certeza, setCerteza] = useState(false);
  return <><button className="btn perigo" style={{ marginRight: "auto" }} onClick={() => (certeza ? cancelar() : setCerteza(true))}>{certeza ? "Cancelar mesmo" : "Cancelar pedido"}</button>{children}</>;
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
      <Cabecalho titulo="Produtos" frase="Preço, custo, margem, estoque e a classe de imposto de cada item. A mesma base alimenta o site, o WhatsApp e o caixa." acoes={<AcoesCadastro cad={CADASTROS.produtos} />} />
      <div className="grade g4 kpis">
        <Cartao><Kpi rotulo="Produtos ativos" valor={b.produtos.filter((p) => p.ativo).length} /></Cartao>
        <Cartao><Kpi rotulo="Margem média" valor={pct(b.produtos.length ? soma(b.produtos, margem) / b.produtos.length : 0, 0)} det="sobre o preço de venda" /></Cartao>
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
            { id: "e", rotulo: "Estoque", dir: true, valor: (p) => p.estoque, render: (p) => { const f = est.get(p.id); if (!f) return numero(p.estoque); return <span style={{ display: "inline-flex", gap: 8, alignItems: "center" }}>{numero(p.estoque)}{f.situacao !== "ok" && f.situacao !== "excesso" && <Etq tom={f.situacao === "zerado" ? "ruim" : "atencao"}>{f.situacao}</Etq>}</span>; } },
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
  const [tudo, setTudo] = useState(false);
  const forn = b.fornecedores.find((f) => f.id === p.fornecedorId);
  const pr = Number(preco.replace(",", ".")) || 0;
  const cu = Number(custo.replace(",", ".")) || 0;
  const liq = forn ? custoLiquido(cu, forn.regime, classe) : null;
  if (tudo) return <FormCadastro cad={CADASTROS.produtos} item={p} fechar={fechar} />;
  return (
    <Gaveta titulo={p.nome} sub={[p.sku, p.ean && `EAN ${p.ean}`, p.ncm && `NCM ${p.ncm}`].filter(Boolean).join(" · ")} fechar={fechar} pe={podeEditar ? <><button className="btn claro" style={{ marginRight: "auto" }} onClick={() => setTudo(true)}>Editar cadastro</button><button className="btn menta" onClick={() => salvar({ preco: arred(pr), custo: arred(cu), minimo: Number(minimo) || 0, classe, classeConferida: true })}>Salvar</button></> : undefined}>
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
  const [lista, setLista] = useState(false);
  const f = useMemo(() => fichasEstoque(b, hoje), [b, hoje]);
  const repor = f.filter((x) => x.situacao === "zerado" || x.situacao === "acabando" || x.situacao === "baixo");
  const parados = f.filter((x) => x.parado);
  const linhas = filtro === "repor" ? repor : filtro === "parados" ? parados : f;
  const forn = new Map(b.fornecedores.map((x) => [x.id, x]));
  const coberturaMedia = soma(f.filter((x) => x.vendaDia > 0), (x) => Math.min(x.cobertura, 180)) / Math.max(1, f.filter((x) => x.vendaDia > 0).length);
  return (
    <>
      <Cabecalho titulo="Estoque" frase="O que entrou, o que saiu e o que vai faltar. A sugestão de compra olha a venda dos últimos 30 dias e o prazo de cada fornecedor." acoes={<>{repor.length > 0 && <button className="btn claro" onClick={() => setLista(true)}><Icone nome="nota" className="p" />Lista de compra</button>}{edita("estoque") && b.produtos.length > 0 && <button className="btn" onClick={() => setMov(true)}><Icone nome="mais" className="p" />Lançar entrada ou saída</button>}</>} />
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
              { id: "p", rotulo: "Produto", valor: (x) => x.produto.nome, render: (x) => <span><b>{x.produto.nome}</b><br /><span className="fraco">{forn.get(x.produto.fornecedorId) ? `${forn.get(x.produto.fornecedorId)!.nome} · entrega em ${forn.get(x.produto.fornecedorId)!.prazoDias} dias` : "sem fornecedor cadastrado"}</span></span> },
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
                  <span className="cresce"><b style={{ fontSize: 13.5 }}>{p?.nome}</b><span>{m.origem === "venda" ? `Venda ${m.ref}` : m.origem === "nota" ? m.ref : m.origem === "devolucao" ? `Pedido ${m.ref} cancelado` : m.ref ?? "Lançamento manual"} · {relativo(m.data, hoje)}</span></span>
                </li>
              );
            })}
          </ul>
          {!b.movimentos.length && <p className="sub">Nenhuma movimentação ainda.</p>}
        </Cartao>
      </div>
      {lista && <ListaCompra fechar={() => setLista(false)} />}
      {mov && <MovimentoGaveta fechar={() => setMov(false)} salvar={(produtoId, tipo, q) => {
        const p = b.produtos.find((x) => x.id === produtoId)!;
        const novo = tipo === "entrada" ? p.estoque + q : Math.max(0, p.estoque - q);
        const id = novoId("mv");
        void repo.mudar(loja.id, [
          { c: "movimentos", op: "criar", id, dados: { id, produtoId, data: hoje, tipo, quantidade: q, origem: "manual" } },
          { c: "produtos", op: "alterar", id: produtoId, soma: { estoque: tipo === "entrada" ? q : -q } },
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
  const [produtoId, setProduto] = useState("");
  const [tipo, setTipo] = useState<"entrada" | "saida">("entrada");
  const [q, setQ] = useState("1");
  return (
    <Gaveta titulo="Lançar movimentação" sub="Para ajustes, perdas, brindes ou mercadoria que chegou sem nota." fechar={fechar} pe={<button className="btn menta" disabled={!produtoId || !(Number(q) > 0)} onClick={() => salvar(produtoId, tipo, Math.round(Number(q)))}>Lançar</button>}>
      <div className="campo"><span>Produto</span><Escolher rotulo="Produto" valor={produtoId} mudar={setProduto} opcoes={opcoesProdutos(b)} /></div>
      <Segmentos rotulo="Tipo" valor={tipo} mudar={setTipo} opcoes={[{ v: "entrada", r: "Entrada" }, { v: "saida", r: "Saída" }]} />
      <label className="campo">Quantidade<input inputMode="numeric" value={q} onChange={(e) => setQ(e.target.value.replace(/\D/g, ""))} /></label>
    </Gaveta>
  );
}

/** O que comprar, separado por fornecedor, para mandar ou baixar. */
function ListaCompra({ fechar }: { fechar: () => void }) {
  const { b, hoje, loja, avisar, registrar, real } = useApp();
  const f = fichasEstoque(b, hoje).filter((x) => x.sugestao > 0);
  const grupos = [...new Set(f.map((x) => x.produto.fornecedorId))].map((id) => ({ forn: b.fornecedores.find((x) => x.id === id), itens: f.filter((x) => x.produto.fornecedorId === id) }));
  const texto = (g: (typeof grupos)[number]) => `Olá! Aqui é da ${loja.nome}. Quero fazer um pedido:\n${g.itens.map((x) => `• ${x.sugestao} un de ${x.produto.nome}${x.produto.ean ? ` (${x.produto.ean})` : ""}`).join("\n")}\nPode confirmar preço e prazo?`;
  const copiar = async (g: (typeof grupos)[number]) => {
    try {
      await navigator.clipboard.writeText(texto(g));
      avisar("Pedido copiado. É só colar no WhatsApp ou no e-mail do fornecedor.");
      registrar(`Copiou o pedido de compra para ${g.forn?.nome ?? "fornecedor"}`, "estoque");
    } catch {
      avisar("Não consegui copiar neste navegador.");
    }
  };
  return (
    <Gaveta titulo="Lista de compra" sub="Pela venda dos últimos 30 dias, o prazo do fornecedor e o estoque mínimo de cada produto." fechar={fechar} pe={<button className="btn claro" onClick={() => baixarCsv(`compra-${hoje}.csv`, [["Fornecedor", "Produto", "Código", "Código de barras", "Estoque", "Comprar", "Custo unitário", "Total"], ...grupos.flatMap((g) => g.itens.map((x) => [g.forn?.nome ?? "", x.produto.nome, x.produto.sku, x.produto.ean, x.produto.estoque, x.sugestao, x.produto.custo.toFixed(2).replace(".", ","), (x.produto.custo * x.sugestao).toFixed(2).replace(".", ",")]))])}><Icone nome="baixar" className="p" />Baixar planilha</button>}>
      {!grupos.length && <p className="sub">Nada para comprar agora.</p>}
      {grupos.map((g) => {
        const total = soma(g.itens, (x) => x.sugestao * x.produto.custo);
        return (
          <Cartao key={g.forn?.id ?? "sem"} titulo={g.forn?.nome ?? "Sem fornecedor cadastrado"} sub={`${reais0(total)} a preço de custo${g.forn?.pedidoMinimo && total < g.forn.pedidoMinimo ? ` · abaixo do pedido mínimo de ${reais0(g.forn.pedidoMinimo)}` : ""}`}>
            <ul className="lista-linhas">
              {g.itens.map((x) => <li key={x.produto.id}><span className="cresce"><b>{x.produto.nome}</b><span>tem {numero(x.produto.estoque)}</span></span><b className="num">{numero(x.sugestao)} un</b></li>)}
            </ul>
            <div style={{ marginTop: 12 }}>{real ? <BotaoWhats tel={g.forn?.contato ?? ""} texto={texto(g)} rotulo="Pedir no WhatsApp" aoAbrir={() => registrar(`Abriu o pedido de compra para ${g.forn?.nome ?? "fornecedor"}`, "estoque")} /> : <button className="btn claro pq" onClick={() => void copiar(g)}><Icone nome="copiar" className="p" />Copiar pedido</button>}</div>
          </Cartao>
        );
      })}
    </Gaveta>
  );
}

export function Notas() {
  const { b, hoje, edita, loja, avisar, registrar, real } = useApp();
  const [cadastrar, setCadastrar] = useState(true);
  const [lida, setLida] = useState<{ nota: NotaLida; conf: Conferencia[] } | null>(null);
  const [erro, setErro] = useState("");
  const [arrastando, setArrastando] = useState(false);
  const [conta, setConta] = useState(true);
  const [vence, setVence] = useState(somarDias(hoje, 28));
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
  const daNota = (n: NotaLida) => b.fornecedores.find((f) => (f.cnpj && f.cnpj.replace(/\D/g, "") === n.emitente.cnpj) || semAcento(n.emitente.nome).includes(semAcento(f.nome).slice(0, 10)));
  const repetida = lida && b.notas.some((n) => (lida.nota.chave && n.chave === lida.nota.chave) || (n.numero === lida.nota.numero && n.emitente === lida.nota.emitente.nome));
  const lancar = () => {
    if (!lida) return;
    const id = novoId("nf");
    const mud: Mudanca[] = [];
    let forn = daNota(lida.nota);
    if (!forn && cadastrar) {
      const e = lida.nota.emitente;
      const fid = novoId("f");
      forn = { ...CADASTROS.fornecedores.nascer({ nome: e.nome, cnpj: e.cnpj, cidade: "", uf: e.uf, regime: "regular", pedidoMinimo: 0, contato: "" }, hoje, b), id: fid } as Fornecedor;
      mud.push({ c: "fornecedores", op: "criar", id: fid, dados: forn as unknown as Record<string, unknown> });
    }
    let novos = 0;
    lida.conf.forEach((c, k) => {
      if (!c.produto && !cadastrar) return;
      let pid = c.produto?.id;
      if (!pid) {
        pid = novoId("p");
        c.produto = { ...CADASTROS.produtos.nascer({ nome: c.item.descricao, sku: c.item.codigo, ean: c.item.ean, ncm: c.item.ncm, categoria: "", preco: 0, custo: c.item.valorUnit, estoque: c.item.quantidade, minimo: 0, fornecedorId: forn?.id ?? "", ativo: false }, hoje, b), id: pid } as Produto;
        mud.push({ c: "produtos", op: "criar", id: pid, dados: c.produto as unknown as Record<string, unknown> });
        novos++;
      } else mud.push({ c: "produtos", op: "alterar", id: pid, dados: { custo: c.item.valorUnit }, soma: { estoque: c.item.quantidade } });
      mud.push({ c: "movimentos", op: "criar", id: `${id}-${k}`, dados: { id: `${id}-${k}`, produtoId: pid, data: hoje, tipo: "entrada", quantidade: c.item.quantidade, origem: "nota", ref: `NF ${lida.nota.numero}`, custoUnit: c.item.valorUnit } });
    });
    if (real && conta && edita("financeiro")) {
      const lid = novoId("l");
      mud.push({ c: "lancamentos", op: "criar", id: lid, dados: { id: lid, tipo: "saida", categoria: "Fornecedores", descricao: `NF ${lida.nota.numero}, ${lida.nota.emitente.nome}`, valor: lida.nota.valor, vencimento: vence, ref: id } });
    }
    mud.push({ c: "notas", op: "criar", id, dados: { id, numero: lida.nota.numero, serie: lida.nota.serie, chave: lida.nota.chave, fornecedorId: forn?.id ?? "", emitente: lida.nota.emitente.nome, data: lida.nota.emissao || hoje, valor: lida.nota.valor, frete: lida.nota.frete, itens: lida.conf.map((c) => ({ ...c.item, produtoId: c.produto?.id })), status: "lancada", vencimento: real ? vence : somarDias(hoje, 28), ibs: lida.nota.ibs, cbs: lida.nota.cbs } });
    repo.mudar(loja.id, mud);
    registrar(`Lançou a NF ${lida.nota.numero} (${reais(lida.nota.valor)}) no estoque`, "notas");
    avisar(`Nota ${lida.nota.numero} lançada: ${lida.conf.filter((c) => c.produto).length} produtos com estoque e custo atualizados.${novos ? ` ${novos === 1 ? "1 é novo e está" : `${novos} são novos e estão`} fora de venda até você pôr o preço.` : ""}`);
    setLida(null);
  };
  const confirmarImportada = (id: string) => {
    const n = b.notas.find((x) => x.id === id)!;
    const mud: Mudanca[] = [{ c: "notas", op: "alterar", id, dados: { status: "lancada" } }];
    for (const i of n.itens) {
      const p = b.produtos.find((x) => x.id === i.produtoId);
      if (!p) continue;
      mud.push({ c: "produtos", op: "alterar", id: p.id, dados: { custo: i.valorUnit }, soma: { estoque: i.quantidade } });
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
            {!real && <button className="btn claro" onClick={exemplo}>Testar com uma nota de exemplo</button>}
          </div>
          {erro && <p style={{ color: "var(--bad)", marginTop: 12 }} role="alert">{erro}</p>}
        </div>
      )}
      {b.notas.filter((n) => n.status === "importada").length > 0 && (
        <Cartao className="mt" titulo="Chegaram e esperam conferência" sub={real ? "Conferir lança no estoque." : "Baixadas automaticamente pela chave de acesso. Conferir lança no estoque."}>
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
        <Gaveta titulo={`NF ${lida.nota.numero}`} sub={`${lida.nota.emitente.nome} · ${lida.nota.emissao ? dataMedia(lida.nota.emissao) : ""} · ${reais(lida.nota.valor)}`} fechar={() => setLida(null)} pe={<button className="btn menta" disabled={Boolean(repetida) || !lida.conf.some((c) => c.produto || cadastrar)} onClick={lancar}>Lançar {lida.conf.filter((c) => c.produto || cadastrar).length} {lida.conf.filter((c) => c.produto || cadastrar).length === 1 ? "produto" : "produtos"} no estoque</button>}>
          {repetida && <Aviso amarelo icone="alerta">Esta nota já foi lançada. Lançar de novo dobraria o estoque.</Aviso>}
          {(lida.nota.ibs || lida.nota.cbs) && <Aviso>Nota já vem com IBS ({reais(lida.nota.ibs ?? 0)}) e CBS ({reais(lida.nota.cbs ?? 0)}) destacados, no layout da reforma.</Aviso>}
          <ul className="lista-linhas">
            {lida.conf.map((c, i) => (
              <li key={i} style={{ alignItems: "flex-start" }}>
                <span className="cresce">
                  <b>{c.produto?.nome ?? c.item.descricao}</b>
                  <span>{c.item.quantidade} {c.item.unidade} × {reais(c.item.valorUnit)} · {c.como === "ean" ? "achado pelo código de barras" : c.como === "descricao" ? "achado pela descrição: confira" : cadastrar ? "produto novo, vai ser cadastrado" : "produto novo, não cadastrado"}</span>
                </span>
                {c.variacao !== undefined && Math.abs(c.variacao) > 0.02 ? <Etq tom={c.variacao > 0 ? "atencao" : "bom"}>{c.variacao > 0 ? "+" : ""}{pct(c.variacao, 1)} no custo</Etq> : c.produto ? <Etq tom="bom" icone="check">ok</Etq> : <Etq tom={cadastrar ? "azul" : "ruim"}>{cadastrar ? "novo" : "de fora"}</Etq>}
              </li>
            ))}
          </ul>
          {(lida.conf.some((c) => !c.produto) || !daNota(lida.nota)) && <label className="campo-sim"><input type="checkbox" checked={cadastrar} onChange={(e) => setCadastrar(e.target.checked)} /><span>Cadastrar o que é novo{!daNota(lida.nota) ? ", inclusive o fornecedor" : ""}<small>Produto novo entra com o custo e o estoque da nota, fora de venda até você pôr o preço.</small></span></label>}
          {real && edita("financeiro") && (
            <>
              <label className="campo-sim"><input type="checkbox" checked={conta} onChange={(e) => setConta(e.target.checked)} /><span>Lançar {reais(lida.nota.valor)} nas contas a pagar</span></label>
              {conta && <label className="campo">Vencimento<input type="date" value={vence} onChange={(e) => setVence(e.target.value || hoje)} /></label>}
            </>
          )}
          <p className="sub">O custo dos produtos passa a ser o desta nota.</p>
        </Gaveta>
      )}
    </>
  );
}

export function Fornecedores() {
  const { b, hoje, edita } = useApp();
  const [editar, setEditar] = useState<Fornecedor | null>(null);
  const p365 = periodo(hoje, 365);
  const compras = new Map<string, number>();
  for (const n of b.notas) compras.set(n.fornecedorId, (compras.get(n.fornecedorId) ?? 0) + n.valor);
  const giro = rankingProdutos(b, p365);
  return (
    <>
      <Cabecalho titulo="Fornecedores" frase="Prazo, pedido mínimo, regime tributário e quanto a loja compra de cada um. A partir de março de 2027, o regime do fornecedor muda o seu custo de verdade." acoes={<AcoesCadastro cad={CADASTROS.fornecedores} />} />
      {!b.fornecedores.length && <Cartao><p className="sub">Nenhum fornecedor ainda. Cadastre um, importe a planilha ou solte uma nota em Notas fiscais: o fornecedor entra junto.</p></Cartao>}
      <div className="grade g3">
        {b.fornecedores.map((f) => {
          const prods = b.produtos.filter((p) => p.fornecedorId === f.id);
          const vend = soma(giro.filter((g) => g.produto.fornecedorId === f.id), (g) => g.receita);
          return (
            <Cartao key={f.id} titulo={f.nome} sub={[f.cidade && `${f.cidade}${f.uf ? ` (${f.uf})` : ""}`, f.cnpj && `CNPJ ${f.cnpj}`].filter(Boolean).join(" · ") || "Complete o cadastro"} acoes={<Etq tom={f.regime === "regular" ? "bom" : "atencao"}>{f.regime === "regular" ? "Regime regular" : "Simples Nacional"}</Etq>}>
              <ul className="lista-linhas">
                <li><span className="cresce">Entrega</span><b>{f.prazoDias} dias</b></li>
                <li><span className="cresce">Pedido mínimo</span><b className="num">{reais0(f.pedidoMinimo)}</b></li>
                <li><span className="cresce">Comprado (90 dias)</span><b className="num">{reais0(compras.get(f.id) ?? 0)}</b></li>
                <li><span className="cresce">Venda dos produtos dele (12 meses)</span><b className="num">{reais0(vend)}</b></li>
                <li><span className="cresce">Produtos</span><b>{prods.length}</b></li>
                <li><span className="cresce">Crédito de CBS a partir de 2027</span><b>{f.regime === "regular" ? "integral" : "reduzido"}</b></li>
              </ul>
              {(f.contato || f.avaliacao > 0) && <p className="sub" style={{ marginTop: 8 }}>{[f.contato && `Contato: ${f.contato}`, f.avaliacao > 0 && `nota ${f.avaliacao.toLocaleString("pt-BR")} de 5`].filter(Boolean).join(" · ")}</p>}
              {edita("fornecedores") && <button className="btn claro pq" style={{ marginTop: 10 }} onClick={() => setEditar(f)}>Editar</button>}
            </Cartao>
          );
        })}
      </div>
      {editar && <FormCadastro cad={CADASTROS.fornecedores} item={editar} fechar={() => setEditar(null)} />}
    </>
  );
}
