// Gráficos em SVG, sem biblioteca. Regras: um eixo só, linha de 2px, área a 10%,
// barras de no máximo 24px com ponta arredondada de 4px, dica ao passar o mouse
// e tabela com os mesmos números (botão "Ver em tabela").
import { useLayoutEffect, useRef, useState, type ReactNode } from "react";

export const CORES = ["var(--s1)", "var(--s2)", "var(--s3)", "var(--s4)", "#ee7fac", "#008a17", "#6a4ce2", "#ec4647"];

/** Largura real da caixa: o desenho acompanha o espaço e o texto do eixo fica legível também no celular. */
function usarLargura() {
  const ref = useRef<HTMLDivElement>(null);
  const [l, setL] = useState(760);
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    const ro = new ResizeObserver(() => el.clientWidth > 0 && setL(Math.max(240, Math.round(el.clientWidth))));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  return [ref, l] as const;
}

/** Marcas do eixo. Com valor negativo, o eixo desce abaixo do zero. */
export function marcas(min: number, max: number, n = 4) {
  if (max <= 0 && min >= 0) return [0, 1];
  const bruto = (Math.max(max, 0) - Math.min(min, 0)) / n;
  const mag = Math.pow(10, Math.floor(Math.log10(bruto)));
  const r = bruto / mag;
  const passo = (r <= 1 ? 1 : r <= 2 ? 2 : r <= 2.5 ? 2.5 : r <= 5 ? 5 : 10) * mag;
  const out: number[] = [];
  const de = min < 0 ? -Math.ceil(-min / passo - 0.001) : 0;
  const ate = max > 0 ? Math.ceil(max / passo - 0.001) : 0;
  for (let k = de; k <= ate; k++) out.push(k * passo || 0);
  return out;
}

function eixoCurto(v: number) {
  const a = Math.abs(v);
  if (a >= 1e6) return `${(v / 1e6).toLocaleString("pt-BR", { maximumFractionDigits: 1 })} mi`;
  if (a >= 1e3) return `${(v / 1e3).toLocaleString("pt-BR", { maximumFractionDigits: 1 })} mil`;
  return v.toLocaleString("pt-BR", { maximumFractionDigits: 1 });
}

export type Serie = { nome: string; cor?: string; valores: number[]; tracejada?: boolean };

export function TabelaDados({ rotulos, series, formato }: { rotulos: string[]; series: Serie[]; formato: (v: number) => string }) {
  return (
    <div className="tabela-caixa">
      <table className="tabela">
        <thead>
          <tr>
            <th>Período</th>
            {series.map((s) => (
              <th key={s.nome} className="dir">
                {s.nome}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rotulos.map((r, i) => (
            <tr key={r + i}>
              <td>{r}</td>
              {series.map((s) => (
                <td key={s.nome} className="dir">
                  {formato(s.valores[i] ?? 0)}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function Moldura({ tabela, children, legenda }: { tabela: ReactNode; children: ReactNode; legenda?: ReactNode }) {
  const [verTabela, setVerTabela] = useState(false);
  return (
    <div>
      {verTabela ? tabela : children}
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 12, flexWrap: "wrap" }}>
        {legenda ?? <span />}
        <button className="btn fantasma pq alternar-tabela" onClick={() => setVerTabela((v) => !v)} aria-pressed={verTabela}>
          {verTabela ? "Ver gráfico" : "Ver em tabela"}
        </button>
      </div>
    </div>
  );
}

export function Legenda({ series }: { series: Serie[] }) {
  if (series.length < 2) return null;
  return (
    <div className="legenda">
      {series.map((s, i) => (
        <span key={s.nome}>
          <i className={s.tracejada ? "tracejado" : ""} style={s.tracejada ? undefined : { background: s.cor ?? CORES[i] }} />
          {s.nome}
        </span>
      ))}
    </div>
  );
}

/** Linha (ou área) ao longo do tempo, com mira e dica. */
export function GraficoLinha({ rotulos, series, formato, altura = 240, area = true, rotuloDica }: { rotulos: string[]; series: Serie[]; formato: (v: number) => string; altura?: number; area?: boolean; rotuloDica?: (i: number) => string }) {
  const [caixa, L] = usarLargura();
  const m = { t: 12, r: 12, b: 26, l: 52 };
  const H = altura;
  const [foco, setFoco] = useState<number | null>(null);
  const todos = series.flatMap((s) => s.valores);
  const ticks = marcas(Math.min(0, ...todos), Math.max(0, ...todos));
  const topo = ticks[ticks.length - 1], piso = ticks[0];
  const n = rotulos.length;
  const x = (i: number) => m.l + (n <= 1 ? 0 : (i * (L - m.l - m.r)) / (n - 1));
  const y = (v: number) => m.t + ((H - m.t - m.b) * (topo - v)) / (topo - piso);
  const salto = Math.max(1, Math.ceil(n / Math.min(7, Math.floor((L - m.l - m.r) / 62))));
  const mover = (e: React.PointerEvent) => {
    const r = caixa.current!.getBoundingClientRect();
    const px = ((e.clientX - r.left) / r.width) * L;
    const i = Math.round(((px - m.l) / (L - m.l - m.r)) * (n - 1));
    setFoco(Math.max(0, Math.min(n - 1, i)));
  };
  return (
    <Moldura tabela={<TabelaDados rotulos={rotulos} series={series} formato={formato} />} legenda={<Legenda series={series} />}>
      <div className="graf" ref={caixa} onPointerMove={mover} onPointerLeave={() => setFoco(null)}>
        <svg viewBox={`0 0 ${L} ${H}`} role="img" aria-label={series.map((s) => s.nome).join(", ")}>
          <g className="eixo">
            {ticks.map((t) => (
              <g key={t}>
                <line className={t === 0 ? "base" : "linha-grade"} x1={m.l} x2={L - m.r} y1={y(t)} y2={y(t)} />
                <text x={m.l - 8} y={y(t) + 4} textAnchor="end">
                  {eixoCurto(t)}
                </text>
              </g>
            ))}
            {rotulos.map((r, i) =>
              (i % salto === 0 && n - 1 - i >= salto * 0.8) || i === n - 1 ? (
                <text key={i} x={x(i)} y={H - 6} textAnchor={i === 0 ? "start" : i === n - 1 ? "end" : "middle"}>
                  {r}
                </text>
              ) : null,
            )}
          </g>
          {series.map((s, si) => {
            const cor = s.cor ?? CORES[si];
            const d = s.valores.map((v, i) => `${i ? "L" : "M"}${x(i).toFixed(1)},${y(v).toFixed(1)}`).join("");
            return (
              <g key={s.nome}>
                {area && si === 0 && !s.tracejada && <path d={`${d}L${x(n - 1)},${y(0)}L${x(0)},${y(0)}Z`} fill={cor} opacity={0.1} />}
                <path d={d} fill="none" stroke={s.tracejada ? "var(--ink-3)" : cor} strokeWidth={2} strokeDasharray={s.tracejada ? "6 4" : undefined} strokeLinejoin="round" strokeLinecap="round" />
              </g>
            );
          })}
          {foco !== null && (
            <g>
              <line x1={x(foco)} x2={x(foco)} y1={m.t} y2={H - m.b} stroke="var(--ink-3)" strokeWidth={1} strokeDasharray="3 3" />
              {series.map((s, si) => (
                <circle key={s.nome} cx={x(foco)} cy={y(s.valores[foco] ?? 0)} r={4.5} fill={s.tracejada ? "var(--ink-3)" : (s.cor ?? CORES[si])} stroke="#fff" strokeWidth={2} />
              ))}
            </g>
          )}
        </svg>
        {foco !== null && (
          <div className="dica" style={{ left: `${(x(foco) / L) * 100}%`, top: `${(y(Math.max(...series.map((s) => s.valores[foco] ?? 0))) / H) * 100}%` }}>
            <span>{rotuloDica ? rotuloDica(foco) : rotulos[foco]}</span>
            {series.map((s) => (
              <b key={s.nome}>
                {series.length > 1 ? `${s.nome}: ` : ""}
                {formato(s.valores[foco] ?? 0)}
              </b>
            ))}
          </div>
        )}
      </div>
    </Moldura>
  );
}

/** Colunas verticais. */
export function GraficoColunas({ rotulos, valores, formato, altura = 220, cor = "var(--s1)", destaque, referencia }: { rotulos: string[]; valores: number[]; formato: (v: number) => string; altura?: number; cor?: string; destaque?: number; referencia?: { valor: number; nome: string } }) {
  const [caixa, L] = usarLargura();
  const m = { t: 14, r: 12, b: 26, l: 52 };
  const H = altura;
  const [foco, setFoco] = useState<number | null>(null);
  const ticks = marcas(Math.min(0, ...valores), Math.max(0, ...valores, referencia?.valor ?? 0));
  const topo = ticks[ticks.length - 1], piso = ticks[0];
  const n = valores.length;
  const banda = (L - m.l - m.r) / n;
  const larg = Math.min(24, banda * 0.62);
  const y = (v: number) => m.t + ((H - m.t - m.b) * (topo - v)) / (topo - piso);
  const salto = Math.max(1, Math.ceil(n / Math.min(12, Math.floor((L - m.l - m.r) / 30))));
  return (
    <Moldura tabela={<TabelaDados rotulos={rotulos} series={[{ nome: "Valor", valores }]} formato={formato} />}>
      <div className="graf" ref={caixa} onPointerLeave={() => setFoco(null)}>
        <svg viewBox={`0 0 ${L} ${H}`} role="img" aria-label="Gráfico de colunas">
          <g className="eixo">
            {ticks.map((t) => (
              <g key={t}>
                <line className={t === 0 ? "base" : "linha-grade"} x1={m.l} x2={L - m.r} y1={y(t)} y2={y(t)} />
                <text x={m.l - 8} y={y(t) + 4} textAnchor="end">
                  {eixoCurto(t)}
                </text>
              </g>
            ))}
            {rotulos.map((r, i) =>
              i % salto === 0 ? (
                <text key={i} x={m.l + banda * i + banda / 2} y={H - 6} textAnchor="middle">
                  {r}
                </text>
              ) : null,
            )}
          </g>
          {valores.map((v, i) => {
            const cx = m.l + banda * i + banda / 2;
            const r = Math.min(4, Math.abs(y(0) - y(v))) * (v < 0 ? -1 : 1);
            const a = Math.abs(r);
            const x0 = cx - larg / 2;
            const top = y(v);
            const d = `M${x0},${y(0)}V${top + r}Q${x0},${top} ${x0 + a},${top}H${x0 + larg - a}Q${x0 + larg},${top} ${x0 + larg},${top + r}V${y(0)}Z`;
            return (
              <g key={i} onPointerEnter={() => setFoco(i)}>
                <rect x={m.l + banda * i} y={m.t} width={banda} height={H - m.t - m.b} fill="transparent" />
                <path d={d} fill={v < 0 ? "#ec4647" : destaque === i ? "var(--s2)" : cor} opacity={foco === null || foco === i ? 1 : 0.55} />
              </g>
            );
          })}
          {referencia && (
            <g>
              <line x1={m.l} x2={L - m.r} y1={y(referencia.valor)} y2={y(referencia.valor)} stroke="var(--ink-3)" strokeWidth={1.5} strokeDasharray="6 4" />
              <text className="eixo" x={L - m.r} y={y(referencia.valor) - 6} textAnchor="end">
                {referencia.nome}: {formato(referencia.valor)}
              </text>
            </g>
          )}
        </svg>
        {foco !== null && (
          <div className="dica" style={{ left: `${((m.l + banda * foco + banda / 2) / L) * 100}%`, top: `${(y(valores[foco]) / H) * 100}%` }}>
            <span>{rotulos[foco]}</span>
            <b>{formato(valores[foco])}</b>
          </div>
        )}
      </div>
    </Moldura>
  );
}

/** Barras horizontais em HTML, com o número no fim de cada barra. */
export function BarrasH({ itens, formato, cor = "var(--s1)", max: maxFixo }: { itens: { nome: string; valor: number; det?: string; cor?: string }[]; formato: (v: number) => string; cor?: string; max?: number }) {
  const max = maxFixo ?? Math.max(1, ...itens.map((i) => i.valor));
  return (
    <div className="barras-h">
      {itens.map((i) => (
        <div className="linha" key={i.nome} title={i.det ? `${i.nome}: ${i.det}` : i.nome}>
          <span className="nome">{i.nome}</span>
          <span className="trilho">
            <i style={{ width: `${(i.valor / max) * 100}%`, background: i.cor ?? cor }} />
          </span>
          <span className="v">{formato(i.valor)}</span>
        </div>
      ))}
    </div>
  );
}

/** Barra alta segmentada ("de cada R$ 100"). */
export function Segmentada({ partes }: { partes: { nome: string; valor: number; cor: string; tinta?: string }[] }) {
  const total = partes.reduce((t, p) => t + Math.max(0, p.valor), 0) || 1;
  return (
    <div>
      <div className="segmentada" role="img" aria-label={partes.map((p) => `${p.nome} ${Math.round((p.valor / total) * 100)}%`).join(", ")}>
        {partes.map((p) => {
          const parte = Math.max(0, p.valor) / total;
          return (
            <div key={p.nome} style={{ width: `${parte * 100}%`, background: p.cor, color: p.tinta ?? "#fff" }} title={`${p.nome}: ${Math.round(parte * 100)}%`}>
              {parte > 0.07 ? `${Math.round(parte * 100)}%` : ""}
            </div>
          );
        })}
      </div>
      <div className="legenda">
        {partes.map((p) => (
          <span key={p.nome}>
            <i style={{ background: p.cor }} />
            {p.nome} · {Math.round((Math.max(0, p.valor) / total) * 100)}%
          </span>
        ))}
      </div>
    </div>
  );
}

/** Mini linha para cartões de número. */
export function Faisca({ valores, cor = "var(--s1)" }: { valores: number[]; cor?: string }) {
  const L = 120;
  const H = 32;
  const max = Math.max(1, ...valores);
  const min = Math.min(...valores, 0);
  const d = valores.map((v, i) => `${i ? "L" : "M"}${((i / Math.max(1, valores.length - 1)) * L).toFixed(1)},${(H - 3 - ((v - min) / (max - min || 1)) * (H - 6)).toFixed(1)}`).join("");
  return (
    <svg viewBox={`0 0 ${L} ${H}`} width={L} height={H} aria-hidden="true">
      <path d={d} fill="none" stroke="var(--ink-3)" strokeWidth={1.5} strokeLinejoin="round" opacity={0.6} />
      <circle cx={L} cy={H - 3 - (((valores.at(-1) ?? 0) - min) / (max - min || 1)) * (H - 6)} r={3} fill={cor} />
    </svg>
  );
}
