-- Protheus: a tabela inteira (centenas de milhares de códigos, com custo)
-- deixa de ser lida direto pela chave pública. Quem usa (Painel, Relatório,
-- rotina diária) lê pela função abaixo, que só entrega:
--   * códigos pedidos pelo nome (até 500 por chamada), ou
--   * os produtos com galão no descritivo ("ESTOQUE") ou com saldo em estoque,
--     de 1000 em 1000.
-- O preço continua aparecendo nos sites (decisão do caio, 30/11/2026); o que
-- some é o download do catálogo inteiro.

drop policy if exists "todos leem" on public.protheus_produtos;

-- Índice só dos produtos que interessam (galão ou saldo): a consulta por
-- páginas não varre os outros ~285 mil códigos.
create index if not exists protheus_produtos_estoque on public.protheus_produtos (codigo)
  where descricao ilike '%ESTOQUE%' or saldo_estoque > 0;

create or replace function public.protheus_consulta(
  p_codigos text[] default null,
  p_modo text default null,
  p_depois text default ''
) returns setof public.protheus_produtos
language plpgsql
stable
security definer
set search_path = public, pg_temp
as $$
begin
  if p_codigos is not null then
    if cardinality(p_codigos) > 500 then
      raise exception 'no máximo 500 códigos por chamada';
    end if;
    return query
      select * from public.protheus_produtos
      where codigo = any (p_codigos)
      order by codigo;
  elsif p_modo = 'estoque' then
    return query
      select * from public.protheus_produtos
      where codigo > coalesce(p_depois, '')
        and (descricao ilike '%ESTOQUE%' or saldo_estoque > 0)
      order by codigo
      limit 1000;
  else
    raise exception 'informe p_codigos ou p_modo = estoque';
  end if;
end;
$$;

revoke all on function public.protheus_consulta(text[], text, text) from public;
grant execute on function public.protheus_consulta(text[], text, text) to anon, authenticated;
