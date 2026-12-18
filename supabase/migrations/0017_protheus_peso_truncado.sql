-- 10/12: Peso Liquido >= 1 kg vem truncado no inteiro pela API (1,524 -> 1).
-- Quando o texto tem PESO e o inteiro bate, vale o PESO do texto.
create or replace function protheus_priv.compor_descricao(p_desc text, p_espec text, p_peso numeric)
returns text
language sql
immutable
set search_path = ''
as $$
  select nullif(btrim(
    case when coalesce(p_peso, 0) > 0
          and not (p_peso >= 1 and p_peso = trunc(p_peso) and t is not null and trunc(t) = p_peso)
      then concat_ws(' ', regexp_replace(d, '\s*-?\s*PESO\s*:?\s*[0-9][0-9.,]*\s*(KG|G)?\M', '', 'gi'), 'PESO: ' || replace(case when p_peso::text like '%.%' then rtrim(rtrim(p_peso::text, '0'), '.') else p_peso::text end, '.', ',') || ' KG')
      else d end), '')
  from (
    select case
      when e ~* '^R\s*\d+\s*[GCB]\s*\d' then
        case when coalesce(p_desc, '') ~* 'ESTOQUE'
          then regexp_replace(p_desc, '\*?\s*ESTOQUE\s*:?(?:(?!\s+PESO\M).)*', '*ESTOQUE: ' || e, 'i')
          else concat_ws(' ', p_desc, '*ESTOQUE: ' || e) end
      else p_desc end as d,
      (select case when v ~ '^[0-9]*\.?[0-9]+$' then v::numeric end
         from (select replace(substring(p_desc from '(?i)PESO\s*:?\s*([0-9][0-9.,]*)'), ',', '.') as v) as w) as t
    from (select btrim(coalesce(p_espec, '')) as e) as x
  ) as y
$$;

update public.protheus_produtos
set descricao = left(protheus_priv.compor_descricao(descricao_api, descr_espec, peso_liquido), 500)
where descricao_api is not null
  and descricao is distinct from left(protheus_priv.compor_descricao(descricao_api, descr_espec, peso_liquido), 500);
