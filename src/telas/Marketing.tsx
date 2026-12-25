import { useMemo, useState } from "react";
import { useApp } from "../Contexto";
import { dataCurta, dataMedia, nomeDia, numero, numero1, pct, reais, reais0, relativo, soma, somarDias } from "../nucleo/base";
import { cliente, contarGrupos, fichasClientes, GRUPOS, periodo, pedidosDo, primeiraCompraPorCliente, rankingProdutos, type Grupo } from "../nucleo/calculos";
import { CADASTROS } from "../nucleo/cadastros";
import { novoId } from "../nucleo/planilha";
import * as repo from "../nucleo/repo";
import type { Avaliacao, Banco, CampanhaMensagem, Cliente, Conteudo, Cupom } from "../nucleo/tipos";
import { AcoesCadastro, BotaoWhats, EditarTexto, FormCadastro } from "../ui/Cadastro";
import { Aviso, Cabecalho, Cartao, Chave, Estrelas, Etq, Gaveta, Kpi, Segmentos, Tabela, type Tom } from "../ui/Comuns";
import { BarrasH } from "../ui/Graficos";
import { Icone } from "../ui/Icone";

const STATUS_MSG: Record<CampanhaMensagem["status"], { nome: string; tom: Tom }> = { rascunho: { nome: "Rascunho", tom: "" }, agendada: { nome: "Agendada", tom: "azul" }, enviada: { nome: "Enviada", tom: "bom" } };

function preencherTexto(t: string, loja: string, nome = "Carla", cupom?: string) {
  return t
    .replace(/\{nome\}/g, nome)
    .replace(/\{cupom\}/g, cupom ?? "CUPOM")
    .replace(/\{link\}/g, "loja.exemplo/oferta")
    .replace(/\{loja\}/g, loja)
    .replace(/\{numero\}/g, "4821")
    .replace(/\{rastreio\}/g, "AB123456789BR")
    .replace(/\{previsao\}/g, "sexta-feira")
    .replace(/\{prazo\}/g, "18h");
}

function Celular({ loja, texto, rodape }: { loja: string; texto: string; rodape?: string }) {
  return (
    <div className="celular" aria-label="Prévia da mensagem no WhatsApp">
      <div className="tela">
        <div className="topo-wa">{loja}</div>
        <div className="balao">{texto}{rodape && <><br /><br /><span style={{ color: "#667", fontSize: 12 }}>{rodape}</span></>}<small>10:00</small></div>
      </div>
    </div>
  );
}

// ---------- campanha na loja de verdade: uma conversa por vez ----------

const SAIR = "Se não quiser mais receber, é só responder SAIR.";
const DIAS_RESULTADO = 15;

/** Quem entra na campanha: o grupo escolhido, só com quem autorizou aquele canal. */
function alvoDe(b: Banco, hoje: string, grupo: string | undefined, canal: CampanhaMensagem["canal"]): Cliente[] {
  const base = !grupo || grupo === "todos" ? b.clientes : fichasClientes(b, hoje).filter((f) => f.grupo === grupo).sort((a, z) => z.total - a.total).map((f) => f.cliente);
  return base.filter((c) => (canal === "whatsapp" ? c.aceiteWhatsapp : c.aceiteEmail && c.email));
}
/** Compras de quem recebeu, até 15 dias depois da campanha. */
function resultadoDe(b: Banco, m: CampanhaMensagem) {
  const quem = new Set(m.feitos ?? []);
  const ate = somarDias(m.data, DIAS_RESULTADO);
  const ps = b.pedidos.filter((p) => p.status !== "cancelado" && quem.has(p.clienteId) && p.data >= m.data && p.data <= ate);
  return { vendas: ps.length, receita: soma(ps, (p) => p.total) };
}
const textoPara = (m: Pick<CampanhaMensagem, "texto" | "cupom">, c: Cliente, loja: string) =>
  `${m.texto.replace(/\{nome\}/g, c.nome.split(" ")[0]).replace(/\{loja\}/g, loja).replace(/\{cupom\}/g, m.cupom ?? "")}\n\n${SAIR}`;
const campoErrado = (t: string, cupom: string) => {
  const x = [...t.matchAll(/\{([^}]*)\}/g)].map((m) => m[1]).find((k) => !["nome", "loja", "cupom"].includes(k));
  return x !== undefined ? `Não conheço o campo {${x}}. Use {nome}, {loja} e {cupom}. O endereço da oferta, escreva por extenso.` : t.includes("{cupom}") && !cupom ? "O texto fala em cupom, mas nenhum foi escolhido." : "";
};

export function CampanhaAberta({ id, fechar }: { id: string; fechar: () => void }) {
  const { b, hoje, loja, edita, avisar, registrar } = useApp();
  const [todos, setTodos] = useState(false);
  const m = b.mensagens.find((x) => x.id === id);
  if (!m) return null;
  const feitos = new Set(m.feitos ?? []);
  const alvo = alvoDe(b, hoje, m.grupo, m.canal);
  const faltam = alvo.filter((c) => !feitos.has(c.id));
  const r = resultadoDe(b, m);
  const podeMexer = (edita(m.canal) || edita("reativacao")) && m.status !== "enviada";
  const chamou = (c: Cliente) => {
    const lista = [...(m.feitos ?? []).filter((x) => x !== c.id), c.id];
    repo.alterar(loja.id, "mensagens", m.id, { feitos: lista, enviados: lista.length });
  };
  const saiu = (c: Cliente) => {
    void repo.mudar(loja.id, [
      { c: "clientes", op: "alterar", id: c.id, dados: m.canal === "whatsapp" ? { aceiteWhatsapp: false } : { aceiteEmail: false } },
      { c: "mensagens", op: "alterar", id: m.id, dados: { descadastros: m.descadastros + 1 } },
    ]);
    registrar("Tirou um cliente da lista de mensagens, a pedido dele", m.canal);
    avisar(`${c.nome.split(" ")[0]} saiu da lista e não entra em nenhuma campanha.`);
  };
  const concluir = () => {
    repo.alterar(loja.id, "mensagens", m.id, { status: "enviada" });
    registrar(`Concluiu a campanha "${m.nome}": ${feitos.size} clientes chamados`, m.canal);
    avisar("Campanha concluída. As compras de quem recebeu aparecem aqui nos próximos 15 dias.");
    fechar();
  };
  const linha = (c: Cliente, falta: boolean) => {
    const t = textoPara(m, c, loja.nome);
    return (
      <li key={c.id} style={{ flexWrap: "wrap" }}>
        <span className="cresce" style={{ minWidth: 150 }}><b>{c.nome}</b><span>{m.canal === "whatsapp" ? c.telefone || "sem telefone" : c.email}</span></span>
        <span style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
          {falta && podeMexer && (m.canal === "whatsapp" ? <BotaoWhats tel={c.telefone} texto={t} rotulo="Abrir" aoAbrir={() => chamou(c)} /> : <a className="btn menta pq" href={`mailto:${encodeURIComponent(c.email)}?subject=${encodeURIComponent(m.assunto ?? m.nome)}&body=${encodeURIComponent(t)}`} onClick={() => chamou(c)}><Icone nome="envelope" className="p" />Abrir</a>)}
          {!falta && podeMexer && <button className="btn fantasma pq" onClick={() => saiu(c)}>Pediu para sair</button>}
        </span>
      </li>
    );
  };
  const chamados = b.clientes.filter((c) => feitos.has(c.id) && (m.canal === "whatsapp" ? c.aceiteWhatsapp : c.aceiteEmail));
  return (
    <Gaveta
      titulo={m.nome}
      sub={`${PUBLICOS.find((x) => x.id === (m.grupo ?? "todos"))?.nome ?? m.segmento} · desde ${dataMedia(m.data)}`}
      fechar={fechar}
      pe={podeMexer ? <>{!feitos.size && <button className="btn perigo" style={{ marginRight: "auto" }} onClick={() => { repo.remover(loja.id, "mensagens", m.id); registrar(`Apagou a campanha "${m.nome}"`, m.canal); fechar(); }}>Apagar campanha</button>}{feitos.size > 0 && <button className="btn menta" onClick={concluir}>Concluir campanha</button>}</> : undefined}
    >
      <div className="grade g3">
        <Kpi rotulo="Chamados" valor={numero(feitos.size)} det={m.status === "enviada" ? "concluída" : `faltam ${numero(faltam.length)}`} />
        <Kpi rotulo="Compraram depois" valor={numero(r.vendas)} det={`até ${DIAS_RESULTADO} dias`} />
        <Kpi rotulo="Venderam" valor={reais0(r.receita)} />
      </div>
      <Cartao>
        {m.canal === "email" && <p style={{ marginBottom: 8 }}><b>{m.assunto}</b></p>}
        <p style={{ whiteSpace: "pre-wrap", fontSize: 14.5 }}>{m.texto}{"\n\n"}<span className="fraco">{SAIR}</span></p>
        {podeMexer && !feitos.size && <EditarTexto texto={m.texto} campos={["nome", "loja", "cupom"]} salvar={(t) => { repo.alterar(loja.id, "mensagens", m.id, { texto: t }); avisar("Texto salvo."); }} />}
      </Cartao>
      {m.status !== "enviada" && (
        <div>
          <h3 style={{ fontSize: 15 }}>Para chamar ({numero(faltam.length)})</h3>
          <p className="sub">{m.canal === "whatsapp" ? "Cada botão abre a conversa com a mensagem escrita. Confira e aperte enviar." : "Cada botão abre o seu programa de e-mail com a mensagem escrita."}</p>
          <ul className="lista-linhas">{faltam.slice(0, todos ? 400 : 20).map((c) => linha(c, true))}</ul>
          {!todos && faltam.length > 20 && <button className="btn claro pq" onClick={() => setTodos(true)}>Ver todos</button>}
          {!faltam.length && <p className="sub" style={{ marginTop: 8 }}>{alvo.length ? "Todos foram chamados." : "Ninguém deste grupo autorizou receber mensagem."}</p>}
        </div>
      )}
      {chamados.length > 0 && (
        <details>
          <summary style={{ cursor: "pointer", fontWeight: 650 }}>Já chamados ({numero(chamados.length)})</summary>
          <ul className="lista-linhas">{chamados.slice(0, 200).map((c) => linha(c, false))}</ul>
        </details>
      )}
    </Gaveta>
  );
}

type Publico = { id: string; nome: string; grupo?: Grupo };
const PUBLICOS: Publico[] = [{ id: "todos", nome: "Toda a base com aceite" }, ...(Object.keys(GRUPOS) as Grupo[]).map((g) => ({ id: g, nome: GRUPOS[g].nome, grupo: g }))];

function NovaCampanha({ canal, fechar, criada }: { canal: "whatsapp" | "email"; fechar: () => void; criada?: (id: string) => void }) {
  const { b, hoje, loja, avisar, registrar, real } = useApp();
  const fichas = fichasClientes(b, hoje);
  const [publico, setPublico] = useState(real ? "todos" : "em-risco");
  const [nome, setNome] = useState("");
  const [assunto, setAssunto] = useState("");
  const [texto, setTexto] = useState(real ? "Oi, {nome}! Aqui é da {loja}. Chegou novidade por aqui e lembrei de você. Quer que eu te mande as fotos?" : canal === "whatsapp" ? "Oi, {nome}! Chegou novidade que combina com o que você levou da última vez. Com o cupom {cupom} você leva 10% de desconto até domingo: {link}" : "Separamos as novidades da semana para você. Com o cupom {cupom}, 10% de desconto até domingo.");
  const [cupom, setCupom] = useState(real ? "" : (b.cupons.find((c) => c.ativo)?.codigo ?? ""));
  const [data, setData] = useState(real ? hoje : somarDias(hoje, 1));
  const p = PUBLICOS.find((x) => x.id === publico)!;
  const alvo = real ? alvoDe(b, hoje, publico, canal).map((cliente) => ({ cliente })) : fichas.filter((f) => (!p.grupo || f.grupo === p.grupo) && (canal === "whatsapp" ? f.cliente.aceiteWhatsapp : f.cliente.aceiteEmail));
  const semAceite = (real && !p.grupo ? b.clientes.length : fichas.filter((f) => (!p.grupo || f.grupo === p.grupo)).length) - alvo.length;
  const errado = real ? campoErrado(texto, cupom) : "";
  const salvar = () => {
    if (real) {
      const id = novoId("m");
      repo.criar(loja.id, "mensagens", { id, canal, nome: nome.trim(), segmento: p.nome, grupo: publico, feitos: [], texto: texto.trim(), assunto: canal === "email" ? assunto.trim() : undefined, status: "agendada", data, enviados: 0, abertos: 0, cliques: 0, respostas: 0, vendas: 0, receita: 0, descadastros: 0, cupom: texto.includes("{cupom}") ? cupom : undefined });
      registrar(`Criou a campanha "${nome.trim()}" (${canal === "whatsapp" ? "WhatsApp" : "e-mail"}) para ${alvo.length} clientes`, canal);
      fechar();
      return criada?.(id);
    }
    const id = `m-n${Date.now()}`;
    repo.criar(loja.id, "mensagens", { id, canal, nome: nome.trim(), segmento: `${p.nome} (${alvo.length} com aceite)`, texto, assunto: canal === "email" ? assunto.trim() : undefined, status: "agendada", data, enviados: 0, abertos: 0, cliques: 0, respostas: 0, vendas: 0, receita: 0, descadastros: 0, cupom: texto.includes("{cupom}") ? cupom : undefined });
    registrar(`Agendou a campanha "${nome.trim()}" (${canal === "whatsapp" ? "WhatsApp" : "e-mail"}) para ${alvo.length} clientes`, canal);
    avisar(`Campanha agendada para ${dataCurta(data)} com ${alvo.length} clientes. Na demonstração nada é enviado.`);
    fechar();
  };
  const exemplo = alvo[0]?.cliente.nome.split(" ")[0];
  return (
    <Gaveta titulo={canal === "whatsapp" ? "Nova campanha no WhatsApp" : "Nova campanha de e-mail"} sub="Só entra quem aceitou receber. Toda mensagem leva a opção de sair." fechar={fechar} pe={<button className="btn menta" disabled={!nome.trim() || !texto.trim() || (canal === "email" && !assunto.trim()) || !alvo.length || Boolean(errado)} onClick={salvar}>{real ? "Criar campanha" : "Agendar"} para {alvo.length} {alvo.length === 1 ? "cliente" : "clientes"}</button>}>
      <label className="campo">Nome interno<input value={nome} onChange={(e) => setNome(e.target.value)} placeholder="Ex.: Reposição de janeiro" maxLength={80} /></label>
      <label className="campo">Para quem
        <select value={publico} onChange={(e) => setPublico(e.target.value)}>{PUBLICOS.map((x) => <option key={x.id} value={x.id}>{x.nome}</option>)}</select>
        <small>{alvo.length} {alvo.length === 1 ? "cliente" : "clientes"} com aceite{semAceite > 0 ? `; ${semAceite} sem aceite ficam de fora` : ""}.{p.grupo ? ` ${GRUPOS[p.grupo].acao}` : ""}</small>
      </label>
      {canal === "email" && <label className="campo">Assunto<input value={assunto} onChange={(e) => setAssunto(e.target.value)} maxLength={90} placeholder="Curto e específico" /></label>}
      <label className="campo">Mensagem<textarea value={texto} onChange={(e) => setTexto(e.target.value)} maxLength={900} /><small>{errado || (real ? <>Use {"{nome}"}, {"{loja}"} e {"{cupom}"}: o sistema troca por cliente.</> : <>Use {"{nome}"}, {"{cupom}"} e {"{link}"}: o sistema troca por cliente.</>)}</small></label>
      <div className="grade-campos">
        <label className="campo">Cupom<select value={cupom} onChange={(e) => setCupom(e.target.value)}>{real && <option value="">Sem cupom</option>}{b.cupons.filter((c) => c.ativo).map((c) => <option key={c.codigo}>{c.codigo}</option>)}</select></label>
        <label className="campo">{real ? "Começar em" : "Enviar em"}<input type="date" value={data} min={hoje} onChange={(e) => setData(e.target.value)} /></label>
      </div>
      {canal === "whatsapp" ? <Celular loja={loja.nome} texto={preencherTexto(texto, loja.nome, exemplo, cupom)} rodape={real ? SAIR : "Para não receber mais, responda SAIR."} /> : <Cartao><p className="sub">Assunto</p><b>{assunto || "(sem assunto)"}</b><p style={{ marginTop: 10, whiteSpace: "pre-wrap" }}>{preencherTexto(texto, loja.nome, exemplo, cupom)}</p><p className="sub" style={{ marginTop: 12 }}>{real ? SAIR : `Descadastrar com um clique · ${loja.nome}`}</p></Cartao>}
    </Gaveta>
  );
}

/** Na loja de verdade: quantos foram chamados e o que compraram depois. */
function CampanhasReais({ canal, abrir }: { canal: "whatsapp" | "email"; abrir: (id: string) => void }) {
  const { b } = useApp();
  return (
    <Tabela
      linhas={b.mensagens.filter((m) => m.canal === canal).map((m) => ({ m, r: resultadoDe(b, m) }))}
      chave={(x) => x.m.id}
      clicar={(x) => abrir(x.m.id)}
      ordemInicial={{ id: "d", desc: true }}
      vazio="Nenhuma campanha ainda. Crie a primeira em Nova campanha."
      colunas={[
        { id: "n", rotulo: "Campanha", valor: (x) => x.m.nome, render: (x) => <span><b>{x.m.nome}</b><br /><span className="fraco">{x.m.segmento}</span></span> },
        { id: "d", rotulo: "Data", valor: (x) => x.m.data, render: (x) => <span className="fraco">{dataCurta(x.m.data)}</span> },
        { id: "s", rotulo: "Situação", valor: (x) => x.m.status, render: (x) => <Etq tom={x.m.status === "enviada" ? "bom" : "azul"}>{x.m.status === "enviada" ? "Concluída" : x.m.feitos?.length ? "Em andamento" : "Para começar"}</Etq> },
        { id: "e", rotulo: "Chamados", dir: true, valor: (x) => x.m.feitos?.length ?? 0, render: (x) => numero(x.m.feitos?.length ?? 0) },
        { id: "v", rotulo: "Compraram", dir: true, valor: (x) => x.r.vendas, render: (x) => numero(x.r.vendas) },
        { id: "r", rotulo: "Venderam", dir: true, valor: (x) => x.r.receita, render: (x) => reais0(x.r.receita) },
      ]}
    />
  );
}

/** A tela de campanhas da loja de verdade, igual para os dois canais. */
function MarketingReal({ canal }: { canal: "whatsapp" | "email" }) {
  const { b, edita } = useApp();
  const [nova, setNova] = useState(false);
  const [aberta, setAberta] = useState<string | null>(null);
  const ms = b.mensagens.filter((m) => m.canal === canal);
  const rs = ms.map((m) => resultadoDe(b, m));
  const comAceite = alvoDe(b, "", "todos", canal).length;
  const zap = canal === "whatsapp";
  return (
    <>
      <Cabecalho titulo={zap ? "Campanhas no WhatsApp" : "E-mail marketing"} frase={zap ? "Oferta certa para o grupo certo, com o nome de cada cliente. Só entra quem autorizou, e toda mensagem tem a opção de sair." : "Novidades e ofertas por e-mail para quem autorizou, com o nome de cada cliente."} acoes={edita(canal) && <button className="btn" onClick={() => setNova(true)}><Icone nome="mais" className="p" />Nova campanha</button>} />
      <div className="grade g4 kpis">
        <Cartao><Kpi rotulo={zap ? "Aceitam WhatsApp" : "Aceitam e-mail"} valor={numero(comAceite)} det={`de ${numero(b.clientes.length)} clientes`} /></Cartao>
        <Cartao><Kpi rotulo="Clientes chamados" valor={numero(soma(ms, (m) => m.feitos?.length ?? 0))} det={`${ms.length} ${ms.length === 1 ? "campanha" : "campanhas"}`} /></Cartao>
        <Cartao><Kpi rotulo="Compraram depois" valor={numero(soma(rs, (r) => r.vendas))} det="até 15 dias depois da mensagem" /></Cartao>
        <Cartao><Kpi rotulo="Venderam" valor={reais0(soma(rs, (r) => r.receita))} /></Cartao>
      </div>
      <Aviso>{zap ? "Você cria a campanha e o sistema separa os clientes e escreve cada mensagem. O envio é um clique por pessoa, pelo WhatsApp da loja. Envio em massa automático só com a API oficial do WhatsApp, que ainda não está ligada: fora dela, o número corre risco de bloqueio." : "O sistema separa os clientes e escreve cada mensagem, que abre no seu programa de e-mail. Disparo em massa e e-mails automáticos (boas-vindas, carrinho abandonado) dependem de um serviço de e-mail, que ainda não está ligado."}</Aviso>
      <Cartao titulo="Campanhas"><CampanhasReais canal={canal} abrir={setAberta} /></Cartao>
      {nova && <NovaCampanha canal={canal} fechar={() => setNova(false)} criada={setAberta} />}
      {aberta && <CampanhaAberta id={aberta} fechar={() => setAberta(null)} />}
    </>
  );
}

function ListaCampanhas({ canal }: { canal: "whatsapp" | "email" }) {
  const { b, loja, edita, avisar, registrar } = useApp();
  const [aberta, setAberta] = useState<CampanhaMensagem | null>(null);
  const linhas = b.mensagens.filter((m) => m.canal === canal).sort((a, z) => (a.data < z.data ? 1 : -1));
  return (
    <>
      <Tabela
        linhas={linhas}
        chave={(m) => m.id}
        clicar={setAberta}
        colunas={[
          { id: "n", rotulo: "Campanha", valor: (m) => m.nome, render: (m) => <span><b>{m.nome}</b><br /><span className="fraco">{m.segmento}</span></span> },
          { id: "d", rotulo: "Data", valor: (m) => m.data, render: (m) => <span className="fraco">{dataCurta(m.data)}</span> },
          { id: "s", rotulo: "Status", valor: (m) => m.status, render: (m) => <Etq tom={STATUS_MSG[m.status].tom}>{STATUS_MSG[m.status].nome}</Etq> },
          { id: "e", rotulo: "Enviados", dir: true, valor: (m) => m.enviados, render: (m) => (m.enviados ? numero(m.enviados) : "—") },
          { id: "a", rotulo: canal === "whatsapp" ? "Leram" : "Abriram", dir: true, valor: (m) => (m.enviados ? m.abertos / m.enviados : 0), render: (m) => (m.enviados ? pct(m.abertos / m.enviados, 0) : "—") },
          { id: "v", rotulo: "Vendas", dir: true, valor: (m) => m.vendas, render: (m) => (m.enviados ? numero(m.vendas) : "—") },
          { id: "r", rotulo: "Receita", dir: true, valor: (m) => m.receita, render: (m) => (m.enviados ? reais0(m.receita) : "—") },
        ]}
      />
      {aberta && (
        <Gaveta titulo={aberta.nome} sub={`${aberta.segmento} · ${dataMedia(aberta.data)}`} fechar={() => setAberta(null)} pe={aberta.status === "agendada" && edita(canal) ? <button className="btn perigo" onClick={() => { repo.remover(loja.id, "mensagens", aberta.id); registrar(`Cancelou a campanha agendada "${aberta.nome}"`, canal); avisar("Agendamento cancelado."); setAberta(null); }}>Cancelar agendamento</button> : undefined}>
          {aberta.enviados > 0 && (
            <div className="grade g2">
              <Kpi rotulo="Enviados" valor={numero(aberta.enviados)} det={`${numero(aberta.descadastros)} pediram para sair`} />
              <Kpi rotulo={canal === "whatsapp" ? "Leram" : "Abriram"} valor={pct(aberta.abertos / aberta.enviados, 0)} det={`${numero(aberta.cliques)} cliques${aberta.respostas ? ` · ${numero(aberta.respostas)} respostas` : ""}`} />
              <Kpi rotulo="Vendas" valor={numero(aberta.vendas)} det={aberta.cupom ? `cupom ${aberta.cupom}` : undefined} />
              <Kpi rotulo="Receita" valor={reais0(aberta.receita)} det={`${reais(aberta.receita / aberta.enviados)} por mensagem`} />
            </div>
          )}
          {canal === "whatsapp" ? <Celular loja={loja.nome} texto={preencherTexto(aberta.texto, loja.nome, undefined, aberta.cupom)} rodape="Para não receber mais, responda SAIR." /> : <Cartao><p className="sub">Assunto</p><b>{aberta.assunto}</b><p style={{ marginTop: 10 }}>{preencherTexto(aberta.texto, loja.nome, undefined, aberta.cupom)}</p></Cartao>}
        </Gaveta>
      )}
    </>
  );
}

export function WhatsApp() {
  return useApp().real ? <MarketingReal key="w" canal="whatsapp" /> : <WhatsAppDemo />;
}
export function Email() {
  return useApp().real ? <MarketingReal key="e" canal="email" /> : <EmailDemo />;
}

function WhatsAppDemo() {
  const { b, edita } = useApp();
  const [nova, setNova] = useState(false);
  const env = b.mensagens.filter((m) => m.canal === "whatsapp" && m.status === "enviada");
  const t = { e: soma(env, (m) => m.enviados), a: soma(env, (m) => m.abertos), r: soma(env, (m) => m.respostas), v: soma(env, (m) => m.vendas), rec: soma(env, (m) => m.receita), d: soma(env, (m) => m.descadastros) };
  return (
    <>
      <Cabecalho titulo="Campanhas no WhatsApp" frase="Oferta certa para o grupo certo, com o nome do cliente e o cupom. Só recebe quem aceitou, e toda mensagem tem a opção de sair." acoes={edita("whatsapp") && <button className="btn" onClick={() => setNova(true)}><Icone nome="mais" className="p" />Nova campanha</button>} />
      <div className="grade g4 kpis">
        <Cartao><Kpi rotulo="Mensagens enviadas" valor={numero(t.e)} det={`${env.length} campanhas`} /></Cartao>
        <Cartao><Kpi rotulo="Leram" valor={pct(t.e ? t.a / t.e : 0, 0)} det={`${pct(t.e ? t.r / t.e : 0, 1)} responderam`} /></Cartao>
        <Cartao><Kpi rotulo="Receita das campanhas" valor={reais0(t.rec)} det={`${numero(t.v)} vendas`} /></Cartao>
        <Cartao><Kpi rotulo="Pediram para sair" valor={pct(t.e ? t.d / t.e : 0, 2)} det="abaixo de 1% é saudável" /></Cartao>
      </div>
      <Aviso>O envio usa a API oficial do WhatsApp com o número da loja, ligada na implantação. Nesta demonstração nada é enviado.</Aviso>
      <Cartao titulo="Campanhas"><ListaCampanhas canal="whatsapp" /></Cartao>
      {nova && <NovaCampanha canal="whatsapp" fechar={() => setNova(false)} />}
    </>
  );
}

function EmailDemo() {
  const { b, edita, loja, registrar } = useApp();
  const [nova, setNova] = useState(false);
  const env = b.mensagens.filter((m) => m.canal === "email" && m.status === "enviada");
  const e = soma(env, (m) => m.enviados);
  const autoRec = soma(b.automacoesEmail.filter((a) => a.ativa), (a) => a.receita30);
  return (
    <>
      <Cabecalho titulo="E-mail marketing" frase="Os e-mails que vendem sozinhos (boas-vindas, carrinho abandonado, pós-venda) e as campanhas da semana." acoes={edita("email") && <button className="btn" onClick={() => setNova(true)}><Icone nome="mais" className="p" />Nova campanha</button>} />
      <div className="grade g4 kpis">
        <Cartao><Kpi rotulo="Receita das automações" valor={reais0(autoRec)} det="últimos 30 dias" /></Cartao>
        <Cartao><Kpi rotulo="E-mails automáticos" valor={numero(soma(b.automacoesEmail, (a) => a.enviados30))} det="últimos 30 dias" /></Cartao>
        <Cartao><Kpi rotulo="Abertura das campanhas" valor={pct(e ? soma(env, (m) => m.abertos) / e : 0, 0)} /></Cartao>
        <Cartao><Kpi rotulo="Receita das campanhas" valor={reais0(soma(env, (m) => m.receita))} det={`${env.length} campanhas`} /></Cartao>
      </div>
      <Cartao className="mt" titulo="Automações" sub="Disparam sozinhas pelo comportamento do cliente">
        <ul className="lista-linhas">
          {b.automacoesEmail.map((a) => (
            <li key={a.id}>
              <Chave ligada={a.ativa} rotulo={a.nome} desabilitada={!edita("email")} mudar={(v) => { repo.alterar(loja.id, "automacoesEmail", a.id, { ativa: v }); registrar(`${v ? "Ligou" : "Desligou"} a automação "${a.nome}"`, "email"); }} />
              <span className="cresce"><b>{a.nome}</b><span>{a.gatilho}</span></span>
              <span className="num" style={{ textAlign: "right", fontSize: 13.5 }}>{numero(a.enviados30)} enviados · {pct(a.abertura, 0)} abertura<br /><b>{reais0(a.receita30)}</b></span>
            </li>
          ))}
        </ul>
      </Cartao>
      <Cartao className="mt" titulo="Campanhas"><ListaCampanhas canal="email" /></Cartao>
      {nova && <NovaCampanha canal="email" fechar={() => setNova(false)} />}
    </>
  );
}

// ---------- cupons ----------

export function Cupons() {
  const { b, hoje, edita, loja, avisar, registrar } = useApp();
  const [novo, setNovo] = useState(false);
  const p30 = periodo(hoje, 30);
  const uso = useMemo(() => {
    const primeira = primeiraCompraPorCliente(b);
    const m = new Map<string, { usos: number; receita: number; desconto: number; recorrentes: number; uso30: number }>();
    for (const p of b.pedidos) {
      if (!p.cupom || p.status === "cancelado") continue;
      const g = m.get(p.cupom) ?? { usos: 0, receita: 0, desconto: 0, recorrentes: 0, uso30: 0 };
      g.usos++;
      g.receita += p.total;
      g.desconto += p.desconto;
      if (primeira.get(p.clienteId) !== p.id) g.recorrentes++;
      if (p.data >= p30.de) g.uso30++;
      m.set(p.cupom, g);
    }
    return m;
  }, [b, p30.de]);
  const peds30 = pedidosDo(b, p30);
  const com = peds30.filter((p) => p.cupom);
  const sem = peds30.filter((p) => !p.cupom);
  const regra = (c: Cupom) => `${c.tipo === "percentual" ? `${c.valor}% de desconto` : c.tipo === "valor" ? `${reais0(c.valor)} de desconto` : "Frete grátis"}${c.minimo ? ` acima de ${reais0(c.minimo)}` : ""}`;
  return (
    <>
      <Cabecalho titulo="Cupons e ofertas" frase="Quanto cada cupom vendeu, quanto custou em desconto e se ele trouxe gente nova ou só deu desconto para quem já ia comprar." acoes={edita("cupons") && <button className="btn" onClick={() => setNovo(true)}><Icone nome="mais" className="p" />Novo cupom</button>} />
      <div className="grade g4 kpis">
        <Cartao><Kpi rotulo="Vendas com cupom" valor={pct(peds30.length ? com.length / peds30.length : 0, 0)} det="dos pedidos dos últimos 30 dias" /></Cartao>
        <Cartao><Kpi rotulo="Desconto dado" valor={reais0(soma(com, (p) => p.desconto))} det="últimos 30 dias" /></Cartao>
        <Cartao><Kpi rotulo="Ticket com cupom" valor={reais0(com.length ? soma(com, (p) => p.total) / com.length : 0)} /></Cartao>
        <Cartao><Kpi rotulo="Ticket sem cupom" valor={reais0(sem.length ? soma(sem, (p) => p.total) / sem.length : 0)} /></Cartao>
      </div>
      <Cartao className="mt" titulo="Cupons">
        <Tabela
          linhas={b.cupons}
          chave={(c) => c.codigo}
          colunas={[
            { id: "c", rotulo: "Cupom", valor: (c) => c.codigo, render: (c) => <span><b style={{ fontFamily: "ui-monospace, monospace", letterSpacing: ".04em" }}>{c.codigo}</b><br /><span className="fraco">{regra(c)}</span></span> },
            { id: "v", rotulo: "Validade", valor: (c) => c.validade, render: (c) => <Etq tom={!c.ativo ? "" : c.validade < hoje ? "ruim" : "bom"}>{!c.ativo ? "Desligado" : c.validade < hoje ? "Vencido" : `até ${dataCurta(c.validade)}`}</Etq> },
            { id: "u", rotulo: "Usos", dir: true, valor: (c) => uso.get(c.codigo)?.usos ?? 0, render: (c) => `${numero(uso.get(c.codigo)?.usos ?? 0)}${c.limite ? ` de ${numero(c.limite)}` : ""}` },
            { id: "r", rotulo: "Vendeu", dir: true, valor: (c) => uso.get(c.codigo)?.receita ?? 0, render: (c) => reais0(uso.get(c.codigo)?.receita ?? 0) },
            { id: "d", rotulo: "Desconto dado", dir: true, valor: (c) => uso.get(c.codigo)?.desconto ?? 0, render: (c) => reais0(uso.get(c.codigo)?.desconto ?? 0) },
            {
              id: "q", rotulo: "Quem usou", valor: (c) => { const u = uso.get(c.codigo); return u?.usos ? u.recorrentes / u.usos : 0; }, render: (c) => {
                const u = uso.get(c.codigo);
                if (!u?.usos) return <span className="fraco">—</span>;
                const r = u.recorrentes / u.usos;
                return <Etq tom={r > 0.8 && c.campanha !== "Reativação" ? "atencao" : ""}>{pct(1 - r, 0)} clientes novos</Etq>;
              },
            },
            { id: "a", rotulo: "Ligado", render: (c) => <Chave ligada={c.ativo} rotulo={`Cupom ${c.codigo}`} desabilitada={!edita("cupons")} mudar={(v) => { repo.alterar(loja.id, "cupons", c.codigo, { ativo: v }); registrar(`${v ? "Ligou" : "Desligou"} o cupom ${c.codigo}`, "cupons"); avisar(`Cupom ${c.codigo} ${v ? "ligado" : "desligado"}.`); }} /> },
          ]}
        />
        <p className="sub" style={{ marginTop: 12 }}>Cupom usado quase só por quem já é cliente (em amarelo) costuma ser desconto para quem compraria de qualquer jeito. Para esse público, frete grátis ou brinde custam menos.</p>
      </Cartao>
      {novo && <NovoCupom fechar={() => setNovo(false)} />}
    </>
  );
}

function NovoCupom({ fechar }: { fechar: () => void }) {
  const { b, hoje, loja, avisar, registrar, real } = useApp();
  const [codigo, setCodigo] = useState("");
  const [tipo, setTipo] = useState<Cupom["tipo"]>("percentual");
  const [valor, setValor] = useState("10");
  const [minimo, setMinimo] = useState("0");
  const [validade, setValidade] = useState(somarDias(hoje, 30));
  const [limite, setLimite] = useState("0");
  const cod = codigo.toUpperCase().replace(/[^A-Z0-9]/g, "").slice(0, 20);
  const existe = b.cupons.some((c) => c.codigo === cod);
  const salvar = () => {
    repo.criar(loja.id, "cupons", { codigo: cod, tipo, valor: Number(valor) || 0, minimo: Number(minimo) || 0, validade, limite: Number(limite) || 0, usos: 0, receita: 0, descontoDado: 0, ativo: true });
    registrar(`Criou o cupom ${cod}`, "cupons");
    avisar(real ? `Cupom ${cod} criado e ligado. Se a loja vende por site, crie o mesmo código lá.` : `Cupom ${cod} criado e ligado. Na implantação, ele é criado também na plataforma da loja virtual.`);
    fechar();
  };
  return (
    <Gaveta titulo="Novo cupom" fechar={fechar} pe={<button className="btn menta" disabled={cod.length < 3 || existe} onClick={salvar}>Criar cupom</button>}>
      <label className="campo">Código<input value={cod} onChange={(e) => setCodigo(e.target.value)} placeholder="EX.: VERAO10" /><small>{existe ? "Já existe um cupom com esse código." : "Letras e números, sem espaço."}</small></label>
      <Segmentos rotulo="Tipo" valor={tipo} mudar={setTipo} opcoes={[{ v: "percentual", r: "% de desconto" }, { v: "valor", r: "R$ de desconto" }, { v: "frete", r: "Frete grátis" }]} />
      <div className="grade-campos">
        {tipo !== "frete" && <label className="campo">{tipo === "percentual" ? "Desconto (%)" : "Desconto (R$)"}<input inputMode="numeric" value={valor} onChange={(e) => setValor(e.target.value.replace(/\D/g, ""))} /></label>}
        <label className="campo">Pedido mínimo (R$)<input inputMode="numeric" value={minimo} onChange={(e) => setMinimo(e.target.value.replace(/\D/g, ""))} /></label>
        <label className="campo">Válido até<input type="date" value={validade} min={hoje} onChange={(e) => setValidade(e.target.value)} /></label>
        <label className="campo">Limite de usos<input inputMode="numeric" value={limite} onChange={(e) => setLimite(e.target.value.replace(/\D/g, ""))} /><small>0 = sem limite</small></label>
      </div>
    </Gaveta>
  );
}

// ---------- reativação ----------

const REATIVAR: { g: Grupo; canal: "whatsapp" | "email"; taxa: number; texto: string; cupom?: string; como: string }[] = [
  { g: "em-risco", canal: "whatsapp", taxa: 0.12, como: "Mensagem pessoal, sem cupom. Bom cliente responde a atenção, não ao desconto.", texto: "Oi, {nome}! Aqui é da {loja}. Sentimos sua falta por aqui. Chegaram umas novidades que combinam com o que você levou da última vez, quer que eu te mande as fotos?" },
  { g: "sumidos", canal: "whatsapp", taxa: 0.06, cupom: "VOLTA15", como: "WhatsApp com cupom de volta e prazo curto.", texto: "Oi, {nome}, faz tempo! Para você voltar a conhecer a loja, separei 15% de desconto com o cupom {cupom}, válido até domingo: {link}" },
  { g: "perdidos", canal: "email", taxa: 0.02, cupom: "VOLTA15", como: "Só e-mail, uma vez. Insistir no WhatsApp com quem comprou uma vez há muito tempo gera bloqueio.", texto: "Faz tempo que você não passa por aqui. Veja o que chegou de novo e use {cupom} para 15% de desconto." },
];

/** Na loja de verdade o texto só promete o que existe: sem cupom e sem endereço inventados. */
const TEXTO_REAL: Partial<Record<Grupo, string>> = {
  "em-risco": "Oi, {nome}! Aqui é da {loja}. Faz um tempo que você não aparece e chegou novidade que combina com o que você costuma levar. Quer que eu te mande as fotos?",
  sumidos: "Oi, {nome}, faz tempo! Aqui é da {loja}. Chegou bastante coisa nova desde a sua última compra. Quer que eu te mande as novidades?",
  perdidos: "Oi, {nome}. Aqui é da {loja}. Faz tempo que você não passa por aqui e muita coisa mudou. Responda este e-mail se quiser receber as novidades.",
};

export function Reativacao() {
  const { b, hoje, edita, loja, avisar, registrar, real } = useApp();
  const [aberta, setAberta] = useState<string | null>(null);
  const fichas = useMemo(() => fichasClientes(b, hoje), [b, hoje]);
  const grupos = contarGrupos(fichas);
  const ticket = soma(fichas, (f) => f.ticket) / Math.max(1, fichas.length);
  const emRisco = fichas.filter((f) => f.grupo === "em-risco").sort((a, z) => z.total - a.total).slice(0, 12);
  const preparar = (r: (typeof REATIVAR)[number]) => {
    if (real) {
      const ja = b.mensagens.find((m) => m.grupo === r.g && m.canal === r.canal && m.status === "agendada");
      if (ja) return setAberta(ja.id);
      const id = novoId("m");
      repo.criar(loja.id, "mensagens", { id, canal: r.canal, nome: `Reativação: ${GRUPOS[r.g].nome.toLowerCase()}`, segmento: GRUPOS[r.g].nome, grupo: r.g, feitos: [], texto: TEXTO_REAL[r.g]!, assunto: r.canal === "email" ? "Faz tempo que você não aparece" : undefined, status: "agendada", data: hoje, enviados: 0, abertos: 0, cliques: 0, respostas: 0, vendas: 0, receita: 0, descadastros: 0 });
      registrar(`Preparou a reativação de "${GRUPOS[r.g].nome}"`, "reativacao");
      return setAberta(id);
    }
    const alvo = fichas.filter((f) => f.grupo === r.g && (r.canal === "whatsapp" ? f.cliente.aceiteWhatsapp : f.cliente.aceiteEmail));
    const id = `m-reat-${r.g}-${Date.now()}`;
    repo.criar(loja.id, "mensagens", { id, canal: r.canal, nome: `Reativação: ${GRUPOS[r.g].nome.toLowerCase()}`, segmento: `${GRUPOS[r.g].nome} (${alvo.length} com aceite)`, texto: r.texto, assunto: r.canal === "email" ? "Faz tempo que você não aparece" : undefined, status: "agendada", data: somarDias(hoje, 1), enviados: 0, abertos: 0, cliques: 0, respostas: 0, vendas: 0, receita: 0, descadastros: 0, cupom: r.cupom });
    registrar(`Preparou a reativação de "${GRUPOS[r.g].nome}" para ${alvo.length} clientes`, "reativacao");
    avisar(`Campanha agendada para amanhã com ${alvo.length} clientes. Dá para editar em ${r.canal === "whatsapp" ? "Campanhas no WhatsApp" : "E-mail marketing"}.`);
  };
  return (
    <>
      <Cabecalho titulo="Reativação" frase="Vender de novo para quem já comprou custa bem menos do que achar cliente novo. O sistema separa quem esfriou e prepara a abordagem certa para cada grupo." />
      <div className="grade g3">
        {REATIVAR.map((r) => {
          const n = grupos[r.g].n;
          const comAceite = fichas.filter((f) => f.grupo === r.g && (r.canal === "whatsapp" ? f.cliente.aceiteWhatsapp : f.cliente.aceiteEmail)).length;
          const como = real && r.g === "sumidos" ? "WhatsApp com novidade de verdade. Se quiser dar um cupom de volta, crie em Cupons e mude o texto." : r.como;
          return (
            <Cartao key={r.g} titulo={GRUPOS[r.g].nome} sub={GRUPOS[r.g].frase} acoes={<Etq icone={r.canal === "whatsapp" ? "zap" : "envelope"}>{r.canal === "whatsapp" ? "WhatsApp" : "E-mail"}</Etq>}>
              <Kpi rotulo="Clientes" valor={numero(n)} det={`${numero(comAceite)} aceitam receber · ${reais0(grupos[r.g].total)} já comprados`} />
              <p style={{ fontSize: 14, marginTop: 12 }}><b>Como abordar:</b> {como}</p>
              {!real && <p className="sub" style={{ marginTop: 8 }}>Se {pct(r.taxa, 0)} voltarem a comprar: cerca de {reais0(comAceite * r.taxa * ticket)} (estimativa).</p>}
              {edita("reativacao") && <button className="btn menta pq mt" disabled={!comAceite} onClick={() => preparar(r)}>{real ? "Preparar mensagens" : "Preparar campanha"}</button>}
            </Cartao>
          );
        })}
      </div>
      <Cartao className="mt" titulo="Bons clientes em risco" sub="Os que mais compraram e estão passando do tempo normal de voltar. Vale uma mensagem pessoal de alguém da loja.">
        <Tabela
          linhas={emRisco}
          chave={(f) => f.cliente.id}
          porPagina={12}
          colunas={[
            { id: "n", rotulo: "Cliente", render: (f) => <b>{f.cliente.nome}</b> },
            { id: "t", rotulo: "Já comprou", dir: true, valor: (f) => f.total, render: (f) => `${reais0(f.total)} em ${f.pedidos} pedidos` },
            { id: "c", rotulo: "Costuma voltar", dir: true, valor: (f) => f.ciclo, render: (f) => `a cada ${f.ciclo} dias` },
            { id: "u", rotulo: "Última compra", valor: (f) => f.ultima, render: (f) => <span className="fraco">{relativo(f.ultima, hoje)}</span> },
            { id: "w", rotulo: "WhatsApp", render: (f) => (f.cliente.aceiteWhatsapp ? <Etq tom="bom" icone="check">aceita</Etq> : <Etq>sem aceite</Etq>) },
          ]}
        />
      </Cartao>
      {aberta && <CampanhaAberta id={aberta} fechar={() => setAberta(null)} />}
    </>
  );
}

// ---------- avaliações ----------

/** Entregues nos últimos 60 dias que ainda não receberam o pedido de avaliação. */
const semPedidoDeAvaliacao = (b: Banco, hoje: string) => {
  const ja = new Set(b.avaliacoes.map((a) => a.pedidoId));
  return b.pedidos.filter((p) => p.status === "entregue" && p.data >= somarDias(hoje, -60) && !ja.has(p.id)).reverse();
};

export function Avaliacoes() {
  const { b, hoje, edita, loja, avisar, registrar, real } = useApp();
  const [editar, setEditar] = useState<Avaliacao | null>(null);
  const [filtro, setFiltro] = useState<"resolver" | "todas">("resolver");
  const av = b.avaliacoes;
  const resp = av.filter((a) => a.nota !== undefined);
  const media = resp.length ? soma(resp, (a) => a.nota!) / resp.length : 0;
  const resolver = resp.filter((a) => a.nota! <= 3 && !a.resolvida);
  const lista = filtro === "resolver" ? resolver : resp;
  const resolverAv = (a: Avaliacao) => {
    repo.alterar(loja.id, "avaliacoes", a.id, { resolvida: true });
    registrar(`Resolveu a reclamação do pedido ${b.pedidos.find((p) => p.id === a.pedidoId)?.numero}`, "avaliacoes");
    avisar("Marcada como resolvida.");
  };
  const resposta = (a: Avaliacao) => {
    const nome = cliente(b, a.clienteId)?.nome.split(" ")[0] ?? "";
    const t = a.comentario ?? "";
    if (real) return `Oi, ${nome}. Aqui é da ${loja.nome}. Vi a sua avaliação e quero resolver. Pode me contar o que aconteceu com o pedido?`;
    if (/trinc|quebr/i.test(t)) return `Oi, ${nome}. Sentimos muito pela peça danificada. Já separamos outra para envio sem custo e mandamos a etiqueta para devolver a anterior. Pode contar com a gente.`;
    if (/atras/i.test(t)) return `Oi, ${nome}. Você tem razão: atrasou e a gente não avisou. Já conversamos com a transportadora e o frete deste pedido será devolvido.`;
    if (/cor|foto/i.test(t)) return `Oi, ${nome}. Obrigado por avisar. Vamos refazer as fotos desse produto. Se quiser trocar, a coleta é por nossa conta.`;
    return `Oi, ${nome}. Obrigado pelo retorno. Já estamos cuidando disso e te chamamos no WhatsApp ainda hoje.`;
  };
  const dist = [5, 4, 3, 2, 1].map((n) => ({ nome: `${n} ${n === 1 ? "estrela" : "estrelas"}`, valor: resp.filter((a) => a.nota === n).length }));
  return (
    <>
      <Cabecalho titulo="Avaliações" frase={real ? "Peça a opinião de todo cliente depois da entrega e registre a resposta. Quem não gostou aparece aqui primeiro, para a loja resolver rápido." : "Depois da entrega, todo cliente recebe o pedido de avaliação. Quem não gostou chega aqui primeiro, para a loja resolver rápido."} acoes={<AcoesCadastro cad={CADASTROS.avaliacoes}><Segmentos rotulo="Filtro" valor={filtro} mudar={setFiltro} opcoes={[{ v: "resolver", r: `Para resolver (${resolver.length})` }, { v: "todas", r: "Todas" }]} /></AcoesCadastro>} />
      <div className="grade g4 kpis">
        <Cartao><Kpi rotulo="Pedidos de avaliação" valor={numero(av.length)} det={real ? "desde o começo" : "últimos 60 dias"} /></Cartao>
        <Cartao><Kpi rotulo="Responderam" valor={pct(av.length ? resp.length / av.length : 0, 0)} /></Cartao>
        <Cartao><Kpi rotulo="Nota média" valor={resp.length ? numero1(media) : "—"} extra={resp.length ? <Estrelas nota={Math.round(media)} /> : undefined} /></Cartao>
        <Cartao><Kpi rotulo="Publicaram no Google" valor={numero(resp.filter((a) => a.noGoogle).length)} /></Cartao>
      </div>
      <Aviso>{real ? "Se convidar para avaliar no Google, convide todo cliente que respondeu, com qualquer nota." : "O convite para avaliar no Google vai para todo cliente que respondeu, com qualquer nota."} Filtrar só os satisfeitos é proibido pelas regras do Google e tira o valor da nota da loja.</Aviso>
      {real && <PedirAvaliacao abrir={setEditar} />}
      {editar && <FormCadastro cad={CADASTROS.avaliacoes} item={editar} fechar={() => setEditar(null)} />}
      <div className="grade g-2-1">
        <Cartao titulo={filtro === "resolver" ? "Reclamações para resolver" : "Avaliações recebidas"}>
          {!lista.length && <p className="sub">{filtro === "todas" ? "Nenhuma avaliação ainda." : "Nada para resolver."}</p>}
          <ul className="lista-linhas">
            {lista.slice(0, 25).map((a) => {
              const p = b.pedidos.find((x) => x.id === a.pedidoId);
              return (
                <li key={a.id} style={{ alignItems: "flex-start", flexWrap: "wrap" }}>
                  <span className="cresce" style={{ minWidth: 240 }}>
                    <span style={{ display: "flex", gap: 8, alignItems: "center" }}><Estrelas nota={a.nota!} /><b>{cliente(b, a.clienteId)?.nome}</b></span>
                    <span>Pedido #{p?.numero} · {relativo(a.enviadaEm, hoje)}</span>
                    {a.comentario && <p style={{ marginTop: 6, fontSize: 14.5, color: "var(--ink)" }}>"{a.comentario}"</p>}
                    {a.nota! <= 3 && !a.resolvida && <p style={{ marginTop: 8, fontSize: 13.5, background: "#f3f6ff", padding: "8px 10px", borderRadius: 10 }}><b>Resposta sugerida:</b> {resposta(a)}</p>}
                  </span>
                  {a.nota! <= 3 && (a.resolvida ? <Etq tom="bom" icone="check">Resolvida</Etq> : edita("avaliacoes") && <span style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>{real && <BotaoWhats tel={cliente(b, a.clienteId)?.telefone ?? ""} texto={resposta(a)} rotulo="Responder" />}<button className="btn claro pq" onClick={() => resolverAv(a)}>Marcar como resolvida</button></span>)}
                </li>
              );
            })}
          </ul>
        </Cartao>
        <Cartao titulo="Distribuição das notas">
          <BarrasH itens={dist} formato={(v) => numero(v)} />
        </Cartao>
      </div>
    </>
  );
}

/** Loja de verdade: a mensagem pedindo a nota, um clique por cliente, e o registro da resposta. */
function PedirAvaliacao({ abrir }: { abrir: (a: Avaliacao) => void }) {
  const { b, hoje, edita, loja } = useApp();
  const faltam = semPedidoDeAvaliacao(b, hoje);
  const esperando = b.avaliacoes.filter((a) => a.nota === undefined);
  if (!edita("avaliacoes") || (!faltam.length && !esperando.length)) return null;
  return (
    <div className="grade g2" style={{ marginBottom: 18 }}>
      <Cartao titulo="Pedir avaliação" sub="Pedidos entregues que ainda não receberam a pergunta">
        {!faltam.length && <p className="sub">Todos já receberam.</p>}
        <ul className="lista-linhas">
          {faltam.slice(0, 8).map((p) => {
            const c = cliente(b, p.clienteId);
            return (
              <li key={p.id} style={{ flexWrap: "wrap" }}>
                <span className="cresce" style={{ minWidth: 150 }}><b>{c?.nome ?? "Cliente removido"}</b><span>Pedido #{p.numero} · {dataCurta(p.data)}</span></span>
                <BotaoWhats
                  tel={c?.telefone ?? ""}
                  rotulo="Pedir nota"
                  texto={`Oi, ${c?.nome.split(" ")[0] ?? ""}! Aqui é da ${loja.nome}. O pedido #${p.numero} chegou certinho? De 1 a 5, que nota você dá para a compra? Se algo não agradou, me conta que eu resolvo.`}
                  aoAbrir={() => { const id = novoId("a"); repo.criar(loja.id, "avaliacoes", { id, pedidoId: p.id, clienteId: p.clienteId, pedidoEm: p.data, enviadaEm: hoje, status: "aguardando" }); }}
                />
              </li>
            );
          })}
        </ul>
        {faltam.length > 8 && <p className="sub">E mais {numero(faltam.length - 8)}.</p>}
      </Cartao>
      <Cartao titulo="Esperando resposta" sub="Quando o cliente responder, registre a nota aqui">
        {!esperando.length && <p className="sub">Nenhuma pergunta em aberto.</p>}
        <ul className="lista-linhas">
          {esperando.slice(0, 8).map((a) => (
            <li key={a.id}><span className="cresce"><b>{cliente(b, a.clienteId)?.nome ?? "Cliente removido"}</b><span>perguntado {relativo(a.enviadaEm, hoje)}</span></span><button className="btn claro pq" onClick={() => abrir(a)}>Registrar nota</button></li>
          ))}
        </ul>
      </Cartao>
    </div>
  );
}

// ---------- avisos do pedido ----------

export function Avisos() {
  const { b, edita, loja, registrar, real, avisar } = useApp();
  const [sel, setSel] = useState(b.avisos[0]?.id);
  const a = b.avisos.find((x) => x.id === sel);
  return (
    <>
      <Cabecalho titulo="Avisos do pedido" frase={real ? "O texto de cada passo do pedido. Quando você muda a situação em Pedidos, a mensagem já aparece escrita com o nome e o número: é só abrir o WhatsApp e enviar." : "O cliente fica sabendo de cada passo sem precisar perguntar: menos mensagem de 'cadê meu pedido' e mais confiança para comprar de novo."} />
      <div className="grade g-2-1">
        <Cartao titulo={real ? "Mensagens por situação do pedido" : "Mensagens automáticas"}>
          <ul className="lista-linhas">
            {b.avisos.map((x) => (
              <li key={x.id}>
                <Chave ligada={x.ativo} rotulo={x.evento} desabilitada={!edita("avisos")} mudar={(v) => { repo.alterar(loja.id, "avisos", x.id, { ativo: v }); registrar(`${v ? "Ligou" : "Desligou"} o aviso "${x.evento}"`, "avisos"); }} />
                <button className="btn fantasma" style={{ flex: 1, justifyContent: "flex-start", textAlign: "left", whiteSpace: "normal", fontWeight: sel === x.id ? 750 : 550 }} onClick={() => setSel(x.id)}>
                  <span><b style={{ display: "block" }}>{x.evento}</b><span className="fraco">{x.titulo}</span></span>
                </button>
                {!real && <span className="num fraco" style={{ whiteSpace: "nowrap" }}>{numero(x.enviados30)} em 30 dias</span>}
              </li>
            ))}
          </ul>
        </Cartao>
        {a && <Cartao titulo="Prévia" sub={a.evento}><Celular loja={loja.nome} texto={preencherTexto(a.texto, loja.nome).replace(/\{valor\}/g, "R$ 189,90")} />{edita("avisos") && <EditarTexto key={a.id} texto={a.texto} campos={real ? ["nome", "numero", "loja", "valor"] : ["nome", "numero", "loja", "link", "rastreio", "previsao", "prazo"]} salvar={(t) => { repo.alterar(loja.id, "avisos", a.id, { texto: t }); registrar(`Mudou o texto do aviso "${a.evento}"`, "avisos"); avisar("Texto salvo."); }} />}</Cartao>}
      </div>
    </>
  );
}

// ---------- conteúdo ----------

const FORMATO: Record<Conteudo["formato"], string> = { carrossel: "Carrossel", reels: "Reels", story: "Story", post: "Post" };
const STATUS_CT: Record<Conteudo["status"], { nome: string; tom: Tom }> = { ideia: { nome: "Ideia", tom: "" }, produzindo: { nome: "Produzindo", tom: "atencao" }, pronto: { nome: "Pronto", tom: "azul" }, publicado: { nome: "Publicado", tom: "bom" } };

export function ConteudoTela() {
  const { b, hoje, edita, loja, avisar, registrar, real } = useApp();
  const [editar, setEditar] = useState<Conteudo | null>(null);
  const [aberto, setAberto] = useState<Conteudo | null>(null);
  const dias = Array.from({ length: 14 }, (_, i) => somarDias(hoje, i - 5));
  const top = rankingProdutos(b, periodo(hoje, 30)).slice(0, 3).map((x) => x.produto);
  const novos = [...b.produtos].sort((a, z) => (a.criadoEm < z.criadoEm ? 1 : -1)).slice(0, 2);
  const ideias: { formato: Conteudo["formato"]; tema: string; gancho: string; produtoId?: string; porque: string }[] = [
    ...(top[0] ? [{ formato: "reels" as const, tema: `${top[0].nome}: por que é o mais vendido`, gancho: real ? "Começar pelo detalhe que faz a pessoa escolher esse" : "Começar pelo detalhe que as pessoas comentam nas avaliações", produtoId: top[0].id, porque: "Mais vendido dos últimos 30 dias" }] : []),
    ...(top[1] ? [{ formato: "carrossel" as const, tema: `Como escolher: ${(top[1].categoria || top[1].nome).toLowerCase()}`, gancho: "Os 3 erros mais comuns antes de comprar", produtoId: top[1].id, porque: real ? "Segundo produto que mais vendeu em 30 dias" : `Categoria que mais vendeu, puxada por ${top[1].nome}` }] : []),
    ...novos.slice(0, 1).map((p) => ({ formato: "post" as const, tema: `Chegou: ${p.nome}`, gancho: "Foto em uso, preço na legenda", produtoId: p.id, porque: "Produto novo no catálogo" })),
    { formato: "story", tema: "Caixinha de perguntas sobre frete e prazo", gancho: "As 3 dúvidas que mais chegam no WhatsApp", porque: real ? "Responder em público poupa pergunta repetida" : "Dúvida mais comum no atendimento" },
  ];
  const adicionar = (i: (typeof ideias)[number]) => {
    const ocupados = new Set(b.conteudos.map((c) => c.data));
    let d = somarDias(hoje, 1);
    while (ocupados.has(d)) d = somarDias(d, 1);
    const id = novoId("ct");
    repo.criar(loja.id, "conteudos", { id, formato: i.formato, tema: i.tema, gancho: i.gancho, data: d, status: "ideia", produtoId: i.produtoId });
    registrar(`Pôs no calendário: ${i.tema}`, "conteudo");
    avisar(`"${i.tema}" entrou no calendário em ${dataCurta(d)}.`);
  };
  return (
    <>
      <Cabecalho titulo="Conteúdo" frase="Calendário de posts com ideias tiradas do que a loja vende de verdade: o mais vendido, o que chegou, o que o cliente pergunta." acoes={<AcoesCadastro cad={CADASTROS.conteudos} />} />
      <Cartao titulo="Calendário" sub="Da semana passada às próximas duas semanas">
        <div className="calendario">
          {dias.map((d) => {
            const cs = b.conteudos.filter((c) => c.data === d);
            return (
              <div key={d} style={{ minHeight: 96, borderRadius: 12, padding: 8, background: d === hoje ? "var(--info-bg)" : "#f8f8f6", border: "1px solid var(--line)" }}>
                <span className="fraco" style={{ fontSize: 11.5, fontWeight: 650, textTransform: "uppercase" }}>{nomeDia(d)} {dataCurta(d)}</span>
                {cs.map((c) => (
                  <button key={c.id} onClick={() => setAberto(c)} style={{ display: "block", width: "100%", textAlign: "left", marginTop: 6, border: 0, borderRadius: 8, padding: "6px 7px", background: "#fff", boxShadow: "0 1px 2px rgba(0,0,0,.06)", fontSize: 12, lineHeight: 1.3 }}>
                    <b style={{ display: "block", fontSize: 11, color: "var(--blue)" }}>{FORMATO[c.formato]}</b>
                    {c.tema}
                  </button>
                ))}
              </div>
            );
          })}
        </div>
      </Cartao>
      <div className="grade g-2-1 mt">
        <Cartao titulo="Ideias a partir das vendas" sub={real ? "Montadas pelo sistema com os dados da loja" : "Montadas pelo sistema com os dados da loja. Com a IA ligada, ela escreve o roteiro e a legenda."}>
          <ul className="lista-linhas">
            {ideias.map((i) => (
              <li key={i.tema} style={{ alignItems: "flex-start" }}>
                <Etq tom="azul">{FORMATO[i.formato]}</Etq>
                <span className="cresce"><b>{i.tema}</b><span>{i.gancho} · {i.porque}</span></span>
                {edita("conteudo") && <button className="btn claro pq" onClick={() => adicionar(i)}>Pôr no calendário</button>}
              </li>
            ))}
          </ul>
        </Cartao>
        <Cartao titulo="Publicados" sub="Alcance de cada post">
          <ul className="lista-linhas">
            {b.conteudos.filter((c) => c.status === "publicado").map((c) => (
              <li key={c.id}><span className="cresce"><b>{c.tema}</b><span>{FORMATO[c.formato]} · {dataCurta(c.data)}</span></span><b className="num">{c.alcance === undefined ? "—" : numero(c.alcance)}</b></li>
            ))}
          </ul>
          {!b.conteudos.some((c) => c.status === "publicado") && <p className="sub">Nenhum post publicado ainda.</p>}
        </Cartao>
      </div>
      {aberto && (
        <Gaveta titulo={aberto.tema} sub={`${FORMATO[aberto.formato]} · ${dataMedia(aberto.data)}`} fechar={() => setAberto(null)} pe={edita("conteudo") ? <><button className="btn claro" style={{ marginRight: "auto" }} onClick={() => (setEditar(aberto), setAberto(null))}>Editar</button>{aberto.status !== "publicado" && <button className="btn menta" onClick={() => { const prox = aberto.status === "ideia" ? "produzindo" : aberto.status === "produzindo" ? "pronto" : "publicado"; repo.alterar(loja.id, "conteudos", aberto.id, { status: prox }); registrar(`Conteúdo "${aberto.tema}": ${STATUS_CT[prox].nome.toLowerCase()}`, "conteudo"); setAberto({ ...aberto, status: prox }); }}>Marcar como {STATUS_CT[aberto.status === "ideia" ? "produzindo" : aberto.status === "produzindo" ? "pronto" : "publicado"].nome.toLowerCase()}</button>}</> : undefined}>
          <Etq tom={STATUS_CT[aberto.status].tom}>{STATUS_CT[aberto.status].nome}</Etq>
          {aberto.gancho && <div><p className="sub">Gancho</p><p style={{ fontSize: 15.5, whiteSpace: "pre-wrap" }}>{aberto.gancho}</p></div>}
          {aberto.produtoId && <p className="sub">Produto: {b.produtos.find((p) => p.id === aberto.produtoId)?.nome}</p>}
          {aberto.slides && (
            <ol style={{ display: "grid", gap: 8 }}>
              {aberto.slides.map((s, i) => <li key={i} className="cartao" style={{ padding: 14 }}><span className="fraco">Slide {i + 1}</span><b style={{ display: "block" }}>{s.titulo}</b><span style={{ fontSize: 14 }}>{s.texto}</span></li>)}
            </ol>
          )}
          {aberto.alcance !== undefined && <Kpi rotulo="Alcance" valor={numero(aberto.alcance)} />}
        </Gaveta>
      )}
      {editar && <FormCadastro cad={CADASTROS.conteudos} item={editar} fechar={() => setEditar(null)} />}
    </>
  );
}
