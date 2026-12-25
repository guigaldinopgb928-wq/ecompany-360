// O que toda loja nova já recebe pronto: a régua de cobrança, os avisos do pedido e os e-mails automáticos.
import type { AutomacaoEmail, Banco, EtapaCobranca, FluxoAviso, Loja } from "./tipos.js";

export const ETAPAS_COBRANCA: EtapaCobranca[] = [
  { id: "e1", dias: -2, canal: "whatsapp", titulo: "Lembrete antes do vencimento", texto: "Oi, {nome}! Passando para lembrar que o boleto de {valor} da {loja} vence em {vencimento}. Se já pagou, pode ignorar.", ativa: true },
  { id: "e2", dias: 1, canal: "whatsapp", titulo: "Venceu ontem", texto: "Oi, {nome}. O boleto de {valor} da {loja} venceu em {vencimento}. Se precisar da segunda via, é só responder aqui.", ativa: true },
  { id: "e3", dias: 5, canal: "whatsapp", titulo: "Segunda via", texto: "Olá, {nome}. O pagamento de {valor}, vencido em {vencimento}, ainda aparece em aberto. Posso te mandar a segunda via?", ativa: true },
  { id: "e4", dias: 10, canal: "whatsapp", titulo: "Proposta de acordo", texto: "{nome}, podemos dividir os {valor} em duas vezes, sem juros. Quer que eu mande a proposta?", ativa: true },
];

export const AVISOS: FluxoAviso[] = [
  { id: "pago", evento: "Pagamento aprovado", titulo: "Recebemos o seu pagamento", texto: "Oi, {nome}! O pagamento do pedido #{numero} foi aprovado. Já estamos separando.", ativo: true, canal: "whatsapp", enviados30: 0 },
  { id: "separando", evento: "Pedido em separação", titulo: "Separando o seu pedido", texto: "Oi, {nome}! Seu pedido #{numero} está sendo separado e embalado.", ativo: false, canal: "whatsapp", enviados30: 0 },
  { id: "enviado", evento: "Pedido enviado", titulo: "Seu pedido saiu", texto: "{nome}, o pedido #{numero} foi enviado. Qualquer dúvida sobre a entrega, responda aqui.", ativo: true, canal: "whatsapp", enviados30: 0 },
  { id: "entregue", evento: "Pedido entregue", titulo: "Chegou?", texto: "Oi, {nome}! O pedido #{numero} consta como entregue. Se algo não estiver certo, responda aqui que a gente resolve.", ativo: true, canal: "whatsapp", enviados30: 0 },
];

export const EMAILS: AutomacaoEmail[] = [
  { id: "a1", nome: "Boas-vindas", gatilho: "Cadastro ou primeira compra", ativa: false, enviados30: 0, receita30: 0, abertura: 0 },
  { id: "a2", nome: "Carrinho abandonado", gatilho: "Carrinho sem compra por 2 horas", ativa: false, enviados30: 0, receita30: 0, abertura: 0 },
  { id: "a3", nome: "Pós-compra", gatilho: "3 dias depois da entrega", ativa: false, enviados30: 0, receita30: 0, abertura: 0 },
  { id: "a4", nome: "Aniversário", gatilho: "No dia do aniversário, com cupom", ativa: false, enviados30: 0, receita30: 0, abertura: 0 },
  { id: "a5", nome: "Sentimos sua falta", gatilho: "90 dias sem comprar", ativa: false, enviados30: 0, receita30: 0, abertura: 0 },
];

export const bancoVazio = (loja: Loja): Banco => ({
  loja, fornecedores: [], produtos: [], movimentos: [], notas: [], clientes: [], pedidos: [], site: [], buscas: [], campanhas: [],
  publico: { genero: [], idade: [], cidades: [], posicionamentos: [] },
  pixels: [], lancamentos: [], cobrancas: [], etapasCobranca: [], mensagens: [], automacoesEmail: [], cupons: [], avaliacoes: [], avisos: [],
  leads: [], prospeccao: [], conversas: [], conteudos: [], agenda: [],
});
