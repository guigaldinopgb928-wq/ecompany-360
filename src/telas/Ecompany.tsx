import { useState } from "react";
import { useApp } from "../Contexto";
import { AREAS, MODULO, MODULOS, ORDEM_PLANOS, PAPEIS, PLANOS, acesso, planoLibera, type Papel } from "../nucleo/acesso";
import { dataMedia, iniciais, paraISO, reais0, somarDias } from "../nucleo/base";
import { periodo, resumoVendas } from "../nucleo/calculos";
import * as repo from "../nucleo/repo";
import type { Loja, PlanoId } from "../nucleo/tipos";
import { USUARIOS } from "../nucleo/usuarios";
import { Aviso, Cabecalho, Cartao, Chave, Etq, Gaveta, Kpi, Progresso, Segmentos } from "../ui/Comuns";
import { Icone } from "../ui/Icone";

// ---------- clientes da E-Company ----------

export function EcClientes() {
  const { hoje, edita, trocarLoja, avisar, registrar } = useApp();
  const [aberta, setAberta] = useState<string | null>(null);
  const lojas = repo.lojas();
  const podeMudar = edita("ec-clientes");
  return (
    <>
      <Cabecalho titulo="Clientes E‑Company" frase="As lojas atendidas, o plano de cada uma e as áreas liberadas. Mudar o plano aqui muda na hora o que o cliente vê." />
      <div className="grade g4 kpis">
        <Cartao><Kpi rotulo="Lojas atendidas" valor={lojas.length} /></Cartao>
        {ORDEM_PLANOS.slice(1).map((p) => <Cartao key={p}><Kpi rotulo={`Plano ${PLANOS[p].nome}`} valor={lojas.filter((l) => l.plano === p).length} /></Cartao>)}
      </div>
      <div className="grade g2 mt">
        {lojas.map((l) => {
          const b = repo.banco(l.id);
          const r = resumoVendas(b, periodo(hoje, 30));
          const liberados = MODULOS.filter((m) => m.nivel !== 0 && planoLibera(l, m)).length;
          return (
            <Cartao key={l.id} titulo={<span style={{ display: "flex", gap: 10, alignItems: "center" }}><span className="avatar" style={{ background: l.cor, borderRadius: 10 }}>{iniciais(l.nome)}</span>{l.nome}</span>} sub={`${l.segmento} · ${l.cidade} · cliente desde ${dataMedia(l.desde)}`} acoes={<Etq tom="escura">{PLANOS[l.plano].nome}</Etq>}>
              <ul className="lista-linhas">
                <li><span className="cresce">Faturamento em 30 dias</span><b className="num">{reais0(r.faturamento)}</b></li>
                <li><span className="cresce">Especialista</span><b>{USUARIOS.find((u) => u.papel === "especialista" && u.lojas?.includes(l.id))?.nome ?? "Equipe E‑Company"}</b></li>
                <li><span className="cresce">Áreas liberadas</span><b>{liberados} de {MODULOS.filter((m) => m.nivel !== 0).length}</b></li>
                {(l.extras.length > 0 || l.desligados.length > 0) && <li><span className="cresce">Ajustes fora do plano</span><span className="fraco">{[...l.extras.map((x) => `+ ${MODULO[x]?.nome}`), ...l.desligados.map((x) => `− ${MODULO[x]?.nome}`)].join(", ")}</span></li>}
              </ul>
              <div style={{ display: "flex", gap: 8, marginTop: 12, flexWrap: "wrap" }}>
                <button className="btn claro pq" onClick={() => trocarLoja(l.id)}>Abrir a loja</button>
                {podeMudar && <button className="btn pq" onClick={() => setAberta(l.id)}>Plano e áreas</button>}
              </div>
            </Cartao>
          );
        })}
      </div>
      {aberta && <PlanoGaveta loja={lojas.find((l) => l.id === aberta)!} fechar={() => setAberta(null)} salvar={(dados, txt) => { repo.ajustarLoja(aberta, dados); registrar(txt, "ec-clientes"); avisar(txt); }} />}
    </>
  );
}

function PlanoGaveta({ loja, fechar, salvar }: { loja: Loja; fechar: () => void; salvar: (d: Partial<Loja>, txt: string) => void }) {
  const l = repo.lojas().find((x) => x.id === loja.id) ?? loja;
  return (
    <Gaveta titulo={l.nome} sub="O plano libera as áreas. Dá para ligar uma área a mais ou desligar uma do plano, loja por loja." fechar={fechar}>
      <div>
        <p className="sub" style={{ marginBottom: 8 }}>Plano</p>
        <Segmentos rotulo="Plano" valor={l.plano} mudar={(p: PlanoId) => salvar({ plano: p }, `${l.nome} agora está no plano ${PLANOS[p].nome}.`)} opcoes={ORDEM_PLANOS.map((p) => ({ v: p, r: PLANOS[p].nome }))} />
        <p className="sub" style={{ marginTop: 8 }}>{PLANOS[l.plano].frase}</p>
      </div>
      {AREAS.filter((a) => a.id !== "ecompany").map((a) => {
        const mods = MODULOS.filter((m) => m.area === a.id);
        if (!mods.length) return null;
        return (
          <div key={a.id}>
            <p className="sub" style={{ marginBottom: 4, fontWeight: 650 }}>{a.nome}</p>
            <ul className="lista-linhas">
              {mods.map((m) => {
                const doPlano = m.nivel !== 0 && m.nivel <= PLANOS[l.plano].nivel;
                const on = planoLibera(l, m);
                return (
                  <li key={m.id} style={{ padding: "8px 0" }}>
                    <Chave
                      ligada={on}
                      rotulo={m.nome}
                      mudar={(v) => {
                        const extras = l.extras.filter((x) => x !== m.id);
                        const desligados = l.desligados.filter((x) => x !== m.id);
                        if (v && !doPlano) extras.push(m.id);
                        if (!v && doPlano) desligados.push(m.id);
                        salvar({ extras, desligados }, `${m.nome} ${v ? "ligado" : "desligado"} para ${l.nome}.`);
                      }}
                    />
                    <span className="cresce"><b style={{ fontSize: 14 }}>{m.nome}</b><span>{doPlano ? "incluído no plano" : `plano ${PLANOS[ORDEM_PLANOS.find((p) => PLANOS[p].nivel >= m.nivel)!].nome}`}</span></span>
                    {on !== doPlano && <Etq tom="atencao">{on ? "a mais" : "desligado"}</Etq>}
                  </li>
                );
              })}
            </ul>
          </div>
        );
      })}
    </Gaveta>
  );
}

// ---------- implantação ----------

type Passo = { id: string; titulo: string; quem: "cliente" | "equipe"; dia: number; plano: PlanoId };
const ETAPAS: { nome: string; passos: Passo[] }[] = [
  { nome: "1. Diagnóstico", passos: [
    { id: "d1", titulo: "Reunião de diagnóstico: metas, margem, canais e rotina", quem: "equipe", dia: 0, plano: "loja" },
    { id: "d2", titulo: "Definir o plano e as pessoas que vão usar o sistema", quem: "cliente", dia: 1, plano: "loja" },
  ] },
  { nome: "2. Acessos", passos: [
    { id: "a1", titulo: "Certificado digital e CNPJ para buscar as notas dos fornecedores", quem: "cliente", dia: 2, plano: "loja" },
    { id: "a2", titulo: "Acesso à plataforma da loja virtual (pedidos, produtos, cupons)", quem: "cliente", dia: 2, plano: "ecom" },
    { id: "a3", titulo: "Gerenciador de Negócios do Meta, Google Ads e Analytics como parceiro", quem: "cliente", dia: 3, plano: "ecom" },
    { id: "a4", titulo: "Número de WhatsApp da loja na API oficial", quem: "equipe", dia: 5, plano: "performance" },
    { id: "a5", titulo: "Domínio de e-mail autenticado (SPF, DKIM e DMARC)", quem: "equipe", dia: 5, plano: "performance" },
  ] },
  { nome: "3. Dados", passos: [
    { id: "i1", titulo: "Importar produtos com custo, estoque e NCM", quem: "equipe", dia: 4, plano: "loja" },
    { id: "i2", titulo: "Importar clientes só com o consentimento registrado", quem: "equipe", dia: 5, plano: "ecom" },
    { id: "i3", titulo: "Conferir a classe de imposto de cada produto com o contador", quem: "cliente", dia: 8, plano: "master" },
  ] },
  { nome: "4. Configuração", passos: [
    { id: "c1", titulo: "Pixels, API de Conversões e eventos do site conferidos", quem: "equipe", dia: 6, plano: "ecom" },
    { id: "c2", titulo: "Régua de cobrança, avisos do pedido e e-mails automáticos", quem: "equipe", dia: 7, plano: "performance" },
    { id: "c3", titulo: "Regras da IA de atendimento: tom, trocas, prazos e o que passa para a equipe", quem: "equipe", dia: 9, plano: "performance" },
  ] },
  { nome: "5. Entrada no ar", passos: [
    { id: "t1", titulo: "Treinamento da equipe da loja (1 hora)", quem: "equipe", dia: 10, plano: "loja" },
    { id: "t2", titulo: "Primeiro relatório semanal entregue", quem: "equipe", dia: 14, plano: "ecom" },
  ] },
];

export function EcImplantacao() {
  const { loja, edita, registrar } = useApp();
  const lojas = repo.lojas();
  const [id, setId] = useState(loja.id);
  const l = lojas.find((x) => x.id === id) ?? loja;
  const nivel = PLANOS[l.plano].nivel;
  const feitos = repo.preferencia<Record<string, boolean>>(`implantacao:${l.id}`, padraoFeitos(l));
  const passos = ETAPAS.flatMap((e) => e.passos).filter((p) => PLANOS[p.plano].nivel <= nivel);
  const total = passos.filter((p) => feitos[p.id]).length;
  return (
    <>
      <Cabecalho titulo="Implantação" frase="O passo a passo de entrada de cada cliente, com o que é da equipe da E‑Company e o que depende da loja. Os passos mudam com o plano." acoes={<select className="sel" style={{ width: "auto", borderRadius: 99 }} value={id} onChange={(e) => setId(e.target.value)} aria-label="Loja">{lojas.map((x) => <option key={x.id} value={x.id}>{x.nome}</option>)}</select>} />
      <Cartao>
        <div style={{ display: "flex", justifyContent: "space-between", gap: 12, flexWrap: "wrap", alignItems: "center" }}>
          <Kpi rotulo={`${l.nome} · plano ${PLANOS[l.plano].nome}`} valor={`${total} de ${passos.length}`} det="passos concluídos" />
          <div style={{ flex: "1 1 260px", maxWidth: 420 }}><Progresso valor={total / (passos.length || 1)} menta={total === passos.length} /></div>
        </div>
      </Cartao>
      <div className="grade g2 mt">
        {ETAPAS.map((e) => {
          const ps = e.passos.filter((p) => PLANOS[p.plano].nivel <= nivel);
          if (!ps.length) return null;
          return (
            <Cartao key={e.nome} titulo={e.nome}>
              <ul className="lista-linhas">
                {ps.map((p) => (
                  <li key={p.id} style={{ alignItems: "flex-start" }}>
                    <input type="checkbox" checked={!!feitos[p.id]} disabled={!edita("ec-implantacao")} onChange={(ev) => { repo.definirPreferencia(`implantacao:${l.id}`, { ...feitos, [p.id]: ev.target.checked }); registrar(`Implantação ${l.nome}: ${ev.target.checked ? "concluiu" : "reabriu"} "${p.titulo}"`, "ec-implantacao"); }} aria-label={p.titulo} style={{ width: 18, height: 18, marginTop: 2, accentColor: "var(--good)" }} />
                    <span className="cresce"><b style={{ fontSize: 14, color: feitos[p.id] ? "var(--ink-2)" : undefined, fontWeight: feitos[p.id] ? 550 : undefined }}>{p.titulo}</b><span>{feitos[p.id] ? "concluído" : `dia ${p.dia} · até ${dataMedia(somarDias(l.desde, p.dia))}`}</span></span>
                    <Etq tom={p.quem === "equipe" ? "escura" : "azul"}>{p.quem === "equipe" ? "E‑Company" : "Loja"}</Etq>
                  </li>
                ))}
              </ul>
            </Cartao>
          );
        })}
      </div>
    </>
  );
}

/** Lojas antigas já passaram pela implantação inteira; a mais nova está no meio. */
function padraoFeitos(l: Loja): Record<string, boolean> {
  const todos = ETAPAS.flatMap((e) => e.passos);
  if (l.id === "atelie-bruma") return Object.fromEntries(todos.filter((p) => p.dia <= 6).map((p) => [p.id, true]));
  return Object.fromEntries(todos.map((p) => [p.id, true]));
}

// ---------- usuários e acesso ----------

export function EcAcesso() {
  const { loja } = useApp();
  const [papel, setPapel] = useState<Papel>("estoque");
  const lojas = repo.lojas();
  const p = PAPEIS[papel];
  return (
    <>
      <Cabecalho titulo="Usuários e acesso" frase="Duas camadas sempre juntas: o plano da loja libera as áreas e o cargo da pessoa diz o que ela vê e o que ela altera." />
      <Aviso>Na demonstração a regra roda no navegador. No sistema em produção, a mesma tabela vira regra no banco de dados: cada pessoa só recebe os dados da própria loja e do próprio cargo, mesmo que alguém tente abrir a tela por fora.</Aviso>
      <div className="grade g-1-2">
        <Cartao titulo="Pessoas">
          <ul className="lista-linhas">
            {USUARIOS.map((u) => (
              <li key={u.id}>
                <span className="avatar">{iniciais(u.nome)}</span>
                <span className="cresce"><b>{u.nome}</b><span>{PAPEIS[u.papel].nome} · {u.lojaId ? lojas.find((l) => l.id === u.lojaId)?.nome : u.lojas ? `${u.lojas.length} lojas` : "todas as lojas"}</span></span>
                {u.ficticio ? <Etq>fictício</Etq> : <Etq tom="escura">você</Etq>}
              </li>
            ))}
          </ul>
        </Cartao>
        <Cartao titulo="O que cada cargo pode" sub={p.descricao} acoes={<select className="sel" style={{ width: "auto", borderRadius: 99 }} value={papel} onChange={(e) => setPapel(e.target.value as Papel)} aria-label="Cargo">{(Object.keys(PAPEIS) as Papel[]).map((k) => <option key={k} value={k}>{PAPEIS[k].nome}</option>)}</select>}>
          <p className="sub" style={{ marginBottom: 10 }}>Na loja {loja.nome} (plano {PLANOS[loja.plano].nome})</p>
          <div className="tabela-caixa">
            <table className="tabela">
              <thead><tr><th>Área</th><th>Plano</th><th>Acesso</th></tr></thead>
              <tbody>
                {MODULOS.filter((m) => m.nivel !== 0).map((m) => {
                  const u = { id: "x", nome: "x", papel, cargo: "", lojaId: papel === "admin" || papel === "especialista" ? undefined : loja.id, lojas: papel === "especialista" ? [loja.id] : undefined, ficticio: true };
                  const a = acesso(u, loja, m.id);
                  return (
                    <tr key={m.id}>
                      <td><span style={{ display: "inline-flex", gap: 8, alignItems: "center" }}><Icone nome={m.icone} className="p" />{m.nome}</span></td>
                      <td className="fraco">{PLANOS[ORDEM_PLANOS.find((x) => PLANOS[x].nivel >= m.nivel)!].nome}</td>
                      <td>{a === "editar" ? <Etq tom="bom" icone="check">vê e altera</Etq> : a === "ver" ? <Etq tom="azul" icone="olho">só vê</Etq> : a === "fora-do-plano" ? <Etq icone="cadeado">fora do plano</Etq> : <Etq icone="x">não vê</Etq>}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </Cartao>
      </div>
    </>
  );
}

// ---------- registro ----------

export function EcRegistro() {
  useApp(); // assina as mudanças para a lista atualizar sozinha
  const regs = repo.registros();
  const lojas = repo.lojas();
  const nomeLoja = (x: string) => lojas.find((l) => l.id === x)?.nome ?? x;
  return (
    <>
      <Cabecalho titulo="Registro" frase="Tudo o que foi aprovado, alterado e enviado, com quem fez e quando. Nada some: é a memória da operação." acoes={regs.length > 0 && <button className="btn claro" onClick={() => { if (confirm("Voltar a demonstração ao estado inicial? Todas as alterações feitas neste navegador serão apagadas.")) repo.zerarDemonstracao(); }}><Icone nome="retorno" className="p" />Recomeçar a demonstração</button>} />
      <Cartao>
        {!regs.length && <p className="sub">Nada registrado ainda. Aprove uma tarefa na tela Hoje, lance uma nota ou mude um plano: tudo aparece aqui.</p>}
        <ul className="lista-linhas">
          {regs.map((r) => (
            <li key={r.id} style={{ alignItems: "flex-start" }}>
              <Icone nome={MODULO[r.modulo]?.icone ?? "lista"} />
              <span className="cresce"><b style={{ fontSize: 14 }}>{r.acao}</b><span>{r.usuario || "Automação"} · {nomeLoja(r.loja)} · {MODULO[r.modulo]?.nome ?? r.modulo}</span></span>
              <span className="fraco" style={{ whiteSpace: "nowrap", fontSize: 12.5 }}>{dataMedia(paraISO(new Date(r.quando)))}, {new Date(r.quando).toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit" })}</span>
            </li>
          ))}
        </ul>
      </Cartao>
    </>
  );
}
