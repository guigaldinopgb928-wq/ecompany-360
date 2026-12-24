// Lojas e catálogos da demonstração. Todas as empresas, pessoas e números são fictícios.
// A classe de imposto de cada linha é a usada na simulação da reforma: o contador confere a NCM.

import type { Canal, ClasseTributaria, Loja } from "./tipos";

type Linha = {
  categoria: string;
  ncm: string;
  classe: ClasseTributaria;
  conferida: boolean;
  preco: [number, number];
  margem: [number, number]; // custo = preço × (1 − margem)
  nomes: string[];
};

export type PerfilLoja = {
  loja: Omit<Loja, "extras" | "desligados" | "ficticia">;
  pedidosDia: number;
  itensPedido: [number, number];
  canais: [Canal, number][];
  cidades: string[];
  novos: number; // chance de o pedido ser de cliente novo
  temSite: boolean;
  linhas: Linha[];
  fornecedores: { nome: string; cidade: string; uf: string; regime: "simples" | "regular"; categorias: string[]; prazo: number; minimo: number }[];
  campanhas: { plataforma: "meta" | "google"; nome: string; objetivo: "vendas" | "conversas" | "remarketing" | "alcance" | "pesquisa" | "shopping"; orcamento: number; roas: number; publico: string }[];
  buscasSemResultado: string[];
  leads: { origem: string; textos: string[]; valor: [number, number] };
  prospeccao: { busca: string; categorias: string[] };
  agenda: string[];
};

export const PERFIS: PerfilLoja[] = [
  {
    loja: {
      id: "casa-lume",
      nome: "Casa Lume",
      segmento: "Decoração e iluminação",
      cidade: "Sorocaba (SP)",
      plano: "master",
      regime: "presumido",
      cor: "#d9a441",
      desde: "2025-03-10",
      responsavel: "Especialista E‑Company",
      metaMensal: 165000,
      custoFixoMensal: 36800,
    },
    pedidosDia: 5.6,
    itensPedido: [1, 3],
    canais: [["site", 52], ["loja", 17], ["whatsapp", 16], ["instagram", 8], ["marketplace", 7]],
    cidades: ["Sorocaba", "Votorantim", "Itu", "São Paulo", "Campinas", "Jundiaí", "Salto", "Indaiatuba", "Piracicaba", "Ribeirão Preto", "Curitiba", "Belo Horizonte"],
    novos: 0.42,
    temSite: true,
    linhas: [
      { categoria: "Luminárias de mesa", ncm: "9405.21.00", classe: "padrao", conferida: true, preco: [159, 489], margem: [0.52, 0.6], nomes: ["Luminária Âmbar", "Luminária Cúpula Linho", "Abajur Cerâmica Areia", "Luminária Articulada Grafite", "Abajur Trama Natural", "Luminária Cogumelo Opala", "Abajur Base Madeira Freijó", "Luminária Globo Leitoso", "Luminária Tubo Latão", "Abajur Pedra Travertino"] },
      { categoria: "Pendentes", ncm: "9405.11.00", classe: "padrao", conferida: true, preco: [289, 1290], margem: [0.5, 0.58], nomes: ["Pendente Cesto Rattan", "Pendente Vidro Fumê", "Pendente Domo Latão", "Pendente Trama Natural", "Pendente Sino Preto Fosco", "Pendente Bola Opala 30 cm", "Pendente Linho Cru", "Pendente Concreto Aparente", "Pendente Folha Seca", "Lustre Ondas Bambu"] },
      { categoria: "Luminárias de piso", ncm: "9405.21.00", classe: "padrao", conferida: true, preco: [490, 1190], margem: [0.48, 0.55], nomes: ["Coluna Arco Grafite", "Luminária de Piso Tripé Freijó", "Coluna Papel de Arroz"] },
      { categoria: "Velas e aromas", ncm: "3406.00.00", classe: "padrao", conferida: true, preco: [49, 149], margem: [0.6, 0.68], nomes: ["Vela Algodão e Cedro 200 g", "Vela Figo e Âmbar 300 g", "Difusor Flor de Laranjeira 250 ml", "Difusor Chá Branco 250 ml", "Vela Pote Terracota", "Home spray Lavanda 200 ml", "Vela Trio Mini", "Refil Difusor Alecrim"] },
      { categoria: "Vasos e cachepôs", ncm: "6913.90.00", classe: "padrao", conferida: true, preco: [69, 329], margem: [0.55, 0.62], nomes: ["Vaso Cerâmica Duna", "Vaso Garrafa Terracota", "Cachepô Palha", "Vaso Vidro Reciclado", "Vaso Ânfora Off-white", "Cachepô Cimento", "Vaso Seixo"] },
      { categoria: "Têxteis", ncm: "9404.90.00", classe: "padrao", conferida: true, preco: [79, 289], margem: [0.56, 0.63], nomes: ["Almofada Linho Cru 45 cm", "Almofada Bouclé Areia", "Manta Tricô Areia", "Manta Algodão Listrada", "Capa de Almofada Veludo Musgo", "Tapete Sisal 1,5 m"] },
      { categoria: "Espelhos e quadros", ncm: "7009.92.00", classe: "padrao", conferida: true, preco: [149, 690], margem: [0.5, 0.58], nomes: ["Espelho Orgânico 60 cm", "Espelho Redondo Latão 50 cm", "Quadro Folhas em Linho", "Quadro Abstrato Terra", "Espelho Janela Preto"] },
      { categoria: "Mesa posta", ncm: "6912.00.00", classe: "padrao", conferida: true, preco: [89, 399], margem: [0.54, 0.6], nomes: ["Bandeja Madeira Freijó", "Jogo de Pratos Terracota", "Petisqueira Cerâmica", "Jarra Vidro Canelado", "Porta-velas Latão"] },
    ],
    fornecedores: [
      { nome: "Lumina Brasil Iluminação", cidade: "São Paulo", uf: "SP", regime: "regular", categorias: ["Pendentes", "Luminárias de mesa", "Luminárias de piso"], prazo: 7, minimo: 2500 },
      { nome: "Trama Fibras Naturais", cidade: "Itaúna", uf: "MG", regime: "simples", categorias: ["Pendentes", "Têxteis"], prazo: 14, minimo: 1200 },
      { nome: "Cerâmica Vale do Sol", cidade: "Porto Ferreira", uf: "SP", regime: "simples", categorias: ["Vasos e cachepôs", "Mesa posta"], prazo: 10, minimo: 900 },
      { nome: "Aroma Fino Velas", cidade: "Curitiba", uf: "PR", regime: "simples", categorias: ["Velas e aromas"], prazo: 6, minimo: 600 },
      { nome: "Reflexo Vidros e Molduras", cidade: "Campinas", uf: "SP", regime: "regular", categorias: ["Espelhos e quadros"], prazo: 9, minimo: 1500 },
      { nome: "Casa Têxtil Atacado", cidade: "Americana", uf: "SP", regime: "regular", categorias: ["Têxteis"], prazo: 5, minimo: 1000 },
    ],
    campanhas: [
      { plataforma: "meta", nome: "Vendas · Catálogo de luminárias", objetivo: "vendas", orcamento: 160, roas: 5.6, publico: "Amplo, 28 a 55 anos, interesse em decoração" },
      { plataforma: "meta", nome: "Remarketing · carrinho 7 dias", objetivo: "remarketing", orcamento: 60, roas: 6.8, publico: "Quem pôs no carrinho e não comprou" },
      { plataforma: "meta", nome: "Conversas · projeto de iluminação", objetivo: "conversas", orcamento: 70, roas: 3.9, publico: "Raio de 40 km de Sorocaba" },
      { plataforma: "meta", nome: "Natal · presentes até R$ 150", objetivo: "vendas", orcamento: 120, roas: 2.1, publico: "Amplo, presentes, 25 a 50 anos" },
      { plataforma: "google", nome: "Pesquisa · marca Casa Lume", objetivo: "pesquisa", orcamento: 25, roas: 10.1, publico: "Quem busca o nome da loja" },
      { plataforma: "google", nome: "Shopping · luminárias e pendentes", objetivo: "shopping", orcamento: 110, roas: 7, publico: "Feed de produtos" },
    ],
    buscasSemResultado: ["arandela", "luminária de piso preta", "pendente para cozinha", "vela sem perfume", "abajur infantil", "fita de led", "luminária solar jardim", "trilho de spots"],
    leads: {
      origem: "Projetos e arquitetos",
      textos: [
        "Sou arquiteta, tenho um projeto de 3 pendentes para uma cozinha em Itu. Preciso de orçamento até sexta.",
        "Quero iluminar a sala de um apartamento novo, uns 40 m². Vocês fazem projeto?",
        "Preciso de 12 luminárias iguais para um restaurante que abre em fevereiro.",
        "Vi o pendente de rattan no Instagram. Tem para pronta entrega? Seriam 4 peças.",
        "Estou só pesquisando preço de abajur por enquanto.",
        "Tenho uma loja de móveis em Salto e queria revender as velas de vocês.",
        "Reforma de casa inteira, obra termina em março. Quero falar com alguém sobre iluminação.",
        "Quanto custa o frete de um lustre para Curitiba?",
      ],
      valor: [600, 14000],
    },
    prospeccao: { busca: "escritórios de arquitetura em Sorocaba", categorias: ["Escritório de arquitetura", "Design de interiores", "Loja de móveis planejados", "Construtora"] },
    agenda: ["Consultoria de iluminação na loja", "Retirada de pedido", "Visita técnica em obra", "Montagem de lustre"],
  },
  {
    loja: {
      id: "kairo",
      nome: "Kairo Suplementos",
      segmento: "Suplementos e nutrição esportiva",
      cidade: "Campinas (SP)",
      plano: "performance",
      regime: "real",
      cor: "#e4572e",
      desde: "2025-08-02",
      responsavel: "Especialista E‑Company",
      metaMensal: 150000,
      custoFixoMensal: 31500,
    },
    pedidosDia: 9,
    itensPedido: [1, 3],
    canais: [["site", 55], ["marketplace", 28], ["whatsapp", 12], ["instagram", 5]],
    cidades: ["Campinas", "São Paulo", "Valinhos", "Hortolândia", "Sumaré", "Jundiaí", "Americana", "Rio de Janeiro", "Belo Horizonte", "Goiânia", "Curitiba", "Porto Alegre"],
    novos: 0.36,
    temSite: true,
    linhas: [
      { categoria: "Proteínas", ncm: "2106.10.00", classe: "padrao", conferida: true, preco: [99, 289], margem: [0.3, 0.38], nomes: ["Whey Concentrado 900 g Baunilha", "Whey Concentrado 900 g Chocolate", "Whey Isolado 900 g", "Proteína Vegana 600 g", "Whey Refil 1,8 kg", "Albumina 500 g"] },
      { categoria: "Creatina", ncm: "2925.29.90", classe: "padrao", conferida: false, preco: [79, 169], margem: [0.34, 0.42], nomes: ["Creatina Monohidratada 300 g", "Creatina 500 g", "Creatina 1 kg"] },
      { categoria: "Pré-treino", ncm: "2106.90.30", classe: "padrao", conferida: true, preco: [89, 189], margem: [0.38, 0.45], nomes: ["Pré-treino Limão 300 g", "Pré-treino Frutas Vermelhas 300 g", "Cafeína 200 mg 60 cápsulas", "Beta-alanina 200 g"] },
      { categoria: "Vitaminas", ncm: "2936.29.29", classe: "padrao", conferida: false, preco: [39, 119], margem: [0.45, 0.55], nomes: ["Multivitamínico 60 cápsulas", "Ômega 3 120 cápsulas", "Vitamina D 2000 UI", "Magnésio Dimalato 60 cápsulas", "Colágeno Verisol 300 g"] },
      { categoria: "Barras e snacks", ncm: "1904.10.00", classe: "padrao", conferida: true, preco: [9, 89], margem: [0.35, 0.42], nomes: ["Barra Proteica Cookies", "Barra Proteica Amendoim", "Caixa 12 Barras Mix", "Pasta de Amendoim 1 kg"] },
      { categoria: "Acessórios", ncm: "3924.10.00", classe: "padrao", conferida: true, preco: [29, 129], margem: [0.5, 0.6], nomes: ["Coqueteleira 600 ml", "Porta-cápsulas Semanal", "Garrafa Térmica 1 L", "Toalha de Treino"] },
    ],
    fornecedores: [
      { nome: "NutriMax Distribuidora", cidade: "Barueri", uf: "SP", regime: "regular", categorias: ["Proteínas", "Creatina", "Pré-treino"], prazo: 4, minimo: 5000 },
      { nome: "Vita Saúde Atacado", cidade: "Contagem", uf: "MG", regime: "regular", categorias: ["Vitaminas"], prazo: 6, minimo: 2000 },
      { nome: "Barra Forte Alimentos", cidade: "Londrina", uf: "PR", regime: "simples", categorias: ["Barras e snacks"], prazo: 7, minimo: 800 },
      { nome: "Fit Acessórios", cidade: "São Paulo", uf: "SP", regime: "simples", categorias: ["Acessórios"], prazo: 5, minimo: 500 },
      { nome: "Proteína Pura Importadora", cidade: "Itajaí", uf: "SC", regime: "regular", categorias: ["Proteínas", "Creatina"], prazo: 9, minimo: 8000 },
    ],
    campanhas: [
      { plataforma: "meta", nome: "Vendas · Whey e creatina", objetivo: "vendas", orcamento: 220, roas: 7, publico: "Amplo, 18 a 40 anos, academia" },
      { plataforma: "meta", nome: "Remarketing · visitou produto", objetivo: "remarketing", orcamento: 80, roas: 5.7, publico: "Visitou produto nos últimos 14 dias" },
      { plataforma: "meta", nome: "Lançamento · proteína vegana", objetivo: "vendas", orcamento: 90, roas: 1.6, publico: "Interesse em alimentação vegetal" },
      { plataforma: "google", nome: "Shopping · catálogo completo", objetivo: "shopping", orcamento: 180, roas: 6.6, publico: "Feed de produtos" },
      { plataforma: "google", nome: "Pesquisa · creatina e whey", objetivo: "pesquisa", orcamento: 95, roas: 6, publico: "Termos genéricos" },
    ],
    buscasSemResultado: ["creatina gummy", "whey sem lactose", "hipercalórico", "termogênico", "glutamina", "pré-treino sem cafeína"],
    leads: {
      origem: "Academias e revenda",
      textos: [
        "Tenho uma academia em Valinhos e quero revender whey no balcão. Qual o pedido mínimo?",
        "Somos uma assessoria de corrida com 120 alunos, queríamos um desconto para o grupo.",
        "Vocês têm tabela de atacado para personal trainer?",
        "Quero abrir uma lojinha de suplementos dentro do meu estúdio.",
        "Só queria saber se o whey isolado tem lactose.",
      ],
      valor: [400, 9000],
    },
    prospeccao: { busca: "academias em Campinas", categorias: ["Academia", "Estúdio de pilates", "Box de crossfit", "Nutricionista"] },
    agenda: ["Reunião com academia parceira", "Retirada no centro de distribuição", "Degustação em academia"],
  },
  {
    loja: {
      id: "atelie-bruma",
      nome: "Ateliê Bruma",
      segmento: "Moda feminina",
      cidade: "Itu (SP)",
      plano: "ecom",
      regime: "simples",
      cor: "#b5838d",
      desde: "2026-02-14",
      responsavel: "Especialista E‑Company",
      metaMensal: 62000,
      custoFixoMensal: 14200,
    },
    pedidosDia: 3.2,
    itensPedido: [1, 3],
    canais: [["site", 40], ["instagram", 30], ["whatsapp", 24], ["loja", 6]],
    cidades: ["Itu", "Salto", "Sorocaba", "Indaiatuba", "São Paulo", "Campinas", "Jundiaí", "Porto Feliz"],
    novos: 0.45,
    temSite: true,
    linhas: [
      { categoria: "Vestidos", ncm: "6204.44.00", classe: "padrao", conferida: true, preco: [169, 399], margem: [0.55, 0.62], nomes: ["Vestido Midi Linho Areia", "Vestido Chemise Listrado", "Vestido Longo Floral", "Vestido Tubinho Preto", "Vestido Tricô Off-white", "Vestido Envelope Terracota"] },
      { categoria: "Blusas", ncm: "6206.40.00", classe: "padrao", conferida: true, preco: [89, 219], margem: [0.56, 0.63], nomes: ["Blusa Seda Ombro a Ombro", "Camisa Linho Branca", "Regata Canelada", "Blusa Laise Bordada", "Body Decote V"] },
      { categoria: "Saias e calças", ncm: "6204.63.00", classe: "padrao", conferida: true, preco: [129, 289], margem: [0.55, 0.61], nomes: ["Calça Pantalona Alfaiataria", "Saia Midi Plissada", "Calça Wide Leg Jeans", "Short Linho", "Saia Envelope"] },
      { categoria: "Conjuntos", ncm: "6204.23.00", classe: "padrao", conferida: true, preco: [219, 459], margem: [0.53, 0.6], nomes: ["Conjunto Linho Colete e Calça", "Conjunto Tricô Areia", "Macacão Pantalona"] },
      { categoria: "Acessórios", ncm: "4202.22.10", classe: "padrao", conferida: true, preco: [49, 259], margem: [0.58, 0.66], nomes: ["Bolsa Palha Média", "Lenço Seda Estampado", "Cinto Couro Caramelo", "Brinco Argola Dourada"] },
    ],
    fornecedores: [
      { nome: "Confecção Linhas do Interior", cidade: "Americana", uf: "SP", regime: "simples", categorias: ["Vestidos", "Blusas", "Conjuntos"], prazo: 12, minimo: 1500 },
      { nome: "Malharia Serra Fina", cidade: "Monte Sião", uf: "MG", regime: "simples", categorias: ["Conjuntos", "Blusas"], prazo: 15, minimo: 1000 },
      { nome: "Jeans e Cia Atacado", cidade: "Cianorte", uf: "PR", regime: "regular", categorias: ["Saias e calças"], prazo: 10, minimo: 2000 },
      { nome: "Acessórios Bom Retiro", cidade: "São Paulo", uf: "SP", regime: "simples", categorias: ["Acessórios"], prazo: 4, minimo: 500 },
    ],
    campanhas: [
      { plataforma: "meta", nome: "Vendas · coleção de verão", objetivo: "vendas", orcamento: 75, roas: 4.1, publico: "Mulheres 25 a 45, raio de 60 km" },
      { plataforma: "meta", nome: "Conversas · provador no WhatsApp", objetivo: "conversas", orcamento: 40, roas: 7.5, publico: "Mulheres 25 a 50, Itu e região" },
      { plataforma: "meta", nome: "Remarketing · Instagram e site", objetivo: "remarketing", orcamento: 30, roas: 5.8, publico: "Engajou no perfil nos últimos 30 dias" },
    ],
    buscasSemResultado: ["plus size", "vestido longo de linho", "biquíni", "kimono", "macaquinho"],
    leads: { origem: "Revenda e eventos", textos: ["Quero revender as peças na minha cidade.", "Vocês fazem roupa para madrinhas? Somos 6.", "Tem provador em casa em Salto?"], valor: [300, 3500] },
    prospeccao: { busca: "lojas multimarcas no interior de SP", categorias: ["Loja multimarcas", "Ateliê", "Bazar"] },
    agenda: ["Provador com hora marcada", "Retirada de pedido", "Ajuste de barra"],
  },
  {
    loja: {
      id: "emporio-serra",
      nome: "Empório Serra Azul",
      segmento: "Mercearia e empório",
      cidade: "Tatuí (SP)",
      plano: "loja",
      regime: "simples",
      cor: "#3a7d44",
      desde: "2026-06-20",
      responsavel: "Especialista E‑Company",
      metaMensal: 98000,
      custoFixoMensal: 21600,
    },
    pedidosDia: 13,
    itensPedido: [1, 4],
    canais: [["loja", 86], ["whatsapp", 14]],
    cidades: ["Tatuí", "Boituva", "Cesário Lange", "Iperó", "Capela do Alto"],
    novos: 0.12,
    temSite: false,
    linhas: [
      { categoria: "Mercearia básica", ncm: "1006.30.21", classe: "zero", conferida: true, preco: [5.9, 34.9], margem: [0.18, 0.26], nomes: ["Arroz Agulhinha 5 kg", "Feijão Carioca 1 kg", "Feijão Preto 1 kg", "Café Torrado 500 g", "Açúcar Cristal 5 kg", "Farinha de Trigo 1 kg", "Macarrão Espaguete 500 g", "Leite Integral 1 L", "Fubá Mimoso 1 kg", "Sal Refinado 1 kg"] },
      { categoria: "Frios e queijos", ncm: "0406.10.10", classe: "zero", conferida: false, preco: [14.9, 89.9], margem: [0.24, 0.32], nomes: ["Queijo Minas Frescal kg", "Queijo Muçarela kg", "Queijo Parmesão Peça", "Requeijão Cremoso 200 g", "Presunto Cozido kg", "Salame Italiano 200 g"] },
      { categoria: "Empório", ncm: "1509.20.00", classe: "padrao", conferida: false, preco: [12.9, 79.9], margem: [0.3, 0.4], nomes: ["Azeite Extravirgem 500 ml", "Mel Silvestre 500 g", "Geleia de Frutas Vermelhas", "Doce de Leite Artesanal", "Castanha de Caju 200 g", "Granola Artesanal 400 g", "Chocolate 70% 100 g", "Biscoito Amanteigado"] },
      { categoria: "Bebidas", ncm: "2204.21.00", classe: "seletivo", conferida: true, preco: [5.5, 149], margem: [0.25, 0.36], nomes: ["Vinho Tinto Malbec 750 ml", "Vinho Branco Sauvignon 750 ml", "Cerveja Artesanal IPA 500 ml", "Cerveja Pilsen Lata 350 ml", "Refrigerante Cola 2 L", "Refrigerante Guaraná 2 L", "Espumante Brut 750 ml"] },
      { categoria: "Bebidas sem açúcar", ncm: "2201.10.00", classe: "padrao", conferida: true, preco: [2.9, 16.9], margem: [0.3, 0.38], nomes: ["Água Mineral 1,5 L", "Água com Gás 500 ml", "Suco Integral de Uva 1 L", "Chá Gelado sem Açúcar"] },
      { categoria: "Limpeza e higiene", ncm: "3401.19.00", classe: "reduzida60", conferida: false, preco: [3.9, 29.9], margem: [0.22, 0.3], nomes: ["Sabão em Barra 5 un", "Papel Higiênico 12 rolos", "Creme Dental 90 g", "Detergente 500 ml", "Água Sanitária 2 L", "Sabonete 85 g", "Desinfetante 2 L"] },
    ],
    fornecedores: [
      { nome: "Atacadão Regional Tatuí", cidade: "Tatuí", uf: "SP", regime: "regular", categorias: ["Mercearia básica", "Limpeza e higiene"], prazo: 2, minimo: 1500 },
      { nome: "Laticínios Serra da Mantiqueira", cidade: "Itanhandu", uf: "MG", regime: "simples", categorias: ["Frios e queijos"], prazo: 5, minimo: 800 },
      { nome: "Adega Vale Distribuidora", cidade: "Sorocaba", uf: "SP", regime: "regular", categorias: ["Bebidas"], prazo: 3, minimo: 1200 },
      { nome: "Sabores da Roça Empório", cidade: "Cunha", uf: "SP", regime: "simples", categorias: ["Empório"], prazo: 7, minimo: 500 },
      { nome: "Bebidas Interior Ltda", cidade: "Itapetininga", uf: "SP", regime: "regular", categorias: ["Bebidas", "Bebidas sem açúcar"], prazo: 2, minimo: 900 },
    ],
    campanhas: [],
    buscasSemResultado: [],
    leads: { origem: "Cestas de fim de ano", textos: ["Preciso de 40 cestas de Natal para os funcionários.", "Vocês montam cesta de café da manhã para entregar?", "Queria um orçamento de 15 kits de vinho e queijo."], valor: [800, 9000] },
    prospeccao: { busca: "empresas em Tatuí para cestas de fim de ano", categorias: ["Indústria", "Escritório de contabilidade", "Clínica", "Escola"] },
    agenda: ["Retirada de cesta", "Entrega agendada", "Degustação de vinhos"],
  },
];

export const NOMES = ["Ana", "Beatriz", "Camila", "Daniela", "Eduarda", "Fernanda", "Gabriela", "Helena", "Isabela", "Juliana", "Larissa", "Mariana", "Natália", "Olívia", "Patrícia", "Rafaela", "Sofia", "Tatiana", "Valéria", "Yasmin", "André", "Bruno", "Carlos", "Diego", "Eduardo", "Felipe", "Gustavo", "Henrique", "Igor", "João", "Lucas", "Marcelo", "Nicolas", "Otávio", "Paulo", "Rodrigo", "Samuel", "Thiago", "Vinícius", "William", "Luíza", "Marina", "Clara", "Renata", "Priscila", "Vanessa", "Roberta", "Leonardo", "Mateus", "Caio"];
export const SOBRENOMES = ["Almeida", "Barbosa", "Cardoso", "Dias", "Esteves", "Ferraz", "Garcia", "Hoffmann", "Lima", "Machado", "Nogueira", "Oliveira", "Pacheco", "Queiroz", "Ribeiro", "Santos", "Teixeira", "Vasconcelos", "Moraes", "Prado", "Rocha", "Siqueira", "Toledo", "Arruda", "Bueno", "Campos", "Duarte", "Fontes", "Leme", "Monteiro"];
export const EMPRESAS_B2B = ["Studio Ramos Arquitetura", "Interiores Toledo", "Construtora Vale Verde", "Restaurante Brasa e Lenha", "Hotel Fazenda Recanto", "Clínica Bem Viver", "Academia Forma Viva", "Escritório Duarte Contábil", "Café Grão Nobre", "Pousada Serra Clara", "Ótica Visão Central", "Escola Pequeno Saber", "Box Ferro Crossfit", "Indústria Metalcampos"];
