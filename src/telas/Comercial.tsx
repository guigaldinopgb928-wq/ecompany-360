import { useMemo, useState } from "react";
import { useApp } from "../Contexto";
import { dataCurta, dataMedia, diasEntre, nomeDia, numero, numero1, pct, reais0, relativo, semAcento, soma, somarDias } from "../nucleo/base";
import { CADASTROS } from "../nucleo/cadastros";
import { cliente } from "../nucleo/calculos";
import * as repo from "../nucleo/repo";
import type { Agendamento, EmpresaProspectada, Lead } from "../nucleo/tipos";
import { AcoesCadastro, BotaoWhats, FormCadastro } from "../ui/Cadastro";
import { Aviso, Cabecalho, Cartao, Chave, Etq, Gaveta, Kpi, Segmentos, Tabela, type Tom } from "../ui/Comuns";
import { Icone } from "../ui/Icone";

// ---------- leads e follow-up ----------

const ETAPAS: { id: Lead["etapa"]; nome: string }[] = [
  { id: "novo", nome: "Novo" },
  { id: "conversando", nome: "Conversando" },
  { id: "orcamento", nome: "Orçamento enviado" },
  { id: "negociacao", nome: "Negociação" },
  { id: "ganho", nome: "Fechou" },
  { id: "perdido", nome: "Perdido" },
];
const NOME_ETAPA = Object.fromEntries(ETAPAS.map((e) => [e.id, e.nome])) as Record<Lead["etapa"], string>;
const PESO_ORIGEM: Record<string, number> = { Indicação: 20, WhatsApp: 15, "Anúncio de conversas": 12, Site: 12, "Formulário do Instagram": 8 };

/** Nota de 0 a 100 calculada por regras: valor, origem, tempo e o que a pessoa escreveu. */
export function notaLead(l: Lead, maxValor: number, hoje: string) {
  let n = (l.valor / (maxValor || 1)) * 35;
  n += PESO_ORIGEM[l.origem] ?? 8;
  const idade = diasEntre(l.criadoEm, hoje);
  n += idade <= 3 ? 20 : idade <= 10 ? 12 : idade <= 30 ? 6 : 0;
  if (/orçamento|quantidade|unidades|empresa|urgente|até o dia|para o dia|\d{2,}/i.test(l.texto)) n += 15;
  if (l.empresa) n += 10;
  if (l.etapa === "orcamento") n += 5;
  if (l.etapa === "negociacao") n += 10;
  return Math.round(Math.min(100, n));
}
const temperatura = (n: number): { nome: string; tom: Tom } => (n >= 70 ? { nome: "quente", tom: "ruim" } : n >= 45 ? { nome: "morno", tom: "atencao" } : { nome: "frio", tom: "azul" });

function mensagemFollowup(l: Lead, loja: string) {
  const nome = l.nome.split(" ")[0];
  if (l.etapa === "novo") return `Oi, ${nome}! Aqui é da ${loja}. ${l.texto ? `Vi sua mensagem sobre "${l.texto.slice(0, 60)}${l.texto.length > 60 ? "…" : ""}". ` : "Recebi o seu contato. "}Para te mandar o orçamento certinho: para quando você precisa?`;
  if (l.etapa === "orcamento") return `Oi, ${nome}! Conseguiu ver o orçamento que te mandei? Se quiser, ajusto quantidade ou prazo.`;
  if (l.etapa === "negociacao") return `${nome}, consegui uma condição melhor para fechar ainda esta semana. Posso te mandar?`;
  return `Oi, ${nome}! Passando para saber se ficou alguma dúvida. Estou por aqui.`;
}

export function Leads() {
  const { b, hoje, loja, edita, avisar, registrar, real } = useApp();
  const [aberto, setAberto] = useState<Lead | null>(null);
  const maxValor = Math.max(...b.leads.map((l) => l.valor), 1);
  const ativos = b.leads.filter((l) => l.etapa !== "ganho" && l.etapa !== "perdido");
  const doDia = ativos.filter((l) => l.proximoContato && l.proximoContato <= hoje).sort((a, z) => notaLead(z, maxValor, hoje) - notaLead(a, maxValor, hoje));
  const ganhos = b.leads.filter((l) => l.etapa === "ganho");
  const fechados = b.leads.filter((l) => l.etapa === "ganho" || l.etapa === "perdido");
  const feito = (l: Lead) => {
    repo.alterar(loja.id, "leads", l.id, { followups: l.followups + 1, ultimoContato: hoje, proximoContato: somarDias(hoje, 3) });
    registrar(`Follow-up com ${l.nome} (${NOME_ETAPA[l.etapa]})`, "leads");
    avisar(`Follow-up registrado. Próximo contato com ${l.nome.split(" ")[0]} em 3 dias.`);
  };
  return (
    <>
      <Cabecalho titulo="Leads e follow-up" frase="Quem pediu orçamento, a nota de cada um e com quem falar hoje. O sistema lembra do retorno para nenhuma venda esfriar por esquecimento." acoes={<AcoesCadastro cad={CADASTROS.leads} />} />
      <div className="grade g4 kpis">
        <Cartao><Kpi rotulo="Em aberto" valor={numero(ativos.length)} det={`${reais0(soma(ativos, (l) => l.valor))} em propostas`} /></Cartao>
        <Cartao><Kpi rotulo="Falar hoje" valor={numero(doDia.length)} det="retornos vencidos ou de hoje" /></Cartao>
        <Cartao><Kpi rotulo="Fecharam" valor={numero(ganhos.length)} det={reais0(soma(ganhos, (l) => l.valor))} /></Cartao>
        <Cartao><Kpi rotulo="Taxa de fechamento" valor={pct(fechados.length ? ganhos.length / fechados.length : 0, 0)} det="dos que já tiveram resposta final" /></Cartao>
      </div>
      <Cartao className="mt" titulo="Com quem falar hoje" sub="Ordenado pela nota: quem tem mais chance de fechar vem primeiro">
        {!doDia.length && <p className="sub">Nenhum retorno para hoje.</p>}
        <ul>
          {doDia.slice(0, 8).map((l, i) => {
            const n = notaLead(l, maxValor, hoje);
            const t = temperatura(n);
            return (
              <li className="tarefa" key={l.id}>
                <span className="bola" style={{ fontWeight: 800, fontSize: 14 }}>{n}</span>
                <div>
                  <b>{l.nome}{l.empresa ? ` · ${l.empresa}` : ""}</b> <Etq tom={t.tom}>{t.nome}</Etq>
                  <p>{NOME_ETAPA[l.etapa]} · {reais0(l.valor)} · {l.origem} · último contato {relativo(l.ultimoContato, hoje)}</p>
                  {i < 3 || real ? <p style={{ marginTop: 8, fontSize: 13.5, background: "#f3f6ff", padding: "8px 10px", borderRadius: 10, color: "var(--ink)" }}><b>Mensagem sugerida:</b> {mensagemFollowup(l, loja.nome)}</p> : <p>{l.texto && `"${l.texto.length > 90 ? l.texto.slice(0, 88) + "…" : l.texto}"`}</p>}
                </div>
                <div className="botoes">
                  {edita("leads") && (real ? <BotaoWhats tel={l.telefone} texto={mensagemFollowup(l, loja.nome)} aoAbrir={() => feito(l)} /> : <button className="btn menta pq" onClick={() => feito(l)}>Feito</button>)}
                  {real && edita("leads") && <button className="btn claro pq" onClick={() => feito(l)}>Já falei</button>}
                  <button className="btn fantasma pq" onClick={() => setAberto(l)}>Abrir</button>
                </div>
              </li>
            );
          })}
        </ul>
      </Cartao>
      <Cartao className="mt" titulo="Funil de vendas" sub="Toque num card para mudar a etapa">
        <div className="quadro">
          {ETAPAS.map((e) => {
            const ls = b.leads.filter((l) => l.etapa === e.id).sort((a, z) => notaLead(z, maxValor, hoje) - notaLead(a, maxValor, hoje));
            return (
              <div className="coluna" key={e.id}>
                <div className="coluna-cab"><b>{e.nome}</b><span className="num">{ls.length} · {reais0(soma(ls, (l) => l.valor))}</span></div>
                {ls.slice(0, 8).map((l) => {
                  const n = notaLead(l, maxValor, hoje);
                  return (
                    <button key={l.id} className="card-lead" onClick={() => setAberto(l)}>
                      <span style={{ display: "flex", justifyContent: "space-between", gap: 6 }}><b>{l.nome}</b><span title={`Nota ${n}, ${temperatura(n).nome}`}><Etq tom={temperatura(n).tom}>{n}</Etq></span></span>
                      <span className="fraco">{reais0(l.valor)} · {l.origem}</span>
                    </button>
                  );
                })}
                {ls.length > 8 && <span className="fraco" style={{ padding: "4px 6px" }}>+{ls.length - 8}</span>}
              </div>
            );
          })}
        </div>
      </Cartao>
      {aberto && <LeadGaveta l={b.leads.find((x) => x.id === aberto.id) ?? aberto} maxValor={maxValor} fechar={() => setAberto(null)} />}
    </>
  );
}

function LeadGaveta({ l, maxValor, fechar }: { l: Lead; maxValor: number; fechar: () => void }) {
  const { hoje, loja, edita, avisar, registrar, real } = useApp();
  const [editar, setEditar] = useState(false);
  const [etapa, setEtapa] = useState(l.etapa);
  const [motivo, setMotivo] = useState(l.motivo ?? "Preço");
  const n = notaLead(l, maxValor, hoje);
  const salvar = () => {
    repo.alterar(loja.id, "leads", l.id, { etapa, motivo: etapa === "perdido" ? motivo : undefined, proximoContato: etapa === "ganho" || etapa === "perdido" ? undefined : l.proximoContato ?? somarDias(hoje, 2), ultimoContato: hoje });
    registrar(`Lead ${l.nome}: ${NOME_ETAPA[l.etapa]} → ${NOME_ETAPA[etapa]}`, "leads");
    avisar(etapa === "ganho" ? `Venda fechada com ${l.nome.split(" ")[0]}.` : "Lead atualizado.");
    fechar();
  };
  if (editar) return <FormCadastro cad={CADASTROS.leads} item={l} fechar={fechar} />;
  return (
    <Gaveta titulo={l.nome} sub={`${l.empresa ? `${l.empresa} · ` : ""}${l.telefone ? `${l.telefone} · ` : ""}chegou ${relativo(l.criadoEm, hoje)} por ${l.origem}`} fechar={fechar} pe={edita("leads") ? <><button className="btn claro" style={{ marginRight: "auto" }} onClick={() => setEditar(true)}>Editar cadastro</button><button className="btn menta" onClick={salvar}>Salvar</button></> : undefined}>
      <div style={{ display: "flex", gap: 10, alignItems: "center" }}><Kpi rotulo="Nota do lead" valor={n} /><Etq tom={temperatura(n).tom}>{temperatura(n).nome}</Etq></div>
      <p className="sub">Nota calculada pelo sistema com o valor do pedido, a origem, há quanto tempo chegou e o que a pessoa escreveu.</p>
      <Cartao><p className="sub">O que a pessoa pediu</p><p style={{ fontSize: 15 }}>{l.texto ? `"${l.texto}"` : "Nada anotado."}</p><p className="sub" style={{ marginTop: 8 }}>Valor estimado: {reais0(l.valor)} · {l.followups} follow-ups · último contato {dataMedia(l.ultimoContato)}</p></Cartao>
      <label className="campo">Etapa<select value={etapa} onChange={(e) => setEtapa(e.target.value as Lead["etapa"])} disabled={!edita("leads")}>{ETAPAS.map((e) => <option key={e.id} value={e.id}>{e.nome}</option>)}</select></label>
      {etapa === "perdido" && <label className="campo">Motivo<select value={motivo} onChange={(e) => setMotivo(e.target.value)}>{["Preço", "Comprou em outro lugar", "Parou de responder", "Prazo de entrega", "Outro"].map((m) => <option key={m}>{m}</option>)}</select></label>}
      <div><p className="sub" style={{ marginBottom: 6 }}>Próxima mensagem sugerida</p><p style={{ fontSize: 14.5, background: "#f3f6ff", padding: "10px 12px", borderRadius: 12 }}>{mensagemFollowup(l, loja.nome)}</p>{real && edita("leads") && <div style={{ marginTop: 10 }}><BotaoWhats tel={l.telefone} texto={mensagemFollowup(l, loja.nome)} aoAbrir={() => { repo.alterar(loja.id, "leads", l.id, { followups: l.followups + 1, ultimoContato: hoje, proximoContato: somarDias(hoje, 3) }); registrar(`Follow-up com ${l.nome} (${NOME_ETAPA[l.etapa]})`, "leads"); }} /></div>}</div>
    </Gaveta>
  );
}

// ---------- prospecção ----------

const STATUS_PR: Record<EmpresaProspectada["status"], { nome: string; tom: Tom }> = { nova: { nome: "Nova", tom: "azul" }, abordada: { nome: "Abordada", tom: "" }, respondeu: { nome: "Respondeu", tom: "atencao" }, reuniao: { nome: "Reunião", tom: "bom" }, cliente: { nome: "Virou cliente", tom: "bom" }, descartada: { nome: "Descartada", tom: "" } };

function abordagem(e: EmpresaProspectada, loja: string, segmento: string) {
  const gancho = !e.temSite ? "Vi que vocês ainda não têm site, e muita gente procura pelo Google antes de chamar." : !e.avaliacoes ? `Conheci o trabalho de vocês pela internet.` : e.avaliacoes < 30 ? `Vi o ${e.nome} no Google Maps, com nota ${numero1(e.nota)}.` : `Vi as ${e.avaliacoes} avaliações do ${e.nome} no Google, parabéns pelo trabalho.`;
  return `Bom dia! Aqui é da ${loja}${segmento ? `, de ${segmento.toLowerCase()}` : ""}. ${gancho} Atendemos ${e.categoria.toLowerCase() === "empresa" ? "empresas" : e.categoria.toLowerCase()} da região com condição de parceiro. Posso mandar o catálogo com os preços para empresa?`;
}

export function Prospeccao() {
  const { b, loja, edita, avisar, registrar, real } = useApp();
  const [editar, setEditar] = useState<EmpresaProspectada | null>(null);
  const [filtro, setFiltro] = useState<"novas" | "andamento" | "todas">("novas");
  const [q, setQ] = useState("");
  const [aberta, setAberta] = useState<EmpresaProspectada | null>(null);
  const lista = b.prospeccao.filter((e) => (filtro === "novas" ? e.status === "nova" : filtro === "andamento" ? ["abordada", "respondeu", "reuniao"].includes(e.status) : true) && (!q || semAcento(e.nome + e.categoria + e.bairro).includes(semAcento(q))));
  const mudar = (e: EmpresaProspectada, status: EmpresaProspectada["status"]) => {
    repo.alterar(loja.id, "prospeccao", e.id, { status });
    registrar(`Prospecção ${e.nome}: ${STATUS_PR[status].nome.toLowerCase()}`, "prospeccao");
    avisar(`${e.nome}: ${STATUS_PR[status].nome.toLowerCase()}.`);
    setAberta({ ...e, status });
  };
  return (
    <>
      <Cabecalho titulo="Prospecção" frase={`Empresas da região para vender no atacado, com nota, avaliações e presença na internet. A abordagem vem pronta e personalizada para cada uma.`} acoes={<AcoesCadastro cad={CADASTROS.prospeccao} />} />
      {real ? <Aviso>Cadastre ou importe a lista de empresas. A mensagem de cada uma já sai escrita e abre no WhatsApp, uma por vez: quem envia é você. A busca automática no Google Maps depende de uma chave paga do Google e ainda não está ligada. A abordagem é para o contato comercial da empresa, nunca para pessoa física.</Aviso> : <Aviso>Busca desta loja: "{b.prospeccao[0]?.busca}". Na implantação, a lista vem do Google Maps pela API oficial do Google, que cobra por busca. Nesta demonstração as empresas são fictícias. A abordagem é sempre para o contato comercial da empresa, nunca para pessoa física.</Aviso>}
      <div className="grade g4 kpis">
        <Cartao><Kpi rotulo={real ? "Empresas na lista" : "Empresas encontradas"} valor={b.prospeccao.length} /></Cartao>
        <Cartao><Kpi rotulo="Sem site" valor={b.prospeccao.filter((e) => !e.temSite).length} det="abordagem pelo Google" /></Cartao>
        <Cartao><Kpi rotulo="Em conversa" valor={b.prospeccao.filter((e) => ["abordada", "respondeu", "reuniao"].includes(e.status)).length} /></Cartao>
        <Cartao><Kpi rotulo="Viraram cliente" valor={b.prospeccao.filter((e) => e.status === "cliente").length} /></Cartao>
      </div>
      <Cartao className="mt" titulo="Empresas" acoes={<div style={{ display: "flex", gap: 10, flexWrap: "wrap" }}><label className="busca"><Icone nome="busca" className="p" /><span className="oculto">Buscar</span><input type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Nome, tipo ou bairro" /></label><Segmentos rotulo="Filtro" valor={filtro} mudar={setFiltro} opcoes={[{ v: "novas", r: "Novas" }, { v: "andamento", r: "Em conversa" }, { v: "todas", r: "Todas" }]} /></div>}>
        <Tabela
          linhas={lista}
          chave={(e) => e.id}
          clicar={setAberta}
          ordemInicial={{ id: "a", desc: true }}
          colunas={[
            { id: "n", rotulo: "Empresa", valor: (e) => e.nome, render: (e) => <span><b>{e.nome}</b><br /><span className="fraco">{[e.categoria, e.bairro || e.cidade].filter(Boolean).join(" · ")}</span></span> },
            { id: "a", rotulo: "Google", dir: true, valor: (e) => e.avaliacoes, render: (e) => (e.avaliacoes ? <span>★ {numero1(e.nota)} <span className="fraco">({e.avaliacoes})</span></span> : "—") },
            { id: "s", rotulo: "Internet", render: (e) => <span style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>{e.temSite ? <Etq>site</Etq> : <Etq tom="atencao">sem site</Etq>}{e.instagram ? <Etq>Instagram</Etq> : null}</span> },
            { id: "st", rotulo: "Status", valor: (e) => e.status, render: (e) => <Etq tom={STATUS_PR[e.status].tom}>{STATUS_PR[e.status].nome}</Etq> },
          ]}
        />
      </Cartao>
      {aberta && (
        <Gaveta titulo={aberta.nome} sub={[aberta.categoria, [aberta.bairro, aberta.cidade].filter(Boolean).join(", "), aberta.avaliacoes > 0 && `★ ${numero1(aberta.nota)} em ${aberta.avaliacoes} avaliações`, real && aberta.telefone].filter(Boolean).join(" · ")} fechar={() => setAberta(null)} pe={edita("prospeccao") ? <>{real && <button className="btn claro" style={{ marginRight: "auto" }} onClick={() => (setEditar(aberta), setAberta(null))}>Editar</button>}{aberta.status === "nova" && <button className="btn menta" onClick={() => mudar(aberta, "abordada")}>Marcar como abordada</button>}{aberta.status === "abordada" && <button className="btn menta" onClick={() => mudar(aberta, "respondeu")}>Respondeu</button>}{aberta.status === "respondeu" && <button className="btn menta" onClick={() => mudar(aberta, "reuniao")}>Marcou reunião</button>}{aberta.status === "reuniao" && <button className="btn menta" onClick={() => mudar(aberta, "cliente")}>Virou cliente</button>}{aberta.status !== "descartada" && aberta.status !== "cliente" && <button className="btn fantasma" onClick={() => mudar(aberta, "descartada")}>Descartar</button>}</> : undefined}>
          <Etq tom={STATUS_PR[aberta.status].tom}>{STATUS_PR[aberta.status].nome}</Etq>
          <div><p className="sub" style={{ marginBottom: 6 }}>Abordagem pronta</p><p style={{ fontSize: 14.5, background: "#f3f6ff", padding: "10px 12px", borderRadius: 12 }}>{abordagem(aberta, loja.nome, loja.segmento)}</p>{real && edita("prospeccao") && aberta.status === "nova" && <div style={{ marginTop: 10 }}><BotaoWhats tel={aberta.telefone ?? ""} texto={abordagem(aberta, loja.nome, loja.segmento)} aoAbrir={() => mudar(aberta, "abordada")} /></div>}</div>
          <p className="sub">{real ? "Sem resposta em 3 dias, vale um segundo contato, e só. Insistir queima a marca." : "Se não responder em 3 dias, o sistema sugere um segundo contato. Depois disso, a empresa sai da lista: insistir queima a marca."}</p>
        </Gaveta>
      )}
      {editar && <FormCadastro cad={CADASTROS.prospeccao} item={editar} fechar={() => setEditar(null)} />}
    </>
  );
}

// ---------- agenda ----------

const STATUS_AG: Record<Agendamento["status"], { nome: string; tom: Tom }> = { marcado: { nome: "Marcado", tom: "azul" }, confirmado: { nome: "Confirmado", tom: "bom" }, feito: { nome: "Feito", tom: "" }, faltou: { nome: "Faltou", tom: "ruim" }, remarcar: { nome: "Remarcar", tom: "atencao" } };

export function Agenda() {
  const { b, hoje, loja, edita, avisar, registrar, real } = useApp();
  const [editar, setEditar] = useState<Agendamento | null>(null);
  const [ver, setVer] = useState<"proximos" | "passados">("proximos");
  const lista = b.agenda.filter((a) => (ver === "proximos" ? a.data >= hoje : a.data < hoje)).sort((a, z) => ((a.data + a.hora < z.data + z.hora ? -1 : 1) * (ver === "proximos" ? 1 : -1)));
  const dias = useMemo(() => [...new Set(lista.map((a) => a.data))], [lista]);
  const semana = b.agenda.filter((a) => a.data >= hoje && a.data <= somarDias(hoje, 6));
  const passados7 = b.agenda.filter((a) => a.data < hoje && a.data >= somarDias(hoje, -7));
  const mudar = (a: Agendamento, dados: Partial<Agendamento>, msg: string) => {
    repo.alterar(loja.id, "agenda", a.id, dados);
    registrar(`Agenda: ${a.tipo} com ${cliente(b, a.clienteId)?.nome} (${msg})`, "agenda");
    avisar(msg);
  };
  return (
    <>
      <Cabecalho titulo="Agenda" frase={real ? "Retiradas, visitas e atendimentos marcados, com o lembrete de cada cliente já escrito para abrir no WhatsApp." : "Retiradas, visitas e atendimentos marcados. O cliente recebe o lembrete na véspera e confirma pelo WhatsApp."} acoes={<AcoesCadastro cad={CADASTROS.agenda}><Segmentos rotulo="Período" valor={ver} mudar={setVer} opcoes={[{ v: "proximos", r: "Próximos" }, { v: "passados", r: "Passados" }]} /></AcoesCadastro>} />
      <div className="grade g4 kpis">
        <Cartao><Kpi rotulo="Hoje" valor={b.agenda.filter((a) => a.data === hoje).length} /></Cartao>
        <Cartao><Kpi rotulo="Próximos 7 dias" valor={semana.length} /></Cartao>
        <Cartao><Kpi rotulo="Confirmados" valor={pct(semana.length ? semana.filter((a) => a.status === "confirmado").length / semana.length : 0, 0)} det="dos próximos 7 dias" /></Cartao>
        <Cartao><Kpi rotulo="Faltas" valor={passados7.filter((a) => a.status === "faltou").length} det="últimos 7 dias" /></Cartao>
      </div>
      <div className="grade mt">
        {dias.map((d) => (
          <Cartao key={d} titulo={`${nomeDia(d)}, ${dataCurta(d)}`} sub={relativo(d, hoje)}>
            <ul className="lista-linhas">
              {lista.filter((a) => a.data === d).map((a) => (
                <li key={a.id} style={{ flexWrap: "wrap" }}>
                  <b className="num" style={{ width: 52 }}>{a.hora}</b>
                  <span className="cresce" style={{ minWidth: 200 }}><b>{a.tipo}</b><span>{cliente(b, a.clienteId)?.nome} · {a.duracao} min{a.lembrete && !real ? " · lembrete ligado" : ""}</span></span>
                  <Etq tom={STATUS_AG[a.status].tom}>{STATUS_AG[a.status].nome}</Etq>
                  {edita("agenda") && (
                    <span style={{ display: "flex", gap: 6, alignItems: "center" }}>
                      {ver === "proximos" && a.status === "marcado" && <button className="btn claro pq" onClick={() => mudar(a, { status: "confirmado" }, "Confirmado")}>Confirmar</button>}
                      {(a.data === hoje || ver === "passados") && a.status !== "feito" && <button className="btn claro pq" onClick={() => mudar(a, { status: "feito" }, "Marcado como feito")}>Feito</button>}
                      {(a.data === hoje || ver === "passados") && a.status !== "faltou" && a.status !== "feito" && <button className="btn fantasma pq" onClick={() => mudar(a, { status: "faltou" }, real ? "Marcado como falta." : "Marcado como falta. O sistema oferece um novo horário ao cliente.")}>Faltou</button>}
                      {real && ver === "proximos" && <BotaoWhats tel={cliente(b, a.clienteId)?.telefone ?? ""} rotulo="Lembrar" classe="btn claro pq" texto={`Oi, ${cliente(b, a.clienteId)?.nome.split(" ")[0] ?? ""}! Passando para confirmar: ${a.tipo} ${a.data === hoje ? "hoje" : `no dia ${dataCurta(a.data)}`}, às ${a.hora}, na ${loja.nome}. Pode confirmar?`} />}
                      {real && <button className="btn fantasma pq" onClick={() => setEditar(a)}>Editar</button>}
                      {!real && ver === "proximos" && <span style={{ display: "inline-flex", gap: 6, alignItems: "center", fontSize: 12.5, color: "var(--ink-2)", marginLeft: 6 }}>Lembrete <Chave ligada={a.lembrete} rotulo="Lembrete na véspera" mudar={(v) => mudar(a, { lembrete: v }, v ? "Lembrete ligado" : "Lembrete desligado")} /></span>}
                    </span>
                  )}
                </li>
              ))}
            </ul>
          </Cartao>
        ))}
        {!dias.length && <Cartao><p className="sub">Nada na agenda.</p></Cartao>}
      </div>
      {editar && <FormCadastro cad={CADASTROS.agenda} item={editar} fechar={() => setEditar(null)} />}
    </>
  );
}
