import { useState } from "react";
import { useApp } from "../Contexto";
import { dataCurta, deISO, diasEntre, mesDe, nomeMes, numero, numero1, pct, reais, reais0, somarDias, soma, variacao } from "../nucleo/base";
import { alertasAnuncios, anterior, derivados, diasDe, periodo, periodoAnuncios, projetar, totais, type Periodo, type Totais } from "../nucleo/calculos";
import { CADASTROS, CAMPOS_ANUNCIO, importarAnuncios } from "../nucleo/cadastros";
import * as repo from "../nucleo/repo";
import { AcoesCadastro, FormCadastro, Importar } from "../ui/Cadastro";
import type { Campanha, Recorte } from "../nucleo/tipos";
import { Aviso, Cabecalho, Cartao, Delta, Etq, Gaveta, Kpi, Segmentos, SeletorPeriodo, Tabela, usePeriodo, type Tom } from "../ui/Comuns";
import { BarrasH, CORES, GraficoLinha, Segmentada } from "../ui/Graficos";
import { Icone } from "../ui/Icone";

const OBJETIVO: Record<Campanha["objetivo"], string> = { vendas: "Vendas", conversas: "Conversas no WhatsApp", remarketing: "Remarketing", alcance: "Alcance", pesquisa: "Pesquisa", shopping: "Shopping" };
const PLAT: Record<Campanha["plataforma"], string> = { meta: "Meta", google: "Google" };
const STATUS: Record<Campanha["status"], { nome: string; tom: Tom }> = { ativa: { nome: "Ativa", tom: "bom" }, pausada: { nome: "Pausada", tom: "atencao" }, encerrada: { nome: "Encerrada", tom: "" } };
const roasTxt = (v: number) => `${numero1(v)}×`;

function serieDiaria(cs: Campanha[], p: Periodo) {
  const n = diasEntre(p.de, p.ate) + 1;
  return Array.from({ length: n }, (_, i) => {
    const d = somarDias(p.de, i);
    const t = totais(cs.flatMap((c) => c.dias.filter((x) => x.data === d)));
    return { data: d, gasto: t.gasto, receita: t.receita };
  });
}

/** Loja de verdade: cadastro da campanha e a planilha do gerenciador de anúncios. */
function AcoesAnuncios() {
  const { b, hoje, edita } = useApp();
  const [importar, setImportar] = useState(false);
  const [plataforma, setPlataforma] = useState<Campanha["plataforma"]>("meta");
  return (
    <>
      <AcoesCadastro cad={CADASTROS.campanhas}>{edita("anuncios") && <button className="btn claro" onClick={() => setImportar(true)}><Icone nome="upload" className="p" />Importar resultados</button>}</AcoesCadastro>
      {importar && (
        <Importar
          key={plataforma}
          titulo="Importar resultados"
          campos={CAMPOS_ANUNCIO}
          modulo="anuncios"
          nome="resultados de anúncios"
          fechar={() => setImportar(false)}
          processar={(l) => importarAnuncios(l, b, hoje, plataforma)}
          extra={<Segmentos rotulo="Plataforma da planilha" valor={plataforma} mudar={setPlataforma} opcoes={[{ v: "meta", r: "Meta" }, { v: "google", r: "Google" }]} />}
          ajuda="No gerenciador de anúncios, abra as campanhas, escolha o período, divida por dia e exporte em CSV. Dia que já estava aqui é trocado pelo da planilha, então pode importar de novo toda semana."
        />
      )}
    </>
  );
}
const SEM_CAMPANHA = "Importe a planilha do Gerenciador de Anúncios da Meta ou do Google Ads, dividida por dia. O sistema calcula retorno, custo por compra e avisa qual campanha cortar ou subir. A leitura automática das contas ainda não está ligada.";

export function Anuncios() {
  const { b, hoje, edita, loja, avisar, registrar, usuario, real } = useApp();
  const [dias, setDias] = usePeriodo();
  const [plat, setPlat] = useState<"todas" | "meta" | "google">("todas");
  const [aberta, setAberta] = useState<Campanha | null>(null);
  if (!b.campanhas.length) return <><Cabecalho titulo="Anúncios" acoes={real && <AcoesAnuncios />} /><Aviso>{real ? SEM_CAMPANHA : "Esta loja ainda não tem conta de anúncios ligada."}</Aviso></>;
  const p = periodoAnuncios(hoje, dias);
  const ant = anterior(p);
  const cs = b.campanhas.filter((c) => plat === "todas" || c.plataforma === plat);
  const t = totais(cs.flatMap((c) => diasDe(c, p)));
  const ta = totais(cs.flatMap((c) => diasDe(c, ant)));
  const d = derivados(t);
  const da = derivados(ta);
  const serie = serieDiaria(cs, p);
  const alertas = alertasAnuncios(b, hoje).filter((a) => cs.some((c) => c.id === a.campanhaId));
  const linhas = cs.map((c) => {
    const tc = totais(diasDe(c, p));
    return { c, t: tc, d: derivados(tc) };
  });
  // mesma identidade das tarefas da tela Hoje: decidir aqui some de lá, e vice-versa
  const idTarefa = (a: (typeof alertas)[number]) => `${a.tipo === "cpa-alto" ? "pausar" : a.tipo}-${a.campanhaId}-${hoje}`;
  const decididas = repo.decisoes(loja.id);
  const agir = (a: (typeof alertas)[number]) => {
    const c = b.campanhas.find((x) => x.id === a.campanhaId)!;
    repo.decidir(loja.id, idTarefa(a), { status: "aprovada", quando: new Date().toISOString(), por: usuario.nome }, "anuncios");
    if (a.tipo === "escalar") {
      const novo = Math.round(c.orcamentoDia * 1.2);
      repo.alterar(loja.id, "campanhas", c.id, { orcamentoDia: novo });
      registrar(`Subiu a verba de "${c.nome}" para ${reais0(novo)}/dia`, "anuncios");
      avisar(real ? `Registrado: ${reais0(novo)} por dia em "${c.nome}". Faça a mesma mudança no gerenciador de anúncios.` : `Verba de "${c.nome}" agora é ${reais0(novo)} por dia. Na implantação, a mudança vai direto para a conta de anúncios.`);
    } else if (a.tipo === "cpa-alto") {
      const novo = Math.round(c.orcamentoDia / 2);
      repo.alterar(loja.id, "campanhas", c.id, { orcamentoDia: novo });
      registrar(`Reduziu a verba de "${c.nome}" para ${reais0(novo)}/dia`, "anuncios");
      avisar(real ? `Registrado: ${reais0(novo)} por dia em "${c.nome}". Faça a mesma mudança no gerenciador de anúncios.` : `Verba de "${c.nome}" reduzida para ${reais0(novo)} por dia.`);
    } else {
      registrar(`Pediu criativos novos para "${c.nome}"`, "anuncios");
      avisar(real ? "Pedido de criativos novos registrado. Avise quem produz as peças." : "Pedido de criativos novos registrado para a equipe da E‑Company.");
    }
  };
  return (
    <>
      <Cabecalho titulo="Anúncios" frase="Meta e Google medidos pelo que importa: quanto entrou de venda para cada real investido." acoes={<><Segmentos rotulo="Plataforma" valor={plat} mudar={setPlat} opcoes={[{ v: "todas", r: "Todas" }, { v: "meta", r: "Meta" }, { v: "google", r: "Google" }]} /><SeletorPeriodo dias={dias} mudar={setDias} />{real && <AcoesAnuncios />}</>} />
      <div className="grade g4 kpis">
        <Cartao><Kpi rotulo="Investido" valor={reais0(t.gasto)} delta={<Delta v={variacao(t.gasto, ta.gasto)} />} /></Cartao>
        <Cartao><Kpi rotulo="Venda das campanhas" valor={reais0(t.receita)} delta={<Delta v={variacao(t.receita, ta.receita)} />} det={`${numero(t.compras)} compras`} /></Cartao>
        <Cartao><Kpi rotulo="Retorno" valor={roasTxt(d.roas)} delta={<Delta v={variacao(d.roas, da.roas)} />} det={`${reais(d.roas)} para cada R$ 1`} /></Cartao>
        <Cartao><Kpi rotulo="Custo por compra" valor={reais(d.cpa)} delta={<Delta v={variacao(d.cpa, da.cpa)} inverso />} /></Cartao>
      </div>
      {alertas.length > 0 && (
        <Cartao className="mt" titulo="O sistema encontrou" sub="Análise das duas últimas semanas, campanha por campanha">
          <ul>
            {alertas.map((a) => (
              <li className="tarefa" key={a.campanhaId + a.tipo}>
                <span className="bola" style={a.tipo === "escalar" ? { background: "var(--good-bg)", color: "var(--good)" } : { background: "var(--warn-bg)", color: "var(--warn)" }}>
                  <Icone nome={a.tipo === "escalar" ? "setaCima" : a.tipo === "fadiga" ? "relogio" : "alerta"} />
                </span>
                <div><b>{a.titulo}</b><p>{a.detalhe}</p></div>
                <div className="botoes">{decididas[idTarefa(a)] ? <Etq tom="bom" icone="check">{decididas[idTarefa(a)].status === "aprovada" ? "Feito hoje" : "Descartado hoje"}</Etq> : edita("anuncios") && <button className="btn claro pq" onClick={() => agir(a)}>{a.tipo === "escalar" ? "Subir 20%" : a.tipo === "cpa-alto" ? "Reduzir verba pela metade" : "Pedir criativos novos"}</button>}</div>
              </li>
            ))}
          </ul>
        </Cartao>
      )}
      <Cartao className="mt" titulo="Investimento e venda por dia">
        <GraficoLinha rotulos={serie.map((s) => dataCurta(s.data))} series={[{ nome: "Venda das campanhas", valores: serie.map((s) => s.receita) }, { nome: "Investido", valores: serie.map((s) => s.gasto), cor: CORES[1] }]} formato={reais0} />
      </Cartao>
      <Cartao className="mt" titulo="Campanhas">
        <Tabela
          linhas={linhas}
          chave={(x) => x.c.id}
          clicar={(x) => setAberta(x.c)}
          ordemInicial={{ id: "g", desc: true }}
          colunas={[
            { id: "n", rotulo: "Campanha", valor: (x) => x.c.nome, render: (x) => <span><b>{x.c.nome}</b><br /><span className="fraco">{PLAT[x.c.plataforma]} · {OBJETIVO[x.c.objetivo]} · {reais0(x.c.orcamentoDia)}/dia</span></span> },
            { id: "s", rotulo: "Status", valor: (x) => x.c.status, render: (x) => <Etq tom={STATUS[x.c.status].tom}>{STATUS[x.c.status].nome}</Etq> },
            { id: "g", rotulo: "Investido", dir: true, valor: (x) => x.t.gasto, render: (x) => reais0(x.t.gasto) },
            { id: "c", rotulo: "Compras", dir: true, valor: (x) => x.t.compras, render: (x) => numero(x.t.compras) },
            { id: "cpa", rotulo: "Custo/compra", dir: true, valor: (x) => x.d.cpa, render: (x) => (x.t.compras ? reais(x.d.cpa) : "—") },
            { id: "r", rotulo: "Retorno", dir: true, valor: (x) => x.d.roas, render: (x) => <b>{roasTxt(x.d.roas)}</b> },
            { id: "ctr", rotulo: "Taxa de clique", dir: true, valor: (x) => x.d.ctr, render: (x) => pct(x.d.ctr, 2) },
            { id: "f", rotulo: "Frequência", dir: true, valor: (x) => x.c.frequencia, render: (x) => numero1(x.c.frequencia) },
          ]}
        />
      </Cartao>
      {aberta && <CampanhaGaveta c={b.campanhas.find((x) => x.id === aberta.id) ?? aberta} p={p} fechar={() => setAberta(null)} />}
    </>
  );
}

function CampanhaGaveta({ c, p, fechar }: { c: Campanha; p: Periodo; fechar: () => void }) {
  const { edita, loja, avisar, registrar, real } = useApp();
  const [editar, setEditar] = useState(false);
  const [ajuste, setAjuste] = useState(0);
  const t = totais(diasDe(c, p));
  const d = derivados(t);
  const serie = serieDiaria([c], p);
  const n = diasEntre(p.de, p.ate) + 1;
  const gastoNovo = t.gasto * (1 + ajuste / 100);
  const receitaNova = projetar(t.gasto, t.receita, gastoNovo);
  const pausar = () => {
    const status = c.status === "ativa" ? "pausada" : "ativa";
    repo.alterar(loja.id, "campanhas", c.id, { status });
    registrar(`${status === "pausada" ? "Pausou" : "Reativou"} a campanha "${c.nome}"`, "anuncios");
    avisar(`Campanha ${status === "pausada" ? "pausada" : "reativada"}${real ? " aqui. Faça o mesmo no gerenciador de anúncios" : ""}.`);
  };
  if (editar) return <FormCadastro cad={CADASTROS.campanhas} item={c} fechar={fechar} />;
  return (
    <Gaveta titulo={c.nome} sub={[PLAT[c.plataforma], OBJETIVO[c.objetivo], c.publico].filter(Boolean).join(" · ")} fechar={fechar} pe={edita("anuncios") && (real || c.status !== "encerrada") ? <>{real && <button className="btn claro" style={{ marginRight: "auto" }} onClick={() => setEditar(true)}>Editar</button>}{c.status !== "encerrada" && <button className="btn claro" onClick={pausar}>{c.status === "ativa" ? "Pausar campanha" : "Reativar campanha"}</button>}</> : undefined}>
      <div className="grade g3">
        <Kpi rotulo="Investido" valor={reais0(t.gasto)} />
        <Kpi rotulo="Venda" valor={reais0(t.receita)} />
        <Kpi rotulo="Retorno" valor={roasTxt(d.roas)} />
      </div>
      <GraficoLinha rotulos={serie.map((s) => dataCurta(s.data))} series={[{ nome: "Venda", valores: serie.map((s) => s.receita) }, { nome: "Investido", valores: serie.map((s) => s.gasto), cor: CORES[1] }]} formato={reais0} altura={190} />
      <ul className="lista-linhas">
        <li><span className="cresce">Impressões</span><b className="num">{numero(t.impressoes)}</b></li>
        <li><span className="cresce">Cliques</span><b className="num">{numero(t.cliques)} · {pct(d.ctr, 2)}</b></li>
        <li><span className="cresce">Custo por clique</span><b className="num">{reais(d.cpc)}</b></li>
        <li><span className="cresce">Custo por mil impressões</span><b className="num">{reais(d.cpm)}</b></li>
        {t.conversas > 0 && <li><span className="cresce">Conversas iniciadas</span><b className="num">{numero(t.conversas)} · {reais(d.custoConversa)} cada</b></li>}
        <li><span className="cresce">Carrinhos</span><b className="num">{numero(t.carrinhos)}</b></li>
        <li><span className="cresce">Compras</span><b className="num">{numero(t.compras)} · {reais(d.cpa)} cada</b></li>
        <li><span className="cresce">Frequência</span><b className="num">{numero1(c.frequencia)} vezes por pessoa</b></li>
        {(!real || c.criativos > 0) && <li><span className="cresce">Criativos no ar</span><b className="num">{c.criativos}</b></li>}
      </ul>
      <Cartao titulo="E se mudar a verba?" sub={`Estimativa para os mesmos ${n} dias, com retorno decrescente: cada real a mais rende um pouco menos.`}>
        <label className="campo">
          Ajuste da verba: {ajuste > 0 ? "+" : ""}{ajuste}%
          <input type="range" min={-50} max={100} step={10} value={ajuste} onChange={(e) => setAjuste(Number(e.target.value))} style={{ padding: 0, border: 0, boxShadow: "none" }} />
        </label>
        <div className="grade g2" style={{ marginTop: 12 }}>
          <Kpi rotulo="Investimento" valor={reais0(gastoNovo)} det={`hoje ${reais0(t.gasto)}`} />
          <Kpi rotulo="Venda estimada" valor={reais0(receitaNova)} det={`retorno de ${roasTxt(gastoNovo ? receitaNova / gastoNovo : 0)}`} />
        </div>
      </Cartao>
    </Gaveta>
  );
}

// ---------- relatório semanal (o mesmo formato que a E-Company entrega aos clientes) ----------

function Secao({ titulo, children, sub }: { titulo: string; sub?: string; children: React.ReactNode }) {
  return (
    <section className="mt2">
      <h2 style={{ fontFamily: "var(--f-display)", fontStyle: "italic", fontWeight: 900, fontSize: 26, letterSpacing: "-0.04em", marginBottom: 4 }}>{titulo}</h2>
      {sub && <p className="sub" style={{ color: "var(--ink-3)", marginBottom: 14 }}>{sub}</p>}
      {!sub && <div style={{ height: 12 }} />}
      {children}
    </section>
  );
}

function recortes(r: Recorte[]) {
  return r.map((x) => ({ nome: x.rotulo, valor: x.compras, det: `${reais0(x.gasto)} investidos · ${x.compras ? reais(x.gasto / x.compras) : "—"} por compra` }));
}

export function Relatorio() {
  const { b, hoje, loja, avisar, pode, ir, real } = useApp();
  const [qual, setQual] = useState<"7" | "ant" | "30">("7");
  if (!b.campanhas.length) return <><Cabecalho titulo="Relatório semanal" /><Aviso>{real ? "O relatório é montado com os resultados dos anúncios. Importe a planilha na tela Anúncios e ele aparece aqui." : "Esta loja ainda não tem conta de anúncios ligada. O relatório começa a sair na semana seguinte à ligação."}</Aviso></>;
  const ultimo = somarDias(hoje, -1);
  const p: Periodo = qual === "7" ? periodo(ultimo, 7) : qual === "ant" ? anterior(periodo(ultimo, 7)) : periodo(ultimo, 30);
  const ant = anterior(p);
  const t = totais(b.campanhas.flatMap((c) => diasDe(c, p)));
  const ta = totais(b.campanhas.flatMap((c) => diasDe(c, ant)));
  const d = derivados(t);
  const da = derivados(ta);
  const porCampanha = b.campanhas.map((c) => ({ c, t: totais(diasDe(c, p)) })).map((x) => ({ ...x, d: derivados(x.t) })).filter((x) => x.t.gasto > 0).sort((a, z) => z.t.gasto - a.t.gasto);
  const melhor = [...porCampanha].filter((x) => x.c.objetivo !== "pesquisa").sort((a, z) => z.d.roas - a.d.roas)[0];
  const pior = [...porCampanha].filter((x) => x.c.objetivo !== "conversas").sort((a, z) => a.d.roas - z.d.roas)[0];
  const serie = serieDiaria(b.campanhas, p);
  const alertas = alertasAnuncios(b, hoje);
  const porPlat = (["meta", "google"] as const).map((pl) => ({ pl, g: soma(porCampanha.filter((x) => x.c.plataforma === pl), (x) => x.t.gasto) }));
  const porObj = Object.entries(OBJETIVO).map(([k, nome]) => ({ nome, g: soma(porCampanha.filter((x) => x.c.objetivo === k), (x) => x.t.gasto) })).filter((x) => x.g > 0);
  // projeção do mês no ritmo dos últimos 7 dias
  const mes = mesDe(hoje);
  const diasMes = new Date(deISO(hoje).getFullYear(), deISO(hoje).getMonth() + 1, 0).getDate();
  const noMes = totais(b.campanhas.flatMap((c) => c.dias.filter((x) => x.data.startsWith(mes))));
  const ritmo = totais(b.campanhas.flatMap((c) => diasDe(c, periodo(ultimo, 7))));
  const restantes = diasMes - deISO(hoje).getDate() + 1;
  const projReceita = noMes.receita + (ritmo.receita / 7) * restantes;
  const projGasto = noMes.gasto + (ritmo.gasto / 7) * restantes;
  const leitura = [
    `Investimento de ${reais0(t.gasto)} trouxe ${reais0(t.receita)} em vendas: ${reais(d.roas)} para cada R$ 1 ${ta.gasto ? ` (${variacao(d.roas, da.roas) >= 0 ? "acima" : "abaixo"} do período anterior, que foi ${roasTxt(da.roas)})` : ""}.`,
    melhor ? `Melhor campanha: "${melhor.c.nome}", com retorno de ${roasTxt(melhor.d.roas)}.` : "",
    pior && pior !== melhor ? `Campanha que mais pesa: "${pior.c.nome}", com retorno de ${roasTxt(pior.d.roas)}.` : "",
    t.compras ? `Custo por compra de ${reais(d.cpa)} em ${numero(t.compras)} compras.` : "",
    t.gasto ? "" : "Nenhum investimento registrado neste período. Importe a planilha mais recente na tela Anúncios.",
  ].filter((l) => l && (t.gasto > 0 || l.startsWith("Nenhum")));
  const copiar = async () => {
    const txt = [`Relatório ${loja.nome} · ${dataCurta(p.de)} a ${dataCurta(p.ate)}`, "", ...leitura.map((l) => `• ${l}`), "", "Próximos passos:", ...(alertas.length ? alertas.map((a) => `• ${a.titulo}`) : ["• Manter as campanhas e acompanhar o custo por compra."]), "", "Gerado pelo E‑Company 360."].join("\n");
    try {
      await navigator.clipboard.writeText(txt);
      avisar("Resumo copiado. É só colar no WhatsApp ou no e-mail.");
    } catch {
      avisar("Não consegui copiar automaticamente neste navegador.");
    }
  };
  const etapas = [
    { nome: "Impressões", v: t.impressoes },
    { nome: "Cliques no anúncio", v: t.cliques },
    { nome: "Puseram no carrinho", v: t.carrinhos },
    { nome: "Compraram", v: t.compras },
  ];
  return (
    <>
      <Cabecalho
        titulo="Relatório semanal"
        frase={`${loja.nome} · ${dataCurta(p.de)} a ${dataCurta(p.ate)}. ${real ? "Montado sozinho com os resultados importados." : "O mesmo relatório que a E‑Company entrega toda semana, montado sozinho a partir das contas de anúncio e da loja."}`}
        acoes={<><Segmentos rotulo="Período do relatório" valor={qual} mudar={setQual} opcoes={[{ v: "7", r: "Últimos 7 dias" }, { v: "ant", r: "Semana anterior" }, { v: "30", r: "30 dias" }]} /><button className="btn claro" onClick={copiar}><Icone nome="copiar" className="p" />Copiar resumo</button><button className="btn claro" onClick={() => print()}><Icone nome="baixar" className="p" />Salvar em PDF</button></>}
      />
      <Cartao escuro>
        <div className="grade g-2-1">
          <div>
            <span className="etq" style={{ background: "rgba(140,248,208,.14)", color: "var(--mint)" }}>Leitura da semana</span>
            <ul style={{ display: "grid", gap: 10, marginTop: 16 }}>
              {leitura.map((l) => <li key={l} style={{ display: "flex", gap: 10, fontSize: 15.5, lineHeight: 1.5 }}><Icone nome="check" /><span>{l}</span></li>)}
            </ul>
          </div>
          <Kpi heroi rotulo="Retorno do período" valor={roasTxt(d.roas)} det={<span style={{ color: "rgba(255,255,255,.7)" }}>{reais0(t.receita)} em vendas com {reais0(t.gasto)} investidos</span>} />
        </div>
      </Cartao>

      <Secao titulo="Resultados" sub="Comparados com o período anterior de mesmo tamanho">
        <div className="grade g4 kpis">
          <Cartao><Kpi rotulo="Investimento" valor={reais0(t.gasto)} delta={<Delta v={variacao(t.gasto, ta.gasto)} />} /></Cartao>
          <Cartao><Kpi rotulo="Vendas" valor={reais0(t.receita)} delta={<Delta v={variacao(t.receita, ta.receita)} />} /></Cartao>
          <Cartao><Kpi rotulo="Compras" valor={numero(t.compras)} delta={<Delta v={variacao(t.compras, ta.compras)} />} /></Cartao>
          <Cartao><Kpi rotulo="Custo por compra" valor={reais(d.cpa)} delta={<Delta v={variacao(d.cpa, da.cpa)} inverso />} /></Cartao>
        </div>
      </Secao>

      <Secao titulo="Do alcance à ação" sub="Quantas pessoas passaram por cada passo, do anúncio até a compra">
        <Cartao>
          <div className="funil">
            {etapas.map((e, i) => (
              <div className="etapa" key={e.nome}>
                <span className="nome">{e.nome}<small>{i ? `${pct(e.v / (etapas[i - 1].v || 1), i === 1 ? 2 : 1)} do passo anterior` : `${reais(d.cpm)} por mil`}</small></span>
                <span><span className="faixa" style={{ width: `${Math.max(3, Math.min(100, (Math.log10(e.v + 1) / (Math.log10(etapas[0].v + 1) || 1)) * 100))}%` }}>{numero(e.v)}</span></span>
                <span className="perda" style={{ color: "var(--ink-2)" }}>{i === 1 ? reais(d.cpc) : i === 3 ? reais(d.cpa) : ""}</span>
              </div>
            ))}
          </div>
          <p className="sub" style={{ marginTop: 10 }}>Barras em escala logarítmica, para os passos pequenos aparecerem. À direita, o custo de cada clique e de cada compra.</p>
        </Cartao>
      </Secao>

      <Secao titulo="Investimento por campanha">
        <div className="grade g-2-1">
          <Cartao>
            <BarrasH itens={porCampanha.map((x) => ({ nome: x.c.nome, valor: x.t.gasto, det: `retorno ${roasTxt(x.d.roas)}` }))} formato={reais0} />
          </Cartao>
          <Cartao titulo="Divisão do investimento">
            <p className="sub" style={{ margin: "4px 0 10px" }}>Por plataforma</p>
            <Segmentada partes={porPlat.filter((x) => x.g > 0).map((x, i) => ({ nome: PLAT[x.pl], valor: x.g, cor: CORES[i] }))} />
            <p className="sub" style={{ margin: "18px 0 10px" }}>Por objetivo</p>
            <Segmentada partes={porObj.map((x, i) => ({ nome: x.nome, valor: x.g, cor: CORES[i], tinta: i === 3 ? "#3a2a00" : undefined }))} />
          </Cartao>
        </div>
      </Secao>

      <Secao titulo="Dia a dia">
        <Cartao>
          <GraficoLinha rotulos={serie.map((s) => `${dataCurta(s.data)}`)} series={[{ nome: "Vendas", valores: serie.map((s) => s.receita) }, { nome: "Investimento", valores: serie.map((s) => s.gasto), cor: CORES[1] }]} formato={reais0} altura={220} />
        </Cartao>
      </Secao>

      {b.publico.genero.length > 0 && <Secao titulo="Quem comprou" sub="Compras por recorte de público, últimos 30 dias">
        <div className="grade g2">
          <Cartao titulo="Homens e mulheres">
            <Segmentada partes={b.publico.genero.map((g, i) => ({ nome: `${g.rotulo} (${numero(g.compras)} compras)`, valor: g.compras, cor: CORES[i] }))} />
            <p className="sub" style={{ marginTop: 12 }}>{b.publico.genero.map((g) => `${g.rotulo}: ${g.compras ? reais(g.gasto / g.compras) : "—"} por compra`).join(" · ")}</p>
          </Cartao>
          <Cartao titulo="Faixa etária"><BarrasH itens={recortes(b.publico.idade)} formato={(v) => `${numero(v)} compras`} /></Cartao>
          <Cartao titulo="Cidades"><BarrasH itens={recortes(b.publico.cidades)} formato={(v) => `${numero(v)} compras`} /></Cartao>
          <Cartao titulo="Onde o anúncio apareceu"><BarrasH itens={recortes(b.publico.posicionamentos)} formato={(v) => `${numero(v)} compras`} /></Cartao>
        </div>
      </Secao>}

      <Secao titulo="Todas as métricas">
        <Cartao>
          <TabelaMetricas linhas={porCampanha.map((x) => ({ nome: x.c.nome, t: x.t }))} total={t} />
        </Cartao>
      </Secao>

      <Secao titulo="Projeção do mês" sub={`Se o ritmo dos últimos 7 dias continuar até o fim de ${nomeMes(mes)}`}>
        <div className="grade g3">
          <Cartao><Kpi rotulo="Investimento no mês" valor={reais0(projGasto)} det={`${reais0(noMes.gasto)} até agora`} /></Cartao>
          <Cartao><Kpi rotulo="Vendas dos anúncios no mês" valor={reais0(projReceita)} det={`${reais0(noMes.receita)} até agora`} /></Cartao>
          <Cartao><Kpi rotulo="Retorno projetado" valor={roasTxt(projGasto ? projReceita / projGasto : 0)} /></Cartao>
        </div>
      </Secao>

      <Secao titulo="Próximos passos">
        <Cartao>
          <ul className="lista-linhas">
            {(alertas.length ? alertas : [{ campanhaId: "x", tipo: "escalar" as const, titulo: "Manter as campanhas como estão", detalhe: "Nenhuma campanha saiu do padrão nas últimas duas semanas." }]).map((a) => (
              <li key={a.campanhaId + a.tipo} style={{ alignItems: "flex-start" }}>
                <Icone nome={a.tipo === "escalar" ? "setaCima" : "alerta"} />
                <span className="cresce"><b>{a.titulo}</b><span>{a.detalhe}</span></span>
              </li>
            ))}
          </ul>
          {pode("lucro") === "editar" || pode("lucro") === "ver" ? <button className="btn claro pq mt" onClick={() => ir("lucro")}>Ver o lucro da loja no mês <Icone nome="seta" className="p" /></button> : null}
        </Cartao>
      </Secao>
      <p className="sub" style={{ marginTop: 24 }}>{real ? "Relatório gerado pelo sistema com os resultados importados das contas de anúncio." : "Relatório gerado pelo sistema com os dados das contas de anúncio e da loja. Nesta demonstração, empresas e números são fictícios."}</p>
    </>
  );
}

function TabelaMetricas({ linhas, total }: { linhas: { nome: string; t: Totais }[]; total: Totais }) {
  const todas = [...linhas, { nome: "Total", t: total }];
  return (
    <div className="tabela-caixa">
      <table className="tabela" style={{ fontSize: 13 }}>
        <thead>
          <tr>
            <th>Campanha</th>
            {["Investido", "Impressões", "Cliques", "Taxa de clique", "Custo/clique", "Custo/mil", "Conversas", "Carrinhos", "Compras", "Custo/compra", "Vendas", "Retorno"].map((h) => <th key={h} className="dir">{h}</th>)}
          </tr>
        </thead>
        <tbody>
          {todas.map(({ nome, t }) => {
            const d = derivados(t);
            const tot = nome === "Total";
            return (
              <tr key={nome} style={tot ? { fontWeight: 700, background: "#f8f9fc" } : undefined}>
                <td style={{ minWidth: 200 }}>{nome}</td>
                <td className="dir">{reais0(t.gasto)}</td>
                <td className="dir">{numero(t.impressoes)}</td>
                <td className="dir">{numero(t.cliques)}</td>
                <td className="dir">{pct(d.ctr, 2)}</td>
                <td className="dir">{reais(d.cpc)}</td>
                <td className="dir">{reais(d.cpm)}</td>
                <td className="dir">{numero(t.conversas)}</td>
                <td className="dir">{numero(t.carrinhos)}</td>
                <td className="dir">{numero(t.compras)}</td>
                <td className="dir">{t.compras ? reais(d.cpa) : "—"}</td>
                <td className="dir">{reais0(t.receita)}</td>
                <td className="dir">{roasTxt(d.roas)}</td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}
