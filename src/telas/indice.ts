import type { ComponentType } from "react";
import { Assistente, Hoje } from "./Inicio";
import { Anuncios, Relatorio } from "./Anuncios";
import { Estoque, Fornecedores, Notas, Pedidos, Produtos } from "./Loja";
import { Clientes, Funil, Rastreamento, Vendas } from "./Vendas";
import { Cobranca, Financeiro, Lucro } from "./Financeiro";
import { Impostos } from "./Impostos";
import { Agenda, Leads, Prospeccao } from "./Comercial";
import { Atendimento, Automacoes, Garimpo } from "./Atendimento";
import { EcAcesso, EcClientes, EcImplantacao, EcRegistro } from "./Ecompany";
import { Avaliacoes, Avisos, ConteudoTela, Cupons, Email, Reativacao, WhatsApp } from "./Marketing";

/** Cada módulo do menu aponta para uma tela. Módulo sem tela mostra "em construção". */
export const TELAS: Record<string, ComponentType> = {
  hoje: Hoje,
  assistente: Assistente,
  pedidos: Pedidos,
  produtos: Produtos,
  estoque: Estoque,
  notas: Notas,
  fornecedores: Fornecedores,
  vendas: Vendas,
  funil: Funil,
  clientes: Clientes,
  rastreamento: Rastreamento,
  anuncios: Anuncios,
  relatorio: Relatorio,
  financeiro: Financeiro,
  lucro: Lucro,
  cobranca: Cobranca,
  impostos: Impostos,
  whatsapp: WhatsApp,
  email: Email,
  cupons: Cupons,
  reativacao: Reativacao,
  avaliacoes: Avaliacoes,
  avisos: Avisos,
  conteudo: ConteudoTela,
  leads: Leads,
  prospeccao: Prospeccao,
  agenda: Agenda,
  atendimento: Atendimento,
  automacoes: Automacoes,
  garimpo: Garimpo,
  "ec-clientes": EcClientes,
  "ec-implantacao": EcImplantacao,
  "ec-acesso": EcAcesso,
  "ec-registro": EcRegistro,
};
