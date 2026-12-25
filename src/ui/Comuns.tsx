import { useEffect, useMemo, useState, type ReactNode } from "react";
import { Icone } from "./Icone";
import { pct } from "../nucleo/base";
import * as repo from "../nucleo/repo";

export function Cabecalho({ titulo, frase, acoes }: { titulo: string; frase?: ReactNode; acoes?: ReactNode }) {
  return (
    <header className="cab">
      <div>
        <h1>{titulo}</h1>
        {frase && <p>{frase}</p>}
      </div>
      {acoes && <div className="acoes">{acoes}</div>}
    </header>
  );
}

export function Delta({ v, inverso = false, rotulo }: { v: number; inverso?: boolean; rotulo?: string }) {
  // abaixo de 0,5% a variação aparece como 0%: mostrar seta e cor seria alarme falso
  if (!isFinite(v) || Math.abs(v) < 0.005) return <span className="delta neutro">estável{rotulo ? ` ${rotulo}` : ""}</span>;
  const bom = inverso ? v < 0 : v > 0;
  return (
    <span className={`delta ${bom ? "bom" : "ruim"}`}>
      <Icone nome={v > 0 ? "setaCima" : "setaBaixo"} className="p" />
      {pct(Math.abs(v), 0)}
      {rotulo ? ` ${rotulo}` : ""}
    </span>
  );
}

export function Kpi({ rotulo, valor, det, delta, heroi, extra }: { rotulo: ReactNode; valor: ReactNode; det?: ReactNode; delta?: ReactNode; heroi?: boolean; extra?: ReactNode }) {
  return (
    <div className={`kpi ${heroi ? "heroi" : ""}`}>
      <span className="rot">{rotulo}</span>
      <span className="val num">{valor}</span>
      {(delta || det) && (
        <span className="det" style={{ display: "flex", gap: 8, alignItems: "center", flexWrap: "wrap" }}>
          {delta}
          {det}
        </span>
      )}
      {extra}
    </div>
  );
}

export function Cartao({ titulo, sub, acoes, children, className = "", escuro }: { titulo?: ReactNode; sub?: ReactNode; acoes?: ReactNode; children?: ReactNode; className?: string; escuro?: boolean }) {
  return (
    <section className={`cartao ${escuro ? "escuro" : ""} ${className}`}>
      {(titulo || acoes) && (
        <div className="cartao-cab">
          <div>
            {titulo && <h2>{titulo}</h2>}
            {sub && <p className="sub">{sub}</p>}
          </div>
          {acoes}
        </div>
      )}
      {children}
    </section>
  );
}

export type Tom = "bom" | "atencao" | "ruim" | "azul" | "escura" | "";
export function Etq({ tom = "", icone, children }: { tom?: Tom; icone?: string; children: ReactNode }) {
  return (
    <span className={`etq ${tom}`}>
      {icone && <Icone nome={icone} />}
      {children}
    </span>
  );
}

export function Segmentos<T extends string | number>({ opcoes, valor, mudar, rotulo }: { opcoes: { v: T; r: string }[]; valor: T; mudar: (v: T) => void; rotulo: string }) {
  return (
    <div className="segmentos" role="group" aria-label={rotulo}>
      {opcoes.map((o) => (
        <button key={String(o.v)} aria-pressed={o.v === valor} onClick={() => mudar(o.v)}>
          {o.r}
        </button>
      ))}
    </div>
  );
}

export function Busca({ valor, mudar, rotulo = "Buscar" }: { valor: string; mudar: (v: string) => void; rotulo?: string }) {
  return (
    <label className="busca">
      <Icone nome="busca" className="p" />
      <span className="oculto">{rotulo}</span>
      <input type="search" value={valor} onChange={(e) => mudar(e.target.value)} placeholder={rotulo} />
    </label>
  );
}

export function Chave({ ligada, mudar, rotulo, desabilitada }: { ligada: boolean; mudar: (v: boolean) => void; rotulo: string; desabilitada?: boolean }) {
  return <button className="chave" role="switch" aria-checked={ligada} aria-label={rotulo} disabled={desabilitada} onClick={() => mudar(!ligada)} />;
}

export function Gaveta({ titulo, sub, fechar, children, pe }: { titulo: ReactNode; sub?: ReactNode; fechar: () => void; children: ReactNode; pe?: ReactNode }) {
  useEffect(() => {
    const k = (e: KeyboardEvent) => e.key === "Escape" && fechar();
    addEventListener("keydown", k);
    const antes = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      removeEventListener("keydown", k);
      document.body.style.overflow = antes;
    };
  }, [fechar]);
  return (
    <>
      <div className="veu" onClick={fechar} />
      <aside className="gaveta" role="dialog" aria-modal="true" aria-label={typeof titulo === "string" ? titulo : "Detalhes"}>
        <div className="gaveta-cab">
          <div>
            <h2>{titulo}</h2>
            {sub && <p className="sub" style={{ marginTop: 6, color: "var(--ink-3)", fontSize: 13.5 }}>{sub}</p>}
          </div>
          <button className="fechar" onClick={fechar} aria-label="Fechar">
            <Icone nome="x" className="p" />
          </button>
        </div>
        <div className="gaveta-corpo">{children}</div>
        {pe && <div className="gaveta-pe">{pe}</div>}
      </aside>
    </>
  );
}

export function Vazio({ children }: { children: ReactNode }) {
  return <div className="vazio">{children}</div>;
}

export function Aviso({ children, amarelo, icone = "info" }: { children: ReactNode; amarelo?: boolean; icone?: string }) {
  return (
    <div className={`faixa-aviso ${amarelo ? "amarela" : ""}`}>
      <Icone nome={icone} />
      <div>{children}</div>
    </div>
  );
}

export type Coluna<T> = { id: string; rotulo: string; valor?: (x: T) => number | string; render: (x: T) => ReactNode; dir?: boolean; largura?: string };

/** Tabela com ordenação por coluna e paginação simples. */
export function Tabela<T>({ linhas, colunas, chave, clicar, ordemInicial, porPagina = 25, vazio = "Nada por aqui." }: { linhas: T[]; colunas: Coluna<T>[]; chave: (x: T) => string; clicar?: (x: T) => void; ordemInicial?: { id: string; desc: boolean }; porPagina?: number; vazio?: string }) {
  const [ordem, setOrdem] = useState(ordemInicial);
  const [pagina, setPagina] = useState(1);
  useEffect(() => setPagina(1), [linhas.length]);
  const ordenadas = useMemo(() => {
    if (!ordem) return linhas;
    const c = colunas.find((x) => x.id === ordem.id);
    if (!c?.valor) return linhas;
    const f = c.valor;
    return [...linhas].sort((a, b) => {
      const va = f(a);
      const vb = f(b);
      const r = typeof va === "number" && typeof vb === "number" ? va - vb : String(va).localeCompare(String(vb), "pt-BR");
      return ordem.desc ? -r : r;
    });
  }, [linhas, ordem, colunas]);
  const visiveis = ordenadas.slice(0, pagina * porPagina);
  return (
    <>
      <div className="tabela-caixa">
        <table className="tabela">
          <thead>
            <tr>
              {colunas.map((c) => (
                <th key={c.id} className={c.dir ? "dir" : ""} style={c.largura ? { width: c.largura } : undefined} aria-sort={ordem?.id === c.id ? (ordem.desc ? "descending" : "ascending") : undefined}>
                  {c.valor ? (
                    <button onClick={() => setOrdem((o) => ({ id: c.id, desc: o?.id === c.id ? !o.desc : true }))}>
                      {c.rotulo}
                      {ordem?.id === c.id && <Icone nome={ordem.desc ? "setaBaixo" : "setaCima"} className="p" />}
                    </button>
                  ) : (
                    c.rotulo
                  )}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {visiveis.map((x) => (
              <tr
                key={chave(x)}
                className={clicar ? "clica" : ""}
                onClick={clicar ? () => clicar(x) : undefined}
                tabIndex={clicar ? 0 : undefined}
                onKeyDown={clicar ? (e) => (e.key === "Enter" || e.key === " ") && (e.preventDefault(), clicar(x)) : undefined}
              >
                {colunas.map((c) => (
                  <td key={c.id} className={c.dir ? "dir" : ""}>
                    {c.render(x)}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {!linhas.length && <Vazio>{vazio}</Vazio>}
      {ordenadas.length > visiveis.length && (
        <div style={{ textAlign: "center", marginTop: 14 }}>
          <button className="btn claro pq" onClick={() => setPagina((p) => p + 1)}>
            Mostrar mais {Math.min(porPagina, ordenadas.length - visiveis.length)} de {ordenadas.length - visiveis.length}
          </button>
        </div>
      )}
    </>
  );
}

export function Progresso({ valor, menta }: { valor: number; menta?: boolean }) {
  return (
    <div className={`barra-prog ${menta ? "menta" : ""}`} role="progressbar" aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(Math.min(1, valor) * 100)}>
      <i style={{ width: `${Math.min(1, Math.max(0, valor)) * 100}%` }} />
    </div>
  );
}

/** Período escolhido na tela (7, 30 ou 90 dias), lembrado entre as telas. */
export function usePeriodo(padrao = 30) {
  const [dias, setDias] = useState<number>(() => repo.preferencia("periodo", padrao));
  const mudar = (v: number) => {
    setDias(v);
    repo.definirPreferencia("periodo", v);
  };
  return [dias, mudar] as const;
}

export function SeletorPeriodo({ dias, mudar }: { dias: number; mudar: (v: number) => void }) {
  return <Segmentos rotulo="Período" valor={dias} mudar={mudar} opcoes={[{ v: 7, r: "7 dias" }, { v: 30, r: "30 dias" }, { v: 90, r: "90 dias" }]} />;
}

export function Estrelas({ nota }: { nota: number }) {
  return (
    <span aria-label={`${nota} de 5`} style={{ color: "#e2a100", letterSpacing: 1, whiteSpace: "nowrap" }}>
      {"★★★★★".slice(0, nota)}
      <span style={{ color: "#d5d8e2" }}>{"★★★★★".slice(nota)}</span>
    </span>
  );
}

/** Um nome que comece com "=" viraria fórmula ao abrir no Excel. */
const semFormula = (c: string | number) => (typeof c === "string" && /^(?:[=@\t]|[+-](?![\d\s().,-]*$))/.test(c) ? `'${c}` : String(c));

/** Baixa uma lista como CSV (separador ;, para abrir direto no Excel em português). */
export function baixarCsv(nome: string, linhas: (string | number)[][]) {
  const txt = linhas.map((l) => l.map((c) => `"${semFormula(c).replace(/"/g, '""')}"`).join(";")).join("\r\n");
  const url = URL.createObjectURL(new Blob(["\ufeff" + txt], { type: "text/csv;charset=utf-8" }));
  const a = document.createElement("a");
  a.href = url;
  a.download = nome;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
