// Entrada do sistema de verdade: login, primeiro acesso, troca de senha e a loja que abre primeiro.

import { useEffect, useState, type FormEvent, type ReactNode } from "react";
import { ProvedorApp, useVersao } from "../Contexto";
import type { Papel } from "../nucleo/acesso";
import * as remoto from "../nucleo/remoto";
import { Gaveta } from "../ui/Comuns";
import { FormLoja } from "./Ecompany";

const LEMBRA_CONTA = "e360:conta"; // só um "sim": evita chamar o servidor para quem veio ver a demonstração
const LEMBRA_LOJA = "e360:real:loja";
const guardar = (k: string, v: string | null) => {
  try {
    if (v === null) localStorage.removeItem(k);
    else localStorage.setItem(k, v);
  } catch {
    /* navegador sem armazenamento: segue sem lembrar */
  }
};
const lembrado = (k: string) => {
  try {
    return localStorage.getItem(k);
  } catch {
    return null;
  }
};

const ROTA_CONTA = /^#\/(entrar|primeiro-acesso)(\/|$)/;
export const pedeConta = () => ROTA_CONTA.test(location.hash);
export const querConta = () => pedeConta() || lembrado(LEMBRA_CONTA) === "1";
export const telaInicial = (p: Papel) => (p === "contador" ? "impostos" : p === "estoque" ? "estoque" : p === "atendimento" ? "atendimento" : "hoje");

type Passo = "carregando" | "entrar" | "sem-conta" | "primeiro" | "trocar" | "dentro";

export function Conta({ demonstracao, children }: { demonstracao: () => void; children: ReactNode }) {
  useVersao();
  const codigo = location.hash.match(/^#\/primeiro-acesso\/([\w-]+)/)?.[1] ?? "";
  const [passo, setPasso] = useState<Passo>(codigo ? "primeiro" : "carregando");
  const [erro, setErro] = useState("");

  const abrir = async () => {
    await remoto.entrar();
    guardar(LEMBRA_CONTA, "1");
    const u = remoto.estado()!.usuario;
    if (pedeConta() || !location.hash.replace(/^#\/?/, "")) location.hash = `#/${telaInicial(u.papel)}`;
    setPasso("dentro");
  };
  const conferir = async () => {
    setErro("");
    setPasso("carregando");
    try {
      const t = await remoto.api<{ usuario: { trocarSenha: boolean } | null; primeiroAcesso: boolean }>("eu");
      if (!t.usuario) return setPasso(t.primeiroAcesso ? "sem-conta" : "entrar");
      if (t.usuario.trocarSenha) return setPasso("trocar");
      await abrir();
    } catch (e) {
      setErro((e as Error).message);
    }
  };
  useEffect(() => {
    if (!codigo) void conferir();
  }, []);

  const sair = () => {
    void remoto.api("sair", {}).catch(() => {});
    remoto.esquecer();
    guardar(LEMBRA_LOJA, null);
    location.hash = "#/entrar";
    setPasso("entrar");
  };
  const verDemonstracao = () => {
    guardar(LEMBRA_CONTA, null);
    remoto.esquecer();
    location.hash = "";
    demonstracao();
  };

  if (passo === "dentro" && remoto.estado()) return <Dentro sair={sair}>{children}</Dentro>;
  return (
    <Moldura demonstracao={verDemonstracao}>
      {passo === "carregando" &&
        (erro ? (
          <>
            <h2>Não consegui abrir</h2>
            <p role="alert">{erro}</p>
            <button className="btn menta" onClick={conferir}>Tentar de novo</button>
          </>
        ) : (
          <p role="status">Abrindo o sistema…</p>
        ))}
      {passo === "entrar" && <Entrar pronto={(trocar) => (trocar ? setPasso("trocar") : abrir())} />}
      {passo === "sem-conta" && (
        <>
          <h2>Falta criar a conta do administrador</h2>
          <p>Abra o link de primeiro acesso que veio no arquivo entregue pela equipe técnica. Ele cria a primeira conta e só funciona uma vez.</p>
        </>
      )}
      {passo === "primeiro" && <PrimeiroAcesso codigo={codigo} pronto={abrir} jaTenho={() => ((location.hash = "#/entrar"), void conferir())} />}
      {passo === "trocar" && (
        <>
          <h2>Crie a sua senha</h2>
          <p>A senha que você recebeu é provisória. Escolha uma só sua para continuar.</p>
          <FormSenha pronto={abrir} rotulo="Salvar e entrar" provisoria />
        </>
      )}
    </Moldura>
  );
}

function Moldura({ children, demonstracao }: { children: ReactNode; demonstracao: () => void }) {
  return (
    <main className="entrada">
      <div className="entrada-grade conta">
        <div>
          <img className="logo-e" src="/e-marca.svg" alt="" width={120} height={124} />
          <h1>
            E‑Company <span>360</span>
          </h1>
          <p className="lead">A operação inteira da loja num lugar só: vendas, anúncios, estoque, notas, financeiro, impostos e atendimento.</p>
        </div>
        <section className="perfis conta" aria-label="Sua conta">
          {children}
          <button className="link-claro" onClick={demonstracao}>Ver a demonstração, com dados fictícios</button>
        </section>
      </div>
    </main>
  );
}

/** Envio de formulário com erro na tela e botão travado enquanto espera. */
export function useEnvio(f: () => Promise<void>) {
  const [erro, setErro] = useState("");
  const [indo, setIndo] = useState(false);
  const enviar = async (e?: FormEvent) => {
    e?.preventDefault();
    if (indo) return;
    setErro("");
    setIndo(true);
    try {
      await f();
    } catch (x) {
      setErro((x as Error).message);
    } finally {
      setIndo(false);
    }
  };
  return { erro, indo, enviar };
}

function Entrar({ pronto }: { pronto: (trocar: boolean) => unknown }) {
  const [email, setEmail] = useState("");
  const [senha, setSenha] = useState("");
  const { erro, indo, enviar } = useEnvio(async () => {
    const t = await remoto.api<{ usuario: { trocarSenha: boolean } }>("entrar", { email, senha });
    await pronto(t.usuario.trocarSenha);
  });
  return (
    <form onSubmit={enviar}>
      <h2>Entrar</h2>
      <label className="campo">E-mail<input type="email" autoComplete="username" required value={email} onChange={(e) => setEmail(e.target.value)} autoFocus /></label>
      <label className="campo">Senha<input type="password" autoComplete="current-password" required value={senha} onChange={(e) => setSenha(e.target.value)} /></label>
      {erro && <p className="erro" role="alert">{erro}</p>}
      <button className="btn menta" disabled={indo}>{indo ? "Entrando…" : "Entrar"}</button>
      <p className="miudo">Esqueceu a senha? Peça uma provisória para a E‑Company.</p>
    </form>
  );
}

function PrimeiroAcesso({ codigo, pronto, jaTenho }: { codigo: string; pronto: () => unknown; jaTenho: () => void }) {
  const [nome, setNome] = useState("");
  const [email, setEmail] = useState("");
  const [senha, setSenha] = useState("");
  const [outra, setOutra] = useState("");
  const { erro, indo, enviar } = useEnvio(async () => {
    if (senha !== outra) throw new Error("As duas senhas estão diferentes.");
    await remoto.api("primeiro-acesso", { codigo, nome, email, senha });
    await pronto();
  });
  return (
    <form onSubmit={enviar}>
      <h2>Criar a conta do administrador</h2>
      <p>Esta conta vê todas as lojas e cria o acesso das outras pessoas.</p>
      <label className="campo">Seu nome<input autoComplete="name" required maxLength={80} value={nome} onChange={(e) => setNome(e.target.value)} /></label>
      <label className="campo">E-mail<input type="email" autoComplete="username" required value={email} onChange={(e) => setEmail(e.target.value)} /></label>
      <label className="campo">Senha<input type="password" autoComplete="new-password" required minLength={10} value={senha} onChange={(e) => setSenha(e.target.value)} /><small>Pelo menos 10 caracteres.</small></label>
      <label className="campo">Repita a senha<input type="password" autoComplete="new-password" required value={outra} onChange={(e) => setOutra(e.target.value)} /></label>
      {erro && <p className="erro" role="alert">{erro}</p>}
      <button className="btn menta" disabled={indo}>{indo ? "Criando…" : "Criar conta e entrar"}</button>
      <button type="button" className="link-claro" onClick={jaTenho}>Já tenho conta</button>
    </form>
  );
}

function FormSenha({ pronto, rotulo, provisoria }: { pronto: () => unknown; rotulo: string; provisoria?: boolean }) {
  const [atual, setAtual] = useState("");
  const [nova, setNova] = useState("");
  const [outra, setOutra] = useState("");
  const { erro, indo, enviar } = useEnvio(async () => {
    if (nova !== outra) throw new Error("As duas senhas novas estão diferentes.");
    await remoto.api("senha", { atual, nova });
    await pronto();
  });
  return (
    <form onSubmit={enviar} className="form-senha">
      <label className="campo">{provisoria ? "Senha provisória" : "Senha atual"}<input type="password" autoComplete="current-password" required value={atual} onChange={(e) => setAtual(e.target.value)} /></label>
      <label className="campo">Senha nova<input type="password" autoComplete="new-password" required minLength={10} value={nova} onChange={(e) => setNova(e.target.value)} /><small>Pelo menos 10 caracteres.</small></label>
      <label className="campo">Repita a senha nova<input type="password" autoComplete="new-password" required value={outra} onChange={(e) => setOutra(e.target.value)} /></label>
      {erro && <p className="erro" role="alert">{erro}</p>}
      <button className="btn menta" disabled={indo}>{indo ? "Salvando…" : rotulo}</button>
    </form>
  );
}

export function TrocarSenha({ fechar, avisar }: { fechar: () => void; avisar: (t: string) => void }) {
  return (
    <Gaveta titulo="Trocar senha" sub="Ao trocar, os outros aparelhos com a sua conta aberta saem sozinhos." fechar={fechar}>
      <FormSenha rotulo="Trocar senha" pronto={() => (avisar("Senha trocada."), fechar())} />
    </Gaveta>
  );
}

// ---------- depois do login: qual loja abrir ----------

function Dentro({ sair, children }: { sair: () => void; children: ReactNode }) {
  const E = remoto.estado()!;
  const [escolhida, setEscolhida] = useState(() => lembrado(LEMBRA_LOJA) ?? "");
  const [erro, setErro] = useState("");
  const [vez, setVez] = useState(0);
  const loja = E.lojas.find((l) => l.id === escolhida) ?? E.lojas[0];
  const id = loja?.id;
  useEffect(() => {
    setErro("");
    if (id && remoto.estado()?.aberta !== id) remoto.abrirLoja(id).catch((e: remoto.ErroApi) => (e.codigo === "sem-login" ? sair() : setErro(e.message)));
  }, [id, vez]);
  const trocar = (novo: string) => {
    guardar(LEMBRA_LOJA, novo);
    setEscolhida(novo);
  };

  if (!loja)
    return (
      <main className="recado">
        <div className="cartao">
          {E.usuario.papel === "admin" ? (
            <>
              <h1>Cadastre a primeira loja</h1>
              <p className="sub">O sistema está pronto e vazio. Comece pela loja de um cliente ou por uma loja sua para testar: dá para apagar depois.</p>
              <FormLoja salvo={(l) => trocar(l.id)} />
            </>
          ) : (
            <>
              <h1>Sua conta ainda não tem uma loja</h1>
              <p className="sub">Peça para a E‑Company ligar a sua conta à loja certa.</p>
            </>
          )}
          <button className="btn fantasma mt" onClick={sair}>Sair</button>
        </div>
      </main>
    );
  if (E.aberta !== id)
    return (
      <main className="recado">
        <div className="cartao" role="status">
          {erro ? (
            <>
              <h1>Não consegui abrir a loja</h1>
              <p className="sub">{erro}</p>
              <button className="btn mt" onClick={() => setVez((v) => v + 1)}>Tentar de novo</button>
            </>
          ) : (
            <p>Abrindo {loja.nome}…</p>
          )}
        </div>
      </main>
    );
  return (
    <ProvedorApp key={E.usuario.id + id} usuario={E.usuario} lojaId={id} trocarLoja={trocar} sair={sair}>
      {children}
    </ProvedorApp>
  );
}
