// Peças pequenas usadas em todo o sistema: sorteio determinístico, datas e formatos em pt-BR.

/** Gerador determinístico (mulberry32): a mesma semente gera sempre os mesmos dados de demonstração. */
export function sorteador(semente: number) {
  let a = semente >>> 0;
  const proximo = () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  const s = {
    n: proximo,
    entre: (min: number, max: number) => min + (max - min) * proximo(),
    inteiro: (min: number, max: number) => Math.floor(min + (max - min + 1) * proximo()),
    chance: (p: number) => proximo() < p,
    um: <T,>(lista: readonly T[]): T => lista[Math.floor(proximo() * lista.length)],
    pesado: <T,>(lista: readonly T[], pesos: readonly number[]): T => {
      const total = pesos.reduce((x, y) => x + y, 0);
      let r = proximo() * total;
      for (let i = 0; i < lista.length; i++) {
        r -= pesos[i];
        if (r <= 0) return lista[i];
      }
      return lista[lista.length - 1];
    },
    /** Embaralha uma cópia (Fisher–Yates): igual em qualquer navegador, ao contrário de sort com sorteio. */
    embaralhar: <T,>(lista: readonly T[]): T[] => {
      const c = [...lista];
      for (let i = c.length - 1; i > 0; i--) {
        const j = Math.floor(proximo() * (i + 1));
        [c[i], c[j]] = [c[j], c[i]];
      }
      return c;
    },
    /** Poisson pequeno (Knuth), bom para pedidos por dia. */
    poisson: (media: number) => {
      const L = Math.exp(-media);
      let k = 0;
      let p = 1;
      do {
        k++;
        p *= proximo();
      } while (p > L && k < 500);
      return k - 1;
    },
    normal: (media = 0, desvio = 1) => {
      const u = Math.max(proximo(), 1e-9);
      const v = proximo();
      return media + desvio * Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v);
    },
  };
  return s;
}
export type Sorteador = ReturnType<typeof sorteador>;

export function hashTexto(t: string) {
  let h = 2166136261;
  for (let i = 0; i < t.length; i++) {
    h ^= t.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

// ---------- datas (sempre em dia local, formato AAAA-MM-DD) ----------

const DIA = 86400000;

/**
 * A demonstração é o retrato de um dia de operação: pedidos de Natal, cupons, campanhas e a contagem da
 * reforma tributária fazem sentido juntos nesta data. No sistema implantado, "hoje" é a data real.
 * Outra data pode ser vista com ?hoje=AAAA-MM-DD.
 */
export const DATA_DEMONSTRACAO = "2026-12-23";

let dataReal = false;
export const usarDataReal = (v: boolean) => void (dataReal = v);

export function hojeISO(): string {
  if (dataReal) return agoraISO();
  if (typeof location !== "undefined") {
    const p = new URLSearchParams(location.search).get("hoje");
    if (p && /^\d{4}-\d{2}-\d{2}$/.test(p)) return p;
  }
  return DATA_DEMONSTRACAO;
}

/** Data de verdade do computador, para registros e horários de mensagens. */
export function agoraISO(): string {
  return paraISO(new Date());
}

export function paraISO(d: Date) {
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const dia = String(d.getDate()).padStart(2, "0");
  return `${d.getFullYear()}-${m}-${dia}`;
}

export function deISO(iso: string) {
  const [a, m, d] = iso.slice(0, 10).split("-").map(Number);
  return new Date(a, m - 1, d, 12);
}

export function somarDias(iso: string, dias: number) {
  return paraISO(new Date(deISO(iso).getTime() + dias * DIA));
}

export function diasEntre(de: string, ate: string) {
  return Math.round((deISO(ate).getTime() - deISO(de).getTime()) / DIA);
}

export function diaDaSemana(iso: string) {
  return deISO(iso).getDay();
}

export function mesDe(iso: string) {
  return iso.slice(0, 7);
}

const MESES = ["jan", "fev", "mar", "abr", "mai", "jun", "jul", "ago", "set", "out", "nov", "dez"];
const MESES_LONGOS = ["janeiro", "fevereiro", "março", "abril", "maio", "junho", "julho", "agosto", "setembro", "outubro", "novembro", "dezembro"];
const SEMANA = ["dom", "seg", "ter", "qua", "qui", "sex", "sáb"];

export function dataCurta(iso: string) {
  const d = deISO(iso);
  return `${d.getDate()} ${MESES[d.getMonth()]}`;
}
export function dataMedia(iso: string) {
  const d = deISO(iso);
  return `${String(d.getDate()).padStart(2, "0")}/${String(d.getMonth() + 1).padStart(2, "0")}/${d.getFullYear()}`;
}
export function nomeMes(mes: string, longo = true) {
  const [a, m] = mes.split("-").map(Number);
  return longo ? `${MESES_LONGOS[m - 1]} de ${a}` : `${MESES[m - 1]}/${String(a).slice(2)}`;
}
export function nomeDia(iso: string) {
  return SEMANA[diaDaSemana(iso)];
}
export function relativo(iso: string, hoje = hojeISO()) {
  const d = diasEntre(iso.slice(0, 10), hoje);
  if (d === 0) return "hoje";
  if (d === 1) return "ontem";
  if (d === -1) return "amanhã";
  if (d < 0) return `em ${-d} dias`;
  if (d < 31) return `há ${d} dias`;
  if (d < 365) return `há ${Math.round(d / 30)} ${Math.round(d / 30) === 1 ? "mês" : "meses"}`;
  return `há ${Math.floor(d / 365)} ${Math.floor(d / 365) === 1 ? "ano" : "anos"}`;
}

// ---------- números ----------

const fmtReal = new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL" });
const fmtReal0 = new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL", maximumFractionDigits: 0 });
const fmtNum = new Intl.NumberFormat("pt-BR");
const fmtNum1 = new Intl.NumberFormat("pt-BR", { maximumFractionDigits: 1 });

export const reais = (v: number) => fmtReal.format(v);
export const reais0 = (v: number) => fmtReal0.format(v);
export const numero = (v: number) => fmtNum.format(Math.round(v));
export const numero1 = (v: number) => fmtNum1.format(v);
export const pct = (v: number, casas = 1) =>
  `${new Intl.NumberFormat("pt-BR", { maximumFractionDigits: casas, minimumFractionDigits: 0 }).format(v * 100)}%`;

/** R$ 12,4 mil · R$ 1,2 mi */
export function reaisCurto(v: number) {
  const a = Math.abs(v);
  if (a >= 1e6) return `R$ ${fmtNum1.format(v / 1e6)} mi`;
  if (a >= 1e4) return `R$ ${fmtNum1.format(v / 1e3)} mil`;
  return reais0(v);
}
export function numeroCurto(v: number) {
  const a = Math.abs(v);
  if (a >= 1e6) return `${fmtNum1.format(v / 1e6)} mi`;
  if (a >= 1e4) return `${fmtNum1.format(v / 1e3)} mil`;
  return numero(v);
}

export function variacao(atual: number, anterior: number) {
  if (!anterior) return 0;
  return atual / anterior - 1;
}

export const soma = <T,>(lista: readonly T[], f: (x: T) => number) => lista.reduce((t, x) => t + f(x), 0);

export function agrupar<T, K extends string | number>(lista: readonly T[], chave: (x: T) => K) {
  const m = new Map<K, T[]>();
  for (const x of lista) {
    const k = chave(x);
    const g = m.get(k);
    if (g) g.push(x);
    else m.set(k, [x]);
  }
  return m;
}

export const limitar = (v: number, min: number, max: number) => Math.min(max, Math.max(min, v));
export const arred = (v: number, casas = 2) => Math.round(v * 10 ** casas) / 10 ** casas;

export function iniciais(nome: string) {
  const p = nome.trim().split(/\s+/);
  return ((p[0]?.[0] ?? "") + (p.length > 1 ? p[p.length - 1][0] : "")).toUpperCase();
}

export function semAcento(t: string) {
  return t.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
}
