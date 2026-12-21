-- Stoq (antigo Relatório) como aba do ScanLog, sem o Artifact do Claude.
-- O dono (conta de Administrador do ScanLog, papel 'admin' no JWT) grava as
-- partes do Stoq direto em relatorio_espelho e o resumo do que aplicou do
-- Protheus em relatorio_api_log. Todo o resto continua só lendo. Nada é apagado.

-- relatorio_espelho: leitura pública (0009) + gravação só do dono.
drop policy if exists "relatorio_espelho dono insere" on public.relatorio_espelho;
create policy "relatorio_espelho dono insere" on public.relatorio_espelho
  for insert to authenticated with check (public.app_role() = 'admin');
drop policy if exists "relatorio_espelho dono altera" on public.relatorio_espelho;
create policy "relatorio_espelho dono altera" on public.relatorio_espelho
  for update to authenticated
  using (public.app_role() = 'admin') with check (public.app_role() = 'admin');
grant insert, update on public.relatorio_espelho to authenticated;

-- "atualizado" sempre vem do servidor: quem só olha recarrega quando ele muda.
create or replace function public.relatorio_espelho_hora() returns trigger
language plpgsql set search_path = ''
as $$
begin
  new.atualizado := now();
  return new;
end;
$$;
drop trigger if exists relatorio_espelho_hora on public.relatorio_espelho;
create trigger relatorio_espelho_hora before insert or update on public.relatorio_espelho
  for each row execute function public.relatorio_espelho_hora();

-- relatorio_api_log (scripts/protheus/resumo.sql): o dono registra o que aplicou.
drop policy if exists "relatorio_api_log dono le" on public.relatorio_api_log;
create policy "relatorio_api_log dono le" on public.relatorio_api_log
  for select to authenticated using (public.app_role() = 'admin');
drop policy if exists "relatorio_api_log dono insere" on public.relatorio_api_log;
create policy "relatorio_api_log dono insere" on public.relatorio_api_log
  for insert to authenticated with check (public.app_role() = 'admin');
drop policy if exists "relatorio_api_log dono altera" on public.relatorio_api_log;
create policy "relatorio_api_log dono altera" on public.relatorio_api_log
  for update to authenticated
  using (public.app_role() = 'admin') with check (public.app_role() = 'admin');
grant select, insert, update on public.relatorio_api_log to authenticated;
