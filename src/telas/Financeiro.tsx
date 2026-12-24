import { useMemo, useState } from "react";
import { useApp } from "../Contexto";
import { dataCurta, dataMedia, deISO, diasEntre, mesDe, nomeMes, pct, reais, reais0, relativo, soma, somarDias } from "../nucleo/base";
import { cliente, dre, lucroPorProduto, periodo, saldoProjetado } from "../nucleo/calculos";
import { NOME_REGIME } from "../nucleo/impostos";
import * as repo from "../nucleo/repo";
import type { Cobranca, Lancamento } from "../nucleo/tipos";
import { Aviso, Cabecalho, Cartao, Chave, Etq, Gaveta, Kpi, Progresso, Segmentos, Tabela, type Tom } from "../ui/Comuns";
import { GraficoColunas, GraficoLinha, Segmentada } from "../ui/Graficos";
import { Icone } from "../ui/Icone";

// ---------- caixa e contas ----------

export function Financeiro() {
  const { b, hoje, edita, loja, avisar, registrar } = useApp();
  const [novo, setNovo] = useState(false);
  const [lado, setLado] = useState<"pagar" | "receber">("pagar");
  const serie = useMemo(() => saldoProjetado(b, hoje, 30), [b, hoje]);
  const ate = somarDias(hoje, 30);
  const abertos = b.lancamentos.filter((l) => !l.pagoEm && l.vencimento <= ate);
  const pagar = abertos.filter((l) => l.tipo === "saida").sort((a, z) => (a.vencimento < z.vencimento ? -1 : 1));
  const receber = abertos.filter((l) => l.tipo === "entrada").sort((a, z) => (a.vencimento < z.vencimento ? -1 : 1));
  const vencidas = pagar.filter((l) => l.vencimento < hoje);
  const menor = serie.reduce((m, x) => (x.valor < m.valor ? x : m), serie[0]);
  const pagos = b.lancamentos.filter((l) => l.pagoEm && l.pagoEm >= somarDias(hoje, -30));
  const baixar = (l: Lancamento) => {
    repo.alterar(loja.id, "lancamentos", l.id, { pagoEm: hoje });
    registrar(`${l.tipo === "saida" ? "Pagou" : "Recebeu"} ${l.descricao} (${reais(l.valor)})`, "financeiro");
    avisar(`${l.descricao}: ${l.tipo === "saida" ? "pago" : "recebido"} hoje.`);
  };
  const lista = lado === "pagar" ? pagar : receber;
  return (
    <>
      <Cabecalho titulo="Caixa e contas" frase="O que entra, o que sai e como fica o saldo nos próximos 30 dias, com as contas de cada fornecedor e as vendas a receber." acoes={edita("financeiro") && <button className="btn" onClick={() => setNovo(true)}><Icone nome="mais" className="p" />Novo lançamento</button>} />
      <div className="grade g4 kpis">
        <Cartao><Kpi rotulo="Saldo hoje" valor={reais0(serie[0].valor)} det="estimado pela demonstração" /></Cartao>
        <Cartao><Kpi rotulo="A receber em 30 dias" valor={reais0(soma(receber, (l) => l.valor))} det={`${receber.length} recebimentos`} /></Cartao>
        <Cartao><Kpi rotulo="A pagar em 30 dias" valor={reais0(soma(pagar, (l) => l.valor))} det={vencidas.length ? `${vencidas.length} vencidas` : "nada vencido"} /></Cartao>
        <Cartao><Kpi rotulo="Menor saldo previsto" valor={reais0(menor.valor)} det={`em ${dataCurta(menor.data)}`} /></Cartao>
      </div>
      {menor.valor < 0 && <Aviso amarelo icone="alerta" >O saldo fica negativo em {dataCurta(menor.data)}. Antecipar recebíveis do cartão ou renegociar o vencimento de um fornecedor resolve sem juros de cheque especial.</Aviso>}
      <Cartao className="mt" titulo="Saldo dos próximos 30 dias" sub="Saldo de hoje, mais o que vai entrar, menos o que vai sair, dia a dia">
        <GraficoLinha rotulos={serie.map((s) => dataCurta(s.data))} series={[{ nome: "Saldo", valores: serie.map((s) => Math.max(0, s.valor)) }]} formato={reais0} altura={210} />
      </Cartao>
      <div className="grade g-2-1 mt">
        <Cartao titulo="Contas" acoes={<Segmentos rotulo="Tipo" valor={lado} mudar={setLado} opcoes={[{ v: "pagar", r: `A pagar (${pagar.length})` }, { v: "receber", r: `A receber (${receber.length})` }]} />}>
          <ul className="lista-linhas">
            {lista.slice(0, 18).map((l) => {
              const venc = l.vencimento < hoje;
              return (
                <li key={l.id}>
                  <span className="cresce"><b>{l.descricao}</b><span>{l.categoria} · vence {relativo(l.vencimento, hoje)} ({dataMedia(l.vencimento)})</span></span>
                  {venc && <Etq tom="ruim" icone="alerta">vencida</Etq>}
                  <b className="num">{reais(l.valor)}</b>
                  {edita("financeiro") && <button className="btn claro pq" onClick={() => baixar(l)}>{l.tipo === "saida" ? "Pagar" : "Recebido"}</button>}
                </li>
              );
            })}
          </ul>
          {!lista.length && <p className="sub">Nada nos próximos 30 dias.</p>}
        </Cartao>
        <Cartao titulo="Saiu nos últimos 30 dias" sub="Por categoria">
          <ul className="lista-linhas">
            {Object.entries(pagos.filter((l) => l.tipo === "saida").reduce<Record<string, number>>((m, l) => ((m[l.categoria] = (m[l.categoria] ?? 0) + l.valor), m), {}))
              .sort((a, z) => z[1] - a[1])
              .map(([cat, v]) => (
                <li key={cat}><span className="cresce">{cat}</span><b className="num">{reais0(v)}</b></li>
              ))}
          </ul>
        </Cartao>
      </div>
      {novo && <NovoLancamento fechar={() => setNovo(false)} />}
    </>
  );
}

function NovoLancamento({ fechar }: { fechar: () => void }) {
  const { loja, hoje, avisar, registrar } = useApp();
  const [tipo, setTipo] = useState<"saida" | "entrada">("saida");
  const [descricao, setDescricao] = useState("");
  const [categoria, setCategoria] = useState("Serviços");
  const [valor, setValor] = useState("");
  const [venc, setVenc] = useState(hoje);
  const v = Number(valor.replace(/\./g, "").replace(",", ".")) || 0;
  const salvar = () => {
    const id = `l-m${Date.now()}`;
    repo.criar(loja.id, "lancamentos", { id, tipo, categoria, descricao: descricao.trim(), valor: v, vencimento: venc });
    registrar(`Lançou ${tipo === "saida" ? "conta a pagar" : "valor a receber"}: ${descricao.trim()} (${reais(v)})`, "financeiro");
    avisar("Lançamento criado.");
    fechar();
  };
  return (
    <Gaveta titulo="Novo lançamento" fechar={fechar} pe={<button className="btn menta" disabled={!descricao.trim() || v <= 0} onClick={salvar}>Salvar</button>}>
      <Segmentos rotulo="Tipo" valor={tipo} mudar={setTipo} opcoes={[{ v: "saida", r: "Conta a pagar" }, { v: "entrada", r: "Valor a receber" }]} />
      <label className="campo">Descrição<input value={descricao} onChange={(e) => setDescricao(e.target.value)} maxLength={120} /></label>
      <div className="grade-campos">
        <label className="campo">Categoria<select value={categoria} onChange={(e) => setCategoria(e.target.value)}>{["Fornecedores", "Ocupação", "Pessoas", "Serviços", "Marketing", "Logística", "Taxas", "Impostos", "Vendas", "Outros"].map((c) => <option key={c}>{c}</option>)}</select></label>
        <label className="campo">Valor (R$)<input inputMode="decimal" value={valor} onChange={(e) => setValor(e.target.value)} placeholder="0,00" /></label>
        <label className="campo">Vencimento<input type="date" value={venc} onChange={(e) => setVenc(e.target.value)} /></label>
      </div>
    </Gaveta>
  );
}

// ---------- lucro e DRE ----------

export function Lucro() {
  const { b, hoje, loja } = useApp();
  const meses = useMemo(() => {
    const out: string[] = [];
    let d = deISO(hoje);
    for (let i = 0; i < 6; i++) {
      out.push(mesDe(d.toISOString().slice(0, 10)));
      d = new Date(d.getFullYear(), d.getMonth() - 1, 15, 12);
    }
    return out;
  }, [hoje]);
  const [mes, setMes] = useState(meses[1]);
  const r = dre(b, mes);
  const atual = mes === mesDe(hoje);
  const historico = [...meses].reverse().map((m) => ({ m, r: dre(b, m) }));
  const p30 = periodo(hoje, 30);
  const porProduto = useMemo(() => lucroPorProduto(b, p30), [b, p30.de]);
  const baixa = porProduto.filter((x) => x.margem < 0.25 && x.quantidade >= 3);
  const base = r.bruta || 1;
  const linhas: { nome: string; v: number; forte?: boolean; neg?: boolean; nota?: string }[] = [
    { nome: "Faturamento bruto", v: r.bruta, forte: true, nota: `${r.pedidos} pedidos, com frete` },
    { nome: "(−) Descontos", v: -r.descontos, neg: true },
    { nome: "(−) Impostos sobre a venda", v: -r.impostos, neg: true, nota: `${pct(r.aliquotaUsada, 2)} estimado para o ${NOME_REGIME[loja.regime]}` },
    { nome: "Receita líquida", v: r.receitaLiquida, forte: true },
    { nome: "(−) Custo da mercadoria vendida", v: -r.cmv, neg: true },
    { nome: "(−) Taxas de cartão, Pix e marketplace", v: -r.taxas, neg: true },
    { nome: "(−) Frete e embalagem", v: -r.logistica, neg: true },
    { nome: "(−) Marketing e anúncios", v: -r.marketing, neg: true },
    { nome: "Margem de contribuição", v: r.margemContribuicao, forte: true, nota: `${pct(r.pctMC, 1)} do faturamento` },
    { nome: "(−) Despesas fixas", v: -r.fixas, neg: true, nota: "aluguel, equipe, pró-labore, contador, sistemas, energia" },
    { nome: "(−) Depreciação", v: -r.depreciacao, neg: true, nota: "equipamentos e reforma da loja" },
    { nome: "Resultado do mês", v: r.resultado, forte: true },
  ];
  const partes = [
    { nome: "Mercadoria", valor: r.cmv, cor: "#0b2b85" },
    { nome: "Impostos", valor: r.impostos, cor: "#6a4ce2" },
    { nome: "Taxas", valor: r.taxas, cor: "#ee7fac", tinta: "#3b0d22" },
    { nome: "Frete", valor: r.logistica, cor: "#f2a600", tinta: "#3a2a00" },
    { nome: "Marketing", valor: r.marketing, cor: "#f47230" },
    { nome: "Descontos", valor: r.descontos, cor: "#9aa3bd", tinta: "#1b2440" },
    { nome: "Fixas", valor: r.fixas + r.depreciacao, cor: "#44527a" },
    { nome: "Lucro", valor: Math.max(0, r.resultado), cor: "#00b894" },
  ];
  const diasMes = new Date(Number(mes.slice(0, 4)), Number(mes.slice(5, 7)), 0).getDate();
  const restantes = atual ? diasMes - deISO(hoje).getDate() : 0;
  const falta = Math.max(0, loja.metaMensal - r.bruta);
  return (
    <>
      <Cabecalho titulo="Lucro e DRE" frase="Quanto sobra de cada venda depois da mercadoria, dos impostos, das taxas, do frete, do marketing e das despesas fixas." acoes={<select className="sel" style={{ width: "auto", borderRadius: 99 }} value={mes} onChange={(e) => setMes(e.target.value)} aria-label="Mês">{meses.map((m) => <option key={m} value={m}>{nomeMes(m)}{m === mesDe(hoje) ? " (até hoje)" : ""}</option>)}</select>} />
      <div className="grade g4 kpis">
        <Cartao><Kpi rotulo="Faturamento" valor={reais0(r.bruta)} det={atual ? "até hoje" : nomeMes(mes)} /></Cartao>
        <Cartao><Kpi rotulo="Margem de contribuição" valor={pct(r.pctMC, 1)} det={reais0(r.margemContribuicao)} /></Cartao>
        <Cartao><Kpi rotulo={r.resultado >= 0 ? "Lucro do mês" : "Prejuízo do mês"} valor={reais0(r.resultado)} det={`${pct(r.resultado / base, 1)} do faturamento`} /></Cartao>
        <Cartao><Kpi rotulo="Ponto de equilíbrio" valor={reais0(r.pontoEquilibrio)} det="faturamento para pagar todas as despesas" extra={<Progresso valor={r.bruta / (r.pontoEquilibrio || 1)} menta={r.bruta >= r.pontoEquilibrio} />} /></Cartao>
      </div>
      <div className="grade g-2-1 mt">
        <Cartao titulo={`DRE de ${nomeMes(mes)}`} sub="Demonstração do resultado, linha por linha">
          <div className="tabela-caixa">
            <table className="tabela">
              <tbody>
                {linhas.map((l) => (
                  <tr key={l.nome} style={l.forte ? { background: "#f8f9fc" } : undefined}>
                    <td style={{ fontWeight: l.forte ? 700 : 450 }}>{l.nome}{l.nota && <><br /><span className="fraco">{l.nota}</span></>}</td>
                    <td className="dir" style={{ fontWeight: l.forte ? 700 : 500, color: l.nome === "Resultado do mês" ? (l.v >= 0 ? "#066b1d" : "var(--bad)") : undefined }}>{reais(l.v)}</td>
                    <td className="dir fraco" style={{ width: 70 }}>{pct(Math.abs(l.v) / base, 1)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <p className="sub" style={{ marginTop: 12 }}>O imposto é estimado pela alíquota média do regime. O valor oficial vem da apuração do contador.</p>
        </Cartao>
        <div className="grade" style={{ alignContent: "start" }}>
          <Cartao titulo="De cada R$ 100 vendidos">
            <Segmentada partes={partes} />
            <ul className="lista-linhas" style={{ marginTop: 12 }}>
              {partes.map((p) => <li key={p.nome} style={{ padding: "7px 0" }}><span className="cresce">{p.nome}</span><b className="num">{reais((p.valor / base) * 100)}</b></li>)}
            </ul>
          </Cartao>
          <Cartao titulo="Meta do mês" sub={`Meta de ${reais0(loja.metaMensal)}`}>
            <Progresso valor={r.bruta / loja.metaMensal} menta={r.bruta >= loja.metaMensal} />
            <p style={{ marginTop: 12, fontSize: 14.5 }}>
              {r.bruta >= loja.metaMensal ? `Meta batida, com ${reais0(r.bruta - loja.metaMensal)} acima.` : atual && restantes > 0 ? `Faltam ${reais0(falta)}: ${reais0(falta / restantes)} por dia nos ${restantes} dias que restam.` : `Ficou ${reais0(falta)} abaixo da meta.`}
            </p>
          </Cartao>
        </div>
      </div>
      <Cartao className="mt" titulo="Resultado mês a mês">
        <GraficoColunas rotulos={historico.map((h) => nomeMes(h.m, false))} valores={historico.map((h) => Math.max(0, h.r.resultado))} formato={reais0} altura={200} cor="var(--s3)" destaque={historico.findIndex((h) => h.m === mes)} />
        {historico.some((h) => h.r.resultado < 0) && <p className="sub">Meses com prejuízo aparecem zerados no gráfico. Veja o valor no seletor de mês.</p>}
      </Cartao>
      <div className="grade g2 mt">
        <Cartao titulo="Lucro por produto" sub="Últimos 30 dias, antes das despesas fixas">
          <Tabela
            linhas={porProduto}
            chave={(x) => x.produto.id}
            porPagina={10}
            colunas={[
              { id: "p", rotulo: "Produto", valor: (x) => x.produto.nome, render: (x) => <b>{x.produto.nome}</b> },
              { id: "r", rotulo: "Receita", dir: true, valor: (x) => x.receita, render: (x) => reais0(x.receita) },
              { id: "l", rotulo: "Lucro bruto", dir: true, valor: (x) => x.lucro, render: (x) => reais0(x.lucro) },
              { id: "m", rotulo: "Margem", dir: true, valor: (x) => x.margem, render: (x) => pct(x.margem, 0) },
            ]}
          />
        </Cartao>
        <Cartao titulo="Margem baixa" sub="Vendem, mas sobra pouco: menos de 25% sobre o preço">
          {!baixa.length && <p className="sub">Nenhum produto com margem abaixo de 25%.</p>}
          <ul className="lista-linhas">
            {baixa.slice(0, 8).map((x) => (
              <li key={x.produto.id}>
                <span className="cresce"><b>{x.produto.nome}</b><span>{x.quantidade} vendidos · preço {reais(x.produto.preco)} · custo {reais(x.produto.custo)}</span></span>
                <Etq tom="atencao">{pct(x.margem, 0)}</Etq>
              </li>
            ))}
          </ul>
          {baixa.length > 0 && <p className="sub" style={{ marginTop: 10 }}>Depois de taxa, frete e imposto, produto com margem abaixo de 25% pode estar dando prejuízo. Rever preço ou fornecedor.</p>}
        </Cartao>
      </div>
    </>
  );
}

// ---------- cobrança ----------

const STATUS_COB: Record<Cobranca["status"], { nome: string; tom: Tom }> = { aberta: { nome: "Em aberto", tom: "atencao" }, paga: { nome: "Paga", tom: "bom" }, negociando: { nome: "Negociando", tom: "azul" }, cancelada: { nome: "Cancelada", tom: "" } };

export function Cobranca() {
  const { b, hoje, edita, loja, avisar, registrar } = useApp();
  const [etapa, setEtapa] = useState(b.etapasCobranca[1]?.id ?? b.etapasCobranca[0]?.id);
  const abertas = b.cobrancas.filter((c) => c.status === "aberta" || c.status === "negociando");
  const vencidas = abertas.filter((c) => c.vencimento < hoje).sort((a, z) => (a.vencimento < z.vencimento ? -1 : 1));
  const mes = mesDe(hoje);
  const recebidoMes = soma(b.cobrancas.filter((c) => c.status === "paga" && c.pagoEm?.startsWith(mes)), (c) => c.valor);
  const venceram = b.cobrancas.filter((c) => c.vencimento < hoje);
  const recuperacao = venceram.length ? venceram.filter((c) => c.status === "paga").length / venceram.length : 0;
  const ativas = b.etapasCobranca.filter((e) => e.ativa).sort((a, z) => a.dias - z.dias);
  const proxima = (c: Cobranca) => ativas.find((e) => !c.etapas.includes(e.id) && diasEntre(c.vencimento, hoje) >= e.dias);
  const ex = b.etapasCobranca.find((e) => e.id === etapa);
  const preencher = (t: string, c?: Cobranca) => {
    const cl = c ? cliente(b, c.clienteId) : undefined;
    return t.replace("{nome}", cl?.nome.split(" ")[0] ?? "Carla").replace("{valor}", reais(c?.valor ?? 480)).replace("{loja}", loja.nome).replace("{vencimento}", dataCurta(c?.vencimento ?? hoje)).replace("{link}", "pague.exemplo/2via");
  };
  const enviar = (c: Cobranca) => {
    const e = proxima(c);
    if (!e) return;
    repo.alterar(loja.id, "cobrancas", c.id, { etapas: [...c.etapas, e.id] });
    registrar(`Cobrança ${c.descricao}: enviou "${e.titulo}" por ${e.canal === "whatsapp" ? "WhatsApp" : "e-mail"}`, "cobranca");
    avisar(`"${e.titulo}" registrado para ${cliente(b, c.clienteId)?.nome}. Na demonstração nada é enviado; na implantação sai pelo ${e.canal === "whatsapp" ? "WhatsApp oficial" : "e-mail"} da loja.`);
  };
  const mudar = (c: Cobranca, status: Cobranca["status"]) => {
    repo.alterar(loja.id, "cobrancas", c.id, { status, pagoEm: status === "paga" ? hoje : undefined });
    registrar(`Cobrança ${c.descricao}: ${STATUS_COB[status].nome.toLowerCase()}`, "cobranca");
    avisar(status === "paga" ? "Marcada como paga. A régua para de enviar." : "Marcada como em negociação. A régua pausa para este cliente.");
  };
  return (
    <>
      <Cabecalho titulo="Cobrança" frase="Boletos e vendas a prazo com lembrete automático, na ordem certa e com educação. A régua para sozinha quando o cliente paga." />
      <div className="grade g4 kpis">
        <Cartao><Kpi rotulo="Em aberto" valor={reais0(soma(abertas, (c) => c.valor))} det={`${abertas.length} cobranças`} /></Cartao>
        <Cartao><Kpi rotulo="Vencido" valor={reais0(soma(vencidas, (c) => c.valor))} det={`${vencidas.length} clientes`} /></Cartao>
        <Cartao><Kpi rotulo="Recebido no mês" valor={reais0(recebidoMes)} /></Cartao>
        <Cartao><Kpi rotulo="Pagas depois de vencer ou em dia" valor={pct(recuperacao, 0)} det="das cobranças que já venceram" /></Cartao>
      </div>
      <div className="grade g-2-1 mt">
        <Cartao titulo="Fila de hoje" sub="Vencidas, da mais antiga para a mais nova">
          {!vencidas.length && <p className="sub">Nenhuma cobrança vencida.</p>}
          <ul className="lista-linhas">
            {vencidas.map((c) => {
              const cl = cliente(b, c.clienteId);
              const e = proxima(c);
              return (
                <li key={c.id} style={{ flexWrap: "wrap" }}>
                  <span className="cresce" style={{ minWidth: 220 }}>
                    <b>{cl?.nome} · {reais(c.valor)}</b>
                    <span>{c.descricao} · venceu {relativo(c.vencimento, hoje)} · {c.etapas.length} {c.etapas.length === 1 ? "lembrete enviado" : "lembretes enviados"}</span>
                  </span>
                  <Etq tom={STATUS_COB[c.status].tom}>{STATUS_COB[c.status].nome}</Etq>
                  {edita("cobranca") && (
                    <span style={{ display: "flex", gap: 6, flexWrap: "wrap", maxWidth: "100%" }}>
                      {e && c.status === "aberta" && <button className="btn menta pq" onClick={() => enviar(c)}>Enviar: {e.titulo.toLowerCase()}</button>}
                      {c.status === "aberta" && <button className="btn fantasma pq" onClick={() => mudar(c, "negociando")}>Negociando</button>}
                      <button className="btn claro pq" onClick={() => mudar(c, "paga")}>Pagou</button>
                    </span>
                  )}
                </li>
              );
            })}
          </ul>
        </Cartao>
        <Cartao titulo="Régua de cobrança" sub="Dias contados a partir do vencimento">
          <ul className="lista-linhas">
            {[...b.etapasCobranca].sort((a, z) => a.dias - z.dias).map((e) => (
              <li key={e.id}>
                <button className="btn fantasma" style={{ flex: 1, justifyContent: "flex-start", textAlign: "left", whiteSpace: "normal", fontWeight: etapa === e.id ? 750 : 550 }} onClick={() => setEtapa(e.id)}>
                  <Icone nome={e.canal === "whatsapp" ? "zap" : "envelope"} className="p" />
                  <span>{e.dias < 0 ? `${-e.dias} dias antes` : e.dias === 0 ? "No dia" : `${e.dias} ${e.dias === 1 ? "dia" : "dias"} depois`} · {e.titulo}</span>
                </button>
                <Chave ligada={e.ativa} rotulo={`Etapa ${e.titulo}`} desabilitada={!edita("cobranca")} mudar={(v) => { repo.alterar(loja.id, "etapasCobranca", e.id, { ativa: v }); registrar(`${v ? "Ligou" : "Desligou"} a etapa "${e.titulo}" da régua`, "cobranca"); }} />
              </li>
            ))}
          </ul>
          {ex && (
            <div className="celular mt" aria-label="Prévia da mensagem">
              <div className="tela">
                <div className="topo-wa">{loja.nome}</div>
                <div className="balao meu">{preencher(ex.texto, vencidas[0])}<small>10:00 ✓✓</small></div>
              </div>
            </div>
          )}
        </Cartao>
      </div>
    </>
  );
}
