import { useEffect, useState, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { ProvedorApp, useApp, useVersao } from "./Contexto";
import { AREAS, MODULO, MODULOS, PAPEIS, PLANOS, equipeEcompany, planoLibera, planoQueLibera, podeVerLoja } from "./nucleo/acesso";
import { dataMedia, iniciais } from "./nucleo/base";
import * as repo from "./nucleo/repo";
import { tarefasDoDia } from "./nucleo/tarefas";
import { USUARIOS, usuario as acharUsuario } from "./nucleo/usuarios";
import { Icone } from "./ui/Icone";
import { Conta, TrocarSenha, pedeConta, querConta, telaInicial } from "./telas/Conta";
import { TELAS } from "./telas/indice";

const SITE = "https://ecompany-site-steel.vercel.app";

export default function App() {
  useVersao();
  // dois jeitos de usar: a demonstração, aberta a todos, e o sistema com login
  const [conta, setConta] = useState(querConta);
  useEffect(() => {
    const f = () => pedeConta() && setConta(true);
    addEventListener("hashchange", f);
    return () => removeEventListener("hashchange", f);
  }, []);
  if (conta)
    return (
      <Conta demonstracao={() => setConta(false)}>
        <Estrutura />
      </Conta>
    );
  return <Demonstracao />;
}

function Demonstracao() {
  const s = repo.sessao();
  const u = s ? acharUsuario(s.usuarioId) : undefined;
  if (!s || !u) return <Entrada />;
  const lojas = repo.lojas().filter((l) => podeVerLoja(u, l));
  const lojaId = lojas.some((l) => l.id === s.lojaId) ? s.lojaId : lojas[0]?.id;
  if (!lojaId) return <Entrada />;
  return (
    <ProvedorApp
      key={u.id + lojaId}
      usuario={u}
      lojaId={lojaId}
      trocarLoja={(id) => repo.definirSessao({ usuarioId: u.id, lojaId: id })}
      sair={() => {
        repo.definirSessao(null);
        location.hash = "";
      }}
    >
      <Estrutura />
    </ProvedorApp>
  );
}

// ---------- entrada: escolher com quem entrar ----------

function Entrada() {
  const lojas = repo.lojas();
  const entrar = (id: string) => {
    const u = acharUsuario(id)!;
    const loja = u.lojaId ?? (u.lojas?.[0] ?? lojas[0].id);
    location.hash = `#/${telaInicial(u.papel)}`;
    repo.definirSessao({ usuarioId: id, lojaId: loja });
  };
  const grupo = (titulo: string, ids: string[]) => (
    <>
      <h3>{titulo}</h3>
      {ids.map((id) => {
        const u = acharUsuario(id)!;
        const loja = lojas.find((l) => l.id === u.lojaId);
        return (
          <button key={id} className="perfil" onClick={() => entrar(id)}>
            <span className="avatar" style={loja ? { background: loja.cor } : undefined}>
              {iniciais(u.nome)}
            </span>
            <span>
              <b>{u.nome}</b>
              <span>{u.cargo}</span>
            </span>
            <span className={`etq ${u.papel === "admin" ? "ouro" : ""}`}>{u.papel === "admin" ? "Acesso total" : loja && (u.papel === "dono" || u.papel === "gerente") ? PLANOS[loja.plano].nome : PAPEIS[u.papel].nome}</span>
          </button>
        );
      })}
    </>
  );
  return (
    <main className="entrada">
      <div className="entrada-grade">
        <div>
          <img className="logo-e" src="/e-marca.svg" alt="" width={120} height={124} />
          <h1>
            E‑Company <span>360</span>
          </h1>
          <p className="lead">A operação inteira da loja num lugar só: vendas, anúncios, estoque, notas, financeiro, impostos e atendimento. As automações preparam o trabalho e o dono aprova.</p>
          <div className="pilares">
            {["Relatório semanal", "Estoque e NF-e", "Lucro e DRE", "Reforma tributária 2027", "WhatsApp e e-mail", "Atendimento com IA", "Níveis de acesso"].map((p) => (
              <span key={p}>{p}</span>
            ))}
          </div>
          <a className="btn menta entrar-conta" href="#/entrar">Entrar com a minha conta<Icone nome="seta" className="p" /></a>
          <p className="nota-demo">Demonstração com empresas, pessoas e números fictícios. Cada perfil ao lado mostra o sistema do jeito que aquela pessoa vê: o plano da loja libera as áreas e o cargo define o que cada um pode fazer.</p>
        </div>
        <section className="perfis" aria-label="Escolha com quem entrar">
          <h2>Ver a demonstração como</h2>
          <p>Sem senha, com dados fictícios.</p>
          {grupo("E‑Company", USUARIOS.filter((u) => equipeEcompany(u)).map((u) => u.id))}
          {grupo("Donos das lojas", USUARIOS.filter((u) => u.papel === "dono").map((u) => u.id))}
          {grupo("Equipe e contador da Casa Lume", USUARIOS.filter((u) => ["estoque", "atendimento", "contador"].includes(u.papel)).map((u) => u.id))}
        </section>
      </div>
    </main>
  );
}

// ---------- estrutura: menu lateral, topo e a tela ----------

function Estrutura() {
  const { modulo, pode, usuario, loja, b, hoje, ir, real } = useApp();
  const [menu, setMenu] = useState(false);
  useEffect(() => setMenu(false), [modulo]);
  const m = MODULO[modulo] ?? MODULO.hoje;
  const ac = pode(m.id);
  const pendentes = pode("hoje") !== "sem-permissao" ? tarefasDoDia(b, hoje).filter((t) => !repo.decisoes(loja.id)[t.id] && pode(t.modulo) !== "sem-permissao" && pode(t.modulo) !== "fora-do-plano").length : 0;
  let corpo: ReactNode;
  if (ac === "sem-permissao") corpo = <SemPermissao />;
  else if (ac === "fora-do-plano") corpo = <Bloqueado id={m.id} />;
  else {
    const Tela = TELAS[m.id];
    corpo = (
      <>
        {usuario.papel === "admin" && m.nivel !== 0 && !planoLibera(loja, m) && <FitaAdmin id={m.id} />}
        {Tela ? <Tela /> : <p>Em construção.</p>}
      </>
    );
  }
  return (
    <div className={`app ${menu ? "menu-aberto" : ""}`}>
      <Lateral pendentes={pendentes} />
      {menu && <div className="veu" style={{ zIndex: 65 }} onClick={() => setMenu(false)} />}
      <div className="principal">
        <header className="topo">
          <button className="btn-menu" onClick={() => setMenu(true)} aria-label="Abrir menu">
            <Icone nome="menu" />
          </button>
          <div className="trilha">
            <span>{loja.nome}</span>
            <span aria-hidden>›</span>
            <b>{m.nome}</b>
          </div>
          <div className="espaco" />
          {!real && (
            <span className="selo-demo" title={`Retrato de um dia de operação (${dataMedia(hoje)}). Empresas, pessoas e números são fictícios.`}>
              Demonstração · dados fictícios
            </span>
          )}
          {pode("assistente") === "editar" && m.id !== "assistente" && (
            <button className="btn claro pq" onClick={() => ir("assistente")}>
              <Icone nome="brilho" className="p" />
              Assistente E
            </button>
          )}
        </header>
        <main className="conteudo" id="conteudo">
          {corpo}
        </main>
      </div>
    </div>
  );
}

function Lateral({ pendentes }: { pendentes: number }) {
  const { usuario, loja, modulo, pode, ir, trocarLoja, sair, real, avisar } = useApp();
  const [lojasAbertas, setLojasAbertas] = useState(false);
  const [senha, setSenha] = useState(false);
  const lojas = repo.lojas().filter((l) => podeVerLoja(usuario, l));
  return (
    <nav className="lateral" aria-label="Menu principal">
      <a className="marca" href="#/hoje" onClick={(e) => (e.preventDefault(), ir("hoje"))}>
        <img src="/e-marca.svg" alt="" width={34} height={34} />
        <span>
          <b>E‑Company 360</b>
          <small>Gestão de e-commerce e varejo</small>
        </span>
      </a>
      <button className="seletor-loja" onClick={() => lojas.length > 1 && setLojasAbertas((v) => !v)} aria-expanded={lojasAbertas} aria-label={`Loja: ${loja.nome}${lojas.length > 1 ? ". Trocar de loja" : ""}`}>
        <span className="bolinha" style={{ background: loja.cor }}>
          {iniciais(loja.nome)}
        </span>
        <span>
          <b>{loja.nome}</b>
          <span>Plano {PLANOS[loja.plano].nome}</span>
        </span>
        {lojas.length > 1 && <Icone nome="trocar" className="p" />}
      </button>
      {lojasAbertas && (
        <div style={{ display: "grid", gap: 4, marginBottom: 10 }}>
          {lojas.map((l) => (
            <button
              key={l.id}
              className="seletor-loja"
              style={{ marginBottom: 0, opacity: l.id === loja.id ? 1 : 0.85 }}
              onClick={() => {
                setLojasAbertas(false);
                trocarLoja(l.id);
              }}
            >
              <span className="bolinha" style={{ background: l.cor, width: 28, height: 28, fontSize: 11 }}>
                {iniciais(l.nome)}
              </span>
              <span>
                <b style={{ fontSize: 13 }}>{l.nome}</b>
                <span>{PLANOS[l.plano].nome}</span>
              </span>
              {l.id === loja.id ? <Icone nome="check" className="p" /> : <span />}
            </button>
          ))}
        </div>
      )}
      <div className="nav">
        {AREAS.map((a) => {
          const mods = MODULOS.filter((m) => m.area === a.id && pode(m.id) !== "sem-permissao");
          if (!mods.length) return null;
          return (
            <div key={a.id}>
              <h4>{a.nome}</h4>
              {mods.map((m) => {
                const ac = pode(m.id);
                const fora = ac === "fora-do-plano" || (usuario.papel === "admin" && m.nivel !== 0 && !planoLibera(loja, m));
                return (
                  <a key={m.id} href={`#/${m.id}`} aria-current={modulo === m.id ? "page" : undefined} className={ac === "fora-do-plano" ? "bloq" : ""} onClick={(e) => (e.preventDefault(), ir(m.id))}>
                    <Icone nome={m.icone} />
                    <span>{m.nome}</span>
                    {m.id === "hoje" && pendentes > 0 && <span className="cont">{pendentes}</span>}
                    {fora && <Icone nome="cadeado" className="cad" titulo="Fora do plano desta loja" />}
                  </a>
                );
              })}
            </div>
          );
        })}
      </div>
      <div className="lateral-pe">
        <div className="pessoa">
          <span className="avatar">{iniciais(usuario.nome)}</span>
          <span>
            <b>{usuario.nome}</b>
            <span>{PAPEIS[usuario.papel].nome}</span>
          </span>
        </div>
        {real && <button onClick={() => setSenha(true)}>Trocar senha</button>}
        <button onClick={sair}>{real ? "Sair" : "Trocar de perfil"}</button>
      </div>
      {senha && <Portal><TrocarSenha fechar={() => setSenha(false)} avisar={avisar} /></Portal>}
    </nav>
  );
}

/** Fora do menu: a lateral tem posição própria e prenderia a gaveta dentro dela. */
const Portal = ({ children }: { children: ReactNode }) => createPortal(children, document.body);

function Bloqueado({ id }: { id: string }) {
  const { loja } = useApp();
  const m = MODULO[id];
  const plano = planoQueLibera(m);
  return (
    <div className="bloqueio">
      <section className="cartao escuro" style={{ padding: "clamp(22px, 3vw, 36px)" }}>
        <span className="etq" style={{ background: "rgba(140,248,208,.14)", color: "var(--mint)" }}>
          <Icone nome="cadeado" /> Plano {PLANOS[plano].nome}
        </span>
        <h2 style={{ marginTop: 18 }}>{m.nome}</h2>
        <p style={{ marginTop: 12, fontSize: 16 }}>{m.resumo}</p>
        {m.pontos && (
          <ul>
            {m.pontos.map((p) => (
              <li key={p}>
                <Icone nome="check" />
                <span>{p}</span>
              </li>
            ))}
          </ul>
        )}
        <a className="btn menta" href={`${SITE}/diagnostico.html?quero=${plano === "master" ? "ia" : "gestao"}&origem=e360`} target="_blank" rel="noopener">
          Quero liberar esta área
          <Icone nome="seta" className="p" />
        </a>
      </section>
      <section className="cartao">
        <h2>O que cada plano libera</h2>
        <p className="sub">A {loja.nome} está no plano {PLANOS[loja.plano].nome}. Os planos somam: cada um inclui o anterior.</p>
        <ul className="lista-linhas" style={{ marginTop: 10 }}>
          {(Object.keys(PLANOS) as (keyof typeof PLANOS)[]).map((p) => (
            <li key={p}>
              <span className="etq" style={p === loja.plano ? { background: "var(--navy)", color: "#fff" } : undefined}>
                {PLANOS[p].nome}
              </span>
              <span className="cresce">
                <span>{PLANOS[p].frase}</span>
              </span>
            </li>
          ))}
        </ul>
      </section>
    </div>
  );
}

function FitaAdmin({ id }: { id: string }) {
  const { loja, avisar, registrar } = useApp();
  const m = MODULO[id];
  return (
    <div className="fita-admin">
      <Icone nome="olho" />
      <span style={{ flex: 1 }}>
        Fora do plano {PLANOS[loja.plano].nome} desta loja: o cliente vê esta área bloqueada. Você vê porque é administrador da E‑Company.
      </span>
      <button
        className="btn claro pq"
        onClick={() => {
          repo.ajustarLoja(loja.id, { extras: [...loja.extras, id], desligados: loja.desligados.filter((x) => x !== id) });
          registrar(`Liberou "${m.nome}" para ${loja.nome} fora do plano`, "ec-clientes");
          avisar(`"${m.nome}" liberado para ${loja.nome}.`);
        }}
      >
        Liberar para esta loja
      </button>
    </div>
  );
}

function SemPermissao() {
  const { usuario, ir } = useApp();
  return (
    <div className="cartao" style={{ maxWidth: 620 }}>
      <h2>Esta área não faz parte do seu acesso</h2>
      <p className="sub" style={{ marginTop: 8 }}>
        O cargo {PAPEIS[usuario.papel].nome} não vê esta tela. Quem libera é o dono da loja ou a E‑Company.
      </p>
      <button className="btn mt" onClick={() => ir(usuario.papel === "contador" ? "impostos" : "hoje")}>
        Voltar
      </button>
    </div>
  );
}
