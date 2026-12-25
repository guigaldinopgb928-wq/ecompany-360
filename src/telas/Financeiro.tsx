import { useMemo, useState } from "react";
import { useApp } from "../Contexto";
import { dataCurta, dataMedia, deISO, diasEntre, mesDe, nomeMes, pct, reais, reais0, relativo, soma, somarDias } from "../nucleo/base";
import { CADASTROS } from "../nucleo/cadastros";
import { cliente, dre, lucroPorProduto, periodo, saldoHoje, saldoProjetado } from "../nucleo/calculos";
import { NOME_REGIME } from "../nucleo/impostos";
import { lerNumero, novoId } from "../nucleo/planilha";
import type { Mudanca } from "../nucleo/regras";
import * as repo from "../nucleo/repo";
import type { Cobranca, Lancamento, Regime } from "../nucleo/tipos";
import { AcoesCadastro, BotaoWhats, EditarTexto, FormCadastro } from "../ui/Cadastro";
import { Aviso, Cabecalho, Cartao, Chave, Etq, Gaveta, Kpi, Progresso, Segmentos, Tabela, type Tom } from "../ui/Comuns";
import { GraficoColunas, GraficoLinha, Segmentada } from "../ui/Graficos";
import { Icone } from "../ui/Icone";

// ---------- caixa e contas ----------

export function Financeiro() {
  const { b, hoje, edita, loja, avisar, registrar, real } = useApp();
  const [editar, setEditar] = useState<Lancamento | null>(null);
  const [acertar, setAcertar] = useState(false);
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
    const mud: Mudanca[] = [{ c: "lancamentos", op: "alterar", id: l.id, dados: { pagoEm: hoje } }];
    if (real && l.recorrente) {
      const id = novoId("l");
      const [a, m, d] = l.vencimento.split("-").map(Number);
      const v = new Date(m === 12 ? a + 1 : a, m === 12 ? 0 : m, 1, 12);
      const ultimo = new Date(v.getFullYear(), v.getMonth() + 1, 0).getDate();
      mud.push({ c: "lancamentos", op: "criar", id, dados: { id, tipo: l.tipo, categoria: l.categoria, descricao: l.descricao, valor: l.valor, recorrente: true, vencimento: `${v.getFullYear()}-${String(v.getMonth() + 1).padStart(2, "0")}-${String(Math.min(d, ultimo)).padStart(2, "0")}` } });
    }
    void repo.mudar(loja.id, mud);
    registrar(`${l.tipo === "saida" ? "Pagou" : "Recebeu"} ${l.descricao} (${reais(l.valor)})`, "financeiro");
    avisar(`${l.descricao}: ${l.tipo === "saida" ? "pago" : "recebido"} hoje.${real && l.recorrente ? " A do mês que vem já está lançada." : ""}`);
  };
  const lista = lado === "pagar" ? pagar : receber;
  return (
    <>
      <Cabecalho titulo="Caixa e contas" frase="O que entra, o que sai e como fica o saldo nos próximos 30 dias, com as contas de cada fornecedor e as vendas a receber." acoes={<AcoesCadastro cad={CADASTROS.lancamentos}>{real && edita("financeiro") && <button className="btn claro" onClick={() => setAcertar(true)}>Acertar saldo</button>}</AcoesCadastro>} />
      <div className="grade g4 kpis">
        <Cartao><Kpi rotulo="Saldo hoje" valor={reais0(real ? saldoHoje(b, hoje) : serie[0].valor)} det={real ? "soma do que foi pago e recebido" : "estimado pela demonstração"} /></Cartao>
        <Cartao><Kpi rotulo="A receber em 30 dias" valor={reais0(soma(receber, (l) => l.valor))} det={`${receber.length} recebimentos`} /></Cartao>
        <Cartao><Kpi rotulo="A pagar em 30 dias" valor={reais0(soma(pagar, (l) => l.valor))} det={vencidas.length ? `${vencidas.length} vencidas` : "nada vencido"} /></Cartao>
        <Cartao><Kpi rotulo="Menor saldo previsto" valor={reais0(menor.valor)} det={`em ${dataCurta(menor.data)}`} /></Cartao>
      </div>
      {menor.valor < 0 && <Aviso amarelo icone="alerta" >O saldo fica negativo em {dataCurta(menor.data)}. Antecipar recebíveis do cartão ou renegociar o vencimento de um fornecedor resolve sem juros de cheque especial.</Aviso>}
      <Cartao className="mt" titulo="Saldo dos próximos 30 dias" sub="Saldo de hoje, mais o que vai entrar, menos o que vai sair, dia a dia">
        <GraficoLinha rotulos={serie.map((s) => dataCurta(s.data))} series={[{ nome: "Saldo", valores: serie.map((s) => s.valor) }]} formato={reais0} altura={210} />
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
                  {edita("financeiro") && <><button className="btn claro pq" onClick={() => baixar(l)}>{real ? (l.tipo === "saida" ? "Paguei" : "Recebi") : l.tipo === "saida" ? "Pagar" : "Recebido"}</button><button className="btn fantasma pq" onClick={() => setEditar(l)}>Editar</button></>}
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
      {real && (
        <Cartao className="mt" titulo="Já pagos e recebidos" sub="Os mais recentes primeiro">
          <Tabela
            linhas={b.lancamentos.filter((l) => l.pagoEm).sort((a, z) => (a.pagoEm! < z.pagoEm! ? 1 : -1))}
            chave={(l) => l.id}
            clicar={edita("financeiro") ? setEditar : undefined}
            porPagina={12}
            vazio="Nada pago nem recebido ainda."
            colunas={[
              { id: "d", rotulo: "Dia", valor: (l) => l.pagoEm!, render: (l) => dataMedia(l.pagoEm!) },
              { id: "n", rotulo: "Descrição", valor: (l) => l.descricao, render: (l) => <span><b>{l.descricao}</b><br /><span className="fraco">{l.categoria}</span></span> },
              { id: "v", rotulo: "Valor", dir: true, valor: (l) => (l.tipo === "entrada" ? l.valor : -l.valor), render: (l) => <b className="num" style={{ color: l.tipo === "entrada" ? "#066b1d" : undefined }}>{l.tipo === "entrada" ? "+" : "−"} {reais(l.valor)}</b> },
            ]}
          />
        </Cartao>
      )}
      {editar && <FormCadastro cad={CADASTROS.lancamentos} item={editar} fechar={() => setEditar(null)} />}
      {acertar && <AcertarSaldo fechar={() => setAcertar(false)} />}
    </>
  );
}

// ---------- lucro e DRE ----------

export function Lucro() {
  const { b, hoje, loja, edita, real } = useApp();
  const [meta, setMeta] = useState(false);
  const meses = useMemo(() => {
    const out: string[] = [];
    let d = deISO(hoje);
    for (let i = 0; i < 6; i++) {
      out.push(mesDe(d.toISOString().slice(0, 10)));
      d = new Date(d.getFullYear(), d.getMonth() - 1, 15, 12);
    }
    return out;
  }, [hoje]);
  const [mes, setMes] = useState(meses[real ? 0 : 1]);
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
      <Cabecalho titulo="Lucro e DRE" frase="Quanto sobra de cada venda depois da mercadoria, dos impostos, das taxas, do frete, do marketing e das despesas fixas." acoes={<>{real && edita("lucro") && <button className="btn claro" onClick={() => setMeta(true)}>Ajustar meta</button>}<select className="sel" style={{ width: "auto", borderRadius: 99 }} value={mes} onChange={(e) => setMes(e.target.value)} aria-label="Mês">{meses.map((m) => <option key={m} value={m}>{nomeMes(m)}{m === mesDe(hoje) ? " (até hoje)" : ""}</option>)}</select></>} />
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
          <Cartao titulo="Meta do mês" sub={loja.metaMensal ? `Meta de ${reais0(loja.metaMensal)}` : "Ainda sem meta. Defina em Ajustar meta."}>
            {loja.metaMensal > 0 && <Progresso valor={r.bruta / loja.metaMensal} menta={r.bruta >= loja.metaMensal} />}
            {loja.metaMensal > 0 && <p style={{ marginTop: 12, fontSize: 14.5 }}>
              {r.bruta >= loja.metaMensal ? `Meta batida, com ${reais0(r.bruta - loja.metaMensal)} acima.` : atual && restantes > 0 ? `Faltam ${reais0(falta)}: ${reais0(falta / restantes)} por dia nos ${restantes} dias que restam.` : `Ficou ${reais0(falta)} abaixo da meta.`}
            </p>}
          </Cartao>
        </div>
      </div>
      <Cartao className="mt" titulo="Resultado mês a mês">
        <GraficoColunas rotulos={historico.map((h) => nomeMes(h.m, false))} valores={historico.map((h) => h.r.resultado)} formato={reais0} altura={200} cor="var(--s3)" destaque={historico.findIndex((h) => h.m === mes)} />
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
      {meta && <AjustarMeta fechar={() => setMeta(false)} />}
    </>
  );
}

function AcertarSaldo({ fechar }: { fechar: () => void }) {
  const { b, hoje, loja, avisar, registrar } = useApp();
  const [v, setV] = useState("");
  const agora = saldoHoje(b, hoje);
  const n = lerNumero(v);
  const salvar = () => {
    if (n === null) return;
    repo.ajustarLoja(loja.id, { saldoAjuste: Math.round(((loja.saldoAjuste ?? 0) + n - agora) * 100) / 100 });
    registrar(`Acertou o saldo do caixa para ${reais(n)}`, "financeiro");
    avisar(`Saldo acertado em ${reais(n)}.`);
    fechar();
  };
  return (
    <Gaveta titulo="Acertar saldo" sub="Some o que há nas contas e no caixa físico e escreva aqui. O sistema parte desse valor daqui para a frente." fechar={fechar} pe={<button className="btn menta" disabled={n === null} onClick={salvar}>Salvar</button>}>
      <Kpi rotulo="Saldo pelo sistema" valor={reais(agora)} />
      <label className="campo">Saldo de verdade hoje (R$)<input inputMode="decimal" value={v} onChange={(e) => setV(e.target.value)} placeholder="0,00" autoFocus /></label>
    </Gaveta>
  );
}

function AjustarMeta({ fechar }: { fechar: () => void }) {
  const { loja, avisar, registrar } = useApp();
  const t = (n: number) => (n ? n.toFixed(2).replace(".", ",") : "");
  const [meta, setMeta] = useState(t(loja.metaMensal));
  const [fixo, setFixo] = useState(t(loja.custoFixoMensal));
  const [regime, setRegime] = useState(loja.regime);
  const [erro, setErro] = useState("");
  const salvar = () => {
    const m = meta.trim() ? lerNumero(meta) : 0;
    const f = fixo.trim() ? lerNumero(fixo) : 0;
    if (m === null || f === null || m < 0 || f < 0) return setErro("Confira os valores.");
    repo.ajustarLoja(loja.id, { metaMensal: m, custoFixoMensal: f, regime });
    registrar(`Ajustou a meta do mês para ${reais0(m)}`, "lucro");
    avisar("Meta salva.");
    fechar();
  };
  return (
    <Gaveta titulo="Meta e regime da loja" fechar={fechar} pe={<button className="btn menta" onClick={salvar}>Salvar</button>}>
      <label className="campo">Meta de vendas por mês (R$)<input inputMode="decimal" value={meta} onChange={(e) => (setErro(""), setMeta(e.target.value))} placeholder="0,00" /></label>
      <label className="campo">Despesa fixa por mês (R$)<input inputMode="decimal" value={fixo} onChange={(e) => (setErro(""), setFixo(e.target.value))} placeholder="0,00" /><small>Aluguel, equipe, sistemas. Usada para estimar o desgaste de equipamentos; as despesas do DRE vêm das contas lançadas.</small></label>
      <label className="campo">Regime de imposto<select value={regime} onChange={(e) => setRegime(e.target.value as Regime)}>{(["simples", "presumido", "real"] as Regime[]).map((r) => <option key={r} value={r}>{NOME_REGIME[r]}</option>)}</select></label>
      {erro && <p className="erro" role="alert">{erro}</p>}
    </Gaveta>
  );
}

// ---------- cobrança ----------

const STATUS_COB: Record<Cobranca["status"], { nome: string; tom: Tom }> = { aberta: { nome: "Em aberto", tom: "atencao" }, paga: { nome: "Paga", tom: "bom" }, negociando: { nome: "Negociando", tom: "azul" }, cancelada: { nome: "Cancelada", tom: "" } };

export function Cobranca() {
  const { b, hoje, edita, loja, avisar, registrar, real } = useApp();
  const [editar, setEditar] = useState<Cobranca | null>(null);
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
    return t.replace("{nome}", cl?.nome.split(" ")[0] ?? "Carla").replace("{valor}", reais(c?.valor ?? 480)).replace("{loja}", loja.nome).replace("{vencimento}", dataCurta(c?.vencimento ?? hoje)).replace("{link}", real ? "" : "pague.exemplo/2via");
  };
  const enviar = (c: Cobranca) => {
    const e = proxima(c);
    if (!e) return;
    repo.alterar(loja.id, "cobrancas", c.id, { etapas: [...c.etapas, e.id] });
    registrar(`Cobrança ${c.descricao}: ${real ? "abriu" : "enviou"} "${e.titulo}" por ${e.canal === "whatsapp" ? "WhatsApp" : "e-mail"}`, "cobranca");
    if (!real) avisar(`"${e.titulo}" registrado para ${cliente(b, c.clienteId)?.nome}. Na demonstração nada é enviado; na implantação sai pelo ${e.canal === "whatsapp" ? "WhatsApp oficial" : "e-mail"} da loja.`);
  };
  const mudar = (c: Cobranca, status: Cobranca["status"]) => {
    const mud: Mudanca[] = [{ c: "cobrancas", op: "alterar", id: c.id, dados: { status, pagoEm: status === "paga" ? hoje : undefined } }];
    if (real && status === "paga") {
      const doPedido = c.id.startsWith("b-d") ? c.id.slice(2) : null;
      if (doPedido) mud.push({ c: "lancamentos", op: "alterar", id: `l-${doPedido}`, dados: { pagoEm: hoje } });
      else mud.push({ c: "lancamentos", op: "criar", id: `l-${c.id}`, dados: { id: `l-${c.id}`, tipo: "entrada", categoria: "Vendas", descricao: `Cobrança: ${c.descricao}`, valor: c.valor, vencimento: c.vencimento, pagoEm: hoje, ref: c.id } });
      if (doPedido && edita("pedidos") && b.pedidos.some((p) => p.id === doPedido && p.status === "aguardando")) mud.push({ c: "pedidos", op: "alterar", id: doPedido, dados: { status: "pago" } });
    }
    void repo.mudar(loja.id, mud);
    registrar(`Cobrança ${c.descricao}: ${STATUS_COB[status].nome.toLowerCase()}`, "cobranca");
    avisar(status === "paga" ? real ? "Marcada como paga. O valor entrou no caixa." : "Marcada como paga. A régua para de enviar." : "Marcada como em negociação. A régua pausa para este cliente.");
  };
  return (
    <>
      <Cabecalho titulo="Cobrança" frase={real ? "Boletos e vendas a prazo com a mensagem certa para cada atraso. O sistema escreve e lembra; você abre o WhatsApp e envia." : "Boletos e vendas a prazo com lembrete automático, na ordem certa e com educação. A régua para sozinha quando o cliente paga."} acoes={<AcoesCadastro cad={CADASTROS.cobrancas} />} />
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
                    <b>{cl?.nome ?? "Cliente removido"} · {reais(c.valor)}</b>
                    <span>{c.descricao} · venceu {relativo(c.vencimento, hoje)} · {c.etapas.length} {c.etapas.length === 1 ? (real ? "lembrete aberto" : "lembrete enviado") : real ? "lembretes abertos" : "lembretes enviados"}</span>
                  </span>
                  <Etq tom={STATUS_COB[c.status].tom}>{STATUS_COB[c.status].nome}</Etq>
                  {edita("cobranca") && (
                    <span style={{ display: "flex", gap: 6, flexWrap: "wrap", maxWidth: "100%" }}>
                      {e && c.status === "aberta" && (real ? <BotaoWhats tel={cl?.telefone ?? ""} texto={preencher(e.texto, c)} rotulo={e.titulo} aoAbrir={() => enviar(c)} /> : <button className="btn menta pq" onClick={() => enviar(c)}>Enviar: {e.titulo.toLowerCase()}</button>)}
                      {c.status === "aberta" && <button className="btn fantasma pq" onClick={() => mudar(c, "negociando")}>Negociando</button>}
                      <button className="btn claro pq" onClick={() => mudar(c, "paga")}>Pagou</button>
                      <button className="btn fantasma pq" onClick={() => setEditar(c)}>Editar</button>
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
          {ex && edita("cobranca") && <EditarTexto key={ex.id} texto={ex.texto} campos={["nome", "valor", "vencimento", "loja"]} salvar={(t) => { repo.alterar(loja.id, "etapasCobranca", ex.id, { texto: t }); registrar(`Mudou o texto da etapa "${ex.titulo}"`, "cobranca"); avisar("Texto salvo."); }} />}
        </Cartao>
      </div>
      {real && abertas.some((c) => c.vencimento >= hoje) && (
        <Cartao className="mt" titulo="Ainda vão vencer">
          <ul className="lista-linhas">
            {abertas.filter((c) => c.vencimento >= hoje).sort((a, z) => (a.vencimento < z.vencimento ? -1 : 1)).slice(0, 30).map((c) => {
              const e = proxima(c);
              const cl = cliente(b, c.clienteId);
              return (
                <li key={c.id} style={{ flexWrap: "wrap" }}>
                  <span className="cresce" style={{ minWidth: 220 }}><b>{cl?.nome ?? "Cliente removido"} · {reais(c.valor)}</b><span>{c.descricao} · vence {relativo(c.vencimento, hoje)}</span></span>
                  {edita("cobranca") && <span style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>{e && <BotaoWhats tel={cl?.telefone ?? ""} texto={preencher(e.texto, c)} rotulo={e.titulo} aoAbrir={() => enviar(c)} />}<button className="btn claro pq" onClick={() => mudar(c, "paga")}>Pagou</button><button className="btn fantasma pq" onClick={() => setEditar(c)}>Editar</button></span>}
                </li>
              );
            })}
          </ul>
        </Cartao>
      )}
      {editar && <FormCadastro cad={CADASTROS.cobrancas} item={editar} fechar={() => setEditar(null)} />}
    </>
  );
}
