/**
 * Stoq dentro do ScanLog: grava e lê o Stoq direto no Supabase, sem o Artifact
 * do Claude. Vira public/relatorio/vendor/stoq-nuvem.js (window.StoqNuvem,
 * npm run build:stoq-nuvem).
 *
 * Usa a mesma sessão do ScanLog (storageKey 'scanlog-auth', mesmo site): quem
 * entrou como Administrador na Identificação edita o Stoq; todo o resto só lê.
 * O banco confere o papel (migração 0019): a página só esconde os botões.
 */
import { createClient } from '@supabase/supabase-js';
import { SUPABASE_KEY, SUPABASE_URL } from '../../src/cloud/config';

const sb = createClient(SUPABASE_URL, SUPABASE_KEY, {
  auth: {
    persistSession: true,
    autoRefreshToken: true,
    storageKey: 'scanlog-auth',
  },
});

const COLS =
  'codigo,descricao,tipo,unidade,saldo_estoque,saldo_compra,custo,moeda,fab_importado,fab_nacional';
/** Cada gravação manda no máximo ~500 KB (uma parte grande vai sozinha). */
const MAX = 500_000;

function erro(e: unknown): never {
  const m =
    e && typeof e === 'object' && 'message' in e
      ? String((e as { message: unknown }).message)
      : String(e);
  throw new Error(m || 'falha no Supabase');
}

/** true quando o aparelho está com a conta de Administrador do ScanLog. */
export async function dono(): Promise<boolean> {
  try {
    const { data } = await sb.auth.getSession();
    return data.session?.user?.app_metadata?.role === 'admin';
  } catch {
    return false;
  }
}

export async function hashes(): Promise<Record<string, string>> {
  const { data, error } = await sb
    .from('relatorio_espelho')
    .select('chave,hash');
  if (error) erro(error);
  const r: Record<string, string> = {};
  for (const x of (data ?? []) as { chave: string; hash: string }[])
    r[x.chave] = x.hash;
  return r;
}

/** Grava as partes [chave, valor, hash] (upsert). Nunca apaga. */
export async function gravar(partes: [string, string, string][]) {
  const enc = new TextEncoder();
  let lote: { chave: string; valor: string; hash: string }[] = [],
    tam = 0;
  const manda = async () => {
    if (!lote.length) return;
    const { error } = await sb
      .from('relatorio_espelho')
      .upsert(lote, { onConflict: 'chave' });
    if (error) erro(error);
    lote = [];
    tam = 0;
  };
  for (const [chave, valor, hash] of partes) {
    const n = enc.encode(valor).length + 200;
    if (lote.length && tam + n > MAX) await manda();
    lote.push({ chave, valor, hash });
    tam += n;
  }
  await manda();
}

export async function ultimaExec(): Promise<{
  id: number;
  terminado_em: string;
} | null> {
  const { data, error } = await sb
    .from('protheus_execucoes')
    .select('id,terminado_em')
    .gt('gravados', 1000)
    .not('terminado_em', 'is', null)
    .order('id', { ascending: false })
    .limit(1);
  if (error) erro(error);
  return (data?.[0] as { id: number; terminado_em: string }) ?? null;
}

/** Produtos com galão no descritivo ou com saldo, 1000 por vez. */
export async function estoque(depois: string) {
  const { data, error } = await sb
    .rpc('protheus_consulta', { p_modo: 'estoque', p_depois: depois })
    .select(COLS);
  if (error) erro(error);
  return (data ?? []) as unknown as Record<string, unknown>[];
}

export async function codigos(lista: string[]) {
  const out: Record<string, unknown>[] = [];
  for (let i = 0; i < lista.length; i += 500) {
    const { data, error } = await sb
      .rpc('protheus_consulta', { p_codigos: lista.slice(i, i + 500) })
      .select(COLS);
    if (error) erro(error);
    out.push(...((data ?? []) as unknown as Record<string, unknown>[]));
  }
  return out;
}

export async function locais(lista: string[]) {
  const out: { codigo: string; locais: string[] | null }[] = [];
  for (let i = 0; i < lista.length; i += 100) {
    const { data, error } = await sb
      .from('painel_materiais')
      .select('codigo,locais')
      .in('codigo', lista.slice(i, i + 100));
    if (error) erro(error);
    out.push(...((data ?? []) as typeof out));
  }
  return out;
}

/** O que a página aplicou do Protheus (a rotina diária lê daqui). */
export async function apiLog(exec: number, resumo: unknown) {
  const { error } = await sb
    .from('relatorio_api_log')
    .upsert(
      { exec, resumo, em: new Date().toISOString() },
      { onConflict: 'exec' },
    );
  if (error) erro(error);
}
