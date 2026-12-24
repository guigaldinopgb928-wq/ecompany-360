import { useMemo, useState } from "react";
import { useApp } from "../Contexto";
import { dataMedia, diasEntre, numero, pct, reais, reais0, soma } from "../nucleo/base";
import { periodo, pedidosDo } from "../nucleo/calculos";
import { CHECKLIST, CLASSES, FONTES, LINHA_DO_TEMPO, NOME_REGIME, PONTOS_ECOMMERCE, REVISADO_EM, SELETIVO_2027, cbsEfetiva2027, custoLiquido, simular, type EntradaSimulacao } from "../nucleo/impostos";
import * as repo from "../nucleo/repo";
import type { ClasseTributaria, Regime } from "../nucleo/tipos";
import { Aviso, Cabecalho, Cartao, Etq, Kpi } from "../ui/Comuns";
import { BarrasH } from "../ui/Graficos";
import { Icone } from "../ui/Icone";

const INICIO_CBS = "2027-03-01";

function Fonte({ id }: { id: keyof typeof FONTES }) {
  const f = FONTES[id];
  return (
    <a href={f.url} target="_blank" rel="noopener noreferrer" style={{ fontSize: 12.5, color: "var(--ink-3)" }}>
      Fonte: {f.nome}{f.oficial ? "" : " (imprensa ou consultoria)"}
    </a>
  );
}

const PERGUNTAS: { p: string; r: string; fonte: keyof typeof FONTES }[] = [
  { p: "O que muda em janeiro e fevereiro de 2027?", r: "Pelo acordo homologado no STF em 21/12/2026, os dois meses seguem como teste: PIS, Cofins e IPI continuam sendo pagos como hoje e a CBS e o IBS seguem só destacados na nota. A cobrança de verdade começa em 1º de março. A decisão ainda passa pelo plenário do STF.", fonte: "adiamento" },
  { p: "Qual é a alíquota da CBS em 2027?", r: "A alíquota de referência aprovada pelo Senado é de 10,5%. Em 2027 e 2028 ela tem desconto de 0,1 ponto, porque o IBS cobra 0,1% nesses anos. Produtos com redução pagam menos: 40% da alíquota na redução de 60% e zero na cesta básica.", fonte: "senadoCbs" },
  { p: "Sou do Simples Nacional. O que eu preciso fazer?", r: "O Simples continua e a conta da loja quase não muda: a CBS entra no lugar do PIS e da Cofins dentro do DAS. A decisão que vale dinheiro é para quem vende para outras empresas: recolher IBS e CBS pelo regime regular dá ao cliente o crédito inteiro, e isso pode virar argumento de venda. A escolha é por semestre.", fonte: "simples" },
  { p: "Vou ter que subir os preços?", r: "Depende do regime e da margem. A CBS é calculada por fora do preço e desconta o que a loja pagou nas compras e despesas. Com margem alta no Lucro Presumido, a conta costuma subir; no Lucro Real, pode até cair. A simulação desta tela usa os números da própria loja para mostrar a direção.", fonte: "lc214" },
  { p: "Vendo pela internet para outros estados. O que muda?", r: "O IBS passa a pertencer ao estado e ao município de quem compra. O efeito cresce aos poucos de 2029 a 2032, quando o ICMS diminui ano a ano. Em 2033 o ICMS deixa de existir.", fonte: "lc214" },
  { p: "O marketplace vai reter o imposto das minhas vendas?", r: "A lei põe a plataforma como responsável pelo IBS e pela CBS quando o vendedor é de fora do país ou não emite nota fiscal eletrônica. Quem emite nota segue responsável pelo próprio imposto. Cada marketplace ainda vai detalhar como fica o repasse.", fonte: "lc214" },
  { p: "O que é o split payment?", r: "É a separação do imposto no momento do pagamento: o banco ou a maquininha manda a parte do imposto direto para o governo. Começa em 2027, de forma facultativa e entre empresas, e a data exata depende de ato da Receita e do Comitê Gestor do IBS.", fonte: "split" },
];

export function Impostos() {
  const { b, hoje, loja, edita, ir, pode, registrar } = useApp();
  const p30 = periodo(hoje, 30);
  // números da loja que alimentam a simulação
  const base = useMemo(() => {
    const peds = pedidosDo(b, p30);
    const prod = new Map(b.produtos.map((x) => [x.id, x]));
    const forn = new Map(b.fornecedores.map((x) => [x.id, x]));
    const mix: Record<ClasseTributaria, number> = { padrao: 0, reduzida60: 0, zero: 0, seletivo: 0 };
    let vendas = 0;
    let cmv = 0;
    let cmvSimples = 0;
    for (const x of peds)
      for (const i of x.itens) {
        const pr = prod.get(i.produtoId);
        if (!pr) continue;
        const v = i.preco * i.quantidade;
        mix[pr.classe] += v;
        vendas += v;
        cmv += i.custo * i.quantidade;
        if (forn.get(pr.fornecedorId)?.regime === "simples") cmvSimples += i.custo * i.quantidade;
      }
    for (const k of Object.keys(mix) as ClasseTributaria[]) mix[k] = vendas ? mix[k] / vendas : 0;
    const desp = soma(b.lancamentos.filter((l) => l.tipo === "saida" && l.vencimento >= p30.de && l.vencimento <= p30.ate && ["Logística", "Marketing", "Ocupação", "Serviços"].includes(l.categoria)), (l) => l.valor);
    return { faturamento: soma(peds, (x) => x.total), mix, cmv, parteSimples: cmv ? cmvSimples / cmv : 0, desp };
  }, [b, p30.de, p30.ate]);
  const [regime, setRegime] = useState<Regime>(loja.regime);
  const [fat, setFat] = useState(String(Math.round(base.faturamento)));
  const [compras, setCompras] = useState(String(Math.round(base.cmv)));
  const [simples, setSimples] = useState(String(Math.round(base.parteSimples * 100)));
  const [desp, setDesp] = useState(String(Math.round(base.desp)));
  const num = (t: string) => Math.max(0, Number(t.replace(/\./g, "").replace(",", ".")) || 0);
  const entrada: EntradaSimulacao = { regime, faturamentoMes: num(fat), mix: base.mix, comprasMes: num(compras), parteComprasSimples: Math.min(1, num(simples) / 100), despesasComCredito: num(desp), creditoFornecedorSimples: 0.012 };
  const r = simular(entrada);
  const faltam = diasEntre(hoje, INICIO_CBS);
  const feitos = repo.preferencia<Record<string, boolean>>(`reforma:${loja.id}`, {});
  const marcar = (id: string, v: boolean) => {
    repo.definirPreferencia(`reforma:${loja.id}`, { ...feitos, [id]: v });
    registrar(`${v ? "Concluiu" : "Reabriu"} na preparação da reforma: ${CHECKLIST.find((c) => c.id === id)?.titulo}`, "impostos");
  };
  const porClasse = (Object.keys(CLASSES) as ClasseTributaria[]).map((k) => ({ k, n: b.produtos.filter((x) => x.classe === k).length, mix: base.mix[k] }));
  const semConferir = b.produtos.filter((x) => !x.classeConferida);
  const temSeletivo = b.produtos.some((x) => x.classe === "seletivo");
  const fornecedoresCompara = b.fornecedores.map((f) => ({ f, l: custoLiquido(100, f.regime, "padrao") }));
  const precoSobe = r.diferenca > 0 && r.diferenca / (entrada.faturamentoMes || 1);
  return (
    <>
      <Cabecalho
        titulo="Impostos e reforma"
        frase="O que a reforma tributária muda nesta loja, com os números dela. As datas e alíquotas abaixo foram conferidas em fontes oficiais e na imprensa; antes de mudar preço ou regime, confirme com o contador."
        acoes={<Etq tom="azul" icone="check">Revisado em {dataMedia(REVISADO_EM)}</Etq>}
      />
      <div className="grade g-2-1">
        <Cartao escuro>
          <span className="etq" style={{ background: "rgba(140,248,208,.14)", color: "var(--mint)" }}>1º de março de 2027</span>
          <div className="kpi heroi" style={{ marginTop: 14 }}>
            <span className="val" style={{ color: "#fff" }}>{faltam > 0 ? `${faltam} dias` : "Começou"}</span>
            <span className="rot" style={{ color: "rgba(255,255,255,.75)" }}>{faltam > 0 ? "para a CBS começar a ser cobrada" : "A CBS já está sendo cobrada"}</span>
          </div>
          <p style={{ marginTop: 14, fontSize: 15.5 }}>
            PIS e Cofins acabam e entra a CBS de {pct(cbsEfetiva2027(), 1)} (referência de 10,5% menos 0,1 ponto), com IBS de 0,1%. A data era 1º de janeiro e foi adiada em dois meses por acordo homologado no STF em 21/12/2026.
          </p>
          <div style={{ marginTop: 14 }}><Fonte id="adiamento" /></div>
        </Cartao>
        <Cartao titulo={`O que muda na ${loja.nome}`} sub={`${NOME_REGIME[loja.regime]} · estimativa mensal com os últimos 30 dias`}>
          <Kpi rotulo="PIS e Cofins hoje" valor={reais0(simular({ ...entrada, regime: loja.regime }).hoje)} />
          <div style={{ height: 10 }} />
          <Kpi rotulo="CBS e IBS a partir de março" valor={reais0(simular({ ...entrada, regime: loja.regime }).marco2027)} />
          <p className="sub" style={{ marginTop: 10 }}>{loja.regime === "simples" ? "No Simples a conta quase não muda. Veja a decisão do regime no fim desta tela." : "Detalhes e premissas na simulação abaixo."}</p>
        </Cartao>
      </div>

      <Cartao className="mt" titulo="Simulação: hoje e a partir de março" sub="Mude os números para testar cenários. Estimativa de ordem de grandeza: não trata ICMS, substituição tributária nem regimes especiais.">
        <div className="grade g-1-2">
          <div style={{ display: "grid", gap: 14, alignContent: "start" }}>
            <label className="campo">Regime
              <select value={regime} onChange={(e) => setRegime(e.target.value as Regime)}>
                {(["simples", "presumido", "real"] as Regime[]).map((x) => <option key={x} value={x}>{NOME_REGIME[x]}{x === loja.regime ? " (o da loja)" : ""}</option>)}
              </select>
            </label>
            <label className="campo">Faturamento do mês (R$)<input inputMode="decimal" value={fat} onChange={(e) => setFat(e.target.value)} /></label>
            {regime !== "simples" && (
              <>
                <label className="campo">Compras de mercadoria no mês (R$)<input inputMode="decimal" value={compras} onChange={(e) => setCompras(e.target.value)} /><small>Pelo custo do que foi vendido nos últimos 30 dias.</small></label>
                <label className="campo">Parte comprada de fornecedores do Simples (%)<input inputMode="numeric" value={simples} onChange={(e) => setSimples(e.target.value)} /><small>Fornecedor do Simples gera crédito menor.</small></label>
                <label className="campo">Despesas que geram crédito (R$)<input inputMode="decimal" value={desp} onChange={(e) => setDesp(e.target.value)} /><small>Frete, embalagem, energia, aluguel de empresa, sistemas e anúncios.</small></label>
              </>
            )}
            <div>
              <p className="sub" style={{ marginBottom: 8 }}>Vendas por classe de imposto (últimos 30 dias)</p>
              <BarrasH itens={(Object.keys(CLASSES) as ClasseTributaria[]).filter((k) => base.mix[k] > 0).map((k) => ({ nome: CLASSES[k].nome, valor: base.mix[k] }))} formato={(v) => pct(v, 0)} max={1} />
            </div>
          </div>
          <div style={{ display: "grid", gap: 14, alignContent: "start" }}>
            <div className="grade g2">
              <Cartao><Kpi rotulo="Hoje: PIS e Cofins" valor={reais0(r.hoje)} det={`${pct(r.cargaHoje, 2)} do faturamento`} /><p className="sub" style={{ marginTop: 8 }}>{r.hojeExplicacao}</p></Cartao>
              <Cartao><Kpi rotulo="A partir de março: CBS e IBS" valor={reais0(r.marco2027)} det={`${pct(r.carga2027, 2)} do faturamento`} /><p className="sub" style={{ marginTop: 8 }}>{regime === "simples" ? "Dentro do DAS, no lugar do PIS e da Cofins." : `CBS de ${reais0(r.debitoCbs)} na venda menos ${reais0(r.creditoCbs)} de crédito das compras e despesas, mais o IBS de 0,1%.`}</p></Cartao>
            </div>
            <Cartao escuro={r.diferenca > 0}>
              <Kpi rotulo={r.diferenca > 0 ? "A conta sobe" : r.diferenca < 0 ? "A conta desce" : "A conta fica igual"} valor={`${r.diferenca > 0 ? "+" : ""}${reais0(r.diferenca)} por mês`} det={r.diferenca !== 0 ? `cerca de ${reais0(Math.abs(r.diferenca) * 10)} de março a dezembro de 2027` : undefined} />
              <p style={{ marginTop: 12, fontSize: 15 }}>{r.observacao}</p>
              {precoSobe ? <p style={{ marginTop: 10, fontSize: 15 }}>Para manter o mesmo lucro, o preço médio precisaria subir cerca de <b>{pct(precoSobe, 1)}</b>, ou a margem cair na mesma medida.</p> : null}
            </Cartao>
            <p className="sub">A simulação usa os mesmos dados das telas de vendas, estoque e caixa. O cálculo oficial é do contador; esta conta serve para saber a direção e o tamanho, com antecedência.</p>
          </div>
        </div>
      </Cartao>

      <div className="grade g2 mt">
        <Cartao titulo="Linha do tempo" sub="De 2026 a 2033">
          <ol style={{ display: "grid", gap: 0 }}>
            {LINHA_DO_TEMPO.map((m, i) => {
              const passou = m.inicio <= hoje;
              return (
                <li key={m.quando} style={{ display: "grid", gridTemplateColumns: "22px 1fr", gap: 12 }}>
                  <span style={{ display: "flex", flexDirection: "column", alignItems: "center" }}>
                    <span style={{ width: 14, height: 14, borderRadius: 99, marginTop: 4, background: m.destaque ? "var(--blue)" : passou ? "var(--ink-3)" : "#fff", border: "2px solid " + (m.destaque ? "var(--blue)" : "var(--ink-3)") }} />
                    {i < LINHA_DO_TEMPO.length - 1 && <span style={{ flex: 1, width: 2, background: "var(--line-2)", margin: "4px 0" }} />}
                  </span>
                  <div style={{ paddingBottom: 18 }}>
                    <span className="sub" style={{ fontWeight: 650, color: m.destaque ? "var(--blue)" : "var(--ink-3)" }}>{m.quando}</span>
                    <b style={{ display: "block", fontSize: 15.5, marginTop: 2 }}>{m.titulo}</b>
                    <p style={{ fontSize: 14, color: "var(--ink-2)", marginTop: 4 }}>{m.texto}</p>
                    <div style={{ marginTop: 4 }}><Fonte id={m.fonte} /></div>
                  </div>
                </li>
              );
            })}
          </ol>
        </Cartao>
        <div className="grade" style={{ alignContent: "start" }}>
          <Cartao titulo="Preparação da loja" sub={`${CHECKLIST.filter((c) => feitos[c.id]).length} de ${CHECKLIST.length} feitos`}>
            <ul className="lista-linhas">
              {CHECKLIST.map((c) => (
                <li key={c.id} style={{ alignItems: "flex-start" }}>
                  <input type="checkbox" checked={!!feitos[c.id]} disabled={!edita("impostos")} onChange={(e) => marcar(c.id, e.target.checked)} aria-label={c.titulo} style={{ width: 18, height: 18, marginTop: 2, accentColor: "var(--good)" }} />
                  <span className="cresce"><b style={{ textDecoration: feitos[c.id] ? "line-through" : undefined }}>{c.titulo}</b><span>{c.detalhe}</span></span>
                  <Etq tom={c.quem === "e-company" ? "escura" : c.quem === "contador" ? "azul" : ""}>{c.quem === "e-company" ? "E‑Company" : c.quem === "contador" ? "Contador" : "Loja"}</Etq>
                </li>
              ))}
            </ul>
          </Cartao>
          <Cartao titulo="Produtos por classe de imposto">
            <ul className="lista-linhas">
              {porClasse.filter((x) => x.n > 0).map((x) => (
                <li key={x.k}><span className="cresce"><b>{CLASSES[x.k].nome}</b><span>{CLASSES[x.k].frase}</span></span><span className="num" style={{ whiteSpace: "nowrap" }}>{x.n} produtos · {pct(x.mix, 0)} das vendas</span></li>
              ))}
            </ul>
            {semConferir.length > 0 && (
              <Aviso amarelo icone="alerta">
                {semConferir.length} {semConferir.length === 1 ? "produto está" : "produtos estão"} com a classe sem conferência, como {semConferir.slice(0, 2).map((x) => x.nome).join(" e ")}. Classe errada sai com imposto errado na nota.
                {pode("produtos") === "editar" && <> <button className="btn claro pq" style={{ marginLeft: 6 }} onClick={() => ir("produtos")}>Conferir</button></>}
              </Aviso>
            )}
          </Cartao>
        </div>
      </div>

      <div className="grade g2 mt">
        <Cartao titulo="Fornecedor do Simples ou do regime regular?" sub="Custo líquido de R$ 100 em mercadoria de alíquota cheia, a partir de março">
          <ul className="lista-linhas">
            {fornecedoresCompara.map(({ f, l }) => (
              <li key={f.id}><span className="cresce"><b>{f.nome}</b><span>{f.regime === "regular" ? "Regime regular: crédito de CBS integral" : "Simples Nacional: crédito reduzido"}</span></span><b className="num">{reais(l.liquido)}</b></li>
            ))}
          </ul>
          <p className="sub" style={{ marginTop: 10 }}>Na hora de comparar orçamento, o preço da nota não basta: dois fornecedores com o mesmo preço podem custar diferente depois do crédito.</p>
        </Cartao>
        <Cartao titulo="Para quem vende pela internet">
          <ul className="lista-linhas">
            {PONTOS_ECOMMERCE.map((x) => (
              <li key={x.titulo} style={{ alignItems: "flex-start", display: "block" }}>
                <b style={{ fontSize: 14.5 }}>{x.titulo}</b>
                <p style={{ fontSize: 14, color: "var(--ink-2)", marginTop: 3 }}>{x.texto}</p>
                <Fonte id={x.fonte} />
              </li>
            ))}
          </ul>
        </Cartao>
      </div>

      <Cartao className="mt" titulo="Imposto Seletivo a partir de março de 2027" sub={temSeletivo ? "Esta loja vende produtos com Imposto Seletivo: o aumento chega pelo preço de compra." : "Cobrado do fabricante ou importador. No varejo, aparece no custo."}>
        <div className="tabela-caixa">
          <table className="tabela">
            <thead><tr><th>Produto</th><th className="dir">Alíquota em 2027</th></tr></thead>
            <tbody>{SELETIVO_2027.map((x) => <tr key={x.item}><td>{x.item}</td><td className="dir">{x.aliquota}</td></tr>)}</tbody>
          </table>
        </div>
        <div style={{ marginTop: 10 }}><Fonte id="seletivo" /> <span className="sub">· confira no Diário Oficial antes de usar.</span></div>
      </Cartao>

      <div className="grade g-2-1 mt">
        <Cartao titulo="Perguntas que os donos de loja mais fazem">
          {PERGUNTAS.map((q) => (
            <details key={q.p} style={{ borderBottom: "1px solid var(--line)", padding: "12px 0" }}>
              <summary style={{ cursor: "pointer", fontWeight: 650 }}>{q.p}</summary>
              <p style={{ marginTop: 8, color: "var(--ink-2)", fontSize: 14.5 }}>{q.r}</p>
              <div style={{ marginTop: 6 }}><Fonte id={q.fonte} /></div>
            </details>
          ))}
          {pode("assistente") === "editar" && <button className="btn claro mt" onClick={() => ir("assistente")}><Icone nome="brilho" className="p" />Perguntar ao Assistente E</button>}
        </Cartao>
        <Cartao titulo="Fontes consultadas" sub={`Revisão de ${dataMedia(REVISADO_EM)}. A E‑Company revisa esta tela a cada mudança oficial.`}>
          <ul className="lista-linhas">
            {Object.values(FONTES).map((f) => (
              <li key={f.url} style={{ alignItems: "flex-start" }}>
                <Etq tom={f.oficial ? "bom" : ""}>{f.oficial ? "Oficial" : "Imprensa"}</Etq>
                <span className="cresce"><a href={f.url} target="_blank" rel="noopener noreferrer" style={{ fontSize: 13.5, fontWeight: 550 }}>{f.nome}</a></span>
              </li>
            ))}
          </ul>
        </Cartao>
      </div>
      <p className="sub" style={{ marginTop: 20 }}>{numero(b.produtos.length)} produtos analisados. Conteúdo informativo, que não substitui a orientação do contador da loja.</p>
    </>
  );
}

