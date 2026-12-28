-- 23/12: API ganhou "Enderecos" [{Local, Localizacao, Quantidade, Empenho}].
-- Gravado em protheus_produtos.enderecos (jsonb [{local, endereco, qtd, empenho}]),
-- sem linhas repetidas (a API repete Local+Localizacao às vezes). Sync antigo sem
-- a chave mantém o que já estava.
alter table public.protheus_produtos add column if not exists enderecos jsonb;

create or replace function protheus_priv.limpar_enderecos(p jsonb)
returns jsonb
language sql
immutable
set search_path = ''
as $$
  select coalesce(jsonb_agg(jsonb_build_object('local', l, 'endereco', e, 'qtd', q, 'empenho', m) order by e, l), '[]'::jsonb)
  from (
    select distinct on (l, e) l, e, q, m
    from (
      select upper(btrim(x ->> 'Local')) as l,
             upper(btrim(x ->> 'Localizacao')) as e,
             nullif(x ->> 'Quantidade', '')::numeric as q,
             nullif(x ->> 'Empenho', '')::numeric as m
      from jsonb_array_elements(case when jsonb_typeof(p) = 'array' then p else '[]'::jsonb end) as x
    ) as a
    where coalesce(e, '') <> ''
    order by l, e
  ) as b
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
    descr_espec, peso_liquido, des_subfam, bitmap, descricao_api, enderecos,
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
    case when i ? 'enderecos' then protheus_priv.limpar_enderecos(i -> 'enderecos') end,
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
    enderecos = coalesce(excluded.enderecos, p.enderecos),
    execucao = excluded.execucao,
    atualizado_em = case
      when (p.descricao, p.tipo, p.unidade, p.saldo_estoque, p.saldo_compra, p.saldo_solicitacao,
            p.custo, p.moeda, p.fab_importado, p.fab_nacional, p.ponto_pedido, p.lote_economico,
            p.prazo_entrega, p.descr_espec, p.peso_liquido, p.enderecos)
        is distinct from
           (excluded.descricao, excluded.tipo, excluded.unidade, excluded.saldo_estoque,
            excluded.saldo_compra, excluded.saldo_solicitacao, excluded.custo, excluded.moeda,
            excluded.fab_importado, excluded.fab_nacional, excluded.ponto_pedido,
            excluded.lote_economico, excluded.prazo_entrega, excluded.descr_espec,
            excluded.peso_liquido, coalesce(excluded.enderecos, p.enderecos))
      then now()
      else p.atualizado_em
    end;
  get diagnostics v_n = row_count;

  update public.protheus_execucoes set gravados = gravados + v_n where id = p_execucao;
  return v_n;
end;
$$;
