import { useMemo, useRef, useState } from "react";
import { useApp } from "../Contexto";
import { MODULO } from "../nucleo/acesso";
import { perguntar, SUGESTOES, type Resposta } from "../nucleo/assistente";
import { dataCurta, deISO, diasEntre, mesDe, numero, reais0, somarDias, variacao } from "../nucleo/base";
import { periodo, resumoVendas, seriePorDia } from "../nucleo/calculos";
import * as repo from "../nucleo/repo";
import { tarefasDoDia, trabalhoDasAutomacoes } from "../nucleo/tarefas";
import { Aviso, Cabecalho, Cartao, Delta, Kpi, Progresso } from "../ui/Comuns";
import { GraficoLinha } from "../ui/Graficos";
import { Icone } from "../ui/Icone";

function saudacao() {
  const h = new Date().getHours();
  return h < 12 ? "Bom dia" : h < 18 ? "Boa tarde" : "Boa noite";
}

export function Hoje() {
  const { b, hoje, loja, usuario, pode, edita, ir, avisar, registrar, real } = useApp();
  const decisoes = repo.decisoes(loja.id);
  const vigias = repo.preferencia<Record<string, boolean>>(`auto:${loja.id}`, {});
  const tarefas = useMemo(() => tarefasDoDia(b, hoje), [b, hoje]).filter((t) => !(real && vigias[VIGIA[t.modulo]] === false)).filter((t) => pode(t.modulo) === "editar" || pode(t.modulo) === "ver");
  const abertas = tarefas.filter((t) => !decisoes[t.id]);
  const feitas = tarefas.filter((t) => decisoes[t.id]);
  const vHoje = resumoVendas(b, { de: hoje, ate: hoje });
  const ontem = somarDias(hoje, -1);
  const vOntem = resumoVendas(b, { de: ontem, ate: ontem });
  const media7 = resumoVendas(b, { de: somarDias(hoje, -8), ate: somarDias(hoje, -2) }).faturamento / 7;
  const inicioMes = `${mesDe(hoje)}-01`;
  const vMes = resumoVendas(b, { de: inicioMes, ate: hoje });
  const diasMes = new Date(deISO(hoje).getFullYear(), deISO(hoje).getMonth() + 1, 0).getDate();
  const projecao = (vMes.faturamento / (diasEntre(inicioMes, hoje) + 1)) * diasMes;
  const p30 = periodo(hoje, 30);
  const serie = seriePorDia(b, p30);
  const trabalho = trabalhoDasAutomacoes(b, hoje).filter((t) => pode(t.modulo) === "editar" || pode(t.modulo) === "ver");
  const primeiroNome = usuario.nome.split(" ")[0];

  const decidir = (id: string, status: "aprovada" | "recusada") => {
    const t = tarefas.find((x) => x.id === id)!;
    let msg = status === "recusada" ? "Sugestão descartada. Ela não volta hoje." : "Aprovado.";
    if (status === "aprovada" && t.efeito) msg = t.efeito(loja.id);
    repo.decidir(loja.id, id, { status, quando: new Date().toISOString(), por: usuario.nome }, t.modulo);
    registrar(`${status === "aprovada" ? "Aprovou" : "Recusou"}: ${t.titulo}`, t.modulo);
    avisar(msg);
  };

  return (
    <>
      <Cabecalho
        titulo={`${saudacao()}, ${primeiroNome}`}
        frase={`${loja.nome}, ${dataCurta(hoje)}. ${abertas.length ? real ? `${abertas.length} ${abertas.length === 1 ? "assunto pede" : "assuntos pedem"} a sua atenção.` : `As automações deixaram ${abertas.length} ${abertas.length === 1 ? "coisa pronta" : "coisas prontas"} para você decidir.` : "Nada esperando a sua decisão agora."}`}
      />
      <div className="grade g4 kpis">
        <Cartao>
          <Kpi rotulo="Vendido hoje, até agora" valor={reais0(vHoje.faturamento)} det={`${vHoje.pedidos} ${vHoje.pedidos === 1 ? "pedido" : "pedidos"}`} />
        </Cartao>
        <Cartao>
          <Kpi rotulo="Ontem" valor={reais0(vOntem.faturamento)} delta={<Delta v={variacao(vOntem.faturamento, media7)} />} det="contra a média de 7 dias" />
        </Cartao>
        <Cartao>
          <Kpi rotulo="No mês" valor={reais0(vMes.faturamento)} det={`${loja.metaMensal ? `meta de ${reais0(loja.metaMensal)} · ` : ""}projeção ${reais0(projecao)}`} extra={loja.metaMensal > 0 && <Progresso valor={vMes.faturamento / loja.metaMensal} menta={projecao >= loja.metaMensal} />} />
        </Cartao>
        <Cartao>
          <Kpi rotulo="Ticket médio do mês" valor={reais0(vMes.ticket)} det={`${numero(vMes.pedidos)} pedidos · ${vMes.novos} clientes novos`} />
        </Cartao>
      </div>

      <div className="grade g-2-1 mt">
        <Cartao titulo={real ? "O que pede atenção" : "Para você decidir"} sub={real ? "O sistema olha os dados da loja e diz o porquê de cada item. Nada vai para o cliente sem você enviar." : "Cada item diz o porquê. Nada vai para o cliente sem a sua aprovação."}>
          {real && <PrimeirosPassos />}
          {!abertas.length && <p className="sub">Tudo resolvido por hoje.</p>}
          <ul>
            {abertas.map((t) => {
              const mod = MODULO[t.modulo];
              const pode = edita(t.modulo);
              return (
                <li className="tarefa" key={t.id}>
                  <span className="bola">
                    <Icone nome={mod?.icone ?? "info"} />
                  </span>
                  <div>
                    <b>{t.titulo}</b>
                    <p>{t.porque}</p>
                    {t.impacto && (
                      <div className="imp">
                        <span className="etq azul">{t.impacto}</span>
                      </div>
                    )}
                  </div>
                  <div className="botoes">
                    {t.tipo === "aprovar" && pode ? (
                      <>
                        <button className="btn menta pq" onClick={() => decidir(t.id, "aprovada")}>
                          {t.acao}
                        </button>
                        <button className="btn fantasma pq" onClick={() => decidir(t.id, "recusada")}>
                          Agora não
                        </button>
                      </>
                    ) : (
                      <>
                        <button className="btn claro pq" onClick={() => ir(t.modulo)}>
                          {t.tipo === "aprovar" ? "Ver" : t.acao}
                          <Icone nome="seta" className="p" />
                        </button>
                        {real && pode && (
                          <button className="btn fantasma pq" onClick={() => decidir(t.id, "recusada")}>
                            Hoje não
                          </button>
                        )}
                      </>
                    )}
                  </div>
                </li>
              );
            })}
          </ul>
          {feitas.length > 0 && (
            <details style={{ marginTop: 12 }}>
              <summary className="sub" style={{ cursor: "pointer" }}>
                Resolvido hoje ({feitas.length})
              </summary>
              <ul>
                {feitas.map((t) => (
                  <li className="tarefa feita" key={t.id}>
                    <span className="bola">
                      <Icone nome={decisoes[t.id].status === "aprovada" ? "check" : "x"} />
                    </span>
                    <div>
                      <b>{t.titulo}</b>
                      <p>
                        {decisoes[t.id].status === "aprovada" ? "Aprovado" : real ? "Deixado para depois" : "Recusado"} por {decisoes[t.id].por}
                      </p>
                    </div>
                    <span />
                  </li>
                ))}
              </ul>
            </details>
          )}
        </Cartao>
        <div className="grade" style={{ alignContent: "start" }}>
          {trabalho.length > 0 && (
            <Cartao escuro titulo="Trabalhando pela loja" sub={real ? "O que o sistema fez nos últimos 30 dias" : "O que as automações fizeram nos últimos 30 dias"}>
              <ul className="lista-linhas">
                {trabalho.map((t) => (
                  <li key={t.rotulo} style={{ borderColor: "rgba(255,255,255,.1)" }}>
                    <span className="kpi">
                      <span className="val" style={{ fontSize: 28 }}>
                        {numero(t.valor)}
                      </span>
                    </span>
                    <span className="cresce">
                      <span style={{ color: "rgba(255,255,255,.75)" }}>{t.rotulo}</span>
                    </span>
                  </li>
                ))}
              </ul>
            </Cartao>
          )}
          <Cartao titulo="Vendas dos últimos 30 dias" sub={`${reais0(resumoVendas(b, p30).faturamento)} no período`}>
            <GraficoLinha rotulos={serie.map((s) => dataCurta(s.data))} series={[{ nome: "Faturamento", valores: serie.map((s) => s.valor) }]} formato={reais0} altura={200} />
          </Cartao>
        </div>
      </div>
    </>
  );
}

/** De qual vigia (tela Automações) vem cada tarefa: desligado lá, some daqui. */
const VIGIA: Record<string, string> = { pedidos: "avisos", estoque: "estoque", notas: "notas", cobranca: "cobranca", reativacao: "reativacao", anuncios: "anuncios", funil: "anuncios", rastreamento: "pixels", leads: "followup", atendimento: "atendimento", avaliacoes: "avaliacao" };

/** Loja nova: o que cadastrar primeiro, em ordem. Some quando tudo tem dado. */
function PrimeirosPassos() {
  const { b, loja, edita, ir } = useApp();
  const passos = [
    { m: "fornecedores", ok: b.fornecedores.length > 0, t: "Cadastre os fornecedores", d: "Com o prazo de entrega, o sistema sabe quando comprar." },
    { m: "produtos", ok: b.produtos.length > 0, t: "Traga os produtos", d: "Importe a planilha da loja virtual ou cadastre um a um, com custo e estoque." },
    { m: "clientes", ok: b.clientes.length > 0, t: "Traga os clientes", d: "Com quem autorizou receber mensagem, para as campanhas saírem certas." },
    { m: "pedidos", ok: b.pedidos.length > 0, t: "Lance ou importe os pedidos", d: "Vendas, grupos de clientes, lucro e estoque são calculados a partir deles." },
    { m: "financeiro", ok: b.lancamentos.some((l) => l.tipo === "saida"), t: "Lance as contas a pagar", d: "Aluguel, equipe, fornecedores: é o que mostra o caixa dos próximos 30 dias." },
    { m: "lucro", ok: loja.metaMensal > 0, t: "Defina a meta do mês", d: "Em Lucro e DRE, no botão Ajustar meta." },
  ].filter((p) => edita(p.m));
  const faltam = passos.filter((p) => !p.ok);
  if (!faltam.length || (faltam.length < 3 && b.pedidos.length > 20)) return null;
  return (
    <ul style={{ marginBottom: 10 }}>
      {faltam.map((p) => (
        <li className="tarefa" key={p.m}>
          <span className="bola"><Icone nome={MODULO[p.m]?.icone ?? "info"} /></span>
          <div><b>{p.t}</b><p>{p.d}</p></div>
          <div className="botoes"><button className="btn menta pq" onClick={() => ir(p.m)}>Começar <Icone nome="seta" className="p" /></button></div>
        </li>
      ))}
    </ul>
  );
}

type Msg = { de: "voce" | "e"; texto: string[]; r?: Resposta };

export function Assistente() {
  const { b, hoje, ir, pode, loja, real } = useApp();
  const [msgs, setMsgs] = useState<Msg[]>([]);
  const [texto, setTexto] = useState("");
  const [pensando, setPensando] = useState(false);
  const fim = useRef<HTMLDivElement>(null);
  const [fonte, setFonte] = useState<"ia" | "calculo" | null>(null);

  const enviar = async (q: string) => {
    const pergunta = q.trim();
    if (!pergunta || pensando) return;
    setTexto("");
    setMsgs((m) => [...m, { de: "voce", texto: [pergunta] }]);
    setPensando(true);
    const r = await perguntar(pergunta, b, hoje);
    setFonte(r.fonte);
    setPensando(false);
    setMsgs((m) => [...m, { de: "e", texto: r.texto, r }]);
    setTimeout(() => fim.current?.scrollIntoView({ behavior: "smooth", block: "end" }), 50);
  };

  return (
    <>
      <Cabecalho titulo="Assistente E" frase={`Pergunte sobre a ${loja.nome} do jeito que perguntaria para um sócio. A resposta vem com os números e o caminho para agir.`} />
      {fonte !== "ia" && (
        <Aviso amarelo icone="info">
          {real ? "As respostas são calculadas pelo sistema, com as mesmas contas das telas. A conversa livre com IA depende de uma chave paga, que ainda não foi ligada." : "Nesta demonstração a IA está desligada: as respostas são calculadas pelo sistema, com as mesmas contas das telas. Com a chave da IA configurada na hospedagem, a conversa fica livre e o assistente usa os mesmos dados."}
        </Aviso>
      )}
      <div className="grade g-2-1">
        <Cartao>
          <div className="chat" style={{ minHeight: 320 }}>
            {!msgs.length && (
              <div className="vazio" style={{ textAlign: "left", padding: "8px 0 20px" }}>
                <p style={{ fontSize: 16, color: "var(--ink)" }}>Comece por uma destas, ou escreva a sua:</p>
              </div>
            )}
            {msgs.map((m, i) =>
              m.de === "voce" ? (
                <div key={i} className="msg ia" style={{ background: "var(--navy)", color: "#fff" }}>
                  {m.texto[0]}
                </div>
              ) : (
                <div key={i} className="msg cliente" style={{ maxWidth: "92%" }}>
                  {m.texto.map((t, j) => (
                    <p key={j} style={{ marginTop: j ? 10 : 0 }}>
                      {t}
                    </p>
                  ))}
                  {m.r?.numeros && (
                    <div style={{ display: "flex", gap: 8, flexWrap: "wrap", marginTop: 12 }}>
                      {m.r.numeros.map((n) => (
                        <span key={n.rotulo} className="etq azul">
                          {n.rotulo}: {n.valor}
                        </span>
                      ))}
                    </div>
                  )}
                  {m.r?.links && (
                    <div style={{ display: "flex", gap: 8, flexWrap: "wrap", marginTop: 12 }}>
                      {m.r.links
                        .filter((l) => pode(l.modulo) !== "sem-permissao")
                        .map((l) => (
                          <button key={l.modulo} className="btn claro pq" onClick={() => ir(l.modulo)}>
                            {l.rotulo}
                            <Icone nome="seta" className="p" />
                          </button>
                        ))}
                    </div>
                  )}
                  <small>{m.r?.fonte === "ia" ? "Resposta da IA" : "Calculado pelo sistema com os dados da loja"}</small>
                </div>
              ),
            )}
            {pensando && <div className="msg cliente">Olhando os números…</div>}
            <div ref={fim} />
          </div>
          <form
            onSubmit={(e) => {
              e.preventDefault();
              enviar(texto);
            }}
            style={{ display: "flex", gap: 10, marginTop: 18 }}
          >
            <label className="campo" style={{ flex: 1 }}>
              <span className="oculto">Sua pergunta</span>
              <input value={texto} onChange={(e) => setTexto(e.target.value)} placeholder="Ex.: vou bater a meta do mês?" maxLength={1200} />
            </label>
            <button className="btn menta" disabled={!texto.trim() || pensando}>
              <Icone nome="enviar" className="p" />
              Perguntar
            </button>
          </form>
        </Cartao>
        <Cartao titulo="Perguntas que ele responde">
          <div style={{ display: "grid", gap: 8 }}>
            {SUGESTOES.map((s) => (
              <button key={s} className="btn claro" style={{ justifyContent: "flex-start", whiteSpace: "normal", textAlign: "left" }} onClick={() => enviar(s)}>
                {s}
              </button>
            ))}
          </div>
        </Cartao>
      </div>
    </>
  );
}
