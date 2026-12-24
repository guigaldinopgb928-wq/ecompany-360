// Níveis de acesso. Duas camadas, sempre juntas:
//  1. o PLANO da loja diz quais áreas estão liberadas (nível 1 a 4, cumulativo);
//  2. o CARGO da pessoa diz o que ela vê e edita dentro do que o plano libera.
// O administrador da E-Company vê tudo, de todas as lojas.
// Aqui a regra roda no navegador (demonstração). Em produção a mesma tabela vira política
// de acesso no banco (ver docs/ACESSO.md): a tela só esconde, quem barra é o servidor.

import type { Loja, PlanoId } from "./tipos";

export type Nivel = 1 | 2 | 3 | 4;

export const PLANOS: Record<PlanoId, { nivel: Nivel; nome: string; frase: string }> = {
  loja: { nivel: 1, nome: "Gestão da loja", frase: "Estoque, notas, pedidos, fornecedores e o caixa da loja." },
  ecom: { nivel: 2, nome: "Ecom", frase: "Tudo da loja, mais vendas do site, anúncios, pixels, clientes e relatório semanal." },
  performance: { nivel: 3, nome: "Performance", frase: "Tudo do Ecom, mais WhatsApp, e-mail, cupons, cobrança, atendimento e automações." },
  master: { nivel: 4, nome: "AI Master", frase: "Tudo, com o Assistente E, impostos e reforma, garimpo de produtos e prospecção." },
};
export const ORDEM_PLANOS: PlanoId[] = ["loja", "ecom", "performance", "master"];

export type AreaId = "inicio" | "loja" | "vendas" | "anuncios" | "financeiro" | "marketing" | "comercial" | "atendimento" | "inteligencia" | "ecompany";

export const AREAS: { id: AreaId; nome: string }[] = [
  { id: "inicio", nome: "Início" },
  { id: "loja", nome: "Loja e estoque" },
  { id: "vendas", nome: "Vendas e site" },
  { id: "anuncios", nome: "Anúncios e relatório" },
  { id: "financeiro", nome: "Financeiro e impostos" },
  { id: "marketing", nome: "Marketing e relacionamento" },
  { id: "comercial", nome: "Comercial" },
  { id: "atendimento", nome: "Atendimento" },
  { id: "inteligencia", nome: "Inteligência" },
  { id: "ecompany", nome: "E‑Company" },
];

export type Modulo = {
  id: string;
  area: AreaId;
  nome: string;
  icone: string;
  nivel: Nivel | 0; // 0 = só equipe E-Company
  resumo: string; // uma frase: o que a pessoa ganha
  pontos?: string[]; // o que tem dentro (usado na tela de área bloqueada)
};

export const MODULOS: Modulo[] = [
  { id: "hoje", area: "inicio", nome: "Hoje", icone: "sol", nivel: 1, resumo: "O que aconteceu, o que vence e o que espera a sua aprovação." },
  { id: "assistente", area: "inicio", nome: "Assistente E", icone: "brilho", nivel: 4, resumo: "Pergunte sobre a loja e receba a resposta com os números e o próximo passo.", pontos: ["Responde com os dados da sua loja", "Aponta onde agir primeiro", "Leva direto para a tela certa"] },
  { id: "relatorio", area: "anuncios", nome: "Relatório semanal", icone: "relatorio", nivel: 2, resumo: "O relatório que a E‑Company entrega toda semana, sempre atualizado.", pontos: ["Do alcance à venda", "Investimento e retorno por campanha", "Público, cidades e posicionamentos", "Resumo pronto para copiar"] },

  { id: "pedidos", area: "loja", nome: "Pedidos", icone: "sacola", nivel: 1, resumo: "Todos os pedidos, da loja, do site e do WhatsApp, numa fila só." },
  { id: "produtos", area: "loja", nome: "Produtos", icone: "etiqueta", nivel: 1, resumo: "Catálogo com preço, custo, margem e estoque de cada item." },
  { id: "estoque", area: "loja", nome: "Estoque", icone: "caixa", nivel: 1, resumo: "O que entrou, o que saiu, o que acaba e quanto comprar." },
  { id: "notas", area: "loja", nome: "Notas fiscais", icone: "nota", nivel: 1, resumo: "Importe o XML da nota do fornecedor e lance no estoque conferido." },
  { id: "fornecedores", area: "loja", nome: "Fornecedores", icone: "caminhao", nivel: 1, resumo: "Prazo, pedido mínimo, regime e quanto você compra de cada um." },

  { id: "vendas", area: "vendas", nome: "Vendas", icone: "grafico", nivel: 2, resumo: "Faturamento, ticket e canais, comparados com o período anterior.", pontos: ["Faturamento por dia e por canal", "Produtos que mais vendem", "Clientes novos e recorrentes"] },
  { id: "funil", area: "vendas", nome: "Funil do site", icone: "funil", nivel: 2, resumo: "Em que passo o cliente desiste e quanto isso custa.", pontos: ["Visita, produto, carrinho, checkout e compra", "Celular e computador separados", "Carrinhos abandonados"] },
  { id: "clientes", area: "vendas", nome: "Clientes", icone: "pessoas", nivel: 2, resumo: "A base inteira, separada por quem compra, quem esfriou e quem sumiu.", pontos: ["Grupos automáticos por compra", "Histórico de cada cliente", "Consentimento de WhatsApp e e-mail"] },
  { id: "rastreamento", area: "vendas", nome: "Pixels e rastreamento", icone: "alvo", nivel: 2, resumo: "Se o Pixel, o GA4 e as tags estão contando as vendas certo.", pontos: ["Eventos do site contra os da plataforma", "Problemas encontrados", "Qualidade da correspondência"] },

  { id: "anuncios", area: "anuncios", nome: "Anúncios", icone: "megafone", nivel: 2, resumo: "Campanhas do Meta e do Google medidas em venda, não em clique.", pontos: ["Custo por compra e retorno", "Alerta de criativo cansado", "Projeção de investimento"] },

  { id: "financeiro", area: "financeiro", nome: "Caixa e contas", icone: "carteira", nivel: 1, resumo: "Entradas, saídas, contas a pagar e o saldo dos próximos 30 dias." },
  { id: "lucro", area: "financeiro", nome: "Lucro e DRE", icone: "moeda", nivel: 2, resumo: "Quanto sobra de verdade, o ponto de equilíbrio e o lucro de cada produto.", pontos: ["DRE do mês", "De cada R$ 100 vendidos", "Ponto de equilíbrio e metas"] },
  { id: "cobranca", area: "financeiro", nome: "Cobrança", icone: "recibo", nivel: 3, resumo: "Quem está devendo e a régua de lembretes, com educação.", pontos: ["Régua de cobrança por WhatsApp e e-mail", "Fila do dia para aprovar", "Valor recuperado no mês"] },
  { id: "impostos", area: "financeiro", nome: "Impostos e reforma", icone: "balanca", nivel: 4, resumo: "O que a reforma tributária muda na sua loja em 2027 e como se preparar.", pontos: ["Linha do tempo de 2026 a 2033", "Simulação da CBS no lugar do PIS e da Cofins", "Produtos por classe de imposto", "Lista do que fazer antes de março"] },

  { id: "whatsapp", area: "marketing", nome: "Campanhas no WhatsApp", icone: "zap", nivel: 3, resumo: "Ofertas para o grupo certo, só para quem aceitou receber.", pontos: ["Grupos por comportamento de compra", "Mensagem com o nome e o cupom", "Vendas de cada envio"] },
  { id: "email", area: "marketing", nome: "E-mail marketing", icone: "envelope", nivel: 3, resumo: "Campanhas e e-mails automáticos: boas-vindas, carrinho, pós-venda.", pontos: ["Automações que rodam sozinhas", "Abertura, clique e receita", "Descadastro respeitado"] },
  { id: "cupons", area: "marketing", nome: "Cupons e ofertas", icone: "cupom", nivel: 3, resumo: "Quanto cada cupom vendeu e quanto custou em desconto." },
  { id: "reativacao", area: "marketing", nome: "Reativação", icone: "retorno", nivel: 3, resumo: "Clientes que pararam de comprar, com a mensagem certa para cada um." },
  { id: "avaliacoes", area: "marketing", nome: "Avaliações", icone: "estrela", nivel: 3, resumo: "Pedido de avaliação depois da entrega e as reclamações para resolver." },
  { id: "avisos", area: "marketing", nome: "Avisos do pedido", icone: "sino", nivel: 3, resumo: "Pago, separando, enviado, entregue: o cliente sabe sem perguntar." },
  { id: "conteudo", area: "marketing", nome: "Conteúdo", icone: "pena", nivel: 4, resumo: "Calendário de posts com ideias tiradas do que a loja vende.", pontos: ["Ideias a partir dos produtos", "Carrossel com roteiro", "Calendário da semana"] },

  { id: "leads", area: "comercial", nome: "Leads e follow-up", icone: "funil2", nivel: 3, resumo: "Quem pediu orçamento, a nota de cada um e o retorno do dia." },
  { id: "prospeccao", area: "comercial", nome: "Prospecção", icone: "mapa", nivel: 4, resumo: "Empresas da região para vender no atacado, com a abordagem pronta." },
  { id: "agenda", area: "comercial", nome: "Agenda", icone: "calendario", nivel: 3, resumo: "Retiradas, visitas e consultorias marcadas, com lembrete." },

  { id: "atendimento", area: "atendimento", nome: "Atendimento", icone: "conversa", nivel: 3, resumo: "WhatsApp, Instagram e site numa caixa só, com a IA respondendo junto.", pontos: ["Caixa única de conversas", "IA responde e passa para a equipe", "Catálogo dentro da conversa"] },
  { id: "automacoes", area: "atendimento", nome: "Automações", icone: "engrenagem", nivel: 3, resumo: "Os robôs que trabalham pela loja e o que cada um fez." },

  { id: "garimpo", area: "inteligencia", nome: "Garimpo de produtos", icone: "lupa", nivel: 4, resumo: "O que vender a seguir e de quem comprar, a partir dos seus dados.", pontos: ["Buscas sem resultado no seu site", "Produtos esgotados com procura", "Fornecedores comparados pelo custo líquido"] },

  { id: "ec-clientes", area: "ecompany", nome: "Clientes E‑Company", icone: "predio", nivel: 0, resumo: "As lojas atendidas, o plano de cada uma e as áreas liberadas." },
  { id: "ec-implantacao", area: "ecompany", nome: "Implantação", icone: "foguete", nivel: 0, resumo: "O passo a passo de entrada de cada cliente novo." },
  { id: "ec-acesso", area: "ecompany", nome: "Usuários e acesso", icone: "chave", nivel: 0, resumo: "Quem entra, com qual cargo e o que cada cargo pode." },
  { id: "ec-registro", area: "ecompany", nome: "Registro", icone: "lista", nivel: 0, resumo: "Tudo o que foi aprovado, alterado e enviado, com data e autor." },
];

export const MODULO = Object.fromEntries(MODULOS.map((m) => [m.id, m])) as Record<string, Modulo>;

export type Papel = "admin" | "especialista" | "dono" | "gerente" | "estoque" | "atendimento" | "marketing" | "contador";

export const PAPEIS: Record<Papel, { nome: string; descricao: string; ver: "todos" | string[]; editar: "todos" | string[] }> = {
  admin: { nome: "Administrador E‑Company", descricao: "Acesso total: todas as lojas, todas as áreas, planos e usuários.", ver: "todos", editar: "todos" },
  especialista: {
    nome: "Especialista E‑Company",
    descricao: "Opera as lojas que atende: todas as áreas do plano, sem mexer em planos e usuários.",
    ver: "todos",
    editar: "todos",
  },
  dono: { nome: "Dono da loja", descricao: "Tudo o que o plano libera, inclusive aprovar automações.", ver: "todos", editar: "todos" },
  gerente: { nome: "Gerente", descricao: "Opera a loja inteira dentro do plano.", ver: "todos", editar: "todos" },
  estoque: {
    nome: "Estoque",
    descricao: "Produtos, estoque, notas e fornecedores. Vê os pedidos para separar.",
    ver: ["hoje", "pedidos", "produtos", "estoque", "notas", "fornecedores"],
    editar: ["pedidos", "produtos", "estoque", "notas", "fornecedores"],
  },
  atendimento: {
    nome: "Atendimento",
    descricao: "Conversas, pedidos, avisos e avaliações. Vê os clientes, sem exportar.",
    ver: ["hoje", "atendimento", "pedidos", "clientes", "avisos", "avaliacoes", "agenda", "leads"],
    editar: ["atendimento", "pedidos", "avaliacoes", "agenda", "leads"],
  },
  marketing: {
    nome: "Marketing",
    descricao: "Anúncios, relatório, campanhas, cupons e conteúdo.",
    ver: ["hoje", "relatorio", "anuncios", "rastreamento", "funil", "vendas", "clientes", "whatsapp", "email", "cupons", "reativacao", "conteudo", "assistente"],
    editar: ["anuncios", "rastreamento", "whatsapp", "email", "cupons", "reativacao", "conteudo"],
  },
  contador: {
    nome: "Contador",
    descricao: "Consulta caixa, lucro, notas e impostos. Não altera nada além das simulações.",
    ver: ["financeiro", "lucro", "impostos", "notas", "fornecedores"],
    editar: ["impostos"],
  },
};

export type Usuario = {
  id: string;
  nome: string;
  papel: Papel;
  cargo: string;
  lojaId?: string; // pessoa de uma loja cliente
  lojas?: string[]; // especialista: lojas que atende
  ficticio: boolean;
};

export type Acesso = "editar" | "ver" | "fora-do-plano" | "sem-permissao";

export function equipeEcompany(u: Usuario) {
  return u.papel === "admin" || u.papel === "especialista";
}

export function planoLibera(loja: Loja, modulo: Modulo) {
  if (modulo.nivel === 0) return false;
  if (loja.desligados.includes(modulo.id)) return false;
  if (loja.extras.includes(modulo.id)) return true;
  return modulo.nivel <= PLANOS[loja.plano].nivel;
}

export function podeVerLoja(u: Usuario, loja: Loja) {
  if (u.papel === "admin") return true;
  if (u.papel === "especialista") return (u.lojas ?? []).includes(loja.id);
  return u.lojaId === loja.id;
}

/** A regra completa de acesso a uma área de uma loja. */
export function acesso(u: Usuario, loja: Loja, moduloId: string): Acesso {
  const m = MODULO[moduloId];
  if (!m || !podeVerLoja(u, loja)) return "sem-permissao";
  if (m.nivel === 0) {
    if (u.papel === "admin") return "editar";
    if (u.papel === "especialista") return moduloId === "ec-implantacao" || moduloId === "ec-clientes" ? (moduloId === "ec-implantacao" ? "editar" : "ver") : "sem-permissao";
    return "sem-permissao";
  }
  const p = PAPEIS[u.papel];
  const ve = p.ver === "todos" || p.ver.includes(moduloId);
  if (!ve) return "sem-permissao";
  if (!planoLibera(loja, m)) return u.papel === "admin" ? "editar" : "fora-do-plano";
  const edita = p.editar === "todos" || p.editar.includes(moduloId);
  return edita ? "editar" : "ver";
}

/** Plano mais barato que libera o módulo (para a tela de área bloqueada). */
export function planoQueLibera(m: Modulo): PlanoId {
  return ORDEM_PLANOS.find((p) => PLANOS[p].nivel >= m.nivel) ?? "master";
}
