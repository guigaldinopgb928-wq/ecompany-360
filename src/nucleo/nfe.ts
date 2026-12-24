// Leitura do XML da NF-e (modelo 55) do fornecedor, no próprio navegador.
// O arquivo não sai da máquina. Recusamos DOCTYPE (bloqueia entidades externas e "bomba de XML")
// e arquivos grandes demais. Os campos de IBS e CBS (layout da reforma) são lidos quando existem.

import type { ItemNota, Produto } from "./tipos";
import { semAcento } from "./base";

export const TAMANHO_MAXIMO = 2 * 1024 * 1024;

export type NotaLida = {
  numero: string;
  serie: string;
  chave: string;
  emissao: string;
  emitente: { nome: string; cnpj: string; uf: string };
  valor: number;
  frete: number;
  itens: ItemNota[];
  ibs?: number;
  cbs?: number;
};

export class ErroNota extends Error {}

const num = (t: string | null | undefined) => (t ? Number(t.replace(",", ".")) || 0 : 0);

/** Todas as tags com esse nome, com ou sem namespace (a NF-e usa namespace; nem todo leitor de XML trata igual). */
function todos(el: Element | Document, nome: string): Element[] {
  const ns = Array.from(el.getElementsByTagNameNS("*", nome));
  return ns.length ? ns : Array.from(el.getElementsByTagName(nome));
}
function primeiro(el: Element | Document, nome: string): Element | null {
  return todos(el, nome)[0] ?? null;
}
function texto(el: Element | Document | null, nome: string) {
  if (!el) return "";
  return primeiro(el, nome)?.textContent?.trim() ?? "";
}
function somaTags(el: Element, nomes: string[]) {
  let t = 0;
  for (const n of nomes) for (const x of todos(el, n)) t += num(x.textContent);
  return t;
}

export function lerNfe(xml: string, Parser: { new (): DOMParser } = DOMParser): NotaLida {
  if (xml.length > TAMANHO_MAXIMO) throw new ErroNota("O arquivo passa de 2 MB. Uma NF-e normal tem menos de 200 KB.");
  if (/<!DOCTYPE/i.test(xml) || /<!ENTITY/i.test(xml)) throw new ErroNota("Arquivo recusado: tem declaração DOCTYPE ou ENTITY, o que uma NF-e verdadeira não tem.");
  const doc = new Parser().parseFromString(xml, "application/xml");
  if (doc.getElementsByTagName("parsererror").length) throw new ErroNota("Não é um XML válido.");
  const inf = primeiro(doc, "infNFe");
  if (!inf) throw new ErroNota("Não encontrei a tag infNFe. Confira se é o XML da NF-e, e não o PDF do DANFE.");
  const ide = primeiro(inf, "ide");
  const emit = primeiro(inf, "emit");
  const total = primeiro(inf, "ICMSTot");
  const chave = (inf.getAttribute("Id") ?? "").replace(/^NFe/, "");
  const itens: ItemNota[] = todos(inf, "det").map((det) => {
    const prod = primeiro(det, "prod")!;
    const quantidade = num(texto(prod, "qCom"));
    const valorUnit = num(texto(prod, "vUnCom"));
    const imposto = primeiro(det, "imposto");
    return {
      codigo: texto(prod, "cProd"),
      ean: texto(prod, "cEAN").replace(/\D/g, ""),
      descricao: texto(prod, "xProd"),
      ncm: texto(prod, "NCM"),
      quantidade,
      unidade: texto(prod, "uCom") || "UN",
      valorUnit,
      total: num(texto(prod, "vProd")) || quantidade * valorUnit,
      ibs: imposto ? somaTags(imposto, ["vIBSUF", "vIBSMun"]) || undefined : undefined,
      cbs: imposto ? somaTags(imposto, ["vCBS"]) || undefined : undefined,
    };
  });
  if (!itens.length) throw new ErroNota("A nota não tem itens (tag det).");
  const totIbsCbs = primeiro(inf, "IBSCBSTot");
  return {
    numero: texto(ide, "nNF"),
    serie: texto(ide, "serie"),
    chave,
    emissao: (texto(ide, "dhEmi") || texto(ide, "dEmi")).slice(0, 10),
    emitente: { nome: texto(emit, "xNome"), cnpj: texto(emit, "CNPJ"), uf: texto(primeiro(emit!, "enderEmit"), "UF") },
    valor: num(texto(total, "vNF")),
    frete: num(texto(total, "vFrete")),
    itens,
    ibs: totIbsCbs ? somaTags(totIbsCbs, ["vIBS"]) || undefined : undefined,
    cbs: totIbsCbs ? somaTags(totIbsCbs, ["vCBS"]) || undefined : undefined,
  };
}

export type Conferencia = {
  item: ItemNota;
  produto?: Produto;
  como: "ean" | "codigo" | "descricao" | "nenhum";
  custoAntes?: number;
  variacao?: number; // custo novo / custo antigo − 1
};

/** Acha o produto de cada item: primeiro pelo código de barras, depois pela descrição. */
export function conferir(nota: NotaLida, produtos: Produto[]): Conferencia[] {
  const porEan = new Map(produtos.filter((p) => p.ean).map((p) => [p.ean, p]));
  const palavras = (t: string) => new Set(semAcento(t).split(/[^a-z0-9]+/).filter((w) => w.length > 2));
  return nota.itens.map((item) => {
    let produto = item.ean ? porEan.get(item.ean) : undefined;
    let como: Conferencia["como"] = produto ? "ean" : "nenhum";
    if (!produto) {
      const alvo = palavras(item.descricao);
      let melhor = 0;
      for (const p of produtos) {
        const w = palavras(p.nome);
        const comum = [...alvo].filter((x) => w.has(x)).length;
        const nota = comum / Math.max(alvo.size, w.size);
        if (nota > melhor && nota >= 0.6) {
          melhor = nota;
          produto = p;
        }
      }
      if (produto) como = "descricao";
    }
    return { item, produto, como, custoAntes: produto?.custo, variacao: produto && produto.custo ? item.valorUnit / produto.custo - 1 : undefined };
  });
}

/** Uma NF-e de exemplo (fictícia) para testar a importação sem nota de verdade. */
export function notaExemplo(produtos: Produto[], fornecedor: { nome: string; uf: string }, hoje: string) {
  const escolhidos = produtos.slice(0, 4);
  const itens = escolhidos
    .map((p, i) => {
      const q = 6 + i * 2;
      const v = Math.round(p.custo * (i === 0 ? 1.07 : 1) * 100) / 100;
      return `<det nItem="${i + 1}"><prod><cProd>EX${100 + i}</cProd><cEAN>${p.ean}</cEAN><xProd>${p.nome.toUpperCase()}</xProd><NCM>${p.ncm.replace(/\./g, "")}</NCM><CFOP>5102</CFOP><uCom>UN</uCom><qCom>${q}.0000</qCom><vUnCom>${v.toFixed(2)}</vUnCom><vProd>${(q * v).toFixed(2)}</vProd></prod><imposto><IBSCBS><gIBSCBS><gIBSUF><vIBSUF>${(q * v * 0.001).toFixed(2)}</vIBSUF></gIBSUF><gCBS><vCBS>${(q * v * 0.009).toFixed(2)}</vCBS></gCBS></gIBSCBS></IBSCBS></imposto></det>`;
    })
    .join("");
  const novo = `<det nItem="5"><prod><cProd>EX900</cProd><cEAN>SEM GTIN</cEAN><xProd>PRODUTO NOVO DE EXEMPLO</xProd><NCM>94052100</NCM><CFOP>5102</CFOP><uCom>UN</uCom><qCom>4.0000</qCom><vUnCom>58.00</vUnCom><vProd>232.00</vProd></prod></det>`;
  const total = escolhidos.reduce((t, p, i) => t + (6 + i * 2) * Math.round(p.custo * (i === 0 ? 1.07 : 1) * 100) / 100, 0) + 232;
  return `<?xml version="1.0" encoding="UTF-8"?>
<nfeProc xmlns="http://www.portalfiscal.inf.br/nfe" versao="4.00"><NFe><infNFe Id="NFe35${hoje.slice(2, 4)}${hoje.slice(5, 7)}12345678000100550010000999991000099999" versao="4.00">
<ide><cUF>35</cUF><natOp>VENDA</natOp><mod>55</mod><serie>1</serie><nNF>99999</nNF><dhEmi>${hoje}T10:00:00-03:00</dhEmi></ide>
<emit><CNPJ>12345678000100</CNPJ><xNome>${fornecedor.nome.toUpperCase()} (EXEMPLO)</xNome><enderEmit><UF>${fornecedor.uf}</UF></enderEmit></emit>
${itens}${novo}
<total><ICMSTot><vProd>${total.toFixed(2)}</vProd><vFrete>0.00</vFrete><vNF>${total.toFixed(2)}</vNF></ICMSTot><IBSCBSTot><vIBS>${(total * 0.001).toFixed(2)}</vIBS><vCBS>${(total * 0.009).toFixed(2)}</vCBS></IBSCBSTot></total>
</infNFe></NFe></nfeProc>`;
}
