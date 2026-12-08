-- Várias empresas no mesmo login.
--
-- `planos` não muda: é a empresa 1 de cada pessoa. As empresas a mais (2 a 5) moram aqui, com as mesmas regras:
-- cada um só lê e grava o que é seu, só com o acesso liberado, e ninguém apaga pelo cliente.
-- Esta migração só cria: pode ser aplicada antes do app novo, que o app antigo nem enxerga a tabela.

create table public.planos_das_empresas (
  user_id uuid not null references auth.users (id) on delete cascade,
  -- A empresa 1 está em `planos`. O teto de 5 por pessoa existe para uma conta liberada não encher o banco.
  empresa int not null check (empresa between 2 and 5),
  ano int not null,
  dados jsonb not null
    check (jsonb_typeof(dados) = 'object' and octet_length(dados::text) <= 1048576),
  atualizado_em timestamptz not null default now(),
  primary key (user_id, empresa, ano)
);

alter table public.planos_das_empresas enable row level security;

create function public.ao_gravar_plano_da_empresa()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.atualizado_em := now();
  return new;
end;
$$;

create trigger ao_gravar_plano_da_empresa
  before insert or update on public.planos_das_empresas
  for each row execute function public.ao_gravar_plano_da_empresa();

-- ---------- privilégios ----------

revoke all on public.planos_das_empresas from anon, authenticated;
grant select on public.planos_das_empresas to authenticated;
-- Só as colunas do app: atualizado_em é do gatilho.
grant insert (user_id, empresa, ano, dados), update (user_id, empresa, ano, dados)
  on public.planos_das_empresas to authenticated;

revoke execute on function public.ao_gravar_plano_da_empresa() from public, anon, authenticated;

-- ---------- políticas (as mesmas de `planos`) ----------

create policy planos_das_empresas_select on public.planos_das_empresas
  for select to authenticated
  using (user_id = (select auth.uid()) and (select public.posso_usar_o_espaco()));

create policy planos_das_empresas_insert on public.planos_das_empresas
  for insert to authenticated
  with check (
    user_id = (select auth.uid())
    and (select public.posso_usar_o_espaco())
    and ano between 2026 and extract(year from (now() at time zone 'utc'))::int + 1
  );

create policy planos_das_empresas_update on public.planos_das_empresas
  for update to authenticated
  using (user_id = (select auth.uid()) and (select public.posso_usar_o_espaco()))
  with check (
    user_id = (select auth.uid())
    and (select public.posso_usar_o_espaco())
    and ano between 2026 and extract(year from (now() at time zone 'utc'))::int + 1
  );

-- Sem política de delete: ninguém apaga empresa pelo cliente.
