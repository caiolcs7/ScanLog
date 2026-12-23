-- Fila de etiquetas do Inventário (espelho / Stoq) para a Argox do almoxarifado.
-- O celular não alcança a impressora: a página monta os comandos da etiqueta
-- (PPLA) e põe aqui; a Ponte das Etiquetas, no PC da impressora, busca a cada
-- poucos segundos, imprime e marca como impressa. A página consulta a situação
-- para dizer "Impressa" ou "Aguardando a impressora".
-- Só por funções: ninguém lê nem grava a tabela direto com a chave pública.
create table if not exists public.etiqueta_fila (
  id bigint generated always as identity primary key,
  criado timestamptz not null default now(),
  rotulo text not null,
  comandos text not null,
  pego timestamptz,
  impresso timestamptz,
  erro text
);
create index if not exists etiqueta_fila_pendentes on public.etiqueta_fila (id) where pego is null;

alter table public.etiqueta_fila enable row level security;
revoke all on public.etiqueta_fila from anon, authenticated;

-- Pedido do celular. Limites contra abuso: comandos PPLA (começam com STX,
-- só texto simples), até 30 etiquetas por pedido e 60 pedidos esperando.
create or replace function public.etiqueta_pedir(p_rotulo text, p_comandos text)
returns bigint
language plpgsql
security definer
set search_path = public
as $$
declare
  v_id bigint;
  v_copias int;
begin
  if p_comandos is null or left(p_comandos, 1) <> chr(2) or length(p_comandos) > 60000
     or p_comandos ~ '[^\x01-\x7e\r]' then
    raise exception 'etiqueta invalida';
  end if;
  select coalesce(sum(m[1]::int), 0) into v_copias
    from regexp_matches(p_comandos, '\rQ(\d{4})\r', 'g') as m;
  if v_copias < 1 or v_copias > 30 then
    raise exception 'de 1 a 30 etiquetas por vez';
  end if;
  if (select count(*) from etiqueta_fila where pego is null and criado > now() - interval '15 minutes') >= 60 then
    raise exception 'fila cheia';
  end if;
  delete from etiqueta_fila where criado < now() - interval '7 days';
  insert into etiqueta_fila (rotulo, comandos)
    values (left(coalesce(p_rotulo, ''), 80), p_comandos)
    returning id into v_id;
  return v_id;
end $$;

-- A Ponte pega o próximo (pedidos com mais de 15 min são deixados de lado:
-- PC desligado não imprime etiqueta velha quando religar).
-- Última vez que a Ponte do PC da impressora olhou a fila (a página mostra
-- "ligada" ou "desligada").
create table if not exists public.etiqueta_ponte (
  id int primary key default 1 check (id = 1),
  impressora text not null default '',
  visto timestamptz not null default now()
);
alter table public.etiqueta_ponte enable row level security;
revoke all on public.etiqueta_ponte from anon, authenticated;

-- A Ponte pega o próximo (pedidos com mais de 15 min são deixados de lado:
-- PC desligado não imprime etiqueta velha quando religar). Os comandos vão
-- em base64 (têm caracteres de controle).
drop function if exists public.etiqueta_pegar();
create or replace function public.etiqueta_pegar(p_impressora text default '')
returns table (id bigint, rotulo text, b64 text)
language plpgsql
security definer
set search_path = public
as $$
begin
  insert into etiqueta_ponte (id, impressora, visto)
    values (1, left(coalesce(p_impressora, ''), 80), now())
    on conflict on constraint etiqueta_ponte_pkey do update set impressora = excluded.impressora, visto = excluded.visto;
  return query
  update etiqueta_fila f set pego = now()
   where f.id = (select x.id from etiqueta_fila x
                  where x.pego is null and x.criado > now() - interval '15 minutes'
                  order by x.id limit 1 for update skip locked)
  returning f.id, f.rotulo, replace(encode(convert_to(f.comandos, 'UTF8'), 'base64'), E'\n', '');
end $$;

-- Para a página: nome da impressora e há quantos segundos a Ponte olhou.
create or replace function public.etiqueta_ponte_status()
returns json
language sql
stable
security definer
set search_path = public
as $$
  select coalesce((select json_build_object('impressora', impressora,
           'segundos', floor(extract(epoch from now() - visto))::int)
         from etiqueta_ponte where id = 1), json_build_object('impressora', '', 'segundos', null));
$$;

-- A Ponte avisa se imprimiu (erro = null) ou não.
create or replace function public.etiqueta_feita(p_id bigint, p_erro text default null)
returns void
language sql
security definer
set search_path = public
as $$
  update etiqueta_fila set impresso = case when p_erro is null then now() end,
         erro = left(p_erro, 200)
   where id = p_id and pego is not null and impresso is null and erro is null;
$$;

-- Situação para a página: 'esperando', 'imprimindo', 'impressa', 'erro: ...' ou 'expirada'.
create or replace function public.etiqueta_situacao(p_id bigint)
returns text
language sql
stable
security definer
set search_path = public
as $$
  select case
    when impresso is not null then 'impressa'
    when erro is not null then 'erro: ' || erro
    when pego is not null then 'imprimindo'
    when criado < now() - interval '15 minutes' then 'expirada'
    else 'esperando' end
  from etiqueta_fila where id = p_id;
$$;

revoke all on function public.etiqueta_pedir(text, text) from public;
revoke all on function public.etiqueta_pegar(text) from public;
revoke all on function public.etiqueta_ponte_status() from public;
revoke all on function public.etiqueta_feita(bigint, text) from public;
revoke all on function public.etiqueta_situacao(bigint) from public;
grant execute on function public.etiqueta_pedir(text, text) to anon, authenticated;
grant execute on function public.etiqueta_pegar(text) to anon, authenticated;
grant execute on function public.etiqueta_ponte_status() to anon, authenticated;
grant execute on function public.etiqueta_feita(bigint, text) to anon, authenticated;
grant execute on function public.etiqueta_situacao(bigint) to anon, authenticated;
