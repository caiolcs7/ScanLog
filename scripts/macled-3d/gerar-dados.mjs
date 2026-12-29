/* Gera public/relatorio/macled-3d/dados.json (fotografia dos produtos da MACLED para o 3D).
   Fonte: API do Protheus no Supabase (protheus_consulta, chave pública) = endereços LD e saldo.
   Produto com saldo mas sem endereço na API usa o endereço da planilha da MACLED (relatorio_espelho 's:ml').
   Saldo zero fica fora. Uso: node scripts/macled-3d/gerar-dados.mjs */
import { writeFileSync } from 'node:fs';
const B = 'https://pygedyytlcplfweibenv.supabase.co/rest/v1/', K = 'sb_publishable_Wo0BJpc1B3O8Feog9to3yQ_PcBZfNcQ';
const H = { apikey: K, Authorization: 'Bearer ' + K, 'Content-Type': 'application/json' };
async function rpc(body) { const r = await fetch(B + 'rpc/protheus_consulta', { method: 'POST', headers: H, body: JSON.stringify(body) }); if (!r.ok) throw new Error('HTTP ' + r.status); return r.json(); }
const todos = []; let dep = '';
for (;;) { const j = await rpc({ p_modo: 'estoque', p_depois: dep }); todos.push(...j); if (j.length < 1000) break; dep = j[j.length - 1].codigo; }
const r = await fetch(B + 'relatorio_espelho?chave=eq.s:ml&select=valor', { headers: H });
let ml = (await r.json())[0]?.valor || '{}'; if (typeof ml === 'string') ml = JSON.parse(ml);
const por = new Map(todos.map((p) => [p.codigo, p]));
const it = {}, ad = {};
const limpa = (s) => String(s || '').replace(/\s+/g, ' ').replace(/\p{Cc}|\u00ff/gu, '').trim();
function item(p) { it[p.codigo] = [limpa(p.descricao_api || p.descricao).slice(0, 160), p.unidade || '', +p.saldo_estoque, limpa(p.des_subfam)]; }
for (const p of todos) {
  if (!(p.saldo_estoque > 0)) continue;
  const lds = (p.enderecos || []).filter((e) => /^LD\d/.test(e.endereco || ''));
  if (!lds.length) continue;
  item(p);
  for (const e of lds) (ad[e.endereco] ||= []).push([p.codigo, +e.qtd, 0]);
}
for (const [a, l] of Object.entries(ml.p || {})) for (const x of l) {
  const p = por.get(x.c);
  if (!p || !(p.saldo_estoque > 0) || it[x.c]) continue;
  if ((p.enderecos || []).length) continue;
  item(p);
  (ad[a] ||= []).push([x.c, +x.q || +p.saldo_estoque, 1]);
}
const out = { t: new Date().toISOString(), it, ad };
writeFileSync(new URL('../../public/relatorio/macled-3d/dados.json', import.meta.url), JSON.stringify(out));
console.log('produtos', Object.keys(it).length, 'endereços', Object.keys(ad).length);
