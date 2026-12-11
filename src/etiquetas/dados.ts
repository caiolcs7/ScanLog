import { supabase } from '../cloud/client';

/**
 * Códigos: cópia do Protheus no Supabase (só os com saldo ou galão, de 1000
 * em 1000, pela função protheus_consulta). Endereços: o mapa código → endereços
 * do Relatório (espelho 's:ad'). Os dois ficam guardados no navegador por
 * 12 horas para a tela abrir na hora.
 */
export type Item = {
  codigo: string;
  descricao: string | null;
  peso_liquido: number | null;
};
export type Catalogo = {
  produtos: Item[];
  enderecos: { endereco: string; codigos: string[] }[];
  em: number;
};

const CACHE = 'scanlog-etiquetas',
  URL_CACHE = '/__etiquetas/catalogo.json',
  VALIDADE = 12 * 60 * 60 * 1000;

async function lerCache(): Promise<Catalogo | null> {
  try {
    const r = await (await caches.open(CACHE)).match(URL_CACHE);
    return r ? ((await r.json()) as Catalogo) : null;
  } catch {
    return null;
  }
}
async function gravarCache(c: Catalogo) {
  try {
    await (await caches.open(CACHE)).put(URL_CACHE, new Response(JSON.stringify(c)));
  } catch {
    /* sem cache: só baixa de novo da próxima vez */
  }
}

export async function catalogo(
  forcar: boolean,
  progresso: (lidos: number) => void,
): Promise<Catalogo> {
  const antigo = await lerCache();
  if (antigo && !forcar && Date.now() - antigo.em < VALIDADE) return antigo;
  try {
    const db = await supabase();
    const produtos: Item[] = [];
    let depois = '';
    for (;;) {
      const { data, error } = await db.rpc('protheus_consulta', {
        p_modo: 'estoque',
        p_depois: depois,
      });
      if (error) throw error;
      const lote = (data ?? []) as Item[];
      for (const p of lote)
        produtos.push({
          codigo: p.codigo,
          descricao: p.descricao,
          peso_liquido: p.peso_liquido ?? null,
        });
      progresso(produtos.length);
      if (lote.length < 1000) break;
      depois = lote[lote.length - 1].codigo;
    }
    const { data: ad } = await db
      .from('relatorio_espelho')
      .select('valor')
      .eq('chave', 's:ad')
      .maybeSingle();
    const mapa = new Map<string, string[]>();
    if (ad?.valor) {
      const obj = JSON.parse(ad.valor as string) as Record<string, string[]>;
      for (const [cod, ends] of Object.entries(obj))
        for (const e of ends) {
          const l = mapa.get(e) ?? [];
          l.push(cod);
          mapa.set(e, l);
        }
    }
    const enderecos = [...mapa]
      .map(([endereco, codigos]) => ({ endereco, codigos }))
      .sort((a, b) => a.endereco.localeCompare(b.endereco, 'pt-BR', { numeric: true }));
    const c = { produtos, enderecos, em: Date.now() };
    await gravarCache(c);
    return c;
  } catch (e) {
    if (antigo) return antigo; // sem internet: usa o último baixado
    throw e;
  }
}

/** Códigos fora da lista (sem saldo/galão): busca pelo nome, 500 por vez. */
export async function buscarCodigos(codigos: string[]): Promise<Item[]> {
  const db = await supabase(),
    out: Item[] = [];
  for (let i = 0; i < codigos.length; i += 500) {
    const { data, error } = await db.rpc('protheus_consulta', {
      p_codigos: codigos.slice(i, i + 500),
    });
    if (error) throw error;
    out.push(...((data ?? []) as Item[]));
  }
  return out;
}

const sem = (t: string) =>
  t
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toUpperCase();
/** Todas as palavras precisam aparecer (no código ou no descritivo). */
export function filtrar<T>(lista: T[], q: string, texto: (x: T) => string, max = 60) {
  const termos = sem(q).split(/\s+/).filter(Boolean);
  if (!termos.length) return lista.slice(0, max);
  const out: T[] = [];
  for (const x of lista) {
    const t = sem(texto(x));
    if (termos.every((p) => t.includes(p))) {
      out.push(x);
      if (out.length >= max) break;
    }
  }
  return out;
}
