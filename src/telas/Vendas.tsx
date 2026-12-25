import { useMemo, useState } from "react";
import { useApp } from "../Contexto";
import { dataCurta, dataMedia, numero, pct, reais, reais0, relativo, semAcento, variacao } from "../nucleo/base";
import { anterior, contarGrupos, fichasClientes, funil, GRUPOS, NOME_CANAL, periodo, porCanal, porDiaDaSemana, rankingProdutos, resumoVendas, seriePorDia, type FichaCliente, type Grupo } from "../nucleo/calculos";
import { CADASTROS } from "../nucleo/cadastros";
import type { Cliente, Pixel } from "../nucleo/tipos";
import { AcoesCadastro, BotaoWhats, FormCadastro } from "../ui/Cadastro";
import { Aviso, baixarCsv, Busca, Cabecalho, Cartao, Delta, Etq, Gaveta, Kpi, Segmentos, SeletorPeriodo, Tabela, usePeriodo, type Tom } from "../ui/Comuns";
import { BarrasH, CORES, GraficoColunas, GraficoLinha, Segmentada } from "../ui/Graficos";
import { Icone } from "../ui/Icone";
import { STATUS_PEDIDO } from "./Loja";

export function Vendas() {
  const { b, hoje } = useApp();
  const [dias, setDias] = usePeriodo();
  const p = periodo(hoje, dias);
  const ant = anterior(p);
  const r = resumoVendas(b, p);
  const ra = resumoVendas(b, ant);
  const serie = seriePorDia(b, p);
  const serieAnt = seriePorDia(b, ant);
  const canais = porCanal(b, p);
  const ranking = rankingProdutos(b, p).slice(0, 10);
  const semana = porDiaDaSemana(b, p);
  const melhorDia = semana.reduce((m, x, i) => (x.valor > semana[m].valor ? i : m), 0);
  return (
    <>
      <Cabecalho titulo="Vendas" frase="Tudo o que a loja vendeu, em todos os canais, comparado com o período anterior de mesmo tamanho." acoes={<SeletorPeriodo dias={dias} mudar={setDias} />} />
      <div className="grade g4 kpis">
        <Cartao><Kpi rotulo="Faturamento" valor={reais0(r.faturamento)} delta={<Delta v={variacao(r.faturamento, ra.faturamento)} />} det="contra o período anterior" /></Cartao>
        <Cartao><Kpi rotulo="Pedidos" valor={numero(r.pedidos)} delta={<Delta v={variacao(r.pedidos, ra.pedidos)} />} det={`${r.cancelados} cancelados`} /></Cartao>
        <Cartao><Kpi rotulo="Ticket médio" valor={reais(r.ticket)} delta={<Delta v={variacao(r.ticket, ra.ticket)} />} /></Cartao>
        <Cartao><Kpi rotulo="Clientes novos" valor={numero(r.novos)} delta={<Delta v={variacao(r.novos, ra.novos)} />} det={`${numero(r.recorrentes)} pedidos de quem já comprou`} /></Cartao>
      </div>
      <Cartao className="mt" titulo="Faturamento por dia" sub={`${dataCurta(p.de)} a ${dataCurta(p.ate)}, com o período anterior tracejado`}>
        <GraficoLinha
          rotulos={serie.map((s) => dataCurta(s.data))}
          series={[
            { nome: "Este período", valores: serie.map((s) => s.valor) },
            { nome: "Período anterior", valores: serieAnt.map((s) => s.valor), tracejada: true },
          ]}
          formato={reais0}
          rotuloDica={(i) => `${dataCurta(serie[i].data)} · antes: ${dataCurta(serieAnt[i]?.data ?? serie[i].data)}`}
        />
      </Cartao>
      <div className="grade g2 mt">
        <Cartao titulo="Por canal" sub="Faturamento de cada canal no período">
          <BarrasH itens={canais.map((c) => ({ nome: NOME_CANAL[c.canal], valor: c.faturamento, det: `${c.pedidos} pedidos` }))} formato={reais0} />
          <p className="sub" style={{ marginTop: 14 }}>{canais[0] ? `${NOME_CANAL[canais[0].canal]} responde por ${pct(canais[0].faturamento / (r.faturamento || 1), 0)} do faturamento.` : ""}</p>
        </Cartao>
        <Cartao titulo="Dia da semana" sub={r.pedidos ? `${semana[melhorDia].nome} é o dia mais forte. Bom dia para lançar oferta e subir verba.` : "Sem vendas no período."}>
          <GraficoColunas rotulos={semana.map((s) => s.nome)} valores={semana.map((s) => s.valor)} formato={reais0} destaque={melhorDia} altura={200} />
        </Cartao>
      </div>
      <div className="grade g-2-1 mt">
        <Cartao titulo="Produtos que mais venderam">
          <Tabela
            linhas={ranking}
            chave={(x) => x.produto.id}
            porPagina={10}
            colunas={[
              { id: "p", rotulo: "Produto", render: (x) => <span><b>{x.produto.nome}</b><br /><span className="fraco">{x.produto.categoria}</span></span> },
              { id: "q", rotulo: "Unidades", dir: true, valor: (x) => x.quantidade, render: (x) => numero(x.quantidade) },
              { id: "r", rotulo: "Receita", dir: true, valor: (x) => x.receita, render: (x) => reais0(x.receita) },
              { id: "m", rotulo: "Margem", dir: true, valor: (x) => x.lucro / (x.receita || 1), render: (x) => pct(x.lucro / (x.receita || 1), 0) },
            ]}
          />
        </Cartao>
        <Cartao titulo="Quem comprou" sub="Pedidos de clientes novos e de quem já era cliente">
          <Segmentada partes={[{ nome: "Primeira compra", valor: r.novos, cor: CORES[0] }, { nome: "Já era cliente", valor: r.recorrentes, cor: "#0b2b85" }]} />
          <ul className="lista-linhas" style={{ marginTop: 16 }}>
            <li><span className="cresce">Itens vendidos</span><b className="num">{numero(r.itens)}</b></li>
            <li><span className="cresce">Descontos dados</span><b className="num">{reais0(r.descontos)}</b></li>
            <li><span className="cresce">Margem bruta</span><b className="num">{pct(r.margemBruta, 1)}</b></li>
          </ul>
        </Cartao>
      </div>
    </>
  );
}

export function Funil() {
  const { b, hoje, ir, pode, real } = useApp();
  const [dias, setDias] = usePeriodo();
  const [disp, setDisp] = useState<"todos" | "celular" | "computador">("todos");
  const p = periodo(hoje, dias);
  const f = funil(b, p, disp === "todos" ? undefined : disp);
  const cel = funil(b, p, "celular");
  const comp = funil(b, p, "computador");
  const r = resumoVendas(b, p);
  const ticketSite = r.ticket;
  const etapas = f.etapas;
  const perdas = etapas.slice(1).map((e, i) => ({ id: e.id, perda: etapas[i].valor ? 1 - e.valor / etapas[i].valor : 0 }));
  const pior = perdas.filter((x) => x.id !== "produto").reduce((m, x) => (x.perda > m.perda ? x : m), { id: "", perda: 0 });
  const abandonos = f.carrinho - f.compras;
  const buscasZero = b.buscas.filter((x) => x.resultados === 0).sort((a, z) => z.buscas - a.buscas);
  const diasSerie = useMemo(() => {
    const out: { data: string; cel: number; comp: number }[] = [];
    const porData = new Map<string, { cv: number; cc: number; pv: number; pc: number }>();
    for (const d of b.site) {
      if (d.data < p.de || d.data > p.ate) continue;
      const g = porData.get(d.data) ?? { cv: 0, cc: 0, pv: 0, pc: 0 };
      if (d.dispositivo === "celular") (g.cv += d.visitas), (g.cc += d.compras);
      else (g.pv += d.visitas), (g.pc += d.compras);
      porData.set(d.data, g);
    }
    for (const [data, g] of [...porData].sort()) out.push({ data, cel: g.cv ? g.cc / g.cv : 0, comp: g.pv ? g.pc / g.pv : 0 });
    return out;
  }, [b.site, p.de, p.ate]);
  if (!b.site.length) return <><Cabecalho titulo="Funil do site" acoes={real && <AcoesCadastro cad={CADASTROS.site} />} /><Aviso>{real ? "Aqui aparece em qual passo a loja perde o cliente, da visita à compra. Importe o relatório por dia do Google Analytics (visitas, produto, carrinho, pagamento e compras) ou lance um dia à mão. A leitura automática do site ainda não está ligada." : "Esta loja ainda não tem site ligado ao sistema."}</Aviso></>;
  const nomePior = etapas.find((e) => e.id === pior.id)?.nome.toLowerCase();
  return (
    <>
      <Cabecalho titulo="Funil do site" frase="Cada passo entre a visita e a compra, e em qual deles a loja perde mais gente." acoes={<><Segmentos rotulo="Aparelho" valor={disp} mudar={setDisp} opcoes={[{ v: "todos", r: "Todos" }, { v: "celular", r: "Celular" }, { v: "computador", r: "Computador" }]} /><SeletorPeriodo dias={dias} mudar={setDias} />{real && <AcoesCadastro cad={CADASTROS.site} />}</>} />
      <div className="grade g4 kpis">
        <Cartao><Kpi rotulo="Visitas" valor={numero(f.visitas)} /></Cartao>
        <Cartao><Kpi rotulo="Conversão" valor={pct(f.conversao, 2)} det="visitas que viraram compra" /></Cartao>
        <Cartao><Kpi rotulo="Carrinhos abandonados" valor={numero(abandonos)} det={`cerca de ${reais0(abandonos * ticketSite)} que ficaram no carrinho`} /></Cartao>
        <Cartao><Kpi rotulo="Celular × computador" valor={`${pct(cel.conversao, 2)} × ${pct(comp.conversao, 2)}`} det="conversão em cada aparelho" /></Cartao>
      </div>
      <div className="grade g-2-1 mt">
        <Cartao titulo="Do clique à compra" sub={nomePior ? `O maior vazamento é em "${nomePior}": ${pct(pior.perda, 0)} desistem nesse passo.` : undefined}>
          <div className="funil">
            {etapas.map((e, i) => {
              const perda = i ? perdas[i - 1] : null;
              return (
                <div className={`etapa ${perda && perda.id === pior.id ? "pior" : ""}`} key={e.id}>
                  <span className="nome">{e.nome}<small>{i ? `${pct(e.valor / (etapas[0].valor || 1), 1)} das visitas` : "100%"}</small></span>
                  <span><span className="faixa" style={{ width: `${Math.max(3, (e.valor / (etapas[0].valor || 1)) * 100)}%` }}>{numero(e.valor)}</span></span>
                  <span className="perda">{perda ? `−${pct(perda.perda, 0)}` : ""}</span>
                </div>
              );
            })}
          </div>
        </Cartao>
        <Cartao titulo="O que fazer primeiro">
          <ul className="lista-linhas">
            {cel.conversao < comp.conversao * 0.7 && (
              <li style={{ alignItems: "flex-start" }}>
                <Etq tom="ruim" icone="alerta">Celular</Etq>
                <span className="cresce"><span>No celular a conversão é {pct(1 - cel.conversao / (comp.conversao || 1), 0)} menor. Quase sempre é o checkout: frete que só aparece no fim, cadastro obrigatório ou Pix escondido.</span></span>
              </li>
            )}
            <li style={{ alignItems: "flex-start" }}>
              <Etq tom="azul" icone="envelope">Carrinho</Etq>
              <span className="cresce"><span>{real ? "Ligue na plataforma da loja virtual o lembrete de carrinho abandonado, em 1 hora e em 24 horas, para quem aceitou receber." : "Lembrete de carrinho por e-mail e WhatsApp em 1 hora e em 24 horas, para quem aceitou receber."}</span></span>
            </li>
            {buscasZero.length > 0 && (
              <li style={{ alignItems: "flex-start" }}>
                <Etq tom="atencao" icone="lupa">Busca</Etq>
                <span className="cresce"><span>{buscasZero.length} termos buscados no site não acharam nada. É demanda pronta.</span></span>
              </li>
            )}
          </ul>
          {pode("garimpo") !== "sem-permissao" && buscasZero.length > 0 && <button className="btn claro pq mt" onClick={() => ir("garimpo")}>Ver no garimpo de produtos <Icone nome="seta" className="p" /></button>}
        </Cartao>
      </div>
      <div className="grade g2 mt">
        <Cartao titulo="Conversão por dia" sub="Celular e computador">
          <GraficoLinha rotulos={diasSerie.map((d) => dataCurta(d.data))} series={[{ nome: "Celular", valores: diasSerie.map((d) => d.cel * 100) }, { nome: "Computador", valores: diasSerie.map((d) => d.comp * 100), cor: CORES[1] }]} formato={(v) => `${v.toLocaleString("pt-BR", { maximumFractionDigits: 2 })}%`} area={false} altura={210} />
        </Cartao>
        <Cartao titulo="Buscas no site sem resultado" sub="O cliente procurou e a loja não tinha">
          <ul className="lista-linhas">
            {buscasZero.slice(0, 8).map((x) => (
              <li key={x.termo}>
                <Icone nome="lupa" className="p" />
                <span className="cresce"><b>"{x.termo}"</b><span>última busca {relativo(x.ultima, hoje)}</span></span>
                <b className="num">{numero(x.buscas)} buscas</b>
              </li>
            ))}
          </ul>
          {!buscasZero.length && <p className="sub">Nenhuma busca registrada. Dá para lançar em Garimpo de produtos.</p>}
        </Cartao>
      </div>
    </>
  );
}

/** Quem está no cadastro e ainda não comprou também aparece, num grupo à parte. */
type GrupoTela = Grupo | "sem-compra";
type Ficha = Omit<FichaCliente, "grupo"> & { grupo: GrupoTela };
const SEM_COMPRA = { nome: "Sem compra", frase: "Estão no cadastro e ainda não compraram.", acao: "Apresentar a loja a quem autorizou receber mensagem." };
const infoGrupo = (g: GrupoTela) => (g === "sem-compra" ? SEM_COMPRA : GRUPOS[g]);

const TOM_GRUPO: Record<GrupoTela, Tom> = { campeoes: "bom", fieis: "bom", novos: "azul", promissores: "azul", "em-risco": "atencao", sumidos: "ruim", perdidos: "", "sem-compra": "" };

export function Clientes() {
  const { b, hoje, edita, registrar } = useApp();
  const comCompra = useMemo(() => fichasClientes(b, hoje), [b, hoje]);
  const fichas: Ficha[] = useMemo(() => {
    const ja = new Set(comCompra.map((f) => f.cliente.id));
    return [...comCompra, ...b.clientes.filter((c) => !ja.has(c.id)).map((cliente: Cliente): Ficha => ({ cliente, pedidos: 0, total: 0, primeira: "", ultima: "", diasSem: 0, ciclo: 0, ticket: 0, grupo: "sem-compra" }))];
  }, [comCompra, b.clientes]);
  const grupos = { ...contarGrupos(comCompra), "sem-compra": { n: fichas.length - comCompra.length, total: 0 } };
  const [g, setG] = useState<GrupoTela | "todos">("todos");
  const [q, setQ] = useState("");
  const [aberta, setAberta] = useState<Ficha | null>(null);
  const linhas = fichas.filter((f) => (g === "todos" || f.grupo === g) && (!q || semAcento(f.cliente.nome + f.cliente.telefone + f.cliente.email).includes(semAcento(q))));
  const exportar = () => {
    baixarCsv(`clientes-${b.loja.id}.csv`, [["Nome", "Telefone", "E-mail", "Cidade", "Grupo", "Pedidos", "Total", "Última compra", "Aceita WhatsApp", "Aceita e-mail"], ...linhas.map((f) => [f.cliente.nome, f.cliente.telefone, f.cliente.email, f.cliente.cidade, infoGrupo(f.grupo).nome, f.pedidos, f.total.toFixed(2).replace(".", ","), f.ultima && dataMedia(f.ultima), f.cliente.aceiteWhatsapp ? "sim" : "não", f.cliente.aceiteEmail ? "sim" : "não"])]);
    registrar(`Exportou ${linhas.length} clientes (CSV)`, "clientes");
  };
  return (
    <>
      <Cabecalho titulo="Clientes" frase="A base separada pelo jeito que cada um compra. O sistema refaz os grupos todo dia, e cada grupo tem a ação que funciona melhor." acoes={<AcoesCadastro cad={CADASTROS.clientes} semBaixar>{edita("clientes") && fichas.length > 0 && <button className="btn claro" onClick={exportar}><Icone nome="baixar" className="p" />Baixar lista</button>}</AcoesCadastro>} />
      <div className="grade g4 kpis">
        {(["campeoes", "fieis", "em-risco", "sumidos"] as Grupo[]).map((k) => (
          <Cartao key={k}><Kpi rotulo={GRUPOS[k].nome} valor={numero(grupos[k].n)} det={`${reais0(grupos[k].total)} já comprados`} /></Cartao>
        ))}
      </div>
      <div className="grade g-1-2 mt">
        <Cartao titulo="Grupos">
          <ul className="lista-linhas">
            <li><button className="btn fantasma" style={{ width: "100%", justifyContent: "space-between", fontWeight: g === "todos" ? 750 : 550 }} onClick={() => setG("todos")}>Todos <span className="num">{numero(fichas.length)}</span></button></li>
            {([...Object.keys(GRUPOS), ...(grupos["sem-compra"].n ? ["sem-compra"] : [])] as GrupoTela[]).map((k) => (
              <li key={k} style={{ display: "block" }}>
                <button className="btn fantasma" style={{ width: "100%", justifyContent: "space-between", fontWeight: g === k ? 750 : 550, background: g === k ? "rgba(11,28,67,.06)" : undefined }} onClick={() => setG(k)} aria-pressed={g === k}>
                  <span style={{ display: "inline-flex", gap: 8, alignItems: "center" }}><Etq tom={TOM_GRUPO[k]}>{infoGrupo(k).nome}</Etq></span>
                  <span className="num">{numero(grupos[k].n)}</span>
                </button>
                {g === k && <p className="sub" style={{ padding: "4px 12px 6px" }}>{infoGrupo(k).frase} <b>Ação:</b> {infoGrupo(k).acao}</p>}
              </li>
            ))}
          </ul>
        </Cartao>
        <Cartao titulo={g === "todos" ? "Todos os clientes" : infoGrupo(g).nome} acoes={<Busca valor={q} mudar={setQ} rotulo="Nome, telefone ou e-mail" />}>
          <Tabela
            linhas={linhas}
            chave={(f) => f.cliente.id}
            clicar={setAberta}
            ordemInicial={{ id: "t", desc: true }}
            colunas={[
              { id: "n", rotulo: "Cliente", valor: (f) => f.cliente.nome, render: (f) => <span><b>{f.cliente.nome}</b><br /><span className="fraco">{f.cliente.cidade}{f.cliente.tipo === "empresa" ? " · empresa" : ""}</span></span> },
              { id: "g", rotulo: "Grupo", valor: (f) => f.grupo, render: (f) => <Etq tom={TOM_GRUPO[f.grupo]}>{infoGrupo(f.grupo).nome}</Etq> },
              { id: "p", rotulo: "Pedidos", dir: true, valor: (f) => f.pedidos, render: (f) => f.pedidos },
              { id: "t", rotulo: "Total", dir: true, valor: (f) => f.total, render: (f) => reais0(f.total) },
              { id: "u", rotulo: "Última compra", valor: (f) => f.ultima, render: (f) => <span className="fraco">{f.ultima ? relativo(f.ultima, hoje) : "ainda não"}</span> },
            ]}
          />
        </Cartao>
      </div>
      {aberta && <ClienteGaveta f={aberta} fechar={() => setAberta(null)} />}
    </>
  );
}

function ClienteGaveta({ f, fechar }: { f: Ficha; fechar: () => void }) {
  const { b, hoje, edita, loja, real } = useApp();
  const [editar, setEditar] = useState(false);
  const pedidos = b.pedidos.filter((p) => p.clienteId === f.cliente.id).slice().reverse();
  const c = f.cliente;
  if (editar) return <FormCadastro cad={CADASTROS.clientes} item={c} fechar={fechar} />;
  return (
    <Gaveta
      titulo={c.nome}
      sub={[c.cidade, `cliente desde ${dataMedia(c.criadoEm)}`, c.origem && `veio por ${c.origem}`].filter(Boolean).join(" · ")}
      fechar={fechar}
      pe={edita("clientes") ? <><button className="btn claro" onClick={() => setEditar(true)}>Editar cadastro</button>{real && <BotaoWhats tel={c.telefone} texto={`Oi, ${c.nome.split(" ")[0]}! Aqui é da ${loja.nome}.`} classe="btn menta" />}</> : undefined}
    >
      <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
        <Etq tom={TOM_GRUPO[f.grupo]}>{infoGrupo(f.grupo).nome}</Etq>
        <Etq tom={c.aceiteWhatsapp ? "bom" : ""} icone={c.aceiteWhatsapp ? "check" : "x"}>WhatsApp</Etq>
        <Etq tom={c.aceiteEmail ? "bom" : ""} icone={c.aceiteEmail ? "check" : "x"}>E-mail</Etq>
        {c.tags.map((t) => <Etq key={t}>{t}</Etq>)}
      </div>
      <div className="grade g3">
        <Kpi rotulo="Pedidos" valor={f.pedidos} />
        <Kpi rotulo="Total" valor={reais0(f.total)} />
        <Kpi rotulo="Ticket" valor={reais0(f.ticket)} />
      </div>
      <p className="sub">{f.pedidos > 1 && `Costuma voltar a cada ${f.ciclo} dias. `}{f.ultima && `Última compra ${relativo(f.ultima, hoje)}. `}<b>Próxima ação:</b> {infoGrupo(f.grupo).acao}</p>
      <ul className="lista-linhas">
        <li><span className="cresce">Telefone</span><span>{c.telefone || "não informado"}</span></li>
        <li><span className="cresce">E-mail</span><span>{c.email || "não informado"}</span></li>
      </ul>
      {pedidos.length > 0 && <div>
        <h3 style={{ fontSize: 15, marginBottom: 6 }}>Pedidos</h3>
        <ul className="lista-linhas">
          {pedidos.slice(0, 12).map((p) => (
            <li key={p.id}>
              <span className="cresce"><b>#{p.numero} · {reais(p.total)}</b><span>{dataMedia(p.data)} · {NOME_CANAL[p.canal]} · {p.itens.length} {p.itens.length === 1 ? "item" : "itens"}</span></span>
              <Etq tom={STATUS_PEDIDO[p.status].tom}>{STATUS_PEDIDO[p.status].nome}</Etq>
            </li>
          ))}
        </ul>
      </div>}
    </Gaveta>
  );
}

const STATUS_PIXEL: Record<Pixel["status"], { nome: string; tom: Tom; icone: string }> = {
  ok: { nome: "Funcionando", tom: "bom", icone: "check" },
  atencao: { nome: "Com problema", tom: "atencao", icone: "alerta" },
  parado: { nome: "Parado", tom: "ruim", icone: "x" },
};
const NOME_PLATAFORMA: Record<Pixel["plataforma"], string> = { meta: "Meta (Facebook e Instagram)", ga4: "Google Analytics 4", "google-ads": "Google Ads", tiktok: "TikTok" };

export function Rastreamento() {
  const { b, edita, real } = useApp();
  const [editar, setEditar] = useState<Pixel | null>(null);
  if (!b.pixels.length) return <><Cabecalho titulo="Pixels e rastreamento" acoes={real && <AcoesCadastro cad={CADASTROS.pixels} />} /><Aviso>{real ? "Registre aqui cada ferramenta de medição da loja (Pixel da Meta, Google Analytics, Google Ads, TikTok), a situação e o que precisa arrumar. A conferência automática com as plataformas ainda não está ligada." : "Esta loja ainda não tem site ligado ao sistema."}</Aviso></>;
  const comProblema = b.pixels.filter((x) => x.status !== "ok");
  return (
    <>
      <Cabecalho titulo="Pixels e rastreamento" frase={`Se as plataformas de anúncio não contam a venda certo, otimizam para o público errado.${real ? " Aqui fica a situação de cada ferramenta e o que falta arrumar." : " Aqui o sistema compara o que aconteceu no site com o que cada plataforma recebeu."}`} acoes={real && <AcoesCadastro cad={CADASTROS.pixels} />} />
      {comProblema.length > 0 && <Aviso amarelo icone="alerta">{comProblema.length} {comProblema.length === 1 ? "ferramenta precisa" : "ferramentas precisam"} de atenção. A E‑Company corrige na conta de anúncios e no site; o dono só precisa liberar o acesso.</Aviso>}
      <div className="grade g2">
        {b.pixels.map((x) => {
          const st = STATUS_PIXEL[x.status];
          return (
            <Cartao key={x.id} titulo={x.nome} sub={[NOME_PLATAFORMA[x.plataforma], x.identificador].filter(Boolean).join(" · ")} acoes={<Etq tom={st.tom} icone={st.icone}>{st.nome}</Etq>}>
              {!real && <p className="sub">{x.ultimoEvento === "nunca" ? "Nenhum evento recebido" : `Último evento ${x.ultimoEvento}`}{x.qualidade !== undefined ? ` · qualidade da correspondência ${x.qualidade.toLocaleString("pt-BR")} de 10` : ""}</p>}
              {x.eventos.length > 0 && <div className="tabela-caixa" style={{ marginTop: 12 }}>
                <table className="tabela">
                  <thead><tr><th>Evento (ontem)</th><th className="dir">No site</th><th className="dir">Na plataforma</th><th className="dir">Diferença</th></tr></thead>
                  <tbody>
                    {x.eventos.map((e) => {
                      const d = e.site ? e.plataforma / e.site - 1 : 0;
                      const ruim = Math.abs(d) > 0.15;
                      return (
                        <tr key={e.nome}>
                          <td>{e.nome}</td>
                          <td className="dir">{numero(e.site)}</td>
                          <td className="dir">{numero(e.plataforma)}</td>
                          <td className="dir">{ruim ? <Etq tom="atencao" icone="alerta">{d > 0 ? "+" : ""}{pct(d, 0)}</Etq> : <span className="fraco">{d > 0 ? "+" : ""}{pct(d, 0)}</span>}</td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>}
              {real && !x.problemas.length && <p className="sub">Nada anotado para arrumar.</p>}
              {real && edita("rastreamento") && <button className="btn claro pq" style={{ marginTop: 10 }} onClick={() => setEditar(x)}>Editar</button>}
              {x.problemas.length > 0 && (
                <ul style={{ marginTop: 12, display: "grid", gap: 6 }}>
                  {x.problemas.map((pr) => <li key={pr} style={{ display: "flex", gap: 8, fontSize: 14 }}><Icone nome="alerta" className="p" /><span>{pr}</span></li>)}
                </ul>
              )}
            </Cartao>
          );
        })}
      </div>
      {editar && <FormCadastro cad={CADASTROS.pixels} item={editar} fechar={() => setEditar(null)} />}
      {!real && <Cartao className="mt" titulo="O que o sistema confere todo dia">
        <ul className="grade g2" style={{ display: "grid" }}>
          {["Se cada ferramenta recebeu eventos nas últimas 24 horas", "Compra no site contra compra na plataforma (diferença acima de 15% vira alerta)", "Evento de compra com valor e moeda", "Dados de correspondência (e-mail e telefone criptografados) só de quem aceitou os cookies", "Eventos em dobro, que inflam o resultado dos anúncios", "Parâmetros de campanha (UTM) chegando no Analytics"].map((t) => (
            <li key={t} style={{ display: "flex", gap: 8, fontSize: 14 }}><Icone nome="check" className="p" /><span>{t}</span></li>
          ))}
        </ul>
      </Cartao>}
    </>
  );
}
