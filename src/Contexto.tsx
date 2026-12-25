import { createContext, useCallback, useContext, useEffect, useState, useSyncExternalStore, type ReactNode } from "react";
import { acesso, type Acesso, type Usuario } from "./nucleo/acesso";
import { hojeISO } from "./nucleo/base";
import { atualizar, definirAvisos, salvando } from "./nucleo/remoto";
import * as repo from "./nucleo/repo";
import type { Banco, Loja } from "./nucleo/tipos";
import { Icone } from "./ui/Icone";

type Ctx = {
  usuario: Usuario;
  loja: Loja;
  b: Banco;
  hoje: string;
  modulo: string;
  ir: (modulo: string) => void;
  avisar: (texto: string) => void;
  pode: (modulo: string) => Acesso;
  edita: (modulo: string) => boolean;
  registrar: (acao: string, modulo?: string) => void;
  trocarLoja: (id: string) => void;
  sair: () => void;
  /** sistema de verdade (com login), e não a demonstração */
  real: boolean;
};

const C = createContext<Ctx | null>(null);
export const useApp = () => {
  const c = useContext(C);
  if (!c) throw new Error("Fora do contexto do app");
  return c;
};

/** Faz a tela redesenhar quando o repositório muda. */
export function useVersao() {
  return useSyncExternalStore(repo.assinar, repo.versaoAtual);
}

function moduloDaUrl() {
  const m = location.hash.replace(/^#\/?/, "").split(/[?/]/)[0];
  return m || "hoje";
}

export function ProvedorApp({ usuario, lojaId, children, trocarLoja, sair }: { usuario: Usuario; lojaId: string; children: ReactNode; trocarLoja: (id: string) => void; sair: () => void }) {
  useVersao();
  const [modulo, setModulo] = useState(moduloDaUrl);
  const [toast, setToast] = useState<string | null>(null);
  const b = repo.banco(lojaId);
  const loja = b.loja;
  const hoje = hojeISO();

  useEffect(() => {
    const f = () => {
      setModulo(moduloDaUrl());
      window.scrollTo({ top: 0 });
    };
    addEventListener("hashchange", f);
    return () => removeEventListener("hashchange", f);
  }, []);
  useEffect(() => {
    if (!repo.real()) return;
    definirAvisos(setToast, sair);
    const novidades = () => document.visibilityState === "visible" && void atualizar().catch(() => {});
    const t = setInterval(novidades, 45_000);
    document.addEventListener("visibilitychange", novidades);
    const fechando = (e: BeforeUnloadEvent) => salvando() && e.preventDefault(); // ainda há gravação a caminho do servidor
    addEventListener("beforeunload", fechando);
    return () => {
      clearInterval(t);
      removeEventListener("beforeunload", fechando);
      document.removeEventListener("visibilitychange", novidades);
    };
  }, []);
  useEffect(() => {
    if (!toast) return;
    const t = setTimeout(() => setToast(null), 5200);
    return () => clearTimeout(t);
  }, [toast]);

  const ir = useCallback((m: string) => {
    if (location.hash !== `#/${m}`) location.hash = `#/${m}`;
    setModulo(m);
    window.scrollTo({ top: 0 });
  }, []);
  const registrar = useCallback((acao: string, mod?: string) => repo.registrar({ usuario: usuario.nome, loja: loja.id, acao, modulo: mod ?? modulo }), [usuario.nome, loja.id, modulo]);

  const ctx: Ctx = {
    usuario,
    loja,
    b,
    hoje,
    modulo,
    ir,
    avisar: setToast,
    pode: (m) => acesso(usuario, loja, m),
    edita: (m) => acesso(usuario, loja, m) === "editar",
    registrar,
    trocarLoja,
    sair,
    real: repo.real(),
  };
  return (
    <C.Provider value={ctx}>
      {children}
      {toast && (
        <div className="aviso-toast" role="status">
          <Icone nome="check" />
          <span>{toast}</span>
        </div>
      )}
    </C.Provider>
  );
}
