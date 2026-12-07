-- Painel: limite geral de senhas erradas, além do limite por IP.
create or replace function public.painel_entrar(p_senha text, p_nome text) returns text
language plpgsql security definer set search_path = ''
as $$
declare
  v_ip text := coalesce(nullif(btrim(split_part(
    coalesce(current_setting('request.headers', true)::json ->> 'x-forwarded-for', ''), ',', 1)), ''), '?');
  nome text := btrim(coalesce(p_nome, ''));
  token text;
begin
  if length(nome) not between 2 and 40 then
    raise exception 'Digite seu nome (2 a 40 letras).';
  end if;
  delete from painel_priv.tentativas where em < now() - interval '1 day';
  if (select count(*) from painel_priv.tentativas where ip = v_ip
      and em > now() - interval '15 minutes') >= 10 then
    raise exception 'Muitas tentativas. Espere 15 minutos.';
  end if;
  -- Limite geral (o IP acima vem de um cabeçalho que o cliente pode forjar):
  -- mais de 30 senhas erradas em 15 min, de qualquer lugar, pausa as tentativas.
  if (select count(*) from painel_priv.tentativas where em > now() - interval '15 minutes') >= 30 then
    raise exception 'Muitas tentativas. Espere 15 minutos.';
  end if;
  -- Senha errada devolve null em vez de erro: um erro desfaria o registro da
  -- tentativa e o limite acima nunca contaria nada.
  if not exists (select 1 from painel_priv.config
                 where senha_hash = extensions.crypt(coalesce(p_senha, ''), senha_hash)) then
    insert into painel_priv.tentativas (ip) values (v_ip);
    return null;
  end if;
  delete from painel_priv.sessoes where expira_em < now();
  token := encode(extensions.gen_random_bytes(24), 'hex');
  insert into painel_priv.sessoes (token_hash, nome)
    values (encode(extensions.digest(token, 'sha256'), 'hex'), nome);
  return token;
end $$;

