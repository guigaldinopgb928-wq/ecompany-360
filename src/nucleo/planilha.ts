// Leitura de planilha exportada em CSV: Excel em português (;), Google Planilhas (,), gerenciadores de anúncio.
// Funções puras, sem depender da tela.

import { semAcento } from "./base";

/** Excel antigo salva em windows-1252: se não for UTF-8 válido, lê desse jeito. */
export function textoDoArquivo(bytes: ArrayBuffer): string {
  try {
    return new TextDecoder("utf-8", { fatal: true }).decode(bytes);
  } catch {
    return new TextDecoder("windows-1252").decode(bytes);
  }
}

export function lerCsv(txt: string): string[][] {
  const t = txt.replace(/^\ufeff/, "");
  const amostra = t.slice(0, 4000).replace(/"[^"]*"/g, "");
  const sep = [";", "\t", ","].map((s) => [s, amostra.split(s).length] as const).sort((a, z) => z[1] - a[1])[0][0];
  const linhas: string[][] = [];
  let linha: string[] = [];
  let campo = "";
  let aspas = false;
  for (let i = 0; i < t.length; i++) {
    const c = t[i];
    if (aspas) {
      if (c === '"' && t[i + 1] === '"') (campo += '"'), i++;
      else if (c === '"') aspas = false;
      else campo += c;
    } else if (c === '"' && !campo) aspas = true;
    else if (c === sep) linha.push(campo.trim()), (campo = "");
    else if (c === "\n" || c === "\r") {
      if (c === "\r" && t[i + 1] === "\n") i++;
      linha.push(campo.trim());
      if (linha.some(Boolean)) linhas.push(linha);
      linha = [];
      campo = "";
    } else campo += c;
  }
  linha.push(campo.trim());
  if (linha.some(Boolean)) linhas.push(linha);
  return linhas;
}

/** "R$ 1.234,56", "1234.56", "1.234" e "12,5%" viram número. Texto que não é número vira null. */
export function lerNumero(t: string): number | null {
  let s = t.replace(/r\$|brl|%|\s|\u00a0/gi, "").replace(/^\((.*)\)$/, "-$1");
  if (!s) return null;
  const v = s.lastIndexOf(",");
  const p = s.lastIndexOf(".");
  if (v >= 0 && p >= 0) s = v > p ? s.replace(/\./g, "").replace(",", ".") : s.replace(/,/g, "");
  else if (v >= 0) s = s.split(",").length > 2 ? s.replace(/,/g, "") : s.replace(",", ".");
  else if (/^-?\d{1,3}(\.\d{3})+$/.test(s)) s = s.replace(/\./g, "");
  return /^-?\d*\.?\d+$/.test(s) ? Number(s) : null;
}

/** 24/12/2026, 24/12/26, 2026-12-24 e as mesmas com hora depois. */
export function lerData(t: string): string | null {
  const iso = t.match(/^(\d{4})[-/](\d{1,2})[-/](\d{1,2})/);
  const br = t.match(/^(\d{1,2})[/.-](\d{1,2})[/.-](\d{4}|\d{2})(?!\d)/);
  const [a, m, d] = iso ? [iso[1], iso[2], iso[3]] : br ? [br[3].length === 2 ? `20${br[3]}` : br[3], br[2], br[1]] : ["", "", ""];
  const dt = new Date(Number(a), Number(m) - 1, Number(d), 12);
  if (!a || dt.getMonth() !== Number(m) - 1 || dt.getDate() !== Number(d)) return null;
  return `${a}-${m.padStart(2, "0")}-${d.padStart(2, "0")}`;
}

export const lerSim = (t: string) => /^(s|sim|x|1|true|yes|y|ok|aceito|aceita|ativo|ativa)$/i.test(t.trim());

const chave = (t: string) => semAcento(t).replace(/[^a-z0-9]/g, "");

/** Liga cada campo a uma coluna pelo nome. Primeiro o nome igual, depois o que começa igual. */
export function ligarColunas(cabecalho: string[], campos: { id: string; r: string; nomes?: string[] }[]) {
  const cols = cabecalho.map(chave);
  const usadas = new Set<number>();
  const mapa: Record<string, number> = {};
  for (const passo of ["igual", "comeca"] as const)
    for (const c of campos) {
      if (c.id in mapa) continue;
      const nomes = [c.id, c.r, ...(c.nomes ?? [])].map(chave);
      const i = cols.findIndex((x, n) => x && !usadas.has(n) && nomes.some((k) => (passo === "igual" ? x === k : k.length > 3 && x.startsWith(k))));
      if (i >= 0) {
        mapa[c.id] = i;
        usadas.add(i);
      }
    }
  return mapa;
}

/** O cabeçalho é a linha com mais colunas conhecidas entre as primeiras (relatórios costumam ter título em cima). */
export function acharCabecalho(linhas: string[][], campos: { id: string; r: string; nomes?: string[] }[]) {
  let melhor = { linha: 0, n: -1 };
  linhas.slice(0, 10).forEach((l, i) => {
    const n = Object.keys(ligarColunas(l, campos)).length;
    if (n > melhor.n) melhor = { linha: i, n };
  });
  return melhor.linha;
}

export const novoId = (prefixo: string) => `${prefixo}${Date.now().toString(36)}${Math.random().toString(36).slice(2, 8)}`;

/** Só números, com 55 na frente, para o endereço do WhatsApp. Devolve "" quando o número não serve. */
export function numeroWhats(tel: string) {
  const n = tel.replace(/\D/g, "").replace(/^0+/, "");
  if (n.length === 10 || n.length === 11) return `55${n}`;
  return n.length >= 12 && n.length <= 13 ? n : "";
}
