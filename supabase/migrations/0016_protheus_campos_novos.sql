-- Campos novos da API do Protheus (09/12): Descr.Espec. (galão), Peso Liquido,
-- Des SubFam e BITMAP. O galão passa a vir no Descr.Espec. e sai do texto do
-- descritivo. Para tudo que já lê "*ESTOQUE ..." e "PESO: ..." do descritivo
-- (Relatório, painel, consulta) continuar igual, a gravação monta o descritivo
-- com esses campos:
--   - Descr.Espec. no formato de galão (R..G../C../B..) vira o "*ESTOQUE: ..."
--     (substitui o do texto, se houver; senão é acrescentado).
--   - Descr.Espec. fora desse formato (ex.: "H - 09-A") é ignorado.
--   - Peso Liquido > 0 substitui o PESO do texto ("PESO: x KG"); 0 mantém o texto.
-- Os valores crus ficam nas colunas novas.

alter table public.protheus_produtos
  add column if not exists descr_espec text,
  add column if not exists peso_liquido numeric,
  add column if not exists des_subfam text,
  add column if not exists bitmap text,
  add column if not exists descricao_api text;

create or replace function protheus_priv.compor_descricao(p_desc text, p_espec text, p_peso numeric)
returns text
language sql
immutable
set search_path = ''
as $$
  select nullif(btrim(
    case when coalesce(p_peso, 0) > 0
      then concat_ws(' ', regexp_replace(d, '\s*-?\s*PESO\s*:?\s*[0-9][0-9.,]*\s*(KG|G)?\M', '', 'gi'), 'PESO: ' || replace(trim(trailing '.' from trim(trailing '0' from p_peso::text)), '.', ',') || ' KG')
      else d end), '')
  from (
    select case
      when e ~* '^R\s*\d+\s*[GCB]\s*\d' then
        case when coalesce(p_desc, '') ~* 'ESTOQUE'
          then regexp_replace(p_desc, '\*?\s*ESTOQUE\s*:?(?:(?!\s+PESO\M).)*', '*ESTOQUE: ' || e, 'i')
          else concat_ws(' ', p_desc, '*ESTOQUE: ' || e) end
      else p_desc end as d
    from (select btrim(coalesce(p_espec, '')) as e) as x
  ) as y
$$;

create or replace function public.protheus_gravar(p_token text, p_execucao bigint, p_itens jsonb)
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_n integer;
begin
  perform protheus_priv.exigir_token(p_token);
  if not exists (select 1 from public.protheus_execucoes where id = p_execucao and terminado_em is null) then
    raise exception 'Execução % não está aberta.', p_execucao;
  end if;
  if jsonb_typeof(p_itens) is distinct from 'array' or jsonb_array_length(p_itens) > 2000 then
    raise exception 'Lote inválido.';
  end if;

  insert into public.protheus_produtos as p (
    codigo, descricao, tipo, unidade, saldo_estoque, saldo_compra, saldo_solicitacao,
    custo, moeda, fab_importado, fab_nacional, ponto_pedido, lote_economico, prazo_entrega,
    descr_espec, peso_liquido, des_subfam, bitmap, descricao_api,
    execucao, atualizado_em
  )
  select distinct on (codigo)
    codigo,
    left(protheus_priv.compor_descricao(desc_api, espec, peso), 500),
    left(nullif(btrim(i ->> 'tipo'), ''), 10),
    left(nullif(btrim(i ->> 'unidade'), ''), 10),
    (i ->> 'saldo_estoque')::numeric,
    (i ->> 'saldo_compra')::numeric,
    (i ->> 'saldo_solicitacao')::numeric,
    (i ->> 'custo')::numeric,
    left(nullif(btrim(i ->> 'moeda'), ''), 20),
    left(nullif(btrim(i ->> 'fab_importado'), ''), 120),
    left(nullif(btrim(i ->> 'fab_nacional'), ''), 120),
    (i ->> 'ponto_pedido')::numeric,
    (i ->> 'lote_economico')::numeric,
    (i ->> 'prazo_entrega')::numeric::integer,
    left(espec, 200),
    peso,
    left(nullif(btrim(i ->> 'des_subfam'), ''), 120),
    left(nullif(btrim(i ->> 'bitmap'), ''), 120),
    left(desc_api, 500),
    p_execucao,
    now()
  from (
    select i, upper(btrim(i ->> 'codigo')) as codigo,
      nullif(btrim(i ->> 'descricao'), '') as desc_api,
      nullif(btrim(i ->> 'descr_espec'), '') as espec,
      nullif(i ->> 'peso_liquido', '')::numeric as peso
    from jsonb_array_elements(p_itens) as i
  ) as itens
  where codigo ~ '^[A-Z0-9][A-Z0-9./_-]{0,39}$'
  order by codigo
  on conflict (codigo) do update set
    descricao = excluded.descricao,
    tipo = excluded.tipo,
    unidade = excluded.unidade,
    saldo_estoque = excluded.saldo_estoque,
    saldo_compra = excluded.saldo_compra,
    saldo_solicitacao = excluded.saldo_solicitacao,
    custo = excluded.custo,
    moeda = excluded.moeda,
    fab_importado = excluded.fab_importado,
    fab_nacional = excluded.fab_nacional,
    ponto_pedido = excluded.ponto_pedido,
    lote_economico = excluded.lote_economico,
    prazo_entrega = excluded.prazo_entrega,
    descr_espec = excluded.descr_espec,
    peso_liquido = excluded.peso_liquido,
    des_subfam = excluded.des_subfam,
    bitmap = excluded.bitmap,
    descricao_api = excluded.descricao_api,
    execucao = excluded.execucao,
    atualizado_em = case
      when (p.descricao, p.tipo, p.unidade, p.saldo_estoque, p.saldo_compra, p.saldo_solicitacao,
            p.custo, p.moeda, p.fab_importado, p.fab_nacional, p.ponto_pedido, p.lote_economico,
            p.prazo_entrega, p.descr_espec, p.peso_liquido)
        is distinct from
           (excluded.descricao, excluded.tipo, excluded.unidade, excluded.saldo_estoque,
            excluded.saldo_compra, excluded.saldo_solicitacao, excluded.custo, excluded.moeda,
            excluded.fab_importado, excluded.fab_nacional, excluded.ponto_pedido,
            excluded.lote_economico, excluded.prazo_entrega, excluded.descr_espec,
            excluded.peso_liquido)
      then now()
      else p.atualizado_em
    end;
  get diagnostics v_n = row_count;

  update public.protheus_execucoes set gravados = gravados + v_n where id = p_execucao;
  return v_n;
end;
$$;
