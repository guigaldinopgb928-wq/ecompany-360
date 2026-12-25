// O que as automações prepararam para o dono aprovar. Cada tarefa nasce dos dados do dia,
// diz o porquê com números e, na demonstração, faz a mudança quando aprovada. Na loja de verdade a
// tarefa leva à tela com tudo pronto (lista de compra, mensagem escrita): quem envia é a pessoa.

import { diasEntre, reais0, somarDias, soma, pct } from "./base";
import { alertasAnuncios, contarGrupos, fichasClientes, fichasEstoque, funil, periodo } from "./calculos";
import * as repo from "./repo";
import type { Banco } from "./tipos";

export type Tarefa = {
  id: string;
  modulo: string;
  titulo: string;
  porque: string;
  impacto?: string;
  acao: string;
  tipo: "aprovar" | "abrir";
  peso: number; // ordem na tela: maior primeiro
  efeito?: (lojaId: string) => string; // devolve o texto do que foi feito
};

const NO_GERENCIADOR = "A mudança é feita no gerenciador de anúncios; aqui fica o registro.";

export function tarefasDoDia(b: Banco, hoje: string): Tarefa[] {
  const out: Tarefa[] = [];
  const dia = hoje;
  const real = !b.loja.ficticia;

  // pedidos para separar
  const separar = b.pedidos.filter((p) => p.status === "pago" || p.status === "separando");
  if (separar.length)
    out.push({ id: `separar-${dia}`, modulo: "pedidos", titulo: separar.length === 1 ? "1 pedido para separar e enviar" : `${separar.length} pedidos para separar e enviar`, porque: `${separar.filter((p) => p.status === "pago").length} pagos aguardando separação e ${separar.filter((p) => p.status === "separando").length} em separação.`, acao: "Abrir pedidos", tipo: "abrir", peso: 90 });

  // estoque
  const est = fichasEstoque(b, hoje);
  const repor = est.filter((f) => f.situacao === "zerado" || f.situacao === "acabando");
  if (repor.length) {
    const valor = soma(repor, (f) => f.sugestao * f.produto.custo);
    const vendaPerdida = soma(repor.filter((f) => f.situacao === "zerado"), (f) => f.vendaDia * f.produto.preco * 7);
    out.push({
      id: `repor-${dia}`,
      modulo: "estoque",
      titulo: repor.length === 1 ? "Repor 1 produto antes que falte" : `Repor ${repor.length} produtos antes que faltem`,
      porque: `${frasesRepor(repor.filter((f) => f.situacao === "zerado").length, repor.filter((f) => f.situacao === "acabando").length)} A sugestão considera a venda dos últimos 30 dias e o prazo de cada fornecedor.`,
      impacto: vendaPerdida > 0 ? `${reais0(vendaPerdida)} de venda em risco por semana` : `${reais0(valor)} em compras sugeridas`,
      acao: real ? "Ver lista de compra" : "Aprovar pedido de compra",
      tipo: real ? "abrir" : "aprovar",
      peso: 80,
      efeito: (lojaId) => {
        repo.registrar({ usuario: "", loja: lojaId, acao: `Pedido de compra aprovado: ${repor.length} produtos, ${reais0(valor)}`, modulo: "estoque" });
        return `Pedido de compra de ${reais0(valor)} aprovado. Na implantação, ele vai por e-mail ou WhatsApp para cada fornecedor.`;
      },
    });
  }

  // notas importadas aguardando conferência
  const notas = b.notas.filter((n) => n.status === "importada");
  if (notas.length)
    out.push({ id: `notas-${dia}`, modulo: "notas", titulo: notas.length === 1 ? "1 nota de fornecedor para conferir" : `${notas.length} notas de fornecedor para conferir`, porque: `Chegaram ${reais0(soma(notas, (n) => n.valor))} em mercadoria.${real ? " Conferir lança no estoque e atualiza o custo." : " Uma delas veio com custo maior que o da última compra."}`, acao: "Conferir notas", tipo: "abrir", peso: 70 });

  // cobrança
  const vencidas = b.cobrancas.filter((c) => c.status === "aberta" && c.vencimento < hoje);
  if (vencidas.length) {
    const etapas = b.etapasCobranca.filter((e) => e.ativa);
    out.push({
      id: `cobrar-${dia}`,
      modulo: "cobranca",
      titulo: vencidas.length === 1 ? "Mandar lembrete para 1 boleto vencido" : `Mandar lembrete para ${vencidas.length} boletos vencidos`,
      porque: `Somam ${reais0(soma(vencidas, (c) => c.valor))}. ${real ? "A próxima mensagem de cada um já está escrita: é abrir o WhatsApp e enviar." : "Cada cliente recebe a próxima mensagem da régua, sem repetir a anterior."}`,
      impacto: `${reais0(soma(vencidas, (c) => c.valor))} a receber`,
      acao: real ? "Abrir cobrança" : "Aprovar envio",
      tipo: real ? "abrir" : "aprovar",
      peso: 85,
      efeito: (lojaId) => {
        const mud = vencidas.map((c) => {
          const atraso = diasEntre(c.vencimento, hoje);
          const prox = etapas.filter((e) => e.dias <= atraso && !c.etapas.includes(e.id)).at(-1) ?? etapas.find((e) => !c.etapas.includes(e.id));
          return { c: "cobrancas" as const, op: "alterar" as const, id: c.id, dados: { etapas: prox ? [...c.etapas, prox.id] : c.etapas } };
        });
        repo.mudar(lojaId, mud);
        return `${vencidas.length} lembretes preparados. Na demonstração nada é enviado; na implantação, saem pelo WhatsApp oficial da loja.`;
      },
    });
  }

  // reativação
  const fichas = fichasClientes(b, hoje);
  const grupos = contarGrupos(fichas);
  const emRisco = fichas.filter((f) => f.grupo === "em-risco" && f.cliente.aceiteWhatsapp);
  if (emRisco.length >= (real ? 1 : 5)) {
    const ticket = soma(emRisco, (f) => f.ticket) / emRisco.length;
    out.push({
      id: `reativar-${dia}`,
      modulo: "reativacao",
      titulo: emRisco.length === 1 ? "Chamar de volta 1 bom cliente que está demorando" : `Chamar de volta ${emRisco.length} bons clientes que estão demorando`,
      porque: `Compravam com frequência e já passaram do tempo normal de voltar. Só entra quem aceitou receber WhatsApp.${grupos.sumidos.n ? ` Grupo "Sumidos" tem mais ${grupos.sumidos.n}.` : ""}`,
      impacto: real ? `Já compraram ${reais0(soma(emRisco, (f) => f.total))}` : `Se 12% voltarem: ${reais0(emRisco.length * 0.12 * ticket)}`,
      acao: real ? "Preparar mensagens" : "Aprovar mensagens",
      tipo: real ? "abrir" : "aprovar",
      peso: 75,
      efeito: (lojaId) => {
        repo.criar(lojaId, "mensagens", {
          id: `m-reat-${Date.now()}`,
          canal: "whatsapp",
          nome: "Reativação: bons clientes em risco",
          segmento: `Em risco (${emRisco.length} com aceite)`,
          texto: "Oi, {nome}! Faz um tempinho que você não aparece. Separei umas novidades que combinam com o que você levou da última vez: {link}",
          status: "agendada",
          data: somarDias(hoje, 1),
          enviados: 0,
          abertos: 0,
          cliques: 0,
          respostas: 0,
          vendas: 0,
          receita: 0,
          descadastros: 0,
        });
        return `Campanha agendada para amanhã às 10h com ${emRisco.length} clientes. Dá para editar em Campanhas no WhatsApp.`;
      },
    });
  }

  // anúncios
  for (const a of alertasAnuncios(b, hoje)) {
    const c = b.campanhas.find((x) => x.id === a.campanhaId)!;
    if (a.tipo === "fadiga")
      out.push({ id: `fadiga-${a.campanhaId}-${dia}`, modulo: "anuncios", titulo: a.titulo, porque: a.detalhe, acao: "Ver campanha", tipo: "abrir", peso: 60 });
    if (a.tipo === "cpa-alto")
      out.push({
        id: `pausar-${a.campanhaId}-${dia}`,
        modulo: "anuncios",
        titulo: `Reduzir a verba de "${c.nome}" pela metade`,
        porque: real ? `${a.detalhe} ${NO_GERENCIADOR}` : a.detalhe,
        impacto: `Libera ${reais0(c.orcamentoDia * 0.5 * 30)} por mês`,
        acao: real ? "Ver campanha" : "Aprovar redução",
        tipo: real ? "abrir" : "aprovar",
        peso: 72,
        efeito: (lojaId) => {
          repo.alterar(lojaId, "campanhas", c.id, { orcamentoDia: Math.round(c.orcamentoDia * 0.5) });
          return `Verba diária de "${c.nome}" baixou para ${reais0(c.orcamentoDia * 0.5)}. Na implantação, a mudança vai direto para o Gerenciador de Anúncios.`;
        },
      });
    if (a.tipo === "escalar")
      out.push({
        id: `escalar-${a.campanhaId}-${dia}`,
        modulo: "anuncios",
        titulo: `Subir 20% a verba de "${c.nome}"`,
        porque: real ? `${a.detalhe} ${NO_GERENCIADOR}` : a.detalhe,
        impacto: `+${reais0(c.orcamentoDia * 0.2)} por dia`,
        acao: real ? "Ver campanha" : "Aprovar aumento",
        tipo: real ? "abrir" : "aprovar",
        peso: 55,
        efeito: (lojaId) => {
          repo.alterar(lojaId, "campanhas", c.id, { orcamentoDia: Math.round(c.orcamentoDia * 1.2) });
          return `Verba diária de "${c.nome}" subiu para ${reais0(c.orcamentoDia * 1.2)}.`;
        },
      });
  }

  // funil: vazamento no celular
  if (b.site.length) {
    const p = periodo(hoje, 14);
    const cel = funil(b, p, "celular");
    const pc = funil(b, p, "computador");
    const cCel = cel.checkout ? cel.compras / cel.checkout : 0;
    const cPc = pc.checkout ? pc.compras / pc.checkout : 0;
    if (cCel < cPc * 0.8)
      out.push({
        id: `funil-${dia}`,
        modulo: "funil",
        titulo: "No celular, muita gente desiste na hora de pagar",
        porque: `Do checkout à compra, o celular converte ${pct(cCel, 0)} e o computador ${pct(cPc, 0)}. Normalmente é frete calculado tarde ou formulário longo.`,
        impacto: `${Math.round(cel.checkout * (cPc - cCel))} compras a mais em 14 dias`,
        acao: "Ver o funil",
        tipo: "abrir",
        peso: 65,
      });
  }

  // pixel
  const pix = b.pixels.find((x) => x.status === "atencao" && x.problemas.length);
  if (pix) out.push({ id: `pixel-${dia}`, modulo: "rastreamento", titulo: `${pix.nome}: ${pix.problemas.length} problema${pix.problemas.length > 1 ? "s" : ""} de rastreamento`, porque: pix.problemas[0], acao: "Ver rastreamento", tipo: "abrir", peso: 50 });

  // leads com retorno atrasado
  const atrasados = b.leads.filter((l) => l.proximoContato && l.proximoContato <= hoje && l.etapa !== "ganho" && l.etapa !== "perdido");
  if (atrasados.length)
    out.push({
      id: `followup-${dia}`,
      modulo: "leads",
      titulo: atrasados.length === 1 ? "Retornar 1 orçamento que está esperando" : `Retornar ${atrasados.length} orçamentos que estão esperando`,
      porque: `Somam ${reais0(soma(atrasados, (l) => l.valor))} em propostas. A mensagem de retorno já está escrita para cada um.`,
      impacto: `${reais0(soma(atrasados, (l) => l.valor))} em aberto`,
      acao: real ? "Ver retornos" : "Aprovar retornos",
      tipo: real ? "abrir" : "aprovar",
      peso: 78,
      efeito: (lojaId) => {
        repo.mudar(
          lojaId,
          atrasados.map((l) => ({ c: "leads" as const, op: "alterar" as const, id: l.id, dados: { followups: l.followups + 1, ultimoContato: hoje, proximoContato: somarDias(hoje, 3) } })),
        );
        return `${atrasados.length} retornos registrados. O próximo contato de cada um ficou para daqui a 3 dias.`;
      },
    });

  // atendimento aguardando equipe
  const aguardando = b.conversas.filter((c) => c.status === "aguardando");
  if (aguardando.length) out.push({ id: `conversas-${dia}`, modulo: "atendimento", titulo: aguardando.length === 1 ? "1 conversa esperando alguém da equipe" : `${aguardando.length} conversas esperando alguém da equipe`, porque: `${real ? "Assuntos" : "A IA respondeu e passou para a equipe"}: ${[...new Set(aguardando.map((c) => c.assunto.toLowerCase()))].join(", ")}.`, acao: "Abrir atendimento", tipo: "abrir", peso: 88 });

  // avaliações ruins sem resolver
  const ruins = b.avaliacoes.filter((a) => a.nota !== undefined && a.nota <= 3 && !a.resolvida);
  if (ruins.length) out.push({ id: `aval-${dia}`, modulo: "avaliacoes", titulo: ruins.length === 1 ? "1 cliente insatisfeito para resolver" : `${ruins.length} clientes insatisfeitos para resolver`, porque: "Deram nota 3 ou menos depois da entrega. Resolver rápido costuma virar a nota.", acao: "Ver avaliações", tipo: "abrir", peso: 68 });

  // contas da semana
  const semana = b.lancamentos.filter((l) => l.tipo === "saida" && !l.pagoEm && l.vencimento >= hoje && l.vencimento <= somarDias(hoje, 7));
  if (semana.length) out.push({ id: `contas-${dia}`, modulo: "financeiro", titulo: semana.length === 1 ? "1 conta vence nos próximos 7 dias" : `${semana.length} contas vencem nos próximos 7 dias`, porque: `Somam ${reais0(soma(semana, (l) => l.valor))}. A maior é ${[...semana].sort((a, z) => z.valor - a.valor)[0].descricao}.`, acao: "Ver contas", tipo: "abrir", peso: 58 });

  // reforma tributária
  if (hoje < "2027-03-01") {
    const semConferir = b.produtos.filter((p) => !p.classeConferida).length;
    out.push({ id: `reforma-${dia}`, modulo: "impostos", titulo: `A CBS começa em ${diasEntre(hoje, "2027-03-01")} dias`, porque: `Em 1º de março de 2027 o PIS e a Cofins acabam. ${semConferir ? `${semConferir} produtos ainda estão com a classe de imposto sem conferência.` : b.produtos.length ? "Todos os produtos estão com a classe conferida." : "Cadastre os produtos para ver o efeito na sua loja."}`, acao: "Ver a preparação", tipo: "abrir", peso: 52 });
  }

  return out.sort((a, z) => z.peso - a.peso);
}

/** O que os robôs fizeram nos últimos 30 dias, para o painel "trabalhando por você". */
export function trabalhoDasAutomacoes(b: Banco, hoje: string) {
  const p30 = periodo(hoje, 30);
  if (!b.loja.ficticia) {
    const mv = b.movimentos.filter((m) => m.data >= p30.de);
    return [
      { modulo: "estoque", rotulo: "baixas de estoque feitas pela venda", valor: mv.filter((m) => m.origem === "venda" && m.tipo === "saida").length },
      { modulo: "notas", rotulo: "entradas lançadas pela nota do fornecedor", valor: mv.filter((m) => m.origem === "nota").length },
      { modulo: "cobranca", rotulo: "mensagens de cobrança preparadas", valor: soma(b.cobrancas, (c) => c.etapas.length) },
      { modulo: "whatsapp", rotulo: "mensagens de campanha preparadas", valor: soma(b.mensagens.filter((m) => m.data >= p30.de), (m) => m.feitos?.length ?? 0) },
    ].filter((x) => x.valor > 0);
  }
  const conversasIa = b.conversas.filter((c) => c.responsavel === "ia" && c.status === "resolvida").length;
  return [
    { modulo: "avisos", rotulo: "avisos de pedido enviados", valor: soma(b.avisos, (a) => a.enviados30) },
    { modulo: "atendimento", rotulo: "conversas resolvidas pela IA", valor: Math.round(conversasIa * 30 / 4) },
    { modulo: "email", rotulo: "e-mails automáticos enviados", valor: soma(b.automacoesEmail, (a) => a.enviados30) },
    { modulo: "cobranca", rotulo: "lembretes de cobrança", valor: b.cobrancas.reduce((t, c) => t + c.etapas.length, 0) },
    { modulo: "avaliacoes", rotulo: "pedidos de avaliação", valor: b.avaliacoes.filter((a) => a.enviadaEm >= p30.de).length },
    { modulo: "relatorio", rotulo: "relatórios semanais gerados", valor: 4 },
  ].filter((x) => x.valor > 0);
}

function frasesRepor(zerados: number, acabando: number) {
  const z = zerados === 1 ? "1 já zerou" : `${zerados} já zeraram`;
  const a = acabando === 1 ? "1 acaba antes do fornecedor entregar" : `${acabando} acabam antes do fornecedor entregar`;
  if (zerados && acabando) return `${z} e ${a}.`;
  if (zerados) return `${z[0].toUpperCase()}${z.slice(1)}.`;
  return `${a[0].toUpperCase()}${a.slice(1)}.`;
}
