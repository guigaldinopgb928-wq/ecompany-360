# Níveis de acesso

Duas camadas decidem o que cada pessoa vê, sempre juntas:

1. **O plano da loja** libera as áreas (nível 1 a 4, cumulativo). A E‑Company pode liberar uma área a mais (`extras`) ou desligar uma área do plano (`desligados`) para uma loja específica.
2. **O cargo da pessoa** define o que ela vê e o que edita dentro do que o plano libera.

O administrador da E‑Company vê e edita tudo, de todas as lojas, inclusive o que está fora do plano (para configurar e dar suporte).

Na demonstração a regra roda no navegador, em [src/nucleo/acesso.ts](../src/nucleo/acesso.ts), e está coberta por [testes/acesso.test.ts](../testes/acesso.test.ts). **Em produção a tela só esconde; quem barra é o banco.** A mesma tabela vira política de acesso por linha (abaixo).

## Planos

| Nível | Plano | Áreas |
|---|---|---|
| 1 | Gestão da loja | Hoje, Pedidos, Produtos, Estoque, Notas fiscais, Fornecedores, Caixa e contas |
| 2 | Ecom | + Vendas, Funil do site, Clientes, Pixels e rastreamento, Anúncios, Relatório semanal, Lucro e DRE |
| 3 | Performance | + Cobrança, WhatsApp, E-mail, Cupons, Reativação, Avaliações, Avisos do pedido, Leads, Agenda, Atendimento, Automações |
| 4 | AI Master | + Assistente E, Impostos e reforma, Conteúdo, Prospecção, Garimpo de produtos |
| 0 | Equipe E‑Company | Clientes E‑Company, Implantação, Usuários e acesso, Registro |

## Cargos

| Cargo | Vê | Edita |
|---|---|---|
| Administrador E‑Company | Tudo, todas as lojas | Tudo, inclusive planos e usuários |
| Especialista E‑Company | Todas as áreas do plano das lojas que atende; Clientes E‑Company | Áreas do plano; Implantação |
| Dono da loja | Tudo o que o plano libera | Tudo o que o plano libera, inclusive aprovar automações |
| Gerente | Tudo o que o plano libera | Tudo o que o plano libera |
| Estoque | Hoje, Pedidos, Produtos, Estoque, Notas, Fornecedores | Os mesmos, menos Hoje |
| Atendimento | Hoje, Atendimento, Pedidos, Clientes, Avisos, Avaliações, Agenda, Leads | Atendimento, Pedidos, Avaliações, Agenda, Leads |
| Marketing | Hoje, Relatório, Anúncios, Pixels, Funil, Vendas, Clientes, WhatsApp, E-mail, Cupons, Reativação, Conteúdo, Assistente | Anúncios, Pixels, WhatsApp, E-mail, Cupons, Reativação, Conteúdo |
| Contador | Caixa, Lucro e DRE, Impostos, Notas, Fornecedores | Só as simulações de Impostos |

Resultado de `acesso(pessoa, loja, área)`: `editar`, `ver`, `fora-do-plano` (mostra a tela de área bloqueada com o plano que libera) ou `sem-permissao` (a área nem aparece no menu).

## Em produção: regra no banco (Postgres)

O desenho abaixo usa Postgres com uma autenticação que expõe o id da pessoa logada, como o Supabase (`auth.uid()`). Toda tabela com dado de loja tem a coluna `loja_id` e a política de acesso por linha ligada.

### Cadastros

```sql
create type plano as enum ('loja', 'ecom', 'performance', 'master');
create type papel as enum ('admin', 'especialista', 'dono', 'gerente', 'estoque', 'atendimento', 'marketing', 'contador');

create table loja (
  id         text primary key,
  nome       text not null,
  plano      plano not null,
  extras     text[] not null default '{}',   -- áreas liberadas a mais
  desligados text[] not null default '{}'    -- áreas desligadas mesmo dentro do plano
);

create table modulo (
  id    text primary key,
  nivel smallint not null check (nivel between 0 and 4)   -- 0 = só equipe E-Company
);

create table pessoa (
  id    uuid primary key references auth.users on delete cascade,
  papel papel not null
);

-- lojas de cada pessoa: uma para a equipe da loja, várias para a especialista, nenhuma para o admin
create table pessoa_loja (
  pessoa_id uuid references pessoa on delete cascade,
  loja_id   text references loja on delete cascade,
  primary key (pessoa_id, loja_id)
);

-- áreas dos cargos restritos (estoque, atendimento, marketing, contador)
create table cargo_modulo (
  papel     papel not null,
  modulo_id text not null references modulo,
  edita     boolean not null default false,
  primary key (papel, modulo_id)
);
```

### A função de acesso

Espelha `acesso()` de `src/nucleo/acesso.ts`, linha por linha.

```sql
create or replace function acesso(p_loja text, p_modulo text)
returns text
language plpgsql stable security definer
set search_path = public
as $$
declare
  v_papel  papel;
  v_loja   loja%rowtype;
  v_nivel  smallint;
  v_cargo  cargo_modulo%rowtype;
  v_amplo  boolean;
  v_libera boolean;
begin
  select papel into v_papel from pessoa where id = auth.uid();
  select * into v_loja from loja where id = p_loja;
  select nivel into v_nivel from modulo where id = p_modulo;
  if v_papel is null or v_loja.id is null or v_nivel is null then
    return 'sem-permissao';
  end if;

  if v_papel <> 'admin' and not exists (
    select 1 from pessoa_loja where pessoa_id = auth.uid() and loja_id = p_loja
  ) then
    return 'sem-permissao';
  end if;

  if v_nivel = 0 then
    if v_papel = 'admin' then return 'editar'; end if;
    if v_papel = 'especialista' and p_modulo = 'ec-implantacao' then return 'editar'; end if;
    if v_papel = 'especialista' and p_modulo = 'ec-clientes' then return 'ver'; end if;
    return 'sem-permissao';
  end if;

  v_amplo := v_papel in ('admin', 'especialista', 'dono', 'gerente');
  if not v_amplo then
    select * into v_cargo from cargo_modulo where papel = v_papel and modulo_id = p_modulo;
    if v_cargo.modulo_id is null then return 'sem-permissao'; end if;
  end if;

  v_libera := not (p_modulo = any (v_loja.desligados))
    and (p_modulo = any (v_loja.extras)
         or v_nivel <= case v_loja.plano when 'loja' then 1 when 'ecom' then 2 when 'performance' then 3 else 4 end);
  if not v_libera then
    return case when v_papel = 'admin' then 'editar' else 'fora-do-plano' end;
  end if;

  return case when v_amplo or v_cargo.edita then 'editar' else 'ver' end;
end;
$$;

revoke all on function acesso(text, text) from public, anon;
grant execute on function acesso(text, text) to authenticated;
```

### Política em cada tabela

Uma tabela pode ser lida por mais de uma área (o pedido aparece em Pedidos, Vendas e Clientes). Quem lê precisa de `ver` em pelo menos uma delas; quem grava precisa de `editar` na área dona da tabela.

```sql
create or replace function pode_ver(p_loja text, p_modulos text[])
returns boolean language sql stable as $$
  select exists (select 1 from unnest(p_modulos) m where acesso(p_loja, m) in ('ver', 'editar'))
$$;

alter table pedido enable row level security;

create policy pedido_ler on pedido for select
  using (pode_ver(loja_id, array['pedidos', 'vendas', 'clientes', 'hoje']));
create policy pedido_criar on pedido for insert
  with check (acesso(loja_id, 'pedidos') = 'editar');
create policy pedido_alterar on pedido for update
  using (acesso(loja_id, 'pedidos') = 'editar')
  with check (acesso(loja_id, 'pedidos') = 'editar');
-- sem política de delete: pedido não se apaga, se cancela
```

| Tabela | Lida por | Gravada por |
|---|---|---|
| `pedido` | pedidos, vendas, clientes, hoje | pedidos |
| `produto`, `movimento_estoque` | produtos, estoque, notas, garimpo | produtos, estoque, notas |
| `nota_fiscal` | notas | notas |
| `fornecedor` | fornecedores, notas, garimpo | fornecedores |
| `cliente` | clientes, atendimento, whatsapp, email, reativacao | clientes |
| `campanha_dia` (anúncios) | anuncios, relatorio, assistente | só a integração (serviço) |
| `conta` (pagar e receber) | financeiro, lucro, cobranca | financeiro, cobranca |
| `conversa`, `mensagem` | atendimento | atendimento |
| `lead`, `agendamento` | leads, agenda | leads, agenda |
| `registro` | ec-registro | ninguém pelo app: só gatilho, sem update nem delete |

### Cuidados

- A função é `security definer`: lê os cadastros de acesso sem passar pela política deles. Por isso fixa o `search_path` e só a role `authenticated` pode executá-la.
- As tabelas de cadastro (`loja`, `pessoa`, `pessoa_loja`, `cargo_modulo`) só são alteradas pelo administrador, por uma função do servidor que confere `papel = 'admin'` e grava no `registro`.
- Integrações (Meta, Google, plataforma da loja) gravam com uma chave de serviço que roda só no servidor, nunca no navegador.
- Exportar a base de clientes é uma ação separada, permitida só para dono, gerente e equipe E‑Company, e registrada.
- `loja_id` com índice em toda tabela de dado: a política filtra por ela em cada consulta.
- Os casos de [testes/acesso.test.ts](../testes/acesso.test.ts) viram testes do banco (por exemplo com pgTAP), logando como cada cargo e conferindo que a linha de outra loja não volta.
