-- Inventário online (espelho / Stoq): as contagens de todos os celulares ficam juntas.
-- Só acrescenta: nada é apagado nem alterado. Uma contagem nova (ou a remoção de um
-- avulso) é sempre uma linha nova; cada aparelho guarda também uma cópia local.
-- Só por funções: ninguém lê nem grava a tabela direto com a chave pública.
create table if not exists public.inventario_registro (
  seq bigint generated always as identity primary key,
  id text not null unique,
  criado timestamptz not null default now(),
  dado jsonb not null
);

alter table public.inventario_registro enable row level security;
revoke all on public.inventario_registro from anon, authenticated;

-- Grava um lote de contagens (até 200 por vez, cada uma até 4 KB). Repetir o envio não duplica.
create or replace function public.inventario_gravar(p_regs jsonb)
returns int
language plpgsql
security definer
set search_path = public
as $$
declare
  r jsonb;
  n int := 0;
  k int;
begin
  if jsonb_typeof(p_regs) <> 'array' or jsonb_array_length(p_regs) > 200 then
    raise exception 'lote invalido';
  end if;
  if (select count(*) from inventario_registro where criado > now() - interval '1 minute') > 3000 then
    raise exception 'muitas gravacoes, tente de novo';
  end if;
  for r in select * from jsonb_array_elements(p_regs) loop
    if jsonb_typeof(r) <> 'object' or length(r::text) > 4000
       or coalesce(r->>'id', '') !~ '^[a-z0-9-]{4,40}$' then
      raise exception 'registro invalido';
    end if;
    insert into inventario_registro (id, dado) values (r->>'id', r)
      on conflict (id) do nothing;
    get diagnostics k = row_count;
    n := n + k;
  end loop;
  return n;
end $$;

-- Lê o que entrou depois de p_desde (o aparelho guarda o último seq que viu).
create or replace function public.inventario_ler(p_desde bigint)
returns table (seq bigint, dado jsonb)
language sql
stable
security definer
set search_path = public
as $$
  select seq, dado from inventario_registro
   where seq > coalesce(p_desde, 0)
   order by seq
   limit 3000;
$$;

revoke all on function public.inventario_gravar(jsonb) from public;
revoke all on function public.inventario_ler(bigint) from public;
grant execute on function public.inventario_gravar(jsonb) to anon, authenticated;
grant execute on function public.inventario_ler(bigint) to anon, authenticated;
