// Formulário e importação de planilha que servem para qualquer cadastro (as fichas estão em nucleo/cadastros.ts).

import { useMemo, useState, type ReactNode } from "react";
import { useApp } from "../Contexto";
import { numero, semAcento } from "../nucleo/base";
import { chaveDoItem, converter, importarCadastro, planilhaDe, type Cadastro, type Campo, type Importacao } from "../nucleo/cadastros";
import { acharCabecalho, lerCsv, ligarColunas, novoId, numeroWhats, textoDoArquivo } from "../nucleo/planilha";
import type { Mudanca } from "../nucleo/regras";
import * as repo from "../nucleo/repo";
import type { Banco } from "../nucleo/tipos";
import { Aviso, baixarCsv, Gaveta, Progresso } from "./Comuns";
import { Icone } from "./Icone";

// ---------- botões do topo da tela ----------

export function AcoesCadastro({ cad, children, fixos, semBaixar }: { cad: Cadastro; children?: ReactNode; fixos?: Record<string, unknown>; semBaixar?: boolean }) {
  const { b, edita, loja } = useApp();
  const [aberto, setAberto] = useState<"novo" | "importar" | null>(null);
  if (!edita(cad.modulo)) return <>{children}</>;
  return (
    <>
      {children}
      {cad.importa && <button className="btn claro" onClick={() => setAberto("importar")}><Icone nome="upload" className="p" />Importar planilha</button>}
      {cad.importa && !semBaixar && b[cad.c].length > 0 && <button className="btn claro" onClick={() => baixarCsv(`${cad.c}-${semAcento(loja.nome).replace(/\W+/g, "-")}.csv`, planilhaDe(cad, b))}><Icone nome="baixar" className="p" />Baixar</button>}
      <button className="btn" onClick={() => setAberto("novo")}><Icone nome="mais" className="p" />{cad.novo}</button>
      {aberto === "novo" && <FormCadastro cad={cad} fixos={fixos} fechar={() => setAberto(null)} />}
      {aberto === "importar" && <ImportarCadastro cad={cad} fechar={() => setAberto(null)} />}
    </>
  );
}

// ---------- formulário ----------

const paraTexto = (c: Campo, v: unknown): string | boolean => {
  if (c.t === "sim") return Boolean(v);
  if (v === undefined || v === null) return "";
  if (c.t === "dinheiro") return Number(v) ? Number(v).toFixed(2).replace(".", ",") : "";
  if (c.t === "numero") return String(v).replace(".", ",");
  if (c.t === "lista") return (v as string[]).join(", ");
  if (c.id === "aniversario") return String(v).split("-").reverse().join("/");
  return String(v);
};
const NOVO = "novo:";

export function FormCadastro({ cad, item, fechar, fixos, extra }: { cad: Cadastro; item?: any; fechar: () => void; fixos?: Record<string, unknown>; extra?: ReactNode }) {
  const { b, hoje, loja, avisar, registrar } = useApp();
  const campos = cad.campos.filter((c) => !(c.novo && item));
  const [v, setV] = useState<Record<string, string | boolean>>(() => Object.fromEntries(campos.map((c) => [c.id, paraTexto(c, item ? item[c.id] : (fixos?.[c.id] ?? c.padrao))])));
  const [erro, setErro] = useState("");
  const [certeza, setCerteza] = useState(false);
  const por = (id: string, x: string | boolean) => (setErro(""), setV((a) => ({ ...a, [id]: x })));

  const salvar = () => {
    const dados: Record<string, any> = {};
    const mud: Mudanca[] = [];
    for (const c of campos) {
      let t = v[c.id];
      if (c.t === "cliente" && typeof t === "string" && t.startsWith(NOVO)) {
        const id = novoId("c");
        mud.push({ c: "clientes", op: "criar", id, dados: { id, nome: t.slice(NOVO.length), telefone: "", email: "", cidade: "", origem: "Cadastro manual", criadoEm: hoje, aceiteWhatsapp: false, aceiteEmail: false, tipo: "consumidor", tags: [] } });
        t = id;
      }
      if (c.id === "aniversario" && t) {
        const m = String(t).match(/^(\d{1,2})\/(\d{1,2})/);
        if (!m) return setErro("Escreva o aniversário como dia/mês. Exemplo: 24/08.");
        t = `${m[2].padStart(2, "0")}-${m[1].padStart(2, "0")}`;
      }
      const x = converter(c, t);
      if (x.erro) return setErro(x.erro);
      dados[c.id] = x.v;
    }
    if (dados.telefone && !numeroWhats(dados.telefone) && campos.some((c) => c.id === "telefone" && c.tel)) return setErro("Confira o telefone: precisa do DDD e do número.");
    const repetido = cad.iguais?.({ ...item, ...dados }).find((k) => (b[cad.c] as any[]).some((o) => chaveDoItem(cad.c, o) !== (item && chaveDoItem(cad.c, item)) && cad.iguais!(o).includes(k)));
    if (repetido && !["fornecedores", "prospeccao"].includes(cad.c)) return setErro(cad.c === "site" ? "Este dia já foi lançado para este aparelho." : "Já existe um cadastro com esses dados.");
    if (item) {
      repo.mudar(loja.id, [...mud, { c: cad.c, op: "alterar", id: chaveDoItem(cad.c, item), dados: { ...dados, ...cad.aoMudar?.({ ...item, ...dados }) } }]);
      registrar(`Alterou ${cad.titulo({ ...item, ...dados }, b)}`, cad.modulo);
      avisar("Salvo.");
    } else {
      const x = { ...cad.nascer(dados, hoje, b), ...Object.fromEntries(Object.entries(fixos ?? {}).filter(([k]) => !campos.some((c) => c.id === k))) } as any;
      if (cad.c !== "buscas" && cad.c !== "site") x.id = novoId(cad.c[0]);
      repo.mudar(loja.id, [...mud, { c: cad.c, op: "criar", id: chaveDoItem(cad.c, x), dados: x }, ...(cad.junto?.(x, hoje) ?? [])]);
      registrar(`${cad.novo}: ${cad.titulo(x, b)}`, cad.modulo);
      avisar(`${cad.titulo(x, b)}: cadastrado.`);
    }
    fechar();
  };

  const preso = item && cad.prende?.(item, b);
  const temPedido = item && cad.c === "clientes" && b.pedidos.some((p) => p.clienteId === item.id);
  const apagar = () => {
    if (!certeza) return setCerteza(true);
    const nome = cad.titulo(item, b);
    if (temPedido) {
      // a venda fica no histórico, sem dizer de quem foi
      repo.mudar(loja.id, [
        { c: "clientes", op: "alterar", id: item.id, dados: { nome: "Cliente removido", telefone: "", email: "", cidade: "", tags: [], aniversario: undefined, aceiteWhatsapp: false, aceiteEmail: false } },
        ...b.conversas.filter((c) => c.clienteId === item.id).map((c) => ({ c: "conversas" as const, op: "remover" as const, id: c.id })),
      ]);
      registrar("Apagou os dados pessoais de um cliente", cad.modulo);
    } else {
      repo.remover(loja.id, cad.c, chaveDoItem(cad.c, item));
      registrar(`Apagou ${nome}`, cad.modulo);
    }
    avisar(temPedido ? "Dados pessoais apagados. As vendas continuam no histórico, sem o nome." : `${nome}: apagado.`);
    fechar();
  };

  return (
    <Gaveta
      titulo={item ? cad.titulo(item, b) : cad.novo}
      fechar={fechar}
      pe={
        <>
          {item && !preso && <button className="btn perigo" style={{ marginRight: "auto" }} onClick={apagar}>{certeza ? "Apagar mesmo" : temPedido ? "Apagar dados pessoais" : "Apagar"}</button>}
          <button className="btn menta" onClick={salvar}>Salvar</button>
        </>
      }
    >
      {extra}
      <div className="grade-campos">
        {campos.map((c) => <CampoForm key={c.id} c={c} v={v[c.id]} mudar={(x) => por(c.id, x)} b={b} />)}
      </div>
      {erro && <p className="erro" role="alert">{erro}</p>}
      {preso && <p className="sub">{preso}</p>}
      {certeza && temPedido && <p className="sub">Este cliente tem compras. Nome, telefone, e-mail e conversas saem; as vendas ficam no histórico sem o nome dele.</p>}
    </Gaveta>
  );
}

function CampoForm({ c, v, mudar, b }: { c: Campo; v: string | boolean; mudar: (x: string | boolean) => void; b: Banco }) {
  const largo = c.t === "longo" || c.t === "cliente" || c.t === "pedido" || c.t === "produto" || c.id === "nome" || c.id === "descricao";
  const estilo = largo ? { gridColumn: "1 / -1" } : undefined;
  const rotulo = <>{c.r}{c.falta ? "" : c.t === "sim" || c.t === "opcoes" ? "" : <small> opcional</small>}</>;
  const ajuda = c.ajuda && <small>{c.ajuda}</small>;
  if (c.t === "sim")
    return (
      <label className="campo-sim" style={{ gridColumn: "1 / -1" }}>
        <input type="checkbox" checked={Boolean(v)} onChange={(e) => mudar(e.target.checked)} />
        <span>{c.r}{ajuda}</span>
      </label>
    );
  if (c.t === "cliente" || c.t === "produto" || c.t === "pedido")
    return (
      <div className="campo" style={estilo}>
        <span>{rotulo}</span>
        <Escolher
          rotulo={c.r}
          valor={String(v)}
          mudar={mudar}
          criar={c.t === "cliente"}
          opcoes={c.t === "cliente" ? opcoesClientes(b) : c.t === "produto" ? opcoesProdutos(b) : opcoesPedidos(b)}
        />
        {ajuda}
      </div>
    );
  return (
    <label className="campo" style={estilo}>
      <span>{rotulo}</span>
      {c.t === "longo" ? (
        <textarea value={String(v)} onChange={(e) => mudar(e.target.value)} maxLength={3000} />
      ) : c.t === "opcoes" ? (
        <select value={String(v) || c.op![0][0]} onChange={(e) => mudar(e.target.value)}>{c.op!.map(([k, r]) => <option key={k} value={k}>{r}</option>)}</select>
      ) : c.t === "fornecedor" ? (
        <select value={String(v)} onChange={(e) => mudar(e.target.value)}><option value="">Sem fornecedor</option>{b.fornecedores.map((f) => <option key={f.id} value={f.id}>{f.nome}</option>)}</select>
      ) : (
        <input
          value={String(v)}
          onChange={(e) => mudar(e.target.value)}
          type={c.t === "data" ? "date" : c.t === "hora" ? "time" : c.tel ? "tel" : "text"}
          inputMode={c.t === "numero" || c.t === "dinheiro" ? "decimal" : undefined}
          placeholder={c.t === "dinheiro" ? "0,00" : c.id === "aniversario" ? "24/08" : undefined}
          maxLength={300}
        />
      )}
      {ajuda}
    </label>
  );
}

// ---------- escolher um registro digitando ----------

type Opcao = { id: string; nome: string; det?: string };
export const opcoesClientes = (b: Banco): Opcao[] => b.clientes.map((c) => ({ id: c.id, nome: c.nome, det: [c.telefone, c.cidade].filter(Boolean).join(" · ") }));
export const opcoesProdutos = (b: Banco): Opcao[] => b.produtos.map((p) => ({ id: p.id, nome: p.nome, det: `${p.sku} · estoque ${p.estoque}` }));
const opcoesPedidos = (b: Banco): Opcao[] => {
  const nomes = new Map(b.clientes.map((c) => [c.id, c.nome]));
  return b.pedidos.slice(-600).reverse().map((p) => ({ id: p.id, nome: `#${p.numero} · ${nomes.get(p.clienteId) ?? "cliente"}`, det: p.data.split("-").reverse().join("/") }));
};

export function Escolher({ opcoes, valor, mudar, criar, rotulo }: { opcoes: Opcao[]; valor: string; mudar: (id: string) => void; criar?: boolean; rotulo: string }) {
  const [q, setQ] = useState("");
  const [foco, setFoco] = useState(false);
  const nome = valor.startsWith(NOVO) ? valor.slice(NOVO.length) : opcoes.find((o) => o.id === valor)?.nome;
  if (valor && nome)
    return (
      <span className="escolhido">
        <b>{nome}</b>
        {valor.startsWith(NOVO) && <span className="etq azul">cadastro novo</span>}
        <button type="button" className="btn fantasma pq" onClick={() => mudar("")}>Trocar</button>
      </span>
    );
  const t = semAcento(q.trim());
  const achados = opcoes.filter((o) => !t || semAcento(`${o.nome} ${o.det ?? ""}`).includes(t)).slice(0, 7);
  return (
    <div className="escolher">
      <input value={q} onChange={(e) => setQ(e.target.value)} onFocus={() => setFoco(true)} placeholder="Digite para procurar" aria-label={rotulo} maxLength={80} />
      {(foco || q) && (
        <ul>
          {achados.map((o) => (
            <li key={o.id}><button type="button" onClick={() => (mudar(o.id), setQ(""))}><b>{o.nome}</b>{o.det && <span>{o.det}</span>}</button></li>
          ))}
          {criar && t.length > 1 && !achados.some((o) => semAcento(o.nome) === t) && <li><button type="button" onClick={() => mudar(NOVO + q.trim())}><b>Cadastrar "{q.trim()}"</b></button></li>}
          {!achados.length && !(criar && t.length > 1) && <li className="sub">{opcoes.length ? "Nada com esse nome." : criar ? "Escreva o nome para cadastrar." : "Nada cadastrado ainda."}</li>}
        </ul>
      )}
    </div>
  );
}
export const ehNovo = (v: string) => (v.startsWith(NOVO) ? v.slice(NOVO.length) : null);

// ---------- importar planilha ----------

const ImportarCadastro = ({ cad, fechar }: { cad: Cadastro; fechar: () => void }) => {
  const { b, hoje } = useApp();
  return <Importar titulo={`Importar ${cad.varios}`} campos={cad.campos} modulo={cad.modulo} nome={cad.varios} fechar={fechar} processar={(l) => importarCadastro(cad, l, b, hoje)} />;
};

type Lida = { cab: string[]; linhas: string[][]; inicio: number; mapa: Record<string, number>; arquivo: string };

export function Importar({ titulo, campos, processar, modulo, nome, fechar, ajuda, extra }: { titulo: string; campos: Campo[]; processar: (l: { n: number; v: Record<string, string> }[]) => Importacao; modulo: string; nome: string; fechar: () => void; ajuda?: ReactNode; extra?: ReactNode }) {
  const { loja, avisar, registrar } = useApp();
  const [lida, setLida] = useState<Lida | null>(null);
  const [erro, setErro] = useState("");
  const [indo, setIndo] = useState<number | null>(null);

  const abrir = async (f?: File | null) => {
    setErro("");
    if (!f) return;
    if (/\.xlsx?$/i.test(f.name)) return setErro("Este é um arquivo do Excel. Abra nele, use Salvar como, escolha CSV e traga o arquivo novo.");
    if (f.size > 8 * 1024 * 1024) return setErro("O arquivo passa de 8 MB. Divida em duas planilhas.");
    const linhas = lerCsv(textoDoArquivo(await f.arrayBuffer()));
    const c = acharCabecalho(linhas, campos);
    if (linhas.length - c < 2) return setErro("Não achei linhas nesta planilha. A primeira linha precisa ter o nome das colunas.");
    setLida({ cab: linhas[c], linhas: linhas.slice(c + 1), inicio: c + 2, mapa: ligarColunas(linhas[c], campos), arquivo: f.name });
  };
  const falta = lida ? campos.filter((c) => c.falta && !(c.id in lida.mapa)) : [];
  // o banco muda enquanto importa: a conta fica congelada no que a pessoa conferiu
  const r = useMemo(() => {
    if (!lida || falta.length) return null;
    return processar(lida.linhas.map((l, i) => ({ n: lida.inicio + i, v: Object.fromEntries(Object.entries(lida.mapa).map(([k, col]) => [k, l[col] ?? ""])) })));
  }, [lida, extra ? processar : null]);

  const importar = async () => {
    if (!r) return;
    const lista = r.mudancas;
    let i = 0;
    setIndo(0);
    while (i < lista.length) {
      const lote: Mudanca[] = [];
      let bytes = 0;
      while (i < lista.length && lote.length < 300 && bytes < 1_200_000) {
        bytes += JSON.stringify(lista[i]).length;
        lote.push(lista[i++]);
      }
      if (!(await repo.mudar(loja.id, lote))) {
        setIndo(null);
        setErro(`Parei no meio: ${i - lote.length} de ${lista.length} registros foram gravados. Confira a internet e importe de novo: o que já entrou não repete.`);
        return;
      }
      setIndo(i / lista.length);
    }
    registrar(`Importou a planilha "${lida!.arquivo.slice(0, 80)}": ${r.novos} novos, ${r.atualizados} atualizados`, modulo);
    avisar(`Planilha importada. Cadastrados: ${numero(r.novos)}.${r.atualizados ? ` Atualizados: ${numero(r.atualizados)}.` : ""}`);
    fechar();
  };
  const total = r ? r.novos + r.atualizados : 0;
  return (
    <Gaveta
      titulo={titulo}
      fechar={indo === null ? fechar : () => {}}
      pe={lida ? <><button className="btn fantasma" disabled={indo !== null} onClick={() => (setLida(null), setErro(""))}>Outro arquivo</button><button className="btn menta" disabled={!total || indo !== null} onClick={importar}>{indo !== null ? `Importando ${Math.round(indo * 100)}%` : `Importar ${numero(total)}`}</button></> : undefined}
    >
      {extra}
      {!lida ? (
        <>
          <p className="sub">{ajuda ?? "Funciona com planilha em CSV: do Excel, use Salvar como e escolha CSV; do Google Planilhas, Arquivo, Fazer download, CSV. O sistema reconhece as colunas pelo nome e você confere antes de gravar."}</p>
          <div style={{ display: "flex", gap: 10, flexWrap: "wrap" }}>
            <label className="btn">
              Escolher arquivo
              <input type="file" accept=".csv,.txt,text/csv" className="oculto" onChange={(e) => void abrir(e.target.files?.[0])} />
            </label>
            <button className="btn claro" onClick={() => baixarCsv(`modelo-${semAcento(nome).replace(/\W+/g, "-")}.csv`, [campos.map((c) => c.r)])}>Baixar modelo</button>
          </div>
        </>
      ) : (
        <>
          <p className="sub"><b>{lida.arquivo}</b>, {numero(lida.linhas.length)} linhas. Confira de onde vem cada informação:</p>
          <ul className="lista-linhas colunas-csv">
            {campos.map((c) => {
              const col = lida.mapa[c.id];
              const amostra = col === undefined ? "" : (lida.linhas.find((l) => l[col])?.[col] ?? "");
              return (
                <li key={c.id}>
                  <span className="cresce"><b>{c.r}{c.falta ? "" : <small> opcional</small>}</b><span>{amostra ? `ex.: ${amostra.slice(0, 40)}` : ""}</span></span>
                  <select className="sel" aria-label={`Coluna de ${c.r}`} disabled={indo !== null} value={col ?? ""} onChange={(e) => setLida({ ...lida, mapa: e.target.value === "" ? Object.fromEntries(Object.entries(lida.mapa).filter(([k]) => k !== c.id)) : { ...lida.mapa, [c.id]: Number(e.target.value) } })}>
                    <option value="">não tem</option>
                    {lida.cab.map((h, i) => <option key={i} value={i}>{h || `Coluna ${i + 1}`}</option>)}
                  </select>
                </li>
              );
            })}
          </ul>
          {falta.length > 0 && <Aviso amarelo>Escolha a coluna de: {falta.map((c) => c.r.toLowerCase()).join(", ")}.</Aviso>}
          {r && (
            <div className="resumo-csv" role="status">
              <p><b>{numero(r.novos)}</b> para cadastrar{r.atualizados > 0 && <>, <b>{numero(r.atualizados)}</b> para atualizar</>}{r.repetidos > 0 && <>, <b>{numero(r.repetidos)}</b> que já estão no sistema e ficam como estão</>}{r.erros.length > 0 && <>, <b>{numero(r.erros.length)}</b> com problema</>}.</p>
              {r.notas.map((n) => <p key={n} className="sub">{n}</p>)}
              {r.erros.length > 0 && (
                <details>
                  <summary>Ver as linhas com problema (elas ficam de fora)</summary>
                  <ul>{r.erros.slice(0, 30).map((e) => <li key={e.linha + e.motivo} className="sub">Linha {e.linha}: {e.motivo}</li>)}</ul>
                </details>
              )}
            </div>
          )}
          {indo !== null && <Progresso valor={indo} menta />}
        </>
      )}
      {erro && <p className="erro" role="alert">{erro}</p>}
    </Gaveta>
  );
}

// ---------- texto das mensagens ----------

/** Mudar o texto de uma mensagem pronta. Os campos entre chaves são trocados pelos dados de cada pessoa. */
export function EditarTexto({ texto, campos, salvar }: { texto: string; campos: string[]; salvar: (t: string) => void }) {
  const [t, setT] = useState<string | null>(null);
  if (t === null) return <button className="btn claro pq" style={{ marginTop: 12 }} onClick={() => setT(texto)}>Mudar o texto</button>;
  const estranho = [...t.matchAll(/\{([^}]*)\}/g)].map((m) => m[1]).find((x) => !campos.includes(x));
  return (
    <div style={{ display: "grid", gap: 10, marginTop: 12 }}>
      <label className="campo">Texto<textarea value={t} onChange={(e) => setT(e.target.value)} maxLength={900} /><small>{estranho !== undefined ? `Não conheço o campo {${estranho}}. Use: ` : "O sistema troca por cliente: "}{campos.map((c) => `{${c}}`).join(", ")}</small></label>
      <div style={{ display: "flex", gap: 8 }}>
        <button className="btn menta pq" disabled={!t.trim() || estranho !== undefined} onClick={() => (salvar(t.trim()), setT(null))}>Salvar texto</button>
        <button className="btn fantasma pq" onClick={() => setT(null)}>Cancelar</button>
      </div>
    </div>
  );
}

// ---------- WhatsApp com a mensagem pronta ----------

/** Abre a conversa no WhatsApp da pessoa com o texto escrito. Quem aperta enviar é a pessoa. */
export function BotaoWhats({ tel, texto, aoAbrir, rotulo = "Abrir no WhatsApp", classe = "btn menta pq" }: { tel: string; texto: string; aoAbrir?: () => void; rotulo?: string; classe?: string }) {
  const { avisar } = useApp();
  const n = numeroWhats(tel);
  if (n)
    return (
      <a className={classe} href={`https://wa.me/${n}?text=${encodeURIComponent(texto)}`} target="_blank" rel="noopener noreferrer" onClick={(e) => (e.stopPropagation(), aoAbrir?.())}>
        <Icone nome="zap" className="p" />
        {rotulo}
      </a>
    );
  const copiar = async () => {
    try {
      await navigator.clipboard.writeText(texto);
      avisar("Mensagem copiada. Falta o telefone no cadastro para abrir direto no WhatsApp.");
      aoAbrir?.();
    } catch {
      avisar("Não consegui copiar neste navegador.");
    }
  };
  return <button className={classe.replace("menta", "claro")} onClick={(e) => (e.stopPropagation(), void copiar())} title="Sem telefone no cadastro"><Icone nome="copiar" className="p" />Copiar mensagem</button>;
}
