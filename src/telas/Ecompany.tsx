import { useEffect, useState } from "react";
import { useApp } from "../Contexto";
import { AREAS, MODULO, MODULOS, ORDEM_PLANOS, PAPEIS, PLANOS, acesso, planoLibera, type Papel } from "../nucleo/acesso";
import { dataMedia, iniciais, paraISO, reais0, somarDias } from "../nucleo/base";
import { periodo, resumoVendas } from "../nucleo/calculos";
import { lerNumero } from "../nucleo/planilha";
import * as remoto from "../nucleo/remoto";
import * as repo from "../nucleo/repo";
import type { Loja, PlanoId, Regime } from "../nucleo/tipos";
import { USUARIOS } from "../nucleo/usuarios";
import { Aviso, Cabecalho, Cartao, Chave, Etq, Gaveta, Kpi, Progresso, Segmentos } from "../ui/Comuns";
import { Icone } from "../ui/Icone";

// ---------- clientes da E-Company ----------

export function EcClientes() {
  const { hoje, edita, trocarLoja, avisar, registrar, real, ir } = useApp();
  const [aberta, setAberta] = useState<string | null>(null);
  const [ficha, setFicha] = useState<Loja | "nova" | null>(null);
  useEffect(() => {
    if (real) void remoto.carregarResumos().catch(() => {});
  }, [real]);
  const abrir = (id: string) => {
    ir("hoje");
    trocarLoja(id);
  };
  const lojas = repo.lojas();
  const podeMudar = edita("ec-clientes");
  return (
    <>
      <Cabecalho titulo="Clientes E‑Company" frase="As lojas atendidas, o plano de cada uma e as áreas liberadas. Mudar o plano aqui muda na hora o que o cliente vê." acoes={real && podeMudar && <button className="btn" onClick={() => setFicha("nova")}><Icone nome="mais" className="p" />Nova loja</button>} />
      <div className="grade g4 kpis">
        <Cartao><Kpi rotulo="Lojas atendidas" valor={lojas.length} /></Cartao>
        {ORDEM_PLANOS.slice(1).map((p) => <Cartao key={p}><Kpi rotulo={`Plano ${PLANOS[p].nome}`} valor={lojas.filter((l) => l.plano === p).length} /></Cartao>)}
      </div>
      <div className="grade g2 mt">
        {lojas.map((l) => {
          const r = real ? { faturamento: remoto.estado()?.resumos[l.id]?.faturamento ?? 0 } : resumoVendas(repo.banco(l.id), periodo(hoje, 30));
          const liberados = MODULOS.filter((m) => m.nivel !== 0 && planoLibera(l, m)).length;
          return (
            <Cartao key={l.id} titulo={<span style={{ display: "flex", gap: 10, alignItems: "center" }}><span className="avatar" style={{ background: l.cor, borderRadius: 10 }}>{iniciais(l.nome)}</span>{l.nome}</span>} sub={[l.segmento, l.cidade, `cliente desde ${dataMedia(l.desde)}`].filter(Boolean).join(" · ")} acoes={<Etq tom="escura">{PLANOS[l.plano].nome}</Etq>}>
              <ul className="lista-linhas">
                <li><span className="cresce">Faturamento em 30 dias</span><b className="num">{reais0(r.faturamento)}</b></li>
                <li><span className="cresce">Especialista</span><b>{(real ? l.responsavel : USUARIOS.find((u) => u.papel === "especialista" && u.lojas?.includes(l.id))?.nome) || "Equipe E‑Company"}</b></li>
                <li><span className="cresce">Áreas liberadas</span><b>{liberados} de {MODULOS.filter((m) => m.nivel !== 0).length}</b></li>
                {(l.extras.length > 0 || l.desligados.length > 0) && <li><span className="cresce">Ajustes fora do plano</span><span className="fraco">{[...l.extras.map((x) => `+ ${MODULO[x]?.nome}`), ...l.desligados.map((x) => `− ${MODULO[x]?.nome}`)].join(", ")}</span></li>}
              </ul>
              <div style={{ display: "flex", gap: 8, marginTop: 12, flexWrap: "wrap" }}>
                <button className="btn claro pq" onClick={() => abrir(l.id)}>Abrir a loja</button>
                {podeMudar && <button className="btn pq" onClick={() => setAberta(l.id)}>Plano e áreas</button>}
                {real && podeMudar && <button className="btn fantasma pq" onClick={() => setFicha(l)}>Dados da loja</button>}
              </div>
            </Cartao>
          );
        })}
      </div>
      {aberta && <PlanoGaveta loja={lojas.find((l) => l.id === aberta)!} fechar={() => setAberta(null)} salvar={(dados, txt) => { repo.ajustarLoja(aberta, dados); registrar(txt, "ec-clientes"); avisar(txt); }} />}
      {ficha && (
        <Gaveta titulo={ficha === "nova" ? "Nova loja" : ficha.nome} fechar={() => setFicha(null)}>
          <FormLoja loja={ficha === "nova" ? undefined : ficha} salvo={(l, nova) => { setFicha(null); if (nova) { avisar(`${l.nome} cadastrada. Agora crie o acesso do dono em Usuários e acesso.`); abrir(l.id); } else avisar("Dados salvos."); }} />
          {ficha !== "nova" && <ApagarLoja loja={ficha} pronto={() => { setFicha(null); avisar("Loja apagada, com todos os dados dela."); }} />}
        </Gaveta>
      )}
    </>
  );
}

const NOMES_REGIME: Record<Regime, string> = { simples: "Simples Nacional", presumido: "Lucro presumido", real: "Lucro real" };

/** Cria ou altera uma loja. Só no sistema com login. */
export function FormLoja({ loja, salvo }: { loja?: Loja; salvo: (l: Loja, nova: boolean) => void }) {
  const [v, setV] = useState(() => ({
    nome: loja?.nome ?? "", segmento: loja?.segmento ?? "", cidade: loja?.cidade ?? "", responsavel: loja?.responsavel ?? "", plano: loja?.plano ?? ("ecom" as PlanoId), regime: loja?.regime ?? ("simples" as Regime),
    desde: loja?.desde ?? paraISO(new Date()), cor: loja?.cor || "#1457ff", metaMensal: loja?.metaMensal ? String(loja.metaMensal) : "",
  }));
  const [erro, setErro] = useState("");
  const [indo, setIndo] = useState(false);
  const por = (k: keyof typeof v) => (e: { target: { value: string } }) => setV({ ...v, [k]: e.target.value });
  const salvar = async (e: React.FormEvent) => {
    e.preventDefault();
    const meta = v.metaMensal.trim() ? lerNumero(v.metaMensal) : 0;
    if (meta === null) return setErro("Confira a meta de vendas.");
    setErro("");
    setIndo(true);
    const dados = { ...v, metaMensal: meta };
    try {
      if (loja) {
        repo.ajustarLoja(loja.id, dados);
        salvo({ ...loja, ...dados }, false);
      } else salvo(await remoto.criarLoja(dados), true);
    } catch (x) {
      setErro((x as Error).message);
      setIndo(false);
    }
  };
  return (
    <form onSubmit={salvar} style={{ display: "grid", gap: 14 }}>
      <div className="grade-campos">
        <label className="campo">Nome da loja<input required maxLength={80} value={v.nome} onChange={por("nome")} /></label>
        <label className="campo">O que vende<input maxLength={80} value={v.segmento} onChange={por("segmento")} placeholder="Moda, suplementos, casa…" /></label>
        <label className="campo">Cidade<input maxLength={80} value={v.cidade} onChange={por("cidade")} /></label>
        <label className="campo">Plano<select value={v.plano} onChange={por("plano")}>{ORDEM_PLANOS.map((p) => <option key={p} value={p}>{PLANOS[p].nome}</option>)}</select></label>
        <label className="campo">Regime de imposto<select value={v.regime} onChange={por("regime")}>{(Object.keys(NOMES_REGIME) as Regime[]).map((r) => <option key={r} value={r}>{NOMES_REGIME[r]}</option>)}</select></label>
        <label className="campo">Meta de vendas por mês (R$)<input inputMode="decimal" value={v.metaMensal} onChange={por("metaMensal")} placeholder="0,00" /></label>
        <label className="campo">Quem cuida na E‑Company<input maxLength={80} value={v.responsavel} onChange={por("responsavel")} /></label>
        <label className="campo">Cliente desde<input type="date" required value={v.desde} onChange={por("desde")} /></label>
        <label className="campo">Cor da loja no menu<input type="color" value={v.cor} onChange={por("cor")} style={{ padding: 4, height: 42 }} /></label>
      </div>
      <p className="sub">{PLANOS[v.plano].frase}</p>
      {erro && <p className="erro" role="alert">{erro}</p>}
      <button className="btn menta" style={{ justifySelf: "start" }} disabled={indo}>{indo ? "Salvando…" : loja ? "Salvar dados" : "Cadastrar loja"}</button>
    </form>
  );
}

function ApagarLoja({ loja, pronto }: { loja: Loja; pronto: () => void }) {
  const [abre, setAbre] = useState(false);
  const [nome, setNome] = useState("");
  const [erro, setErro] = useState("");
  if (!abre) return <button className="btn perigo pq" style={{ justifySelf: "start" }} onClick={() => setAbre(true)}>Apagar esta loja</button>;
  return (
    <div className="cartao" style={{ display: "grid", gap: 12 }}>
      <p><b>Isto apaga a loja, os pedidos, os clientes e todo o resto. Não tem volta.</b></p>
      <label className="campo">Para confirmar, escreva: {loja.nome}<input value={nome} onChange={(e) => setNome(e.target.value)} /></label>
      {erro && <p className="erro" role="alert">{erro}</p>}
      <div style={{ display: "flex", gap: 8 }}>
        <button className="btn perigo" disabled={nome.trim() !== loja.nome} onClick={() => remoto.apagarLoja(loja.id, nome.trim()).then(pronto, (e) => setErro(e.message))}>Apagar para sempre</button>
        <button className="btn fantasma" onClick={() => setAbre(false)}>Voltar</button>
      </div>
    </div>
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
  const { loja, edita, registrar, real, trocarLoja } = useApp();
  const lojas = repo.lojas();
  const [id, setIdDemo] = useState(loja.id);
  const setId = real ? trocarLoja : setIdDemo; // no sistema com login, os passos vêm junto com a loja aberta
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
  if (!l.ficticia) return {};
  const todos = ETAPAS.flatMap((e) => e.passos);
  if (l.id === "atelie-bruma") return Object.fromEntries(todos.filter((p) => p.dia <= 6).map((p) => [p.id, true]));
  return Object.fromEntries(todos.map((p) => [p.id, true]));
}

// ---------- usuários e acesso ----------

export function EcAcesso() {
  const { loja, real } = useApp();
  const [papel, setPapel] = useState<Papel>("estoque");
  const lojas = repo.lojas();
  const p = PAPEIS[papel];
  return (
    <>
      <Cabecalho titulo="Usuários e acesso" frase="Duas camadas sempre juntas: o plano da loja libera as áreas e o cargo da pessoa diz o que ela vê e o que ela altera." />
      {!real && <Aviso>Na demonstração a regra roda no navegador. No sistema com login, a mesma tabela é conferida no servidor: cada pessoa só recebe os dados da própria loja e do próprio cargo, mesmo que alguém tente abrir a tela por fora.</Aviso>}
      <div className="grade g-1-2">
        {real ? <Pessoas /> : <Cartao titulo="Pessoas">
          <ul className="lista-linhas">
            {USUARIOS.map((u) => (
              <li key={u.id}>
                <span className="avatar">{iniciais(u.nome)}</span>
                <span className="cresce"><b>{u.nome}</b><span>{PAPEIS[u.papel].nome} · {u.lojaId ? lojas.find((l) => l.id === u.lojaId)?.nome : u.lojas ? `${u.lojas.length} lojas` : "todas as lojas"}</span></span>
                {u.ficticio ? <Etq>fictício</Etq> : <Etq tom="escura">você</Etq>}
              </li>
            ))}
          </ul>
        </Cartao>}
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

/** As contas de verdade: criar, alterar, desligar e gerar senha provisória. */
function Pessoas() {
  const { usuario, avisar } = useApp();
  const [aberta, setAberta] = useState<remoto.Pessoa | "nova" | null>(null);
  const [senha, setSenha] = useState<{ nome: string; email: string; senha: string } | null>(null);
  const [erro, setErro] = useState("");
  const carregar = () => remoto.carregarPessoas().then(() => setErro(""), (e) => setErro(e.message));
  useEffect(() => void carregar(), []);
  const lojas = repo.lojas();
  const pessoas = remoto.estado()?.pessoas ?? [];
  const onde = (p: remoto.Pessoa) => (p.papel === "admin" ? "todas as lojas" : p.lojas.map((id) => lojas.find((l) => l.id === id)?.nome).filter(Boolean).join(", ") || "sem loja");
  const copiar = async (s: NonNullable<typeof senha>) => {
    try {
      await navigator.clipboard.writeText(`E-Company 360\nEndereço: ${location.origin}/#/entrar\nE-mail: ${s.email}\nSenha provisória: ${s.senha}\nNo primeiro acesso o sistema pede para criar a sua senha.`);
      avisar("Acesso copiado. Mande só para a própria pessoa.");
    } catch {
      avisar("Não consegui copiar neste navegador.");
    }
  };
  return (
    <Cartao titulo="Pessoas" acoes={<button className="btn pq" onClick={() => setAberta("nova")}><Icone nome="mais" className="p" />Nova pessoa</button>}>
      {senha && (
        <div className="resumo-csv" role="status" style={{ marginBottom: 12 }}>
          <p>Senha provisória de <b>{senha.nome}</b>: <code style={{ fontSize: 16, userSelect: "all" }}>{senha.senha}</code></p>
          <p className="sub">Ela só aparece agora. No primeiro acesso, a pessoa cria a própria senha.</p>
          <div style={{ display: "flex", gap: 8 }}><button className="btn menta pq" onClick={() => copiar(senha)}><Icone nome="copiar" className="p" />Copiar acesso</button><button className="btn fantasma pq" onClick={() => setSenha(null)}>Já guardei</button></div>
        </div>
      )}
      {erro && <p className="erro" role="alert">{erro}</p>}
      <ul className="lista-linhas">
        {pessoas.map((p) => (
          <li key={p.id} style={{ opacity: p.ativo ? 1 : 0.6 }}>
            <span className="avatar">{iniciais(p.nome)}</span>
            <span className="cresce"><b>{p.nome}</b><span>{PAPEIS[p.papel].nome} · {onde(p)}</span></span>
            {p.id === usuario.id ? <Etq tom="escura">você</Etq> : !p.ativo ? <Etq>desligada</Etq> : p.provisoria ? <Etq tom="atencao">não entrou</Etq> : null}
            <button className="btn fantasma pq" onClick={() => setAberta(p)}>Editar</button>
          </li>
        ))}
      </ul>
      {aberta && (
        <PessoaGaveta
          p={aberta === "nova" ? undefined : aberta}
          fechar={() => setAberta(null)}
          pronto={(s) => {
            setAberta(null);
            if (s) setSenha(s);
            else avisar("Acesso salvo.");
            void carregar();
          }}
        />
      )}
    </Cartao>
  );
}

function PessoaGaveta({ p, fechar, pronto }: { p?: remoto.Pessoa; fechar: () => void; pronto: (senha?: { nome: string; email: string; senha: string }) => void }) {
  const { usuario, loja } = useApp();
  const lojas = repo.lojas();
  const [v, setV] = useState({ nome: p?.nome ?? "", email: p?.email ?? "", cargo: p?.cargo ?? "", papel: p?.papel ?? ("dono" as Papel), lojas: p?.lojas ?? [loja.id], ativo: p?.ativo ?? true });
  const [erro, setErro] = useState("");
  const [indo, setIndo] = useState(false);
  const eu = p?.id === usuario.id;
  const chamar = async (f: () => Promise<{ senha?: string }>) => {
    setIndo(true);
    setErro("");
    try {
      const r = await f();
      pronto(r.senha ? { nome: v.nome, email: v.email.trim().toLowerCase(), senha: r.senha } : undefined);
    } catch (e) {
      setErro((e as Error).message);
      setIndo(false);
    }
  };
  return (
    <Gaveta
      titulo={p ? p.nome : "Nova pessoa"}
      sub={p ? (p.ultimoAcesso ? `Último acesso em ${dataMedia(paraISO(new Date(p.ultimoAcesso)))}` : "Ainda não entrou") : "O sistema cria uma senha provisória para você mandar à pessoa."}
      fechar={fechar}
      pe={<button className="btn menta" disabled={indo} onClick={() => chamar(() => remoto.api("usuario", { id: p?.id, ...v }))}>{p ? "Salvar" : "Criar acesso"}</button>}
    >
      <div className="grade-campos">
        <label className="campo">Nome<input maxLength={80} value={v.nome} onChange={(e) => setV({ ...v, nome: e.target.value })} /></label>
        <label className="campo">E-mail<input type="email" value={v.email} onChange={(e) => setV({ ...v, email: e.target.value })} /></label>
        <label className="campo">Acesso<select value={v.papel} disabled={eu} onChange={(e) => setV({ ...v, papel: e.target.value as Papel })}>{(Object.keys(PAPEIS) as Papel[]).map((k) => <option key={k} value={k}>{PAPEIS[k].nome}</option>)}</select></label>
        <label className="campo">Função na empresa<input maxLength={80} value={v.cargo} onChange={(e) => setV({ ...v, cargo: e.target.value })} placeholder="Ex.: Dona da loja" /></label>
      </div>
      <p className="sub">{PAPEIS[v.papel].descricao}</p>
      {v.papel === "especialista" ? (
        <div>
          <p className="sub" style={{ marginBottom: 6 }}>Lojas que atende</p>
          {lojas.map((l) => <label key={l.id} className="campo-sim" style={{ padding: "5px 0" }}><input type="checkbox" checked={v.lojas.includes(l.id)} onChange={(e) => setV({ ...v, lojas: e.target.checked ? [...v.lojas, l.id] : v.lojas.filter((x) => x !== l.id) })} /><span>{l.nome}</span></label>)}
        </div>
      ) : v.papel !== "admin" ? (
        <label className="campo">Loja<select value={v.lojas[0] ?? ""} onChange={(e) => setV({ ...v, lojas: [e.target.value] })}>{lojas.map((l) => <option key={l.id} value={l.id}>{l.nome}</option>)}</select></label>
      ) : null}
      {p && !eu && (
        <>
          <label className="campo-sim"><input type="checkbox" checked={v.ativo} onChange={(e) => setV({ ...v, ativo: e.target.checked })} /><span>Pode entrar no sistema<small>Desmarcar derruba o acesso na hora. O que a pessoa fez continua no registro.</small></span></label>
          <button className="btn claro pq" style={{ justifySelf: "start" }} disabled={indo} onClick={() => chamar(() => remoto.api("nova-senha", { id: p.id }))}>Gerar senha provisória</button>
        </>
      )}
      {erro && <p className="erro" role="alert">{erro}</p>}
    </Gaveta>
  );
}

// ---------- registro ----------

export function EcRegistro() {
  const { real } = useApp(); // assina as mudanças para a lista atualizar sozinha
  useEffect(() => {
    if (real) void remoto.carregarRegistro().catch(() => {});
  }, [real]);
  const regs = repo.registros();
  const lojas = repo.lojas();
  const nomeLoja = (x: string) => lojas.find((l) => l.id === x)?.nome ?? x;
  return (
    <>
      <Cabecalho titulo="Registro" frase="Tudo o que foi aprovado, alterado e enviado, com quem fez e quando. É a memória da operação." acoes={!real && regs.length > 0 && <button className="btn claro" onClick={() => { if (confirm("Voltar a demonstração ao estado inicial? Todas as alterações feitas neste navegador serão apagadas.")) repo.zerarDemonstracao(); }}><Icone nome="retorno" className="p" />Recomeçar a demonstração</button>} />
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
