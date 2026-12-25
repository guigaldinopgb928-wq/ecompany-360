// Modelo de dados único. Todos os módulos leem e escrevem nas mesmas coleções:
// o cliente que compra no site é o mesmo que recebe a campanha, a cobrança e o aviso do pedido.

export type PlanoId = "loja" | "ecom" | "performance" | "master";
export type Regime = "simples" | "presumido" | "real";
export type Canal = "site" | "loja" | "whatsapp" | "instagram" | "marketplace";
export type ClasseTributaria = "padrao" | "reduzida60" | "zero" | "seletivo";

export type Loja = {
  id: string;
  nome: string;
  segmento: string;
  cidade: string;
  plano: PlanoId;
  regime: Regime;
  cor: string;
  desde: string; // cliente E-Company desde
  responsavel: string; // especialista E-Company
  /** módulos ligados ou desligados à mão pelo administrador, além do plano */
  extras: string[];
  desligados: string[];
  metaMensal: number;
  custoFixoMensal: number;
  ficticia: boolean; // loja da demonstração
  /** diferença entre o que foi lançado e o que há de fato na conta (loja real) */
  saldoAjuste?: number;
};

export type Fornecedor = {
  id: string;
  nome: string;
  cidade: string;
  uf: string;
  cnpj: string; // fictício, com dígitos de exemplo
  regime: "simples" | "regular";
  categorias: string[];
  prazoDias: number;
  pedidoMinimo: number;
  avaliacao: number; // 1..5
  contato: string;
};

export type Produto = {
  id: string;
  sku: string;
  ean: string;
  nome: string;
  categoria: string;
  ncm: string;
  classe: ClasseTributaria;
  classeConferida: boolean;
  preco: number;
  custo: number;
  estoque: number;
  minimo: number;
  fornecedorId: string;
  popularidade: number; // peso interno da demonstração
  criadoEm: string;
  ativo: boolean;
};

export type Movimento = {
  id: string;
  produtoId: string;
  data: string;
  tipo: "entrada" | "saida" | "ajuste";
  quantidade: number; // positiva; o tipo diz o sentido (ajuste pode ser negativo)
  origem: "nota" | "venda" | "manual" | "devolucao";
  ref?: string;
  custoUnit?: number;
};

export type ItemNota = {
  codigo: string;
  ean: string;
  descricao: string;
  ncm: string;
  quantidade: number;
  unidade: string;
  valorUnit: number;
  total: number;
  produtoId?: string;
  ibs?: number;
  cbs?: number;
};

export type Nota = {
  id: string;
  numero: string;
  serie: string;
  chave: string;
  fornecedorId: string;
  emitente: string;
  data: string;
  valor: number;
  frete: number;
  itens: ItemNota[];
  status: "lancada" | "conferir" | "importada";
  vencimento: string;
  ibs?: number;
  cbs?: number;
};

export type Cliente = {
  id: string;
  nome: string;
  telefone: string;
  email: string;
  cidade: string;
  origem: string;
  criadoEm: string;
  aceiteWhatsapp: boolean;
  aceiteEmail: boolean;
  tipo: "consumidor" | "empresa";
  tags: string[];
  aniversario?: string; // MM-DD
};

export type ItemPedido = { produtoId: string; quantidade: number; preco: number; custo: number };
export type StatusPedido = "aguardando" | "pago" | "separando" | "enviado" | "entregue" | "cancelado";

export type Pedido = {
  id: string;
  numero: number;
  clienteId: string;
  data: string;
  hora: number;
  canal: Canal;
  itens: ItemPedido[];
  subtotal: number;
  desconto: number;
  frete: number;
  total: number;
  status: StatusPedido;
  pagamento: "pix" | "cartao" | "boleto" | "dinheiro";
  cupom?: string;
  campanhaId?: string;
  cidade: string;
};

export type DiaSite = {
  data: string;
  dispositivo: "celular" | "computador";
  visitas: number;
  produto: number;
  carrinho: number;
  checkout: number;
  compras: number;
};

export type BuscaSite = { termo: string; buscas: number; resultados: number; ultima: string };

export type MetricaDia = {
  data: string;
  gasto: number;
  impressoes: number;
  alcance: number;
  cliques: number;
  conversas: number;
  carrinhos: number;
  compras: number;
  receita: number;
};

export type Campanha = {
  id: string;
  plataforma: "meta" | "google";
  nome: string;
  objetivo: "vendas" | "conversas" | "remarketing" | "alcance" | "pesquisa" | "shopping";
  status: "ativa" | "pausada" | "encerrada";
  orcamentoDia: number;
  inicio: string;
  dias: MetricaDia[];
  frequencia: number;
  publico: string;
  criativos: number;
};

export type Recorte = { rotulo: string; gasto: number; compras: number; alcance: number };
export type PublicoAnuncios = {
  genero: Recorte[];
  idade: Recorte[];
  cidades: Recorte[];
  posicionamentos: Recorte[];
};

export type Pixel = {
  id: string;
  nome: string;
  plataforma: "meta" | "ga4" | "google-ads" | "tiktok";
  identificador: string; // mascarado
  status: "ok" | "atencao" | "parado";
  ultimoEvento: string;
  qualidade?: number; // 0..10, correspondência de eventos (Meta)
  eventos: { nome: string; site: number; plataforma: number }[];
  problemas: string[];
};

export type Lancamento = {
  id: string;
  tipo: "entrada" | "saida";
  categoria: string;
  descricao: string;
  valor: number;
  vencimento: string;
  pagoEm?: string;
  recorrente?: boolean;
  ref?: string;
};

export type Cobranca = {
  id: string;
  clienteId: string;
  descricao: string;
  valor: number;
  vencimento: string;
  status: "aberta" | "paga" | "negociando" | "cancelada";
  pagoEm?: string;
  etapas: string[]; // ids das etapas já enviadas
};

export type EtapaCobranca = { id: string; dias: number; canal: "whatsapp" | "email"; titulo: string; texto: string; ativa: boolean };

export type CampanhaMensagem = {
  id: string;
  canal: "whatsapp" | "email";
  nome: string;
  segmento: string;
  texto: string;
  assunto?: string;
  status: "rascunho" | "agendada" | "enviada";
  data: string;
  enviados: number;
  abertos: number;
  cliques: number;
  respostas: number;
  vendas: number;
  receita: number;
  descadastros: number;
  cupom?: string;
  grupo?: string; // grupo de clientes escolhido
  feitos?: string[]; // clientes já chamados, no envio um a um
};

export type AutomacaoEmail = { id: string; nome: string; gatilho: string; ativa: boolean; enviados30: number; receita30: number; abertura: number };

export type Cupom = {
  codigo: string;
  tipo: "percentual" | "valor" | "frete";
  valor: number;
  minimo: number;
  validade: string;
  limite: number;
  usos: number;
  receita: number;
  descontoDado: number;
  ativo: boolean;
  campanha?: string;
};

export type Avaliacao = {
  id: string;
  pedidoId: string;
  clienteId: string;
  pedidoEm: string;
  enviadaEm: string;
  status: "aguardando" | "respondida" | "sem-resposta";
  nota?: number;
  comentario?: string;
  resolvida?: boolean;
  noGoogle?: boolean;
};

export type FluxoAviso = { id: string; evento: string; titulo: string; texto: string; ativo: boolean; enviados30: number; canal: "whatsapp" | "email" };

export type Lead = {
  id: string;
  nome: string;
  empresa?: string;
  telefone: string;
  origem: string;
  texto: string;
  etapa: "novo" | "conversando" | "orcamento" | "negociacao" | "ganho" | "perdido";
  valor: number;
  criadoEm: string;
  ultimoContato: string;
  proximoContato?: string;
  followups: number;
  motivo?: string;
};

export type EmpresaProspectada = {
  id: string;
  nome: string;
  categoria: string;
  cidade: string;
  bairro: string;
  nota: number;
  avaliacoes: number;
  temSite: boolean;
  instagram: boolean;
  status: "nova" | "abordada" | "respondeu" | "reuniao" | "cliente" | "descartada";
  busca: string;
  telefone?: string;
};

export type Mensagem = { autor: "cliente" | "ia" | "equipe" | "nota"; texto: string; hora: string };
export type Conversa = {
  id: string;
  clienteId?: string;
  nome: string;
  canal: "whatsapp" | "instagram" | "site";
  status: "aberta" | "aguardando" | "resolvida";
  responsavel: "ia" | "equipe";
  assunto: string;
  data: string;
  naoLida: boolean;
  mensagens: Mensagem[];
};

export type Conteudo = {
  id: string;
  formato: "carrossel" | "reels" | "story" | "post";
  tema: string;
  gancho: string;
  data: string;
  status: "ideia" | "produzindo" | "pronto" | "publicado";
  produtoId?: string;
  slides?: { titulo: string; texto: string }[];
  alcance?: number;
};

export type Agendamento = {
  id: string;
  tipo: string;
  clienteId: string;
  data: string;
  hora: string;
  duracao: number;
  status: "marcado" | "confirmado" | "feito" | "faltou" | "remarcar";
  lembrete: boolean;
};

export type Implantacao = {
  lojaId: string;
  etapas: { nome: string; itens: { titulo: string; quem: "cliente" | "equipe"; feito: boolean; prazo: string }[] }[];
};

export type Registro = { id: string; quando: string; usuario: string; loja: string; acao: string; modulo: string };

/** O banco de cada loja. */
export type Banco = {
  loja: Loja;
  fornecedores: Fornecedor[];
  produtos: Produto[];
  movimentos: Movimento[];
  notas: Nota[];
  clientes: Cliente[];
  pedidos: Pedido[];
  site: DiaSite[];
  buscas: BuscaSite[];
  campanhas: Campanha[];
  publico: PublicoAnuncios;
  pixels: Pixel[];
  lancamentos: Lancamento[];
  cobrancas: Cobranca[];
  etapasCobranca: EtapaCobranca[];
  mensagens: CampanhaMensagem[];
  automacoesEmail: AutomacaoEmail[];
  cupons: Cupom[];
  avaliacoes: Avaliacao[];
  avisos: FluxoAviso[];
  leads: Lead[];
  prospeccao: EmpresaProspectada[];
  conversas: Conversa[];
  conteudos: Conteudo[];
  agenda: Agendamento[];
};

export type Colecao = Exclude<keyof Banco, "loja" | "publico">;
