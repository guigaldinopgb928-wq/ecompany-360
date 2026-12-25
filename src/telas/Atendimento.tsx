import { useMemo, useState } from "react";
import { useApp } from "../Contexto";
import { MODULO, PLANOS, planoLibera, planoQueLibera } from "../nucleo/acesso";
import { iniciais, numero, pct, reais, reais0, relativo, semAcento, soma } from "../nucleo/base";
import { alertasAnuncios, anterior, contarGrupos, fichasClientes, fichasEstoque, periodo, rankingProdutos } from "../nucleo/calculos";
import { custoLiquido } from "../nucleo/impostos";
import { CADASTROS } from "../nucleo/cadastros";
import { novoId } from "../nucleo/planilha";
import type { Mudanca } from "../nucleo/regras";
import * as repo from "../nucleo/repo";
import { tarefasDoDia } from "../nucleo/tarefas";
import type { Conversa } from "../nucleo/tipos";
import { AcoesCadastro, BotaoWhats, ehNovo, Escolher, opcoesClientes } from "../ui/Cadastro";
import { Aviso, Cabecalho, Cartao, Chave, Etq, Gaveta, Kpi, Segmentos, type Tom } from "../ui/Comuns";
import { BarrasH } from "../ui/Graficos";
import { Icone } from "../ui/Icone";

// ---------- atendimento ----------

const CANAL: Record<Conversa["canal"], string> = { whatsapp: "WhatsApp", instagram: "Instagram", site: "Chat do site" };
const STATUS_CV: Record<Conversa["status"], { nome: string; tom: Tom }> = { aberta: { nome: "Com a IA", tom: "azul" }, aguardando: { nome: "Esperando a equipe", tom: "atencao" }, resolvida: { nome: "Resolvida", tom: "bom" } };
const STATUS_REAL: typeof STATUS_CV = { aberta: { nome: "Esperando o cliente", tom: "azul" }, aguardando: { nome: "Para responder", tom: "atencao" }, resolvida: STATUS_CV.resolvida };
const RAPIDAS_REAL = ["Já estou verificando e te respondo em instantes.", "Pode mandar uma foto, por favor?", "Me passa o número do pedido?", "Obrigado pela paciência! Qualquer coisa, é só chamar."];
const RAPIDAS = ["Já estou verificando e te respondo em instantes.", "Pode mandar uma foto, por favor?", "A troca é grátis em até 7 dias. Vou te mandar a etiqueta de devolução.", "Obrigado pela paciência! Qualquer coisa, é só chamar."];

export function Atendimento() {
  const { b, hoje, loja, usuario, edita, avisar, registrar, real } = useApp();
  const [nova, setNova] = useState(false);
  const [quem, setQuem] = useState<"equipe" | "cliente">("equipe");
  const nomes = real ? STATUS_REAL : STATUS_CV;
  const [filtro, setFiltro] = useState<"equipe" | "ia" | "resolvidas" | "todas">("equipe");
  const [sel, setSel] = useState<string | null>(null);
  const [texto, setTexto] = useState("");
  const [produtoId, setProdutoId] = useState("");
  const ordenadas = [...b.conversas].sort((a, z) => (a.data + (a.mensagens.at(-1)?.hora ?? "") < z.data + (z.mensagens.at(-1)?.hora ?? "") ? 1 : -1));
  const lista = ordenadas.filter((c) => (filtro === "equipe" ? c.status === "aguardando" : filtro === "ia" ? c.status === "aberta" : filtro === "resolvidas" ? c.status === "resolvida" : true));
  const atual = b.conversas.find((c) => c.id === (sel ?? lista[0]?.id));
  const pode = edita("atendimento");
  const hora = () => new Date().toTimeString().slice(0, 5);
  const alterar = (c: Conversa, dados: Partial<Conversa>, acao: string, msg?: string) => {
    repo.alterar(loja.id, "conversas", c.id, dados);
    registrar(`Atendimento ${c.nome}: ${acao}`, "atendimento");
    if (msg) avisar(msg);
  };
  // loja de verdade: a resposta sai pelo WhatsApp da pessoa e fica registrada aqui; o que o cliente disse é anotado à mão
  const anotar = (autor: "equipe" | "cliente") => {
    if (!atual || !texto.trim()) return;
    alterar(atual, { mensagens: [...atual.mensagens, { autor, texto: texto.trim(), hora: hora() }], responsavel: "equipe", data: hoje, naoLida: false, status: autor === "equipe" ? "aberta" : "aguardando" }, autor === "equipe" ? "respondeu" : "anotou a mensagem do cliente");
    setTexto("");
    setProdutoId("");
    setQuem("equipe");
  };
  const enviar = () => {
    if (!atual || !texto.trim()) return;
    alterar(atual, { mensagens: [...atual.mensagens, { autor: "equipe", texto: texto.trim(), hora: hora() }], responsavel: "equipe", naoLida: false, status: atual.status === "resolvida" ? "aguardando" : atual.status }, "respondeu");
    setTexto("");
  };
  const ultimoPedido = atual?.clienteId ? b.pedidos.filter((p) => p.clienteId === atual.clienteId).at(-1) : undefined;
  const totalCliente = atual?.clienteId ? soma(b.pedidos.filter((p) => p.clienteId === atual.clienteId && p.status !== "cancelado"), (p) => p.total) : 0;
  const cont = { equipe: b.conversas.filter((c) => c.status === "aguardando").length, ia: b.conversas.filter((c) => c.status === "aberta").length };
  return (
    <>
      <Cabecalho titulo="Atendimento" frase={real ? "Os atendimentos em aberto da loja, com o histórico de cada cliente, para ninguém ficar sem resposta nem repetir a história." : "WhatsApp, Instagram e o chat do site numa caixa só. A IA responde dúvida de prazo, estoque e frete na hora e passa para a equipe o que precisa de gente."} acoes={<><Segmentos rotulo="Filtro" valor={filtro} mudar={(v) => { setFiltro(v); setSel(null); }} opcoes={[{ v: "equipe", r: `${real ? "Para responder" : "Esperando a equipe"} (${cont.equipe})` }, { v: "ia", r: `${real ? "Esperando o cliente" : "Com a IA"} (${cont.ia})` }, { v: "resolvidas", r: "Resolvidas" }, { v: "todas", r: "Todas" }]} />{real && pode && <button className="btn" onClick={() => setNova(true)}><Icone nome="mais" className="p" />Nova conversa</button>}</>} />
      {nova && <NovaConversa fechar={() => setNova(false)} criada={(id) => { setFiltro("equipe"); setSel(id); }} />}
      {real ? <Aviso>Registre aqui os atendimentos que precisam de acompanhamento. A resposta abre pronta no WhatsApp da loja e fica guardada no histórico. Receber as mensagens direto nesta tela, e resposta automática com IA, dependem da API oficial do WhatsApp, que ainda não está ligada.</Aviso> : <Aviso amarelo>Conversas de exemplo, com respostas escritas para a demonstração. Na implantação, a IA atende pelo número oficial da loja com o catálogo, o estoque e as regras da loja, e transfere troca, reclamação e orçamento para a equipe.</Aviso>}
      <section className="cartao caixa-entrada">
        <div className="lista-conv" role="list">
          {lista.map((c) => (
            <button key={c.id} role="listitem" className="item-conv" aria-current={atual?.id === c.id} onClick={() => { setSel(c.id); if (innerWidth < 900) requestAnimationFrame(() => document.querySelector(".caixa-entrada .conv")?.scrollIntoView({ behavior: "smooth", block: "start" })); }}>
              <span className="avatar" style={{ width: 38, height: 38 }}>{iniciais(c.nome)}</span>
              <span style={{ minWidth: 0 }}>
                <b>{c.nome}</b>
                <span style={{ display: "block", whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>{c.assunto} · {c.mensagens.at(-1)?.texto}</span>
              </span>
              <span style={{ display: "grid", justifyItems: "end", gap: 4 }}>
                <span>{relativo(c.data, hoje)}</span>
                {c.naoLida && <span className="ponto" aria-label="não lida" />}
              </span>
            </button>
          ))}
          {!lista.length && <p className="sub" style={{ padding: 16 }}>Nenhuma conversa aqui.</p>}
        </div>
        {atual ? (
          <div className="conv">
            <div className="conv-cab">
              <span className="cresce" style={{ flex: 1, minWidth: 180 }}>
                <b style={{ fontSize: 16 }}>{atual.nome}</b>
                <span className="fraco" style={{ display: "block" }}>{CANAL[atual.canal]} · {atual.assunto}{ultimoPedido ? ` · último pedido #${ultimoPedido.numero} · ${reais0(totalCliente)} em compras` : ""}</span>
              </span>
              <Etq tom={nomes[atual.status].tom}>{nomes[atual.status].nome}</Etq>
              {pode && atual.status !== "resolvida" && atual.responsavel === "ia" && <button className="btn claro pq" onClick={() => alterar(atual, { responsavel: "equipe", status: "aguardando", mensagens: [...atual.mensagens, { autor: "nota", texto: `${usuario.nome.split(" ")[0]} assumiu a conversa.`, hora: hora() }] }, "assumiu")}>Assumir</button>}
              {pode && atual.status !== "resolvida" && <button className="btn claro pq" onClick={() => alterar(atual, { status: "resolvida", naoLida: false }, "resolveu", "Conversa resolvida.")}><Icone nome="check" className="p" />Resolver</button>}
            </div>
            <div className="conv-corpo">
              <div className="chat">
                {atual.mensagens.map((m, i) => (
                  <div key={i} className={`msg ${m.autor}`}>
                    {m.texto}
                    {m.autor !== "nota" && <small>{m.autor === "ia" ? "IA da loja" : m.autor === "equipe" ? "Equipe" : atual.nome.split(" ")[0]} · {m.hora}</small>}
                  </div>
                ))}
              </div>
            </div>
            {pode && (
              <div className="conv-pe">
                <div style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
                  {(real ? RAPIDAS_REAL : RAPIDAS).map((r) => <button key={r} className="btn claro pq" style={{ whiteSpace: "normal", textAlign: "left" }} onClick={() => setTexto(r)}>{r.length > 42 ? r.slice(0, 40) + "…" : r}</button>)}
                </div>
                <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
                  <select className="sel" style={{ width: "100%", minWidth: 0 }} value={produtoId} onChange={(e) => { setProdutoId(e.target.value); const p = b.produtos.find((x) => x.id === e.target.value); if (p) setTexto((t) => `${t ? t + "\n" : ""}${p.nome}: ${reais(p.preco)}${p.estoque > 0 ? (real ? ", temos em estoque" : `, ${p.estoque} em estoque`) : ", sem estoque no momento"}.${real ? "" : ` loja.exemplo/p/${p.sku.toLowerCase()}`}`); }} aria-label="Inserir produto do catálogo">
                    <option value="">Inserir produto do catálogo…</option>
                    {b.produtos.slice(0, real ? 500 : 60).map((p) => <option key={p.id} value={p.id}>{p.nome} · {reais(p.preco)}</option>)}
                  </select>
                </div>
                {real && <Segmentos rotulo="O que registrar" valor={quem} mudar={setQuem} opcoes={[{ v: "equipe", r: "Responder" }, { v: "cliente", r: "Anotar o que o cliente disse" }]} />}
                <form onSubmit={(e) => { e.preventDefault(); if (real) return quem === "cliente" ? anotar("cliente") : undefined; enviar(); setProdutoId(""); }} style={{ display: "flex", gap: 8, flexWrap: real ? "wrap" : undefined }}>
                  <label className="campo" style={{ flex: 1, minWidth: real ? 220 : undefined }}><span className="oculto">Resposta</span><textarea value={texto} onChange={(e) => setTexto(e.target.value)} placeholder={real && quem === "cliente" ? "O que o cliente escreveu ou falou" : "Escreva a resposta"} style={{ minHeight: 64 }} maxLength={1500} /></label>
                  {!real || quem === "cliente" ? (
                    <button className="btn menta" disabled={!texto.trim()} style={{ alignSelf: "end" }}><Icone nome={real ? "check" : "enviar"} className="p" />{real ? "Anotar" : "Enviar"}</button>
                  ) : (
                    <span style={{ alignSelf: "end", display: "flex", gap: 6, flexWrap: "wrap" }}>
                      {texto.trim() ? <BotaoWhats tel={atual.canal === "whatsapp" ? (b.clientes.find((c) => c.id === atual.clienteId)?.telefone ?? "") : ""} texto={texto.trim()} classe="btn menta" aoAbrir={() => anotar("equipe")} /> : <button type="button" className="btn menta" disabled><Icone nome="zap" className="p" />Abrir no WhatsApp</button>}
                      <button type="button" className="btn claro" disabled={!texto.trim()} onClick={() => anotar("equipe")}>Já respondi</button>
                    </span>
                  )}
                </form>
              </div>
            )}
          </div>
        ) : (
          <div className="conv"><p className="sub" style={{ padding: 24 }}>{real && !b.conversas.length ? "Nenhuma conversa registrada. Comece em Nova conversa." : "Escolha uma conversa."}</p></div>
        )}
      </section>
    </>
  );
}

function NovaConversa({ fechar, criada }: { fechar: () => void; criada: (id: string) => void }) {
  const { b, hoje, loja, registrar } = useApp();
  const [clienteId, setCliente] = useState("");
  const [telefone, setTelefone] = useState("");
  const [canal, setCanal] = useState<Conversa["canal"]>("whatsapp");
  const [assunto, setAssunto] = useState("");
  const [texto, setTexto] = useState("");
  const novo = ehNovo(clienteId);
  const salvar = () => {
    const mud: Mudanca[] = [];
    let cid = clienteId;
    if (novo) {
      cid = novoId("c");
      mud.push({ c: "clientes", op: "criar", id: cid, dados: { ...CADASTROS.clientes.nascer({ nome: novo, telefone: telefone.trim(), email: "", cidade: "", origem: CANAL[canal], tipo: "consumidor", aceiteWhatsapp: false, aceiteEmail: false }, hoje, b), id: cid } });
    }
    const nome = novo || b.clientes.find((c) => c.id === cid)?.nome || "Cliente";
    const id = novoId("cv");
    const conversa: Conversa = { id, clienteId: cid, nome, canal, status: "aguardando", responsavel: "equipe", assunto: assunto.trim(), data: hoje, naoLida: false, mensagens: [{ autor: "cliente", texto: texto.trim(), hora: new Date().toTimeString().slice(0, 5) }] };
    void repo.mudar(loja.id, [...mud, { c: "conversas", op: "criar", id, dados: conversa as unknown as Record<string, unknown> }]);
    registrar(`Atendimento ${nome}: abriu`, "atendimento");
    fechar();
    criada(id);
  };
  return (
    <Gaveta titulo="Nova conversa" sub="Um atendimento que precisa de retorno: troca, dúvida, reclamação ou orçamento." fechar={fechar} pe={<button className="btn menta" disabled={!clienteId || !assunto.trim() || !texto.trim()} onClick={salvar}>Abrir conversa</button>}>
      <div className="campo"><span>Cliente</span><Escolher rotulo="Cliente" valor={clienteId} mudar={setCliente} criar opcoes={opcoesClientes(b)} /></div>
      {novo && <label className="campo">Telefone com DDD<input type="tel" value={telefone} onChange={(e) => setTelefone(e.target.value)} maxLength={30} /></label>}
      <div className="grade-campos">
        <label className="campo">Canal<select value={canal} onChange={(e) => setCanal(e.target.value as Conversa["canal"])}>{Object.entries(CANAL).map(([k, r]) => <option key={k} value={k}>{r}</option>)}</select></label>
        <label className="campo">Assunto<input value={assunto} onChange={(e) => setAssunto(e.target.value)} maxLength={80} placeholder="Ex.: Troca de tamanho" /></label>
      </div>
      <label className="campo">O que o cliente disse<textarea value={texto} onChange={(e) => setTexto(e.target.value)} maxLength={1500} /></label>
    </Gaveta>
  );
}

// ---------- automações ----------

/** O que só roda sozinho depois de ligar um serviço de fora. Nada disso tem chave de ligar enquanto não existe. */
const PRECISA_LIGAR: { nome: string; faz: string; precisa: string }[] = [
  { nome: "Pedidos da loja virtual entrando sozinhos", faz: "Hoje entram pela planilha ou lançados à mão", precisa: "chave da plataforma da loja" },
  { nome: "Mensagens saindo sozinhas no WhatsApp", faz: "Aviso de pedido, cobrança e campanha hoje abrem prontos e a equipe envia", precisa: "API oficial do WhatsApp" },
  { nome: "Atendimento com IA", faz: "Responder prazo, estoque e frete a qualquer hora", precisa: "API oficial do WhatsApp e chave de IA" },
  { nome: "E-mails automáticos", faz: "Boas-vindas, carrinho abandonado e pós-venda", precisa: "serviço de e-mail" },
  { nome: "Resultado dos anúncios todo dia", faz: "Hoje vem da planilha do gerenciador", precisa: "acesso às contas da Meta e do Google" },
  { nome: "Notas do fornecedor chegando sozinhas", faz: "Hoje é só soltar o arquivo da nota na tela", precisa: "certificado digital da loja" },
];

type Robo = { id: string; modulo: string; nome: string; quando: string; feito: string };

export function Automacoes() {
  const { b, hoje, loja, edita, usuario, ir, registrar, real } = useApp();
  const p30 = periodo(hoje, 30);
  const fichas = useMemo(() => fichasClientes(b, hoje), [b, hoje]);
  const g = contarGrupos(fichas);
  const est = fichasEstoque(b, hoje);
  const n = (q: number, um: string, varios: string) => `${numero(q)} ${q === 1 ? um : varios}`;
  const reposicao = est.filter((f) => f.situacao === "zerado" || f.situacao === "acabando").length;
  const reais_: Robo[] = [
    { id: "avisos", modulo: "pedidos", nome: "Pedidos parados e avisos ao cliente", quando: "Lembra o que falta separar e enviar, com a mensagem de cada passo já escrita", feito: n(b.pedidos.filter((p) => p.status === "pago" || p.status === "separando").length, "pedido para enviar", "pedidos para enviar") },
    { id: "estoque", modulo: "estoque", nome: "Alerta de estoque e lista de compra", quando: "Calcula pela venda de 30 dias e pelo prazo de cada fornecedor", feito: n(reposicao, "produto para repor", "produtos para repor") },
    { id: "cobranca", modulo: "cobranca", nome: "Régua de cobrança", quando: "Escolhe a mensagem certa para cada dia de atraso", feito: n(b.cobrancas.filter((c) => c.status === "aberta" && c.vencimento < hoje).length, "vencida", "vencidas") },
    { id: "reativacao", modulo: "reativacao", nome: "Detector de clientes esfriando", quando: "Compara o tempo sem comprar com o ritmo de cada cliente", feito: n(g["em-risco"].n, "bom cliente em risco", "bons clientes em risco") },
    { id: "followup", modulo: "leads", nome: "Lembrete de follow-up", quando: "No dia combinado para falar de novo com cada interessado", feito: n(b.leads.filter((l) => l.proximoContato && l.proximoContato <= hoje).length, "retorno para hoje", "retornos para hoje") },
    { id: "atendimento", modulo: "atendimento", nome: "Conversas sem resposta", quando: "Lembra quem está esperando retorno da equipe", feito: n(b.conversas.filter((c) => c.status === "aguardando").length, "para responder", "para responder") },
    { id: "avaliacao", modulo: "avaliacoes", nome: "Clientes insatisfeitos", quando: "Separa quem deu nota 3 ou menos e ainda não foi atendido", feito: n(b.avaliacoes.filter((a) => a.nota !== undefined && a.nota <= 3 && !a.resolvida).length, "para resolver", "para resolver") },
    { id: "anuncios", modulo: "anuncios", nome: "Vigia dos anúncios", quando: "Compara as duas últimas semanas de cada campanha importada", feito: n(alertasAnuncios(b, hoje).length, "alerta hoje", "alertas hoje") },
    { id: "notas", modulo: "notas", nome: "Notas para conferir", quando: "Lembra a nota que ainda não entrou no estoque", feito: n(b.notas.filter((x) => x.status === "importada").length, "esperando", "esperando") },
    { id: "pixels", modulo: "rastreamento", nome: "Pendências de medição", quando: "Lembra a ferramenta de medição marcada com problema", feito: n(b.pixels.filter((x) => x.status !== "ok").length, "com problema", "com problema") },
  ];
  const robos: Robo[] = real ? reais_ : [
    { id: "avisos", modulo: "avisos", nome: "Avisos do pedido", quando: "A cada mudança de status do pedido", feito: `${numero(soma(b.avisos, (a) => a.enviados30))} avisos enviados` },
    { id: "atendimento", modulo: "atendimento", nome: "Atendimento com IA", quando: "Toda mensagem nova, a qualquer hora", feito: `${numero(b.conversas.filter((c) => c.responsavel === "ia").length)} conversas atendidas na amostra` },
    { id: "emails", modulo: "email", nome: "E-mails automáticos", quando: "Cadastro, carrinho abandonado, pós-venda e aniversário", feito: `${numero(soma(b.automacoesEmail, (a) => a.enviados30))} e-mails · ${reais0(soma(b.automacoesEmail, (a) => a.receita30))} em vendas` },
    { id: "cobranca", modulo: "cobranca", nome: "Régua de cobrança", quando: "Todo dia às 9h, para boletos a vencer e vencidos", feito: `${numero(b.cobrancas.reduce((t, c) => t + c.etapas.length, 0))} lembretes` },
    { id: "avaliacao", modulo: "avaliacoes", nome: "Pedido de avaliação", quando: "5 a 9 dias depois da entrega, para todo cliente", feito: `${numero(b.avaliacoes.filter((a) => a.enviadaEm >= p30.de).length)} pedidos de avaliação` },
    { id: "reativacao", modulo: "reativacao", nome: "Detector de clientes esfriando", quando: "Toda segunda-feira", feito: `${numero(g["em-risco"].n)} bons clientes em risco encontrados` },
    { id: "followup", modulo: "leads", nome: "Lembrete de follow-up", quando: "Todo dia às 8h", feito: `${numero(b.leads.filter((l) => l.proximoContato && l.proximoContato <= hoje).length)} retornos para hoje` },
    { id: "notas", modulo: "notas", nome: "Busca de notas do fornecedor", quando: "A cada 6 horas, pela chave de acesso no CNPJ da loja", feito: `${numero(b.notas.filter((n) => n.status === "importada").length)} notas esperando conferência` },
    { id: "estoque", modulo: "estoque", nome: "Alerta de estoque e sugestão de compra", quando: "Todo dia às 7h", feito: `${numero(est.filter((f) => f.situacao === "zerado" || f.situacao === "acabando").length)} produtos para repor` },
    { id: "anuncios", modulo: "anuncios", nome: "Vigia dos anúncios", quando: "Todo dia, olhando as duas últimas semanas", feito: `${numero(alertasAnuncios(b, hoje).length)} alertas hoje` },
    { id: "pixels", modulo: "rastreamento", nome: "Vigia de pixels e tags", quando: "A cada hora", feito: `${numero(b.pixels.filter((x) => x.status !== "ok").length)} com problema` },
    { id: "relatorio", modulo: "relatorio", nome: "Relatório semanal", quando: "Toda segunda às 8h", feito: "4 relatórios no mês" },
    { id: "garimpo", modulo: "garimpo", nome: "Garimpo de demanda", quando: "Toda semana, com as buscas do site e o estoque", feito: `${numero(b.buscas.filter((x) => x.resultados === 0).length)} buscas sem resultado` },
  ];
  const ligados = repo.preferencia<Record<string, boolean>>(`auto:${loja.id}`, {});
  const ligado = (id: string) => ligados[id] !== false;
  return (
    <>
      <Cabecalho titulo="Automações" frase={real ? "O que o sistema confere sozinho e leva para a tela Hoje. Desligue o que a loja não usa. Nada é enviado ao cliente sem alguém da equipe apertar o botão." : "Os robôs que fazem o trabalho repetitivo da loja: avisar, lembrar, cobrar, conferir e vigiar. O que fala com o cliente final passa pela aprovação do dono na tela Hoje."} />
      <div className="grade g4 kpis">
        <Cartao><Kpi rotulo="Automações ligadas" valor={robos.filter((r) => planoLibera(loja, MODULO[r.modulo]) && ligado(r.id)).length} det={`de ${robos.length}`} /></Cartao>
        {real ? (
          <>
            <Cartao><Kpi rotulo="Tarefas encontradas" valor={numero(tarefasDoDia(b, hoje).length)} det="para hoje" /></Cartao>
            <Cartao><Kpi rotulo="Dependem de ligação" valor={PRECISA_LIGAR.length} det="veja no fim da página" /></Cartao>
          </>
        ) : (
          <>
            <Cartao><Kpi rotulo="Avisos e e-mails" valor={numero(soma(b.avisos, (a) => a.enviados30) + soma(b.automacoesEmail, (a) => a.enviados30))} det="últimos 30 dias" /></Cartao>
            <Cartao><Kpi rotulo="Vendas das automações" valor={reais0(soma(b.automacoesEmail, (a) => a.receita30))} det="e-mails automáticos, 30 dias" /></Cartao>
          </>
        )}
        <Cartao><Kpi rotulo="Fora do plano" valor={robos.filter((r) => !planoLibera(loja, MODULO[r.modulo])).length} det={`plano ${PLANOS[loja.plano].nome}`} /></Cartao>
      </div>
      <Cartao className="mt">
        <ul className="lista-linhas">
          {robos.map((r) => {
            const m = MODULO[r.modulo];
            const libera = planoLibera(loja, m);
            return (
              <li key={r.id} style={{ flexWrap: "wrap", opacity: libera ? 1 : 0.75 }}>
                {libera ? <Chave ligada={ligado(r.id)} rotulo={r.nome} desabilitada={!edita("automacoes")} mudar={(v) => { repo.definirPreferencia(`auto:${loja.id}`, { ...ligados, [r.id]: v }); registrar(`${v ? "Ligou" : "Desligou"} a automação "${r.nome}"`, "automacoes"); }} /> : <Icone nome="cadeado" />}
                <span className="cresce" style={{ minWidth: 220 }}><b>{r.nome}</b><span>{r.quando}</span></span>
                {libera ? <span className="num" style={{ fontSize: 13.5, color: "var(--ink-2)" }}>{ligado(r.id) ? r.feito : "desligada"}</span> : <Etq>Plano {PLANOS[planoQueLibera(m)].nome}</Etq>}
                {libera && usuario.papel !== "contador" && <button className="btn fantasma pq" onClick={() => ir(r.modulo)} aria-label={`Abrir ${m.nome}`}><Icone nome="seta" className="p" /></button>}
              </li>
            );
          })}
        </ul>
      </Cartao>
      {real && (
        <Cartao className="mt" titulo="Dependem de ligação" sub="Rodam sozinhas quando a E‑Company ligar o serviço de fora que cada uma usa">
          <ul className="lista-linhas">
            {PRECISA_LIGAR.map((x) => <li key={x.nome} style={{ flexWrap: "wrap" }}><span className="cresce" style={{ minWidth: 220 }}><b>{x.nome}</b><span>{x.faz}</span></span><Etq>{x.precisa}</Etq></li>)}
          </ul>
        </Cartao>
      )}
    </>
  );
}

// ---------- garimpo de produtos ----------

export function Garimpo() {
  const { b, hoje, real } = useApp();
  const p30 = periodo(hoje, 30);
  const ant = anterior(p30);
  const est = fichasEstoque(b, hoje);
  const buscas = b.buscas.filter((x) => x.resultados === 0).sort((a, z) => z.buscas - a.buscas);
  const esgotados = est.filter((f) => f.situacao === "zerado" && f.vendaDia > 0).sort((a, z) => z.vendaDia * z.produto.preco - a.vendaDia * a.produto.preco);
  const parados = est.filter((f) => f.parado).sort((a, z) => z.produto.estoque * z.produto.custo - a.produto.estoque * a.produto.custo);
  const cats = useMemo(() => {
    const agora = new Map<string, number>();
    const antes = new Map<string, number>();
    for (const r of rankingProdutos(b, p30)) agora.set(r.produto.categoria, (agora.get(r.produto.categoria) ?? 0) + r.receita);
    for (const r of rankingProdutos(b, ant)) antes.set(r.produto.categoria, (antes.get(r.produto.categoria) ?? 0) + r.receita);
    return [...agora].map(([c, v]) => ({ c, v, var: antes.get(c) ? v / antes.get(c)! - 1 : 0 })).sort((a, z) => z.var - a.var);
  }, [b, p30.de, ant.de]);
  // para cada busca sem resultado, a categoria mais parecida e quem fornece
  const sugestoes = buscas.slice(0, 6).map((x) => {
    const palavras = semAcento(x.termo).split(/\s+/).filter((w) => w.length > 3);
    const cat = [...new Set(b.produtos.map((p) => p.categoria))]
      .map((c) => ({ c, s: palavras.filter((w) => semAcento(c + " " + b.produtos.filter((p) => p.categoria === c).map((p) => p.nome).join(" ")).includes(w.slice(0, 5))).length }))
      .sort((a, z) => z.s - a.s)[0];
    const forn = b.fornecedores.filter((f) => cat && cat.s > 0 && f.categorias.some((fc) => semAcento(fc).includes(semAcento(cat.c).slice(0, 5)) || semAcento(cat.c).includes(semAcento(fc).slice(0, 5)))).sort((a, z) => (a.regime === z.regime ? a.prazoDias - z.prazoDias : a.regime === "regular" ? -1 : 1))[0] ?? b.fornecedores[0];
    return { ...x, categoria: cat && cat.s > 0 ? cat.c : undefined, forn };
  });
  const custo100 = (r: "simples" | "regular") => custoLiquido(100, r, "padrao").liquido;
  return (
    <>
      <Cabecalho titulo="Garimpo de produtos" frase="O que vender a seguir, a partir do que os clientes já pedem: buscas sem resultado no site, produtos que esgotaram com procura e categorias que estão crescendo." acoes={real && <AcoesCadastro cad={CADASTROS.buscas} />} />
      <Aviso>{real ? "Os sinais vêm dos dados da própria loja. Anote aqui o que o cliente pediu e a loja não tinha, ou importe o relatório de buscas do site: é a melhor pista do que comprar." : "Os sinais vêm dos dados da própria loja. A busca em catálogos de fornecedores e atacadistas liga na implantação, com os fornecedores que a loja já usa e os que ela aprovar."}</Aviso>
      <div className="grade g4 kpis">
        <Cartao><Kpi rotulo="Buscas sem resultado" valor={numero(soma(buscas, (x) => x.buscas))} det={`${buscas.length} termos diferentes`} /></Cartao>
        <Cartao><Kpi rotulo="Esgotados com procura" valor={esgotados.length} det={`${reais0(soma(esgotados, (f) => f.vendaDia * 7 * f.produto.preco))} por semana sem vender`} /></Cartao>
        <Cartao><Kpi rotulo="Categoria que mais cresce" valor={cats[0] ? `${cats[0].var > 0 ? "+" : ""}${pct(cats[0].var, 0)}` : "—"} det={cats[0]?.c} /></Cartao>
        <Cartao><Kpi rotulo="Dinheiro parado" valor={reais0(soma(parados, (f) => f.produto.estoque * f.produto.custo))} det={`${parados.length} produtos sem venda há 45 dias`} /></Cartao>
      </div>
      <div className="grade g-2-1 mt">
        <Cartao titulo="Produtos para testar" sub="O cliente procurou no site e não achou. Teste com um lote pequeno antes de comprar volume.">
          {!sugestoes.length && <p className="sub">Nenhuma busca sem resultado registrada.</p>}
          <ul>
            {sugestoes.map((s) => (
              <li className="tarefa" key={s.termo}>
                <span className="bola"><Icone nome="lupa" /></span>
                <div>
                  <b>"{s.termo}"</b>
                  <p>{numero(s.buscas)} buscas sem resultado, a última {relativo(s.ultima, hoje)}. Não existe no catálogo hoje.</p>
                  {s.forn && <div className="imp"><span className="etq azul">Pedir orçamento a {s.forn.nome} · entrega em {s.forn.prazoDias} dias{s.forn.pedidoMinimo ? ` · mínimo ${reais0(s.forn.pedidoMinimo)}` : ""}</span></div>}
                </div>
                <span />
              </li>
            ))}
          </ul>
        </Cartao>
        <div className="grade" style={{ alignContent: "start" }}>
          <Cartao titulo="Categorias: últimos 30 dias contra os 30 anteriores">
            <BarrasH itens={cats.slice(0, 8).map((c) => ({ nome: c.c, valor: c.v, det: `${c.var > 0 ? "+" : ""}${pct(c.var, 0)}` }))} formato={reais0} />
            <ul className="lista-linhas" style={{ marginTop: 10 }}>
              {cats.slice(0, 4).map((c) => <li key={c.c} style={{ padding: "6px 0" }}><span className="cresce">{c.c}</span><Etq tom={c.var > 0.05 ? "bom" : c.var < -0.05 ? "ruim" : ""}>{c.var > 0 ? "+" : ""}{pct(c.var, 0)}</Etq></li>)}
            </ul>
          </Cartao>
          <Cartao titulo="Compra que rende mais" sub="R$ 100 em mercadoria de alíquota cheia, a partir de março de 2027">
            <ul className="lista-linhas">
              <li><span className="cresce">Fornecedor do regime regular</span><b className="num">{reais(custo100("regular"))}</b></li>
              <li><span className="cresce">Fornecedor do Simples</span><b className="num">{reais(custo100("simples"))}</b></li>
            </ul>
            <p className="sub" style={{ marginTop: 8 }}>Custo depois do crédito de CBS. Use para comparar orçamentos de fornecedores novos.</p>
          </Cartao>
        </div>
      </div>
      <div className="grade g2 mt">
        <Cartao titulo="Esgotados com procura" sub="Voltar com estes antes de procurar novidade">
          {!esgotados.length && <p className="sub">Nenhum produto esgotado com venda recente.</p>}
          <ul className="lista-linhas">
            {esgotados.slice(0, 8).map((f) => (
              <li key={f.produto.id}><span className="cresce"><b>{f.produto.nome}</b><span>vendia {f.vendaDia.toLocaleString("pt-BR", { maximumFractionDigits: 1 })} por dia{b.fornecedores.some((x) => x.id === f.produto.fornecedorId) ? ` · ${b.fornecedores.find((x) => x.id === f.produto.fornecedorId)!.nome}` : ""}</span></span><b className="num">{reais0(f.vendaDia * 7 * f.produto.preco)}/sem</b></li>
            ))}
          </ul>
        </Cartao>
        <Cartao titulo="Dinheiro parado na prateleira" sub="Sem venda há mais de 45 dias: combo, brinde ou queima">
          {!parados.length && <p className="sub">Nenhum produto parado.</p>}
          <ul className="lista-linhas">
            {parados.slice(0, 8).map((f) => (
              <li key={f.produto.id}><span className="cresce"><b>{f.produto.nome}</b><span>{f.produto.estoque} unidades · {f.produto.categoria}</span></span><b className="num">{reais0(f.produto.estoque * f.produto.custo)}</b></li>
            ))}
          </ul>
        </Cartao>
      </div>
    </>
  );
}

