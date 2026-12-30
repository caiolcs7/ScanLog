/*PXA-INI*/
window.PXA=(function(){
// Regras do /painelruas em código: lê o "*ESTOQUE ..." e o "PESO ..." do
// descritivo do Protheus. Usado pela atualização diária do Relatório e do Painel.

// Posições do fim do descritivo: "*ESTOQUE R05G49S/G50S / R06G71", faixas
// "G13S A G18S", número solto "G9/10" (mesma letra). S = 2º andar (A2).
// Devolve [{rua: 5, andar: 'A2', letra: 'G', n: 49}, ...].
function posicoes(d) {
  d = String(d || '');
  const m = /\*?\s*ESTOQUE\b\s*:?([\s\S]*)$/i.exec(lastEstoque(d));
  if (!m) return [];
  // Endereços de container (EXTA1C75P00) não são galão.
  // caio (10/12): "*ESTOQUE R09G73S PESO: 0,001 KG": o peso depois do
  // endereço não é galão (virava G1, G45, G327...).
  const txt = m[1].toUpperCase()
    .replace(/\bPESO\b\s*(?:IA\b)?\s*:?\s*(?:[\d.,]+\s*(?:KGS?|G)?\b)?/g, ' ')
    .replace(/EXT\w*/g, ' ')
    // "G59S/G62G": G no fim depois de lista com S é erro de digitação do S.
    .replace(/(\dS\s*\/\s*G\s*\d+)G(?![A-Z0-9])/g, '$1S');
  const out = [];
  // "R17G30 / 18G14": número colado em G/C/B logo depois de uma barra é a rua.
  const re =
    /R\s*(\d{1,2})|([GCB])\s*(\d{1,4}(?:[A-RT-Z](?![A-Z0-9]))?)(S?)|\bA\b|(\d{1,4})(S?)|\/\s*(\d{1,2})(?=[GCB]\s*\d)/g;
  let rua = null,
    letra = null,
    faixa = false,
    ultimo = null,
    x;
  while ((x = re.exec(txt))) {
    if (x[1] || x[7]) {
      rua = +(x[1] || x[7]);
      letra = null;
      continue;
    }
    if (x[0] === 'A') {
      faixa = ultimo != null;
      continue;
    }
    if (rua == null) continue;
    let n, s, sub = '';
    if (x[2]) {
      letra = x[2];
      // caio (02/12): "R04G25A" = galão G25A, sempre no 2º andar.
      sub = /[A-Z]$/.test(x[3]) ? x[3].slice(-1) : '';
      n = parseInt(x[3], 10);
      s = x[4];
    } else if (letra) {
      n = +x[5];
      s = x[6];
    } else continue;
    if (!n) continue;
    const andar = s || sub ? 'A2' : 'A1';
    if (
      faixa &&
      ultimo &&
      ultimo.rua === rua &&
      ultimo.letra === letra &&
      n > ultimo.n &&
      n - ultimo.n <= 60
    ) {
      for (let k = ultimo.n + 1; k <= n; k++)
        out.push({ rua, andar: ultimo.andar, letra, n: k });
    } else if (sub) out.push({ rua, andar, letra, n, sub });
    else out.push({ rua, andar, letra, n });
    faixa = false;
    ultimo = out[out.length - 1];
  }
  // caio (30/10 e 03/11): o A1 dessas ruas acaba antes; acima do limite e A2.
  for (const p of out) {
    const lim = LIMITE_A1[`${p.rua}${p.letra}`];
    if (p.andar === 'A1' && lim && p.n > lim) p.andar = 'A2';
  }
  const vistos = new Set();
  return out.filter((p) => {
    const k = chave(p);
    return vistos.has(k) ? false : vistos.add(k);
  });
}

// Ultimo galao/caixa que existe no 1o andar (rua+letra).
const LIMITE_A1 = { '4G': 81, '4C': 77, '5G': 66 };

function lastEstoque(d) {
  const i = d.toUpperCase().lastIndexOf('ESTOQUE');
  return i < 0 ? '' : d.slice(Math.max(0, i - 1));
}

const chave = (p) =>
  `R${String(p.rua).padStart(2, '0')}${p.andar}|${p.letra}${p.n}${p.sub || ''}`;

// Peso em gramas do texto "PESO: 1,149KG" / "PESO 59 G". Sem unidade = kg.
// Devolve null quando não há peso legível (0, vários diferentes, "PESO: KG",
// grama com vírgula).
function pesoG(d) {
  const re = /\bPESO\b\s*(?:IA\b)?\s*:?\s*([\d.,]+)\s*(KGS?|G)?\b/gi;
  const vals = new Set();
  let x;
  while ((x = re.exec(String(d || '')))) {
    const emG = (x[2] || 'KG').toUpperCase() === 'G';
    // "1,200G" e "1.660 g": não dá para saber se é grama ou milhar.
    if (emG && /[.,]/.test(x[1])) continue;
    // "1.782 KG" é 1,782 kg; ponto só é milhar quando há vírgula depois
    // ("1.234,5").
    let num = /\..*,/.test(x[1]) ? x[1].replace(/\./g, '') : x[1];
    num = num.replace(',', '.');
    if ((num.match(/\./g) || []).length > 1) continue;
    const v = parseFloat(num);
    if (!isFinite(v) || v <= 0) continue;
    const g = emG ? v : v * 1000;
    vals.add(Math.round(g * 1000) / 1000);
  }
  return vals.size === 1 ? [...vals][0] : null;
}

// Regras que aplicam a leitura do Protheus no state do Relatório (aba Ruas).
// Usado pelo relatorio.mjs (Node) e embutido na própria página, que se
// atualiza sozinha quando o dono abre. Não toca em state.c nem em state.ct.


// Mesma chave de tradução da página: trKey(d) = core(d) sem "*ESTOQUE".
function core(d) {
  d = String(d || '');
  d = d.replace(/\s*\*?\s*ESTOQUE\b[\s\S]*$/i, '');
  d = d.replace(
    /[\s,.-]*\bPESO\b\s*(?:IA\b)?\s*:?\s*(?:[\d.,]+\s*(?:KGS?|G)?\b)?/gi,
    ' ',
  );
  return d
    .replace(/\s+/g, ' ')
    .replace(/^[\s,.\-:]+|[\s,.\-:;]+$/g, '')
    .trim();
}
const trKey = (d) =>
  core(d)
    .replace(/[\s,]*\*ESTOQ\w*\s*$/, '')
    .trim();

const SEM_FAB = /^(OK|ATIVO|CODIGO ANTIGO|C[OÓ]DIGO ANTIGO|-+|—|N\/A|NA)$/i;
function fab(v) {
  v = String(v || '')
    .replace(/^_+/, '')
    .trim();
  return !v || SEM_FAB.test(v) ? '' : v;
}
const MOEDA = {
  REAL: 'BRL',
  DÓLAR: 'USD',
  DOLAR: 'USD',
  YUAN: 'CNY',
  EURO: 'EUR',
};




// Códigos que interessam: os que já estão no Relatório (mais os com
// "ESTOQUE" no descritivo, que quem busca acrescenta).
function conhecidosDe(state) {
  const conhecidos = new Set([
  ...Object.keys(state.ad || {}),
  ...Object.keys(state.inf || {}),
  ...Object.keys(state.px || {}),
]);
for (const r of Object.values(state.ru || {}))
  for (const gv of Object.values(r.g || {}))
    for (const it of gv.i || []) if (it.c) conhecidos.add(it.c);
  return conhecidos;
}

// linhas: protheus_produtos; ultima: {terminado_em}. Muda o state no lugar.
function aplicar(state, linhas, ultima) {
const px = new Map(linhas.map((r) => [r.codigo, r]));
// Onde cada código está hoje: codigo -> [{rua, g, item}]
const onde = new Map();
for (const [rua, r] of Object.entries(state.ru || {})) {
  for (const [g, gv] of Object.entries(r.g)) {
    for (const it of gv.i) {
      if (!onde.has(it.c)) onde.set(it.c, []);
      onde.get(it.c).push({ rua, g, it });
    }
  }
}

const andaresDoEndereco = (codigo, rua) =>
  new Set(
    (state.ad?.[codigo] || [])
      .map((e) => /^R(\d{2})(A[12])/.exec(e))
      .filter((x) => x && +x[1] === rua)
      .map((x) => x[2]),
  );

// Posição do texto -> chave da rua no Relatório e chave do galão.
// caio (02/12): descritivo errado no Protheus; vale a posição certa.
const CORRIGE = { 'ITPC148N0114CV|3|G|9|': { rua: 3, andar: 'A2', n: 93 } };
function resolver(p, codigo) {
  const fix = CORRIGE[`${codigo}|${p.rua}|${p.letra}|${p.n}|${p.sub || ''}`];
  if (fix) p = { ...p, ...fix };
  if (fix) return { rua: `R${String(p.rua).padStart(2, '0')}${p.andar}`, g: `${p.letra}${p.n}`, letra: p.letra, n: p.n };
  // caio (02/12): galão com letra (R04G25A) é posição própria no 2º andar.
  if (p.sub) {
    const rua = `R${String(p.rua).padStart(2, '0')}A2`;
    return { rua, g: `${p.letra}${p.n}${p.sub}`, letra: p.letra, n: p.n, sub: p.sub };
  }
  // caio (10/11): na R08, "R08G15S" é a bombona B15 do R08A1.
  if (p.rua === 8 && p.letra === 'G' && p.andar === 'A2')
    return { rua: 'R08A1', g: `B${p.n}`, letra: 'B', n: p.n };
  const andares = andaresDoEndereco(codigo, p.rua);
  const andar = andares.size === 1 ? [...andares][0] : p.andar;
  const rua = `R${String(p.rua).padStart(2, '0')}${andar}`;
  const letra =
    p.letra === 'B' && (rua === 'R13A1' || rua === 'R14A1') ? 'G' : p.letra;
  return { rua, g: `${letra}${p.n}`, letra, n: p.n };
}

const resumo = {
  leitura: ultima ? ultima.terminado_em : null,
  descritivo: [],
  peso: [],
  entrou: [],
  saiu: [],
  conferir: [],
  inf: 0,
  novos: [],
};

const semCodigo = (c) => /^SEM\s*C[OÓ]DIGO$/i.test(String(c || '').trim());
const tipoOk = (t) => (t && /^[A-Z]{2}$/.test(t) ? t : undefined);

function infUp(codigo, r) {
  // Saldo, unidade, pedido, fabricantes, moeda e preço (ficha do item).
  const ant = state.inf?.[codigo] || [0, 'UN', 0, 0, '', [], []];
  const nac = fab(r.fab_nacional);
  const imp = fab(r.fab_importado);
  const fabs = [];
  const moedas = [];
  if (nac) {
    fabs.push(nac);
    moedas.push('BRL');
  }
  if (imp && imp.toUpperCase() !== nac.toUpperCase()) {
    fabs.push(imp);
    moedas.push(MOEDA[String(r.moeda || '').toUpperCase()] ?? null);
  }
  const inf = [
    Number(r.saldo_estoque ?? ant[0]) || 0,
    r.unidade || ant[1] || 'UN',
    Number(r.saldo_compra ?? ant[2]) || 0,
    ant[3] || 0,
    fabs.join(' / '),
    fabs,
    moedas,
    // Preço = custo do Protheus na moeda dele (só com moeda conhecida e > 0).
    MOEDA[String(r.moeda || '').toUpperCase()] && Number(r.custo) > 0
      ? [Number(r.custo), MOEDA[String(r.moeda).toUpperCase()]]
      : null,
  ];
  state.inf ||= {};
  if (JSON.stringify(state.inf[codigo]) !== JSON.stringify(inf)) {
    state.inf[codigo] = inf;
    resumo.inf++;
  }
}

for (const [codigo, r] of px) {
  const novo = String(r.descricao || '').trim();
  if (!novo) continue;
  const atuais = onde.get(codigo) || [];
  const antigo = atuais[0]?.it.d || '';
  const posNovas = posicoes(novo).map((p) => resolver(p, codigo));
  const noRelatorio =
    atuais.length > 0 || posNovas.some((p) => state.ru[p.rua]);
  if (!noRelatorio) {
    if (!(state.px && codigo in state.px)) {
      // Produto novo no Protheus com saldo: entra na pesquisa (sem galão).
      if (!(Number(r.saldo_estoque) > 0)) continue;
      state.px ||= {};
      state.px[codigo] = [novo, pesoG(novo) || 0];
      resumo.novos.push(codigo);
      infUp(codigo, r);
      continue;
    }
    if (state.px[codigo][0] !== novo) { state.px[codigo][0] = novo; resumo.inf++; }
    infUp(codigo, r);
    continue;
  }
  const peso = pesoG(novo);

  // Descritivo, tipo e peso de cada item que já existe.
  for (const { rua, g, it } of atuais) {
    if (it.d !== novo) {
      resumo.descritivo.push({ codigo, rua, g, antes: it.d, depois: novo });
      it.d = novo;
    }
    const t = tipoOk(r.tipo);
    if (t && it.t !== t) it.t = t;
    if (peso != null && it.p !== peso) {
      resumo.peso.push({ codigo, rua, g, antes: it.p, depois: peso });
      it.p = peso;
    }
  }

  // Galões que o descritivo aponta.
  const chaves = new Set();
  for (const p of posNovas) {
    const k = `${p.rua}|${p.g}`;
    if (chaves.has(k)) continue;
    chaves.add(k);
    const ru = state.ru[p.rua];
    if (!ru) continue;
    if (atuais.some((a) => a.rua === p.rua && a.g === p.g)) continue;
    // Já está no mesmo galão do outro andar da rua (ex. R05G46 no A1 e o
    // endereço só no A2): não duplica.
    if (
      atuais.some((a) => a.rua.slice(0, 3) === p.rua.slice(0, 3) && a.g === p.g)
    )
      continue;
    if (p.rua === 'R12A1' && /\b(PARAFUSO|PORCA|ARRUELA)\b/i.test(novo))
      continue;
    // A página mostra os galões 1..k[letra].n; os vazios nem ficam em g.
    ru.k ??= {};
    const ultimo = ru.k[p.letra]?.n || 0;
    let gal = ru.g[p.g];
    const obs = [];
    if (!p.sub && p.n > ultimo) {
      ru.k[p.letra] = { ...ru.k[p.letra], n: p.n };
      obs.push(`rua passou de ${ultimo} para ${p.n}`);
    }
    if (!gal) gal = ru.g[p.g] = { i: [], v: false, pc: [] };
    if (gal.v) {
      gal.v = false;
      obs.push('deixou de ser vazio');
    }
    // "SEM CODIGO" (amarelo) vira o código que o Protheus aponta.
    gal.i = gal.i.filter((x) => !semCodigo(x.c));
    const outros = gal.i.map((x) => x.c);
    if (outros.length) obs.push(`junto com ${outros.join(', ')}`);
    if ((gal.pc || []).some((x) => x.c && x.c !== codigo))
      obs.push(`levantamento dizia ${gal.pc.map((x) => x.c).join(', ')}`);
    const item = { c: codigo, d: novo, p: peso };
    const t = tipoOk(r.tipo);
    if (t) item.t = t;
    gal.i.push(item);
    // A API resolveu a dúvida do levantamento.
    if (Array.isArray(gal.pc)) gal.pc = [];
    if (obs.length)
      resumo.conferir.push({
        codigo,
        rua: p.rua,
        g: p.g,
        motivo: obs.join('; '),
      });
    resumo.entrou.push({ codigo, rua: p.rua, g: p.g });
  }

  // Saiu do galão só se o texto antigo apontava para ele, o novo aponta para
  // um galão que o antigo não tinha (troca de galão) e o código já está nesse
  // galão novo (senão some do Relatório). Galão que só sumiu do texto fica
  // como estava (caio, 28/10).
  const antigas = new Set(
    posicoes(antigo)
      .map((p) => resolver(p, codigo))
      .map((p) => `${p.rua}|${p.g}`),
  );
  const trocou = [...chaves].some((k) => {
    const [rua, g] = k.split('|');
    return (
      !antigas.has(k) && state.ru[rua]?.g[g]?.i.some((x) => x.c === codigo)
    );
  });
  if (antigo && antigo !== novo && trocou) {
    for (const { rua, g } of atuais) {
      const k = `${rua}|${g}`;
      if (antigas.has(k) && !chaves.has(k)) {
        const gal = state.ru[rua].g[g];
        gal.i = gal.i.filter((x) => x.c !== codigo);
        resumo.saiu.push({ codigo, rua, g });
      }
    }
  }

  infUp(codigo, r);
}

const mudou =
  resumo.novos.length ||
  resumo.descritivo.length ||
  resumo.peso.length ||
  resumo.entrou.length ||
  resumo.saiu.length ||
  resumo.inf;
if (mudou && ultima) {
  const d = new Date(ultima.terminado_em);
  state.infT = d.toLocaleString('pt-BR', {
    timeZone: 'America/Sao_Paulo',
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

  return { resumo, mudou: !!mudou };
}

return {aplicar:aplicar,conhecidosDe:conhecidosDe};
})();
/*PXA-FIM*/

/* tiny-inflate (MIT, Devon Govett) */
var TINF=(function(){var module={};
var TINF_OK = 0;
var TINF_DATA_ERROR = -3;

function Tree() {
  this.table = new Uint16Array(16);   /* table of code length counts */
  this.trans = new Uint16Array(288);  /* code -> symbol translation table */
}

function Data(source, dest) {
  this.source = source;
  this.sourceIndex = 0;
  this.tag = 0;
  this.bitcount = 0;
  
  this.dest = dest;
  this.destLen = 0;
  
  this.ltree = new Tree();  /* dynamic length/symbol tree */
  this.dtree = new Tree();  /* dynamic distance tree */
}

/* --------------------------------------------------- *
 * -- uninitialized global data (static structures) -- *
 * --------------------------------------------------- */

var sltree = new Tree();
var sdtree = new Tree();

/* extra bits and base tables for length codes */
var length_bits = new Uint8Array(30);
var length_base = new Uint16Array(30);

/* extra bits and base tables for distance codes */
var dist_bits = new Uint8Array(30);
var dist_base = new Uint16Array(30);

/* special ordering of code length codes */
var clcidx = new Uint8Array([
  16, 17, 18, 0, 8, 7, 9, 6,
  10, 5, 11, 4, 12, 3, 13, 2,
  14, 1, 15
]);

/* used by tinf_decode_trees, avoids allocations every call */
var code_tree = new Tree();
var lengths = new Uint8Array(288 + 32);

/* ----------------------- *
 * -- utility functions -- *
 * ----------------------- */

/* build extra bits and base tables */
function tinf_build_bits_base(bits, base, delta, first) {
  var i, sum;

  /* build bits table */
  for (i = 0; i < delta; ++i) bits[i] = 0;
  for (i = 0; i < 30 - delta; ++i) bits[i + delta] = i / delta | 0;

  /* build base table */
  for (sum = first, i = 0; i < 30; ++i) {
    base[i] = sum;
    sum += 1 << bits[i];
  }
}

/* build the fixed huffman trees */
function tinf_build_fixed_trees(lt, dt) {
  var i;

  /* build fixed length tree */
  for (i = 0; i < 7; ++i) lt.table[i] = 0;

  lt.table[7] = 24;
  lt.table[8] = 152;
  lt.table[9] = 112;

  for (i = 0; i < 24; ++i) lt.trans[i] = 256 + i;
  for (i = 0; i < 144; ++i) lt.trans[24 + i] = i;
  for (i = 0; i < 8; ++i) lt.trans[24 + 144 + i] = 280 + i;
  for (i = 0; i < 112; ++i) lt.trans[24 + 144 + 8 + i] = 144 + i;

  /* build fixed distance tree */
  for (i = 0; i < 5; ++i) dt.table[i] = 0;

  dt.table[5] = 32;

  for (i = 0; i < 32; ++i) dt.trans[i] = i;
}

/* given an array of code lengths, build a tree */
var offs = new Uint16Array(16);

function tinf_build_tree(t, lengths, off, num) {
  var i, sum;

  /* clear code length count table */
  for (i = 0; i < 16; ++i) t.table[i] = 0;

  /* scan symbol lengths, and sum code length counts */
  for (i = 0; i < num; ++i) t.table[lengths[off + i]]++;

  t.table[0] = 0;

  /* compute offset table for distribution sort */
  for (sum = 0, i = 0; i < 16; ++i) {
    offs[i] = sum;
    sum += t.table[i];
  }

  /* create code->symbol translation table (symbols sorted by code) */
  for (i = 0; i < num; ++i) {
    if (lengths[off + i]) t.trans[offs[lengths[off + i]]++] = i;
  }
}

/* ---------------------- *
 * -- decode functions -- *
 * ---------------------- */

/* get one bit from source stream */
function tinf_getbit(d) {
  /* check if tag is empty */
  if (!d.bitcount--) {
    /* load next tag */
    d.tag = d.source[d.sourceIndex++];
    d.bitcount = 7;
  }

  /* shift bit out of tag */
  var bit = d.tag & 1;
  d.tag >>>= 1;

  return bit;
}

/* read a num bit value from a stream and add base */
function tinf_read_bits(d, num, base) {
  if (!num)
    return base;

  while (d.bitcount < 24) {
    d.tag |= d.source[d.sourceIndex++] << d.bitcount;
    d.bitcount += 8;
  }

  var val = d.tag & (0xffff >>> (16 - num));
  d.tag >>>= num;
  d.bitcount -= num;
  return val + base;
}

/* given a data stream and a tree, decode a symbol */
function tinf_decode_symbol(d, t) {
  while (d.bitcount < 24) {
    d.tag |= d.source[d.sourceIndex++] << d.bitcount;
    d.bitcount += 8;
  }
  
  var sum = 0, cur = 0, len = 0;
  var tag = d.tag;

  /* get more bits while code value is above sum */
  do {
    cur = 2 * cur + (tag & 1);
    tag >>>= 1;
    ++len;

    sum += t.table[len];
    cur -= t.table[len];
  } while (cur >= 0);
  
  d.tag = tag;
  d.bitcount -= len;

  return t.trans[sum + cur];
}

/* given a data stream, decode dynamic trees from it */
function tinf_decode_trees(d, lt, dt) {
  var hlit, hdist, hclen;
  var i, num, length;

  /* get 5 bits HLIT (257-286) */
  hlit = tinf_read_bits(d, 5, 257);

  /* get 5 bits HDIST (1-32) */
  hdist = tinf_read_bits(d, 5, 1);

  /* get 4 bits HCLEN (4-19) */
  hclen = tinf_read_bits(d, 4, 4);

  for (i = 0; i < 19; ++i) lengths[i] = 0;

  /* read code lengths for code length alphabet */
  for (i = 0; i < hclen; ++i) {
    /* get 3 bits code length (0-7) */
    var clen = tinf_read_bits(d, 3, 0);
    lengths[clcidx[i]] = clen;
  }

  /* build code length tree */
  tinf_build_tree(code_tree, lengths, 0, 19);

  /* decode code lengths for the dynamic trees */
  for (num = 0; num < hlit + hdist;) {
    var sym = tinf_decode_symbol(d, code_tree);

    switch (sym) {
      case 16:
        /* copy previous code length 3-6 times (read 2 bits) */
        var prev = lengths[num - 1];
        for (length = tinf_read_bits(d, 2, 3); length; --length) {
          lengths[num++] = prev;
        }
        break;
      case 17:
        /* repeat code length 0 for 3-10 times (read 3 bits) */
        for (length = tinf_read_bits(d, 3, 3); length; --length) {
          lengths[num++] = 0;
        }
        break;
      case 18:
        /* repeat code length 0 for 11-138 times (read 7 bits) */
        for (length = tinf_read_bits(d, 7, 11); length; --length) {
          lengths[num++] = 0;
        }
        break;
      default:
        /* values 0-15 represent the actual code lengths */
        lengths[num++] = sym;
        break;
    }
  }

  /* build dynamic trees */
  tinf_build_tree(lt, lengths, 0, hlit);
  tinf_build_tree(dt, lengths, hlit, hdist);
}

/* ----------------------------- *
 * -- block inflate functions -- *
 * ----------------------------- */

/* given a stream and two trees, inflate a block of data */
function tinf_inflate_block_data(d, lt, dt) {
  while (1) {
    var sym = tinf_decode_symbol(d, lt);

    /* check for end of block */
    if (sym === 256) {
      return TINF_OK;
    }

    if (sym < 256) {
      d.dest[d.destLen++] = sym;
    } else {
      var length, dist, offs;
      var i;

      sym -= 257;

      /* possibly get more bits from length code */
      length = tinf_read_bits(d, length_bits[sym], length_base[sym]);

      dist = tinf_decode_symbol(d, dt);

      /* possibly get more bits from distance code */
      offs = d.destLen - tinf_read_bits(d, dist_bits[dist], dist_base[dist]);

      /* copy match */
      for (i = offs; i < offs + length; ++i) {
        d.dest[d.destLen++] = d.dest[i];
      }
    }
  }
}

/* inflate an uncompressed block of data */
function tinf_inflate_uncompressed_block(d) {
  var length, invlength;
  var i;
  
  /* unread from bitbuffer */
  while (d.bitcount > 8) {
    d.sourceIndex--;
    d.bitcount -= 8;
  }

  /* get length */
  length = d.source[d.sourceIndex + 1];
  length = 256 * length + d.source[d.sourceIndex];

  /* get one's complement of length */
  invlength = d.source[d.sourceIndex + 3];
  invlength = 256 * invlength + d.source[d.sourceIndex + 2];

  /* check length */
  if (length !== (~invlength & 0x0000ffff))
    return TINF_DATA_ERROR;

  d.sourceIndex += 4;

  /* copy block */
  for (i = length; i; --i)
    d.dest[d.destLen++] = d.source[d.sourceIndex++];

  /* make sure we start next block on a byte boundary */
  d.bitcount = 0;

  return TINF_OK;
}

/* inflate stream from source to dest */
function tinf_uncompress(source, dest) {
  var d = new Data(source, dest);
  var bfinal, btype, res;

  do {
    /* read final block flag */
    bfinal = tinf_getbit(d);

    /* read block type (2 bits) */
    btype = tinf_read_bits(d, 2, 0);

    /* decompress block */
    switch (btype) {
      case 0:
        /* decompress uncompressed block */
        res = tinf_inflate_uncompressed_block(d);
        break;
      case 1:
        /* decompress block with fixed huffman trees */
        res = tinf_inflate_block_data(d, sltree, sdtree);
        break;
      case 2:
        /* decompress block with dynamic huffman trees */
        tinf_decode_trees(d, d.ltree, d.dtree);
        res = tinf_inflate_block_data(d, d.ltree, d.dtree);
        break;
      default:
        res = TINF_DATA_ERROR;
    }

    if (res !== TINF_OK)
      throw new Error('Data error');

  } while (!bfinal);

  if (d.destLen < d.dest.length) {
    if (typeof d.dest.slice === 'function')
      return d.dest.slice(0, d.destLen);
    else
      return d.dest.subarray(0, d.destLen);
  }
  
  return d.dest;
}

/* -------------------- *
 * -- initialization -- *
 * -------------------- */

/* build fixed huffman trees */
tinf_build_fixed_trees(sltree, sdtree);

/* build extra bits and base tables */
tinf_build_bits_base(length_bits, length_base, 4, 3);
tinf_build_bits_base(dist_bits, dist_base, 2, 1);

/* fix a special case */
length_bits[28] = 0;
length_base[28] = 258;

module.exports = tinf_uncompress;

return module.exports})();
/* Moedinha 3D: tira de 36 quadros desenhada em canvas; gira uma volta e para. */
var M3D=(function(){
const QUADROS = 36;
const TILT = (16 * Math.PI) / 180;
const REPOUSO = (-24 * Math.PI) / 180;
const OURO = ['#6b4708', '#b98424', '#ecc66a', '#fff3c8'];
const PRATA = ['#4f575d', '#9aa3aa', '#dde3e7', '#ffffff'];
const OURO_CN = ['#6e2408', '#b85a16', '#eaa53c', '#ffe4a0'];
const ACO = ['#4b5257', '#868e94', '#c3c9cd', '#f2f4f5'];
const ESTILO = {
    BRL: {
        borda: OURO,
        anel: OURO,
        campo: PRATA,
        miolo: 0.6,
        simbolo: 'R$',
        verso: '1',
        sub: 'REAL',
    },
    USD: { borda: PRATA, campo: PRATA, simbolo: '$', verso: 'USD', estrelas: 13 },
    CNY: { borda: OURO_CN, campo: OURO_CN, simbolo: '¥', verso: '元', pontos: 8 },
    EUR: { borda: OURO, anel: OURO, campo: PRATA, miolo: 0.6, simbolo: '€', verso: '€', sub: 'EURO', estrelas: 12 },
    XXX: { borda: ACO, campo: ACO, simbolo: '?', verso: '?' },
};
const SERIF = '"Georgia","Times New Roman",serif';
const CJK = '"Noto Serif SC","Noto Sans SC","PingFang SC","Microsoft YaHei","Songti SC",serif';
function metal(ctx, r, m, inverte = false) {
    const s = inverte ? -1 : 1, g = ctx.createLinearGradient(-r * s, -r * s, r * s, r * s);
    g.addColorStop(0, m[3]);
    g.addColorStop(0.22, m[2]);
    g.addColorStop(0.58, m[1]);
    g.addColorStop(1, m[0]);
    return g;
}
function campo(ctx, r, m) {
    const g = ctx.createLinearGradient(-r, -r * 1.1, r, r);
    g.addColorStop(0, m[2]);
    g.addColorStop(0.45, m[1]);
    g.addColorStop(1, m[0]);
    return g;
}
function claro(ctx, R, m) {
    const g = ctx.createLinearGradient(-R * 0.5, -R * 0.6, R * 0.5, R * 0.6);
    g.addColorStop(0, '#ffffff');
    g.addColorStop(0.35, m[3]);
    g.addColorStop(1, m[2]);
    return g;
}
const disco = (ctx, r, x = 0, y = 0) => {
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
};
function relevo(ctx, R, desenha, m, forca = 1) {
    const d = R * 0.03 * forca;
    ctx.save();
    ctx.globalAlpha = 0.8;
    ctx.translate(d, d * 1.25);
    desenha('rgba(20,12,2,.95)');
    ctx.restore();
    ctx.save();
    ctx.translate(d * 0.45, d * 0.55);
    desenha(m[0]);
    ctx.restore();
    desenha(claro(ctx, R, m));
}
const texto = (ctx, t, px, familia, y = 0) => (fill) => {
    ctx.fillStyle = fill;
    ctx.font = `700 ${px}px ${familia}`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'alphabetic';
    const mt = ctx.measureText(t), a = mt.actualBoundingBoxAscent || px * 0.7, b = mt.actualBoundingBoxDescent || 0;
    ctx.fillText(t, 0, y + (a - b) / 2);
};
function estrela(ctx, x, y, r) {
    ctx.beginPath();
    for (let i = 0; i < 10; i++) {
        const a = (Math.PI * i) / 5 - Math.PI / 2, q = i % 2 ? r * 0.42 : r;
        if (i)
            ctx.lineTo(x + q * Math.cos(a), y + q * Math.sin(a));
        else
            ctx.moveTo(x + q * Math.cos(a), y + q * Math.sin(a));
    }
    ctx.closePath();
}
function face(ctx, R, e, verso, simples) {
    var _a;
    const m = e.campo, rc = R * 0.86;
    disco(ctx, R);
    ctx.fillStyle = metal(ctx, R, e.borda);
    ctx.fill();
    disco(ctx, R * 0.9);
    ctx.fillStyle = metal(ctx, R, e.borda, true);
    ctx.fill();
    disco(ctx, rc);
    ctx.fillStyle = e.anel && !verso ? metal(ctx, rc, e.anel) : campo(ctx, rc, m);
    ctx.fill();
    ctx.save();
    disco(ctx, rc);
    ctx.clip();
    if (!simples)
        for (let k = 0; k < 26; k++) {
            disco(ctx, rc * (0.1 + (k / 26) * 0.92));
            ctx.strokeStyle = k % 2 ? 'rgba(255,255,255,.07)' : 'rgba(0,0,0,.05)';
            ctx.lineWidth = R * 0.012;
            ctx.stroke();
        }
    const cv = ctx.createRadialGradient(-rc * 0.3, -rc * 0.35, rc * 0.1, 0, 0, rc);
    cv.addColorStop(0, 'rgba(255,255,255,.22)');
    cv.addColorStop(0.7, 'rgba(255,255,255,0)');
    cv.addColorStop(1, 'rgba(0,0,0,.18)');
    ctx.fillStyle = cv;
    ctx.fillRect(-rc, -rc, rc * 2, rc * 2);
    ctx.restore();
    if (e.miolo && !verso) {
        const ri = R * e.miolo;
        if (!simples)
            for (let t = 0; t < 48; t++) {
                const a = (t / 48) * Math.PI * 2;
                ctx.beginPath();
                ctx.moveTo(Math.cos(a) * ri * 1.08, Math.sin(a) * ri * 1.08);
                ctx.lineTo(Math.cos(a) * rc * 0.93, Math.sin(a) * rc * 0.93);
                ctx.strokeStyle = t % 2 ? 'rgba(90,58,6,.28)' : 'rgba(255,248,220,.35)';
                ctx.lineWidth = R * 0.018;
                ctx.stroke();
            }
        disco(ctx, ri * 1.02);
        ctx.fillStyle = 'rgba(70,44,4,.55)';
        ctx.fill();
        disco(ctx, ri);
        ctx.fillStyle = campo(ctx, ri, e.campo);
        ctx.fill();
    }
    if (!verso && !simples) {
        for (let t = 0; t < ((_a = e.estrelas) !== null && _a !== void 0 ? _a : 0); t++) {
            const b = -Math.PI / 2 + ((t + 0.5) / e.estrelas) * Math.PI * 2, x = Math.cos(b) * rc * 0.82, y = Math.sin(b) * rc * 0.82;
            relevo(ctx, R, (f) => {
                estrela(ctx, x, y, R * 0.055);
                ctx.fillStyle = f;
                ctx.fill();
            }, m, 0.5);
        }
        if (e.pontos) {
            for (let t = 0; t < e.pontos; t++) {
                const c = -Math.PI / 2 + (t / e.pontos) * Math.PI * 2, x = Math.cos(c) * rc * 0.8, y = Math.sin(c) * rc * 0.8;
                relevo(ctx, R, (f) => {
                    disco(ctx, R * 0.04, x, y);
                    ctx.fillStyle = f;
                    ctx.fill();
                }, m, 0.5);
            }
            disco(ctx, rc * 0.68);
            ctx.strokeStyle = 'rgba(80,24,4,.35)';
            ctx.lineWidth = R * 0.02;
            ctx.stroke();
        }
    }
    const s = verso ? e.verso : e.simbolo, cjk = /[㐀-鿿]/.test(s), px = (s.length > 2
        ? R * 0.52
        : s.length === 2
            ? R * (e.miolo ? 0.66 : 0.8)
            : R * (cjk ? 0.98 : 1.12)) * (simples ? 1.12 : 1), sub = verso && e.sub && !simples;
    relevo(ctx, R, texto(ctx, s, px, cjk ? CJK : SERIF, sub ? -R * 0.1 : 0), m, simples ? 1.8 : 1.2);
    if (sub)
        relevo(ctx, R, texto(ctx, e.sub, R * 0.2, SERIF, R * 0.42), m, 0.5);
    disco(ctx, rc);
    ctx.strokeStyle = 'rgba(0,0,0,.22)';
    ctx.lineWidth = R * 0.016;
    ctx.stroke();
}
function rot(th) {
    const cy = Math.cos(th), sy = Math.sin(th), cx = Math.cos(TILT), sx = Math.sin(TILT);
    return [
        [cy, 0, sy],
        [sx * sy, cx, -sx * cy],
        [-cx * sy, sx, cx * cy],
    ];
}
const mul = (M, v) => [
    M[0][0] * v[0] + M[0][1] * v[1] + M[0][2] * v[2],
    M[1][0] * v[0] + M[1][1] * v[1] + M[1][2] * v[2],
    M[2][0] * v[0] + M[2][1] * v[1] + M[2][2] * v[2],
];
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const LUZ = (() => {
    const v = [-0.45, -0.75, 0.75], n = Math.hypot(...v);
    return [v[0] / n, v[1] / n, v[2] / n];
})();
const rgb = (c) => {
    const n = parseInt(c.slice(1), 16);
    return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
};
function tom(m, t) {
    const s = m.map(rgb), p = Math.max(0, Math.min(0.999, t)) * 3, i = Math.floor(p), f = p - i;
    return `rgb(${[0, 1, 2].map((k) => Math.round(s[i][k] + (s[i + 1][k] - s[i][k]) * f)).join(',')})`;
}
function quadro(ctx, F, th, faces, e, tmp) {
    const R = F * 0.38, h = R * 0.085, M = rot(th), cx = F / 2, cy = F / 2 - F * 0.02, n = mul(M, [0, 0, 1]);
    const sy = cy + R * 1.08, sh = ctx.createRadialGradient(cx, sy, 0, cx, sy, R * 0.95);
    sh.addColorStop(0, 'rgba(0,0,0,.26)');
    sh.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.save();
    ctx.translate(cx, sy);
    ctx.scale(Math.max(0.35, Math.abs(Math.cos(th))) + 0.15, 0.16);
    ctx.translate(-cx, -sy);
    ctx.fillStyle = sh;
    ctx.fillRect(cx - R * 1.2, cy, R * 2.4, R * 2.2);
    ctx.restore();
    const K = 140;
    for (let k = 0; k < K; k++) {
        const a0 = (k / K) * Math.PI * 2, a1 = ((k + 1.15) / K) * Math.PI * 2, am = (a0 + a1) / 2, nn = mul(M, [Math.cos(am), Math.sin(am), 0]);
        if (nn[2] <= -0.02)
            continue;
        const p = [
            mul(M, [R * Math.cos(a0), R * Math.sin(a0), h]),
            mul(M, [R * Math.cos(a1), R * Math.sin(a1), h]),
            mul(M, [R * Math.cos(a1), R * Math.sin(a1), -h]),
            mul(M, [R * Math.cos(a0), R * Math.sin(a0), -h]),
        ];
        const dif = Math.max(0, dot(nn, LUZ)), amb = 0.5 - nn[1] * 0.45;
        ctx.beginPath();
        ctx.moveTo(cx + p[0][0], cy + p[0][1]);
        for (let q = 1; q < 4; q++)
            ctx.lineTo(cx + p[q][0], cy + p[q][1]);
        ctx.closePath();
        ctx.fillStyle = tom(e.borda, 0.12 + dif * 0.55 + amb * 0.3 + (k % 2 ? 0.1 : -0.06));
        ctx.fill();
    }
    const frente = n[2] >= 0, u = mul(M, [frente ? 1 : -1, 0, 0]), v = mul(M, [0, 1, 0]), o = mul(M, [0, 0, frente ? h : -h]), tex = faces[frente ? 0 : 1], S = tex.width / 2, k = R / S;
    const c2 = tmp.getContext('2d');
    c2.setTransform(1, 0, 0, 1, 0, 0);
    c2.globalCompositeOperation = 'source-over';
    c2.clearRect(0, 0, F, F);
    c2.setTransform(u[0] * k, u[1] * k, v[0] * k, v[1] * k, cx + o[0], cy + o[1]);
    c2.drawImage(tex, -S, -S);
    const nz = frente ? n : [-n[0], -n[1], -n[2]], dif = Math.max(0, dot(nz, LUZ)), meio = [LUZ[0], LUZ[1], LUZ[2] + 1], spec = Math.pow(Math.max(0, dot(nz, meio) / Math.hypot(...meio)), 6), ce = 0.5 + Math.sin(th + 0.6) * 0.45;
    c2.globalCompositeOperation = 'source-atop';
    c2.setTransform(1, 0, 0, 1, 0, 0);
    c2.fillStyle = `rgba(10,8,4,${(0.42 - dif * 0.42).toFixed(3)})`;
    c2.fillRect(0, 0, F, F);
    c2.setTransform(u[0] * k, u[1] * k, v[0] * k, v[1] * k, cx + o[0], cy + o[1]);
    const g = c2.createLinearGradient(-S * 1.4, -S * 0.9, S * 1.4, S * 0.9);
    g.addColorStop(Math.max(0, ce - 0.22), 'rgba(255,255,255,0)');
    g.addColorStop(ce, `rgba(255,255,255,${(0.18 + spec * 0.5).toFixed(3)})`);
    g.addColorStop(Math.min(1, ce + 0.22), 'rgba(255,255,255,0)');
    c2.fillStyle = g;
    c2.fillRect(-S, -S, S * 2, S * 2);
    ctx.drawImage(tmp, 0, 0);
}
const LADOS = [48, 72, 96, 144, 192];
const ladoPara = (css) => {
    var _a;
    const alvo = css * Math.min(3, Math.max(1, globalThis.devicePixelRatio || 1));
    return (_a = LADOS.find((l) => l >= alvo)) !== null && _a !== void 0 ? _a : LADOS.at(-1);
};
const pronto = new Map();
const folga = (fn) => 'requestIdleCallback' in window
    ? requestIdleCallback(fn, { timeout: 120 })
    : setTimeout(fn, 16);
function tira(cod, F) {
    const chave = `${cod}${F}`;
    let p = pronto.get(chave);
    if (p)
        return p;
    p = new Promise((ok, falha) => {
        const e = ESTILO[cod], T = 256, simples = F < 84;
        const faces = [false, true].map((verso) => {
            const c = document.createElement('canvas');
            c.width = c.height = T;
            const x = c.getContext('2d');
            x.translate(T / 2, T / 2);
            face(x, T / 2, e, verso, simples);
            return c;
        });
        const cv = document.createElement('canvas'), tmp = document.createElement('canvas');
        cv.width = F * QUADROS;
        cv.height = F;
        tmp.width = tmp.height = F;
        const ctx = cv.getContext('2d');
        let i = 0;
        const passo = () => {
            for (const fim = Math.min(QUADROS, i + 6); i < fim; i++) {
                ctx.save();
                ctx.translate(i * F, 0);
                ctx.beginPath();
                ctx.rect(0, 0, F, F);
                ctx.clip();
                quadro(ctx, F, REPOUSO + (i / QUADROS) * Math.PI * 2, faces, e, tmp);
                ctx.restore();
            }
            if (i < QUADROS)
                folga(passo);
            else
                ok(cv.toDataURL('image/png'));
        };
        folga(passo);
    });
    pronto.set(chave, p);
    return p;
}
function keyframes(nome) {
    const passos = 64, c1 = 1.1, c3 = c1 + 1, out = [];
    for (let s = 0; s <= passos; s++) {
        const t = s / passos, p = (1 + c3 * Math.pow(t - 1, 3) + c1 * Math.pow(t - 1, 2)) * QUADROS, q = ((Math.round(p) % QUADROS) + QUADROS) % QUADROS, y = t < 0.7 ? -Math.sin((t / 0.7) * Math.PI) * 16 : 0;
        out.push(`${(t * 100).toFixed(2)}%{background-position:${((q / (QUADROS - 1)) * 100).toFixed(4)}% 0;transform:translateY(${y.toFixed(1)}%)}`);
    }
    return `@keyframes ${nome}{${out.join('')}}`;
}

return {tira:tira,keyframes:keyframes,ladoPara:ladoPara,QUADROS:QUADROS};})();
(function(){
  var TITLE='Stoq';
  var FONTS='https://fonts.googleapis.com/css2?family=Big+Shoulders+Stencil+Display:wght@800&family=Geist:wght@400..700&family=Merriweather:wght@700;900&family=Geist+Mono:wght@500..600&family=Noto+Sans+SC:wght@400;500;700&display=swap';
  var LS='patio-containers-v1';
  /* Idiomas: português (base), inglês e chinês simplificado. Os textos da tela passam por tl()/TL();
     os descritivos usam state.tr[descritivo] = [inglês, chinês]. Códigos nunca são traduzidos. */
  var LANGS=['pt','en','zh'],LOCS={pt:'pt-BR',en:'en-US',zh:'zh-CN'},LANG='pt';
  try{var lg0=localStorage.getItem(LS+'-lang');if(LANGS.indexOf(lg0)>=0)LANG=lg0}catch(e){}
  var LI=LANG==='zh'?1:0,LOC=LOCS[LANG];
  /* Site espelho (dono da empresa): o mapa da rua mostra em cada posição o código ou a situação por escrito,
     em quadrados maiores, para imprimir e conferir andando na rua. O Relatório do caio continua como está. */
  /* Dono no site (aba Stoq do ScanLog, conta de Administrador): vê e edita o Stoq do jeito dele, não o espelho. */
  var NUVEM=window.STOQ_DONO&&window.StoqNuvem?window.StoqNuvem:null;
  var ESPS=!NUVEM&&(!!window.ESPELHO||/(^|\.)github\.io$/i.test(location.hostname));
  if(ESPS)document.documentElement.classList.add('esp');
  /* Inventário: no espelho e também para o dono logado (aba própria) */
  var IVON=ESPS||!!NUVEM;
  var I18={
    'Carregando…':['Loading…','加载中…'],
    'Containers':['Containers','集装箱'],
    'Ruas':['Aisles','巷道'],
    'Andamento':['Progress','进度'],
    'Marcar como':['Mark as','标记为'],
    'Fileira':['Row','排'],
    'ímpares':['odd numbers','单号'],
    'pares':['even numbers','双号'],
    'Nenhum container nesta situação.':['No containers with this status.','没有处于此状态的集装箱。'],
    'Resumo':['Summary','汇总'],
    'Copiar resumo':['Copy summary','复制汇总'],
    'Zerar marcações':['Clear all marks','清除所有标记'],
    'às':['at','·'],
    '{0} feitos · {1} não nec. · {2} pend.':['{0} done · {1} not needed · {2} pending','已完成 {0} · 无需 {1} · 待处理 {2}'],
    'resolvido · {0} de {1}':['resolved · {0} of {1}','已处理 · {0}/{1}'],
    'Mostrando só {0}.':['Showing only: {0}.','仅显示：{0}。'],
    'Mostrar todos':['Show all','显示全部'],
    'Nenhum':['None','无'],
    'nenhum':['none','无'],
    'Nenhum. Pátio concluído.':['None. Yard complete.','无。堆场已全部完成。'],
    'Atualizado em {0}':['Updated {0}','更新于 {0}'],
    'Nenhuma marcação ainda':['No marks yet','暂无标记'],
    'Salvo':['Saved','已保存'],
    'Salvando em instantes…':['Saving shortly…','即将保存…'],
    'Salvando…':['Saving…','保存中…'],
    'Somente visualização':['View only','仅查看'],
    'Atualizando com a versão mais nova…':['Updating to the newest version…','正在更新到最新版本…'],
    'Falha ao salvar. Toque para tentar de novo':['Save failed. Tap to try again','保存失败，点击重试'],
    'Cancelar':['Cancel','取消'],
    'Confirmar':['Confirm','确认'],
    'Desmarcar {0}?':['Unmark {0}?','取消标记 {0}？'],
    'Marcar {0} como {1}?':['Mark {0} as {1}?','将 {0} 标记为“{1}”？'],
    'Relatório dos Containers':['Containers Report','集装箱报告'],
    'Relatório dos':['Report','报告'],
    'Relatório das':['Report','报告'],
    'Relatório da':['Report','报告'],
    'Usinagem':['Machining','机加工'],
    'Produtos em breve':['Products coming soon','产品即将添加'],
    'Galões':['Canisters','桶'],'Setor':['Sector','区域'],'Posições':['Positions','位置'],'{0} a {1}':['{0} to {1}','{0} 至 {1}'],'Aguardando códigos':['Awaiting codes','等待编码'],'{0} galões em {1} ruas':['{0} canisters in {1} aisles','{1} 条巷道共 {0} 个桶'],
    'Feito':['Done','已完成'],
    'Feitos':['Done','已完成'],
    'Não necessário':['Not needed','无需处理'],
    'Não necessários':['Not needed','无需处理'],
    'Pendente':['Pending','待处理'],
    'Pendentes':['Pending','待处理'],
    'Selecionado. Copie pelo menu do aparelho.':['Selected. Copy it from your device menu.','已选中，请通过设备菜单复制。'],
    'Resumo copiado.':['Summary copied.','汇总已复制。'],
    'Toque de novo para zerar tudo':['Tap again to clear everything','再点一次即清除全部'],
    'Marcações zeradas.':['Marks cleared.','标记已清除。'],
    'Com material':['With material','有物料'],
    'Sem código':['No code','无编码'],
    'Vazio e sem código':['Empty, no code','空，无编码'],
    'Não colocado no sistema':['Not in the system','未录入系统'],
    'Imprimir mapa da rua':['Print aisle map','打印巷道图'],
    'Vazio':['Empty','空'],
    'Vazios':['Empty','空'],
    'Não feito':['Not done','未检查'],
    'Não feitos':['Not done','未检查'],
    'Sem peso':['No weight','无重量'],
    'Conferir':['To check','待核对'],
    'galão':['canister','桶'],'galões':['canisters','桶'],
    'caixa':['box','箱'],'caixas':['boxes','箱'],
    'bombona':['drum','大桶'],'bombonas':['drums','大桶'],
    'posição':['position','位置'],'posições':['positions','位置'],
    'Andar {0}':['Level {0}','第 {0} 层'],
    'sem peso':['no weight','无重量'],
    'com peso':['with weight','有重量'],
    'Com peso':['With weight','有重量'],
    'conferir':['to check','待核对'],
    'endereço':['address','地址'],
    'Rua':['Aisle','巷道'],
    'Rua {0}':['Aisle {0}','{0} 号巷道'],
    'Carregando as ruas…':['Loading aisles…','正在加载巷道…'],
    'As ruas não abrem nesta visualização. Abra o link do relatório entrando na sua conta do Claude.':['Aisles do not open in this view. Open the report link signed in to your Claude account.','此视图无法打开巷道。请登录 Claude 账户后打开报告链接。'],
    'Nenhuma rua ainda. Use "Importar planilha" abaixo.':['No aisles yet. Use "Import spreadsheet" below.','还没有巷道。请使用下方的“导入表格”。'],
    'Nenhuma rua cadastrada ainda.':['No aisles registered yet.','尚未登记任何巷道。'],
    '{0} ruas':['{0} aisles','{0} 条巷道'],
    '{0} rua':['{0} aisle','{0} 条巷道'],
    'O que cada cor quer dizer':['What each color means','颜色说明'],
    'Verde: colocado no sistema':['Green: entered in the system','绿色：已录入系统'],
    'Amarelo: material sem código no sistema':['Yellow: material without a code in the system','黄色：系统中无编码的物料'],
    'Azul: sem material dentro do galão':['Blue: no material inside the bin','蓝色：料盒内没有物料'],
    'Cinza: não colocado no sistema':['Grey: not in the system yet','灰色：尚未录入系统'],
    'Bolinha vermelha: conferir o código':['Red dot: check the code','红点：需核对编码'],
    'kg: com peso no sistema':['kg: weight recorded in the system','kg：系统中已有重量'],
    'Nada nesta situação.':['Nothing with this status.','没有此状态的项目。'],
    'Baixar planilha da rua':['Download aisle spreadsheet','下载巷道表格'],
    'Imprimir não feitos':['Print not done','打印未完成'],
    'O que imprimir?':['What to print?','打印哪些？'],
    'Marque as situações que devem sair na folha.':['Tick the statuses that should appear on the sheet.','勾选要打印在表上的状态。'],
    'Imprimir':['Print','打印'],
    'Marque pelo menos uma opção.':['Tick at least one option.','请至少勾选一项。'],
    'para preencher à mão':['to fill in by hand','待手工填写'],
    'Baixar pelo site':['Download from the website','从网站下载'],
    'Aqui o Claude só deixa membros baixarem. Abra o site do Relatório: a mesma rua já vem aberta e o download funciona.':['Here Claude only lets members download. Open the Report website: the same aisle opens and the download works.','此处 Claude 只允许成员下载。请打开报告网站：同一巷道会自动打开，可以下载。'],
    'Abrir site':['Open website','打开网站'],
    'Preço no Protheus':['Protheus price','Protheus 价格'],
    'Euro':['Euro','欧元'],
    'por':['per','每'],
    'Nada para imprimir: todas as posições estão feitas.':['Nothing to print: every position is done.','没有可打印的：所有位置都已完成。'],
    'Galões não feitos para preencher à mão':['Positions not done, to fill in by hand','待手工填写的未完成位置'],
    '{0} posições para preencher · gerado em {1}':['{0} positions to fill in · generated on {1}','{0} 个待填写位置 · 生成于 {1}'],
    'Criar mais galões ou caixas':['Add more canisters or boxes','新增桶或箱'],
    'Planilhas':['Spreadsheets','表格'],
    'Exportar alterações':['Export changes','导出更改'],
    'Exportar alterações ({0})':['Export changes ({0})','导出更改（{0}）'],
    'Importar planilha':['Import spreadsheet','导入表格'],
    'Criar rua sem planilha':['Create aisle without a spreadsheet','不用表格新建巷道'],
    'Ver {0} itens adicionados ou editados':['See {0} added or edited items','查看 {0} 个新增或编辑的物料'],
    'Ver {0} item adicionado ou editado':['See {0} added or edited item','查看 {0} 个新增或编辑的物料'],
    'Endereço':['Address','地址'],
    'Endereços':['Addresses','地址'],
    'Posição':['Position','位置'],
    'Código':['Code','编码'],
    'Peso':['Weight','重量'],
    'Andamento dos {0}':['Progress: {0}','{0}进度'],
    'feito · {0} de {1}':['done · {0} of {1}','已完成 · {0}/{1}'],
    '{0} com material sem peso':['{0} with material but no weight','有物料但无重量的{0}'],
    '{0} para conferir (código na sua planilha, em branco no relatório)':['{0} to check (code in your spreadsheet, blank in the report)','待核对的{0}（表格中有编码，报告中为空）'],
    'Adicionar item':['Add item','添加物料'],
    'Na sua planilha de levantamento {0} abaixo, mas o relatório {1} aqui. Nada foi adicionado.':['Your survey spreadsheet {0} below, but the report {1} here. Nothing was added.','你的盘点表格中{0}如下，但报告此处{1}。未添加任何内容。'],
    'aparecem os códigos':['lists the codes','列有这些编码'],
    'aparece o código':['lists the code','列有此编码'],
    'não tinha':['did not have it','没有它'],
    'está em branco':['is blank','为空'],
    'Marcar como conferido':['Mark as checked','标记为已核对'],
    'Editado em {0}':['Edited {0}','编辑于 {0}'],
    'Adicionado em {0}':['Added {0}','添加于 {0}'],
    'Código obsoleto':['Obsolete code','编码已停用'],
    'Endereço não informado nesta rua':['No address given for this aisle','此巷道未提供地址'],
    'Endereço não informado':['No address given','未提供地址'],
    'Editar':['Edit','编辑'],
    'Remover':['Remove','删除'],
    '{0} marcado como vazio.':['{0} marked as empty.','{0}已标记为空。'],
    'Nenhum item aqui ainda.':['No items here yet.','此处暂无物料。'],
    'Desmarcar vazio':['Unmark empty','取消“空”标记'],
    'Marcar vazio':['Mark empty','标记为空'],
    '{0} posições · {1} itens · {2} com material · {3} sem código · {4} vazias · {5} não feitas · gerado em {6}':['{0} positions · {1} items · {2} with material · {3} no code · {4} empty · {5} not done · generated {6}','{0} 个位置 · {1} 个物料 · {2} 个有物料 · {3} 个无编码 · {4} 个空 · {5} 个未检查 · 生成于 {6}'],
    'Galão':['Position','位置'],
    'Descritivo':['Description','描述'],
    'Peso (kg)':['Weight (kg)','重量 (kg)'],
    'Situação':['Status','状态'],
    'Página &P de &N':['Page &P of &N','第 &P 页，共 &N 页'],
    /* pesquisa */
    'Pesquisar':['Search','搜索'],
    'Pesquisar item, código ou posição':['Search item, code or position','搜索物料、编码或位置'],
    'Limpar':['Clear','清除'],
    'Exemplos:':['Examples:','示例：'],
    'parafuso inox M6':['stainless screw M6','不锈钢 螺丝 M6'],
    'porca':['nut','螺母'],
    'prensa-cabo':['cable gland','电缆密封接头'],
    '{0} encontrados':['{0} found','找到 {0} 个'],
    '{0} encontrado':['{0} found','找到 {0} 个'],
    'itens':['items','物料'],
    'item':['item','物料'],
    'em {0} posições':['in {0} positions','分布在 {0} 个位置'],
    'em {0} posição':['in {0} position','分布在 {0} 个位置'],
    'Com o filtro: {0}':['Filtered by: {0}','筛选：{0}'],
    'Itens da posição {0}':['Items in position {0}','位置 {0} 的物料'],
    'Você digitou "{0}". Mostrando {1}.':['You typed "{0}". Showing {1}.','你输入了“{0}”，显示{1}。'],
    'Parecidos:':['Related:','相关：'],
    'Todas as ruas':['All aisles','全部巷道'],
    'Todos os andares':['All levels','全部楼层'],
    'Todo material':['Any material','全部材质'],
    'Ordenar: descritivo':['Sort: description','排序：描述'],
    'Ordenar: código':['Sort: code','排序：编码'],
    'Ordenar: rua':['Sort: aisle','排序：巷道'],
    'Ordenar: peso':['Sort: weight','排序：重量'],
    'Ordenar: mais posições':['Sort: most positions','排序：位置最多'],
    'Nada encontrado para "{0}".':['Nothing found for "{0}".','没有找到“{0}”。'],
    'Tente o nome do item (ex.: parafuso), parte do código ou uma posição (ex.: R07G05).':['Try the item name (e.g. screw), part of the code or a position (e.g. R07G05).','试试物料名称（如：螺丝）、部分编码或位置（如：R07G05）。'],
    'Nenhum com esses filtros.':['None with these filters.','没有符合筛选条件的结果。'],
    'Também citam "{0}" no descritivo ({1})':['Also mention "{0}" in the description ({1})','描述中也提到“{0}”（{1}）'],
    'Voltar à pesquisa':['Back to search','返回搜索'],
    'Container {0}':['Container {0}','{0} 号集装箱'],'alto':['top','高处'],'Consumo (área externa)':['Consumables (outdoor area)','耗材（室外区）'],
    '{0} containers':['{0} containers','{0} 个集装箱'],'{0} container':['{0} container','{0} 个集装箱'],'em {0} containers':['in {0} containers','在 {0} 个集装箱'],'em {0} container':['in {0} container','在 {0} 个集装箱'],
    'Itens nos containers':['Items in containers','集装箱内物品'],'Itens do container {0}':['Items in container {0}','{0} 号集装箱内物品'],'Ruas e containers':['Aisles and containers','货道和集装箱'],'Só containers':['Containers only','仅集装箱'],
    'Consulta de {0}':['Stock query of {0}','{0} 库存查询'],'container 30':['container 30','集装箱 30'],
    'Abrir {0}':['Open {0}','打开 {0}'],
    'Original:':['Original:','原文：'],
    'Peso unitário':['Unit weight','单件重量'],
    'Traduzir {0} descritivos novos':['Translate {0} new descriptions','翻译 {0} 条新描述'],
    'Traduzir {0} descritivo novo':['Translate {0} new description','翻译 {0} 条新描述'],
    'Traduzindo… {0} de {1}':['Translating… {0} of {1}','翻译中… {0}/{1}'],
    'sem tradução ainda':['not translated yet','尚未翻译'],
    'Inox':['Stainless steel','不锈钢'],'Aço carbono':['Carbon steel','碳钢'],'Latão':['Brass','黄铜'],'Alumínio':['Aluminum','铝'],'Nylon':['Nylon','尼龙'],'Poliamida':['Polyamide','聚酰胺'],'Silicone':['Silicone','硅胶'],'Borracha':['Rubber','橡胶'],'Cobre':['Copper','铜'],'Policarbonato':['Polycarbonate','聚碳酸酯'],'Ferro':['Iron','铁'],
    'Características':['Features','特征'],'Limpar filtros':['Clear filters','清除筛选'],'Ver ficha':['See details','查看详情'],
    '{0} posições':['{0} positions','{0} 个位置'],'{0} posição':['{0} position','{0} 个位置'],
    'Cabeça':['Head drive','头部槽型'],'Formato da cabeça':['Head shape','头型'],'Medida':['Size','规格'],'Comprimento':['Length','长度'],'Material':['Material','材质'],'Acabamento':['Finish','表面处理'],'Formato':['Type','类型'],'Tipo de rosca':['Thread type','螺纹类型'],'Corrente':['Current','电流'],'Polos':['Poles','极数'],'Posição (horas)':['Position (hours)','位置（钟点）'],'Proteção':['Protection','防护等级'],'Curva':['Curve','脱扣曲线'],'Cor':['Color','颜色'],'Faixa de cabo':['Cable range','电缆范围'],'Parte':['Part','部位'],'Linha':['Series','系列'],
    'Fechar':['Close','关闭'],'Sem informação':['No information','无信息'],'Saldo no sistema':['Stock in system','系统库存'],'Onde está':['Where it is','存放位置'],'Onde encontrar':['Where to find it','在哪里找到'],
    'Coluna {0}':['Column {0}','第 {0} 列'],'Lado direito':['Right side','右侧'],'Lado esquerdo':['Left side','左侧'],'Prateleira {0}':['Shelf {0}','第 {0} 层隔板'],
    'Também cadastrado em':['Also registered at','其他登记地址'],'Em pedido de compra':['On purchase order','采购中'],'Embarcado':['Shipped','已发运'],'Fabricante':['Manufacturer','制造商'],
    'O saldo é o total do código na Consulta de estoque de {0}; o sistema não informa a quantidade de cada endereço.':['Stock is the code total in the stock report of {0}; the system does not give the quantity per address.','库存为 {0} 库存查询中该编码的总数；系统不提供每个地址的数量。'],
    'Copiar código':['Copy code','复制编码'],'Código copiado.':['Code copied.','编码已复制。'],
    'Allen':['Allen (hex socket)','内六角'],'Phillips':['Phillips','十字'],'Fenda':['Slotted','一字'],'Torx':['Torx','梅花'],'Sextavado':['Hex','六角'],'Sextavada':['Hex','六角'],
    'Cilíndrica':['Cylindrical','圆柱头'],'Panela':['Pan','盘头'],'Abaulada':['Domed','圆头'],'Escareada':['Countersunk','沉头'],'Chata':['Flat','平头'],'Redonda':['Round','圆形'],
    'Autoatarraxante':['Self-tapping','自攻'],'Métrica':['Metric','公制'],'NPT':['NPT','NPT'],'PG':['PG','PG'],'BSP':['BSP','BSP'],
    'Bicromatizado':['Yellow zinc','彩锌'],'Zincado':['Zinc plated','镀锌'],'Galvanizado':['Galvanized','热镀锌'],'Niquelado':['Nickel plated','镀镍'],
    'Borboleta':['Wing','蝶形'],'Travante':['Lock','防松'],'Cega':['Cap (acorn)','盖形'],'Pressão':['Spring','弹簧'],'Dentada':['Toothed','齿形'],'Ondulada':['Wave','波形'],'Lisa':['Flat','平垫'],
    'Inox 304':['Stainless 304','304 不锈钢'],'Inox 316':['Stainless 316','316 不锈钢'],
    'Preto':['Black','黑色'],'Cinza':['Grey','灰色'],'Azul':['Blue','蓝色'],'Vermelho':['Red','红色'],'Amarelo':['Yellow','黄色'],'Branco':['White','白色'],'Verde':['Green','绿色'],'Laranja':['Orange','橙色'],
    'Superior':['Upper','上部'],'Não informado':['Not given','未提供'],'Fabricante não informado':['Manufacturer not given','未提供制造商'],'Real':['Brazilian real','巴西雷亚尔'],'Dólar':['US dollar','美元'],'Yuan':['Chinese yuan','人民币'],'Moeda a definir':['Currency to be defined','币种待定'],'Filtrar por características e fabricante':['Filter by features and manufacturer','按特征和制造商筛选'],'Inferior':['Lower','下部'],'Externa':['Outer','外部'],'Interna':['Inner','内部']
  };
  /* Mensagens das telas do dono (formulários, avisos): frases inteiras pelo dicionário, as com nome/código por padrão */
  var I18F={
    'Espaço do relatório cheio.':['Report storage is full.','报告存储空间已满。'],
    'Sem permissão para salvar.':['No permission to save.','没有保存权限。'],
    'Não foi possível salvar. Verifique a internet e tente de novo.':['Could not save. Check the internet and try again.','无法保存。请检查网络后重试。'],
    'Galão (G)':['Canister (G)','桶 (G)'],'Caixa (C)':['Box (C)','箱 (C)'],'Bombona (B)':['Drum (B)','大桶 (B)'],
    'Salvar':['Save','保存'],'Criar':['Create','创建'],'Conferido':['Checked','已核对'],'Substituir':['Replace','替换'],'Importar':['Import','导入'],
    'Código (sem código: SEM CODIGO)':['Code (no code: SEM CODIGO)','编码（无编码填：SEM CODIGO）'],
    'Descrição (opcional)':['Description (optional)','描述（可选）'],
    'Peso unitário em gramas (opcional)':['Unit weight in grams (optional)','单件重量，单位克（可选）'],
    'Rua (número)':['Aisle (number)','巷道（编号）'],'Andar':['Level','层'],'Tipo':['Type','类型'],'Quantidade':['Quantity','数量'],'Ir até o nº':['Go up to no.','编号到'],
    'Andar 1 (A1)':['Level 1 (A1)','第 1 层 (A1)'],'Andar 2 (A2)':['Level 2 (A2)','第 2 层 (A2)'],
    'Digite o código do item.':['Type the item code.','请输入物料编码。'],
    'Peso inválido. Use só números, ex.: 720 ou 0,5.':['Invalid weight. Use numbers only, e.g. 720 or 0,5.','重量无效。只能填数字，例如 720 或 0,5。'],
    'Use só números, ex.: 720 ou 0,5':['Use numbers only, e.g. 720 or 0,5','只能填数字，例如 720 或 0,5'],
    'Digite o número da rua.':['Type the aisle number.','请输入巷道编号。'],
    'Quantidade entre 1 e 999.':['Quantity between 1 and 999.','数量须在 1 到 999 之间。'],
    'Essa rua já existe. Para criar caixas ou galões nela, use "Criar mais galões ou caixas".':['This aisle already exists. To add boxes or canisters to it, use "Add more canisters or boxes".','该巷道已存在。如需新增箱或桶，请使用“新增桶或箱”。'],
    'O máximo é 999.':['The maximum is 999.','最大为 999。'],
    'Item atualizado.':['Item updated.','物料已更新。'],'Item adicionado.':['Item added.','物料已添加。'],'Item removido.':['Item removed.','物料已删除。'],
    'Vazio desmarcado.':['Empty mark removed.','已取消“空”标记。'],
    'Lendo a planilha…':['Reading the spreadsheet…','正在读取表格…'],
    'Não consegui ler esta planilha.':['Could not read this spreadsheet.','无法读取此表格。'],
    'Nenhuma alteração para exportar.':['No changes to export.','没有可导出的更改。'],
    'Planilha pronta.':['Spreadsheet ready.','表格已生成。'],
    'Não foi possível salvar a planilha.':['Could not save the spreadsheet.','无法保存表格。'],
    'Não foi possível gerar a planilha.':['Could not create the spreadsheet.','无法生成表格。'],
    'Escolha uma rua.':['Choose an aisle.','请选择巷道。'],
    'Não consegui abrir o leitor de planilhas.':['Could not open the spreadsheet reader.','无法打开表格读取器。'],
    'Sem internet para abrir o leitor de planilhas.':['No internet to open the spreadsheet reader.','没有网络，无法打开表格读取器。'],
    'Não consegui abrir o gerador de planilhas.':['Could not open the spreadsheet generator.','无法打开表格生成器。'],
    'Sem internet para gerar a planilha.':['No internet to create the spreadsheet.','没有网络，无法生成表格。'],
    'Não achei o endereço na planilha (ex.: "Endereço: r07a1").':['Address not found in the spreadsheet (e.g. "Endereço: r07a1").','表格中找不到地址（例如 "Endereço: r07a1"）。'],
    'Não achei as colunas "Sequencia" e "Codigo".':['Columns "Sequencia" and "Codigo" not found.','找不到 "Sequencia" 和 "Codigo" 列。'],
    'A planilha não tem posições.':['The spreadsheet has no positions.','表格中没有位置。'],
    'Planilha grande demais para uma rua.':['Spreadsheet too large for one aisle.','表格太大，超出一个巷道。'],
    'Ele também sai da planilha de alterações.':['It also leaves the changes spreadsheet.','它也会从更改表格中移除。'],
    'O item sai desta posição.':['The item leaves this position.','该物料将从此位置移除。'],
    'A marca "Conferir" sai desta posição. Os itens não mudam.':['The "To check" mark leaves this position. Items do not change.','此位置的“待核对”标记将被移除，物料不变。'],
    'Vazio → Não feito':['Empty → Not done','空 → 未检查'],
    'Todos os descritivos já estão traduzidos.':['All descriptions are already translated.','所有描述均已翻译。'],
    'Tradução automática indisponível aqui.':['Automatic translation is not available here.','此处无法使用自动翻译。'],
    'A tradução parou. Tente de novo mais tarde.':['Translation stopped. Try again later.','翻译已中断，请稍后再试。'],
    'Descritivos traduzidos.':['Descriptions translated.','描述已翻译。']
  };
  var TXP=[
    [/^Editar item · (.+)$/,'Edit item · $1','编辑物料 · $1'],
    [/^Adicionar item · (.+)$/,'Add item · $1','添加物料 · $1'],
    [/^Remover (\S+) de (\S+)\?$/,'Remove $1 from $2?','从 $2 删除 $1？'],
    [/^Marcar (\S+) como conferido\?$/,'Mark $1 as checked?','将 $1 标记为已核对？'],
    [/^(\S+) conferido\.$/,'$1 checked.','$1 已核对。'],
    [/^Desmarcar (\S+) como vazio\?$/,'Unmark $1 as empty?','取消 $1 的“空”标记？'],
    [/^Marcar (\S+) como vazio\?$/,'Mark $1 as empty?','将 $1 标记为空？'],
    [/^(\S+) marcado como vazio\.$/,'$1 marked as empty.','$1 已标记为空。'],
    [/ → Vazio/g,' → Empty',' → 空'],
    [/Os (\d+) itens daqui serão removidos\./,'The $1 items here will be removed.','此处的 $1 个物料将被删除。'],
    [/O item daqui será removido\./,'The item here will be removed.','此处的物料将被删除。'],
    [/^(\S+) importada\.$/,'$1 imported.','$1 已导入。'],
    [/^(\S+) criada\.$/,'$1 created.','$1 已创建。'],
    [/^Substituir (\S+)\?$/,'Replace $1?','替换 $1？'],
    [/^Importar (\S+)\?$/,'Import $1?','导入 $1？'],
    [/\((\d+) com material\)/g,'($1 with material)','（$1 个有物料）'],
    [/ A rua atual será trocada por esta planilha\./,' The current aisle will be replaced by this spreadsheet.','当前巷道将被此表格替换。'],
    [/ As (\d+) alterações que você fez nesta rua serão apagadas; exporte antes se precisar\./,' The $1 changes you made in this aisle will be deleted; export first if needed.','你在此巷道做的 $1 处更改将被删除；如有需要请先导出。'],
    [/ A alteração que você fez nesta rua será apagada; exporte antes se precisar\./,' The change you made in this aisle will be deleted; export first if needed.','你在此巷道做的更改将被删除；如有需要请先导出。'],
    [/^Criar mais em (\S+)$/,'Add more in $1','在 $1 新增'],
    [/^Digite um número maior que (\d+)\.$/,'Type a number greater than $1.','请输入大于 $1 的数字。'],
    [/^Agora vai até (\S+)\.$/,'Now goes up to $1.','现在编号到 $1。'],
    [/^Hoje vai até (\S+)\.$/,'Currently goes up to $1.','目前编号到 $1。'],
    [/^Esta rua ainda não tem (.+)\.$/,function(m,a){return 'This aisle has no '+tl(a)+' yet.'},function(m,a){return '此巷道还没有'+tl(a)+'。'}],
    [/^Na planilha: (.+)$/,'In the spreadsheet: $1','表格中：$1']
  ];
  var miss={};
  /* Etiquetas no Inventário: inglês e chinês */
  (function(){var T={"Imprimir etiqueta":["Print label","打印标签"],"Etiqueta do código":["Code label","编码标签"],"Etiqueta do endereço":["Location label","位置标签"],"Escreva o endereço para imprimir":["Type the location to print","输入位置后才能打印"],"Endereço":["Location","位置"],"Procurando a impressora…":["Looking for the printer…","正在查找打印机…"],"Sai na {0}, neste computador.":["Prints on {0}, on this computer.","在本电脑的 {0} 打印。"],"Vai para a Argox do almoxarifado.":["Goes to the warehouse Argox printer.","发送到仓库的 Argox 打印机。"],"Prévia da etiqueta":["Label preview","标签预览"],"Montando a prévia…":["Building the preview…","正在生成预览…"],"Quantidade":["Quantity","数量"],"Menos":["Less","减少"],"Mais":["More","增加"],"Enviando…":["Sending…","正在发送…"],"Imprimir":["Print","打印"],"Imprimir {0}":["Print {0}","打印 {0} 张"],"{0} etiquetas enviadas: {1}.":["{0} labels sent: {1}.","已发送 {0} 张标签：{1}。"],"Etiqueta enviada: {1}.":["Label sent: {1}.","标签已发送：{1}。"],"Etiqueta na fila da impressora: {0}.":["Label queued for the printer: {0}.","标签已进入打印队列：{0}。"],"Etiqueta impressa: {0}.":["Label printed: {0}.","标签已打印：{0}。"],"A impressora recusou a etiqueta. Confira se tem papel e está ligada.":["The printer refused the label. Check paper and power.","打印机拒绝了标签。请检查纸张和电源。"],"A etiqueta ainda não saiu. O PC da impressora está ligado?":["The label has not printed yet. Is the printer PC on?","标签尚未打印。打印机电脑开着吗？"],"Não consegui mandar a etiqueta. Tente de novo.":["Could not send the label. Try again.","无法发送标签，请重试。"],"Não consegui carregar as etiquetas. Confira a internet.":["Could not load labels. Check the internet.","无法加载标签，请检查网络。"],"Conectar impressora":["Connect printer","连接打印机"],"Trocar":["Change","更换"],"Neste computador":["On this computer","在本电脑"],"Ligada no almoxarifado":["On, in the warehouse","仓库打印机已开启"],"Desligada · vista {0}":["Off · last seen {0}","已关闭 · 最后在线 {0}"],"Nenhuma impressora conectada":["No printer connected","未连接打印机"],"A etiqueta fica na fila por 15 min.":["The label waits in the queue for 15 min.","标签会在队列中保留 15 分钟。"],"agora há pouco":["just now","刚刚"],"há {0} min":["{0} min ago","{0} 分钟前"],"há {0} h":["{0} h ago","{0} 小时前"],"há {0} dias":["{0} days ago","{0} 天前"],"Impressora deste computador":["Printer on this computer","本电脑的打印机"],"No celular a etiqueta sai na impressora do PC onde a Ponte está instalada. Instale a Ponte uma vez no PC da Argox e deixe esse PC ligado.":["On a phone, the label prints on the PC where the Bridge is installed. Install the Bridge once on the Argox PC and keep it on.","在手机上，标签会在安装了桥接程序的电脑上打印。请在 Argox 电脑上安装一次并保持开机。"],"Baixe os dois arquivos e deixe na mesma pasta:":["Download both files into the same folder:","下载这两个文件并放在同一文件夹："],"Dê dois cliques no instalar-ponte.bat. Ela abre sozinha quando o PC liga.":["Double-click instalar-ponte.bat. It starts by itself when the PC turns on.","双击 instalar-ponte.bat。电脑开机时会自动启动。"],"Se o navegador pedir acesso à rede local, clique em Permitir.":["If the browser asks for local network access, click Allow.","如果浏览器请求本地网络访问，请点击允许。"],"Procurar de novo":["Search again","重新查找"],"Não consegui montar a prévia.":["Could not build the preview.","无法生成预览。"],"Imprimir em":["Print on","打印到"],"Argox do almoxarifado":["Warehouse Argox","仓库 Argox"],"Impressora do celular":["Phone printer","手机打印机"],"Outra impressora":["Other printer","其他打印机"],"Desligada: o PC da Argox não está conectado.":["Off: the Argox PC is not connected.","已关闭：Argox 电脑未连接。"],"Abre a impressão do aparelho: escolha a impressora (Wi-Fi, Bluetooth ou do sistema) e o papel 80 x 26 mm.":["Opens the device's print screen: pick the printer (Wi-Fi, Bluetooth or system) and 80 x 26 mm paper.","打开设备的打印界面：选择打印机（Wi-Fi、蓝牙或系统打印机）和 80 x 26 mm 纸张。"],"Tentar de novo":["Try again","重试"]};for(var k in T)if(!I18[k])I18[k]=T[k]})();
  /* Inventário (espelho): textos em inglês e chinês */
  (function(){var T={"Inventário": ["Inventory", "盘点"], "Inventário das": ["Inventory of the", "盘点"], "Bombona azul": ["Blue drum", "蓝色桶"], "Bombona marrom": ["Brown drum", "棕色桶"], "Caixa vermelha": ["Red box", "红色箱"], "Caixa preta": ["Black box", "黑色箱"], "Caixa marrom": ["Brown box", "棕色箱"], "Galão azul": ["Blue jerrycan", "蓝色方桶"], "Sem recipiente": ["No container", "无容器"], "A conta deu {0}: não fecha em número inteiro. Confira o recipiente e o peso unitário.": ["The result is {0}: not a whole number. Check the container and the unit weight.", "计算结果为 {0}，不是整数。请检查容器和单件重量。"], "Abrindo a câmera…": ["Opening the camera…", "正在打开相机…"], "Andamento do inventário": ["Inventory progress", "盘点进度"], "Aponte para o Data Matrix do produto": ["Point at the product Data Matrix", "对准产品的 Data Matrix 码"], "Avulso": ["Loose", "散件"], "Avulso (sem rua)": ["Loose (no aisle)", "散件（无巷道）"], "Baixar planilha da R{0}": ["Download R{0} spreadsheet", "下载 R{0} 表格"], "Baixar planilha dos avulsos": ["Download loose items spreadsheet", "下载散件表格"], "Como contar": ["How to count", "盘点方式"], "Confere": ["Matches", "一致"], "Conferem": ["Match", "一致"], "Confirmadas": ["Confirmed", "已确认"], "Confirmar remoção": ["Confirm removal", "确认删除"], "Confirmar {0} {1}": ["Confirm {0} {1}", "确认 {0} {1}"], "Contado": ["Counted", "已盘点"], "Contados": ["Counted", "已盘点"], "Contagem avulsa": ["Loose count", "散件盘点"], "Contagem salva: {0} {1} {2}.": ["Count saved: {0} {1} {2}.", "已保存：{0} {1} {2}。"], "Contando como {0}": ["Counting as {0}", "盘点人：{0}"], "Contar": ["Count", "盘点"], "Pesquisar código ou descritivo": ["Search code or description", "搜索编码或描述"], "Contar {0} mesmo assim": ["Count {0} anyway", "仍然盘点 {0}"], "Câmera": ["Camera", "相机"], "Código ou Data Matrix": ["Code or Data Matrix", "编码或 Data Matrix"], "Código {0} não encontrado.": ["Code {0} not found.", "未找到编码 {0}。"], "Código {0} não está no relatório: digite o peso unitário.": ["Code {0} is not in the report: type the unit weight.", "编码 {0} 不在报告中：请输入单件重量。"], "Diferença": ["Difference", "差异"], "Diferença até agora": ["Difference so far", "目前差异"], "Digite ou leia o código": ["Type or scan the code", "输入或扫描编码"], "Nenhum avulso contado ainda. Leia ou digite um código acima.": ["Type or scan a code above to count without an aisle. The weight fills in; pick the container and weigh.", "在上方输入或扫描编码即可无巷道盘点。重量自动填入，选择容器后称重。"], "Divergente": ["Mismatch", "有差异"], "Divergentes": ["Mismatches", "有差异"], "Divergência confirmada": ["Confirmed mismatch", "差异已确认"], "Endereço nesta rua": ["Location in this aisle", "本巷道位置"], "Falta o peso unitário.": ["Unit weight missing.", "缺少单件重量。"], "Faltam {0} endereço(s) deste código para fechar com o Protheus.": ["{0} more location(s) of this code to count before comparing with Protheus.", "此编码还有 {0} 个位置未盘点，之后才能与 Protheus 对比。"], "Informe seu nome para registrar quem contou": ["Enter your name to record who counted", "输入姓名以记录盘点人"], "Inventário avulso": ["Loose inventory", "散件盘点"], "Inventário · Rua {0}": ["Inventory · Aisle {0}", "盘点 · 巷道 {0}"], "Ler Data Matrix": ["Scan Data Matrix", "扫描 Data Matrix"], "Ler com a câmera": ["Scan with the camera", "用相机扫描"], "Mostrando só: {0}.": ["Showing only: {0}.", "仅显示：{0}。"], "Na balança com {0}: {1} kg": ["On the scale with {0}: {1} kg", "连同{0}称重：{1} kg"], "Nada aqui com esse filtro.": ["Nothing here with this filter.", "此筛选下没有内容。"], "Não contado": ["Not counted", "未盘点"], "Não contados": ["Not counted", "未盘点"], "O nome sai na planilha ao lado de cada contagem.": ["The name appears in the spreadsheet next to each count.", "姓名会显示在表格中每条盘点旁。"], "Pesar": ["Weigh", "称重"], "Peso bruto inválido.": ["Invalid gross weight.", "毛重无效。"], "Peso bruto na balança (kg)": ["Gross weight on the scale (kg)", "秤上毛重 (kg)"], "Peso de 1 {0} (g)": ["Weight of 1 {0} (g)", "1 {0} 的重量 (g)"], "Peso líquido, sem recipiente": ["Net weight, no container", "净重，不含容器"], "Peso menor que a tara de {0} ({1} kg). Confira o recipiente.": ["Weight below the {0} tare ({1} kg). Check the container.", "重量低于{0}的皮重（{1} kg）。请检查容器。"], "Peso necessário": ["Weight needed", "所需重量"], "Peso unitário (g)": ["Unit weight (g)", "单件重量 (g)"], "Planilha da contagem": ["Count spreadsheet", "盘点表格"], "Por rua": ["By aisle", "按巷道"], "Protheus": ["Protheus", "Protheus"], "Quantidade contada ({0})": ["Counted quantity ({0})", "盘点数量 ({0})"], "Quantidade inválida.": ["Invalid quantity.", "数量无效。"], "Quem / quando": ["Who / when", "盘点人 / 时间"], "Quem está contando?": ["Who is counting?", "谁在盘点？"], "Recipiente (tara)": ["Container (tare)", "容器（皮重）"], "Rua {0} inteira (todos os andares): {1} posições contadas.": ["Whole aisle {0} (all levels): {1} positions counted.", "整条巷道 {0}（所有层）：已盘点 {1} 个位置。"], "Saldo no Protheus": ["Protheus balance", "Protheus 库存"], "Salvar contagem": ["Save count", "保存盘点"], "Salvar recontagem": ["Save recount", "保存复盘"], "Segure o código dentro do quadro.": ["Hold the code inside the frame.", "请将编码置于框内。"], "Sem descritivo no relatório": ["No description in the report", "报告中无描述"], "Digite o peso unitário para ver os kg.": ["No unit weight: cannot show the kg.", "无单件重量，无法显示公斤数。"], "Sem saldo do Protheus para este código.": ["No Protheus balance for this code.", "此编码无 Protheus 库存。"], "Seu nome (fica na planilha)": ["Your name (goes in the spreadsheet)", "您的姓名（显示在表格中）"], "Só quantidade": ["Quantity only", "仅数量"], "Os códigos avulsos com o saldo do Protheus.": ["All loose codes counted, with Protheus balance and difference.", "所有散件盘点编码，含 Protheus 库存和差异。"], "Total contado ({0} de {1} endereços)": ["Total counted ({0} of {1} locations)", "盘点合计（{1} 个位置中的 {0} 个）"], "confere com o Protheus": ["matches Protheus", "与 Protheus 一致"], "contado": ["counted", "已盘点"], "contado · {0} de {1}": ["counted · {0} of {1}", "已盘点 · {1} 中的 {0}"], "digitado": ["typed", "手动输入"], "divergente": ["mismatch", "有差异"], "divergência confirmada": ["confirmed mismatch", "差异已确认"], "do descritivo": ["from description", "来自描述"], "ex.: 35": ["e.g. 35", "例如 35"], "não contado": ["not counted", "未盘点"], "sem código": ["no code", "无编码"], "sem descritivo": ["no description", "无描述"], "sem peso no sistema": ["no weight in system: type it", "系统无重量：请输入"], "trocar": ["change", "更改"], "{0} para contar": ["{0} with a code to count", "{0} 个有编码待盘点"], "{0} códigos · {1} com diferença · gerado em {2}": ["{0} codes · {1} with difference · created {2}", "{0} 个编码 · {1} 个有差异 · 生成于 {2}"], "{0} kg − {1} kg de tara = {2} kg ÷ {3} g": ["{0} kg − {1} kg tare = {2} kg ÷ {3} g", "{0} kg − 皮重 {1} kg = {2} kg ÷ {3} g"], "{0} linhas · {1} contadas · {2} com diferença · gerado em {3}": ["{0} rows · {1} counted · {2} with difference · created {3}", "{0} 行 · 已盘点 {1} · {2} 个有差异 · 生成于 {3}"], "{0} não está na R{1}. Abri como avulso.": ["{0} is not in R{1}. Opened as loose.", "{0} 不在 R{1}，已按散件打开。"], "{0} removido dos avulsos.": ["{0} removed from loose items.", "{0} 已从散件中删除。"], "{0}ª contagem": ["Count #{0}", "第 {0} 次盘点"], "{0} contagens anteriores": ["{0} earlier counts", "之前 {0} 次盘点"], "{0} contagem anterior": ["{0} earlier count", "之前 {0} 次盘点"], "código contado": ["code counted", "个编码已盘点"], "códigos contados": ["codes counted", "个编码已盘点"], "Peso unit. (kg)": ["Unit wt. (kg)", "单重 (kg)"], "Recipiente": ["Container", "容器"], "Saldo Protheus": ["Protheus balance", "Protheus 库存"], "Dif. %": ["Diff. %", "差异 %"], "Contado por": ["Counted by", "盘点人"], "Data": ["Date", "日期"], "Contagens": ["Counts", "盘点次数"], "Un": ["Unit", "单位"], "Peso bruto (kg)": ["Gross weight (kg)", "毛重 (kg)"], "Endereço completo": ["Full location", "完整位置"], "Endereço (opcional)": ["Location (optional)", "位置（可选）"], "escolha um": ["pick one", "请选择"], "Toque para contar": ["Tap to count", "点击盘点"], "Código do {0}": ["Code for {0}", "{0} 的编码"], "Escreva o código do material que está neste galão.": ["Type the code of the material in this bin.", "输入此容器中物料的编码。"], "Continuar": ["Continue", "继续"], "Escolha o endereço completo.": ["Pick the full location.", "请选择完整位置。"], "ex.: R14A1C01EP01 ou R14A1G05": ["e.g. R14A1C01EP01 or R14A1G05", "例如 R14A1C01EP01 或 R14A1G05"]};for(var k in T)if(!I18[k])I18[k]=T[k]})();
  (function(){var T={"Trocar código":["Change code","更换编码"],"Código certo":["Correct code","正确编码"],"No lugar de {0}":["Instead of {0}","代替 {0}"]};for(var k in T)if(!I18[k])I18[k]=T[k]})();
  function tl(k){
    var s=k;
    if(LANG!=='pt'){var d=I18[k]||I18F[k];if(d)s=d[LI];else miss[k]=1}
    for(var i=1;i<arguments.length;i++)s=s.split('{'+(i-1)+'}').join(arguments[i]);
    return s;
  }
  function TL(k){return '<span data-i18n="'+esc(k)+'">'+esc(tl(k))+'</span>'}
  var tt=tl;
  function txl(m){
    m=String(m==null?'':m);if(LANG==='pt'||!m)return m;
    var d=I18F[m]||I18[m];if(d)return d[LI];
    var o=m;TXP.forEach(function(p){o=o.replace(p[0],p[1+LI])});return o;
  }
  /* Descritivo traduzido: tira o "PESO ..." e o "*ESTOQUE ..." do fim, traduz o miolo e devolve as pontas traduzidas */
  function trKey(d){return core(d).replace(/[\s,]*\*ESTOQ\w*\s*$/,'').trim()}
  function hasTr(d){var k=trKey(d);return !k||!!(state.tr&&state.tr[k])}
  function trD(d){
    d=String(d||'');if(LANG==='pt'||!d)return d;
    var x=state.tr&&state.tr[trKey(d)];if(!x)return d;
    var o=x[LI],pm=/\bPESO\b\s*(?:IA\b)?\s*:?\s*([\d.,]+\s*(?:KGS?|G)?)/i.exec(d),em=/\*?\s*ESTOQUE\b\s*:?\s*([\s\S]*)$/i.exec(d);
    if(pm)o+=LANG==='zh'?'，重量：'+pm[1].trim():', weight: '+pm[1].trim();
    if(em&&em[1].trim())o+=LANG==='zh'?' · 库存：'+em[1].trim():' · stock: '+em[1].trim();
    return o;
  }
  /* Bandeiras em SVG (3D no CSS): Brasil, China, Estados Unidos */
  function star(cx,cy,r,rot){var p=[];for(var i=0;i<10;i++){var a=(rot||0)+Math.PI*i/5-Math.PI/2,q=i%2?r*.382:r;p.push((cx+q*Math.cos(a)).toFixed(2)+','+(cy+q*Math.sin(a)).toFixed(2))}return '<polygon points="'+p.join(' ')+'"/>'}
  var FLAG={
    pt:'<svg viewBox="0 0 30 20" aria-hidden="true"><rect width="30" height="20" fill="#009b3a"/><path d="M15 2.4 27.2 10 15 17.6 2.8 10z" fill="#fedf00"/><circle cx="15" cy="10" r="4.7" fill="#002776"/><path d="M10.5 9.1c3-.9 6.4-.4 9 1.5" fill="none" stroke="#fff" stroke-width=".9"/><g fill="#fff"><circle cx="13.4" cy="11.6" r=".35"/><circle cx="15.2" cy="12.5" r=".35"/><circle cx="16.8" cy="11.4" r=".3"/><circle cx="14.4" cy="13.4" r=".3"/><circle cx="17.6" cy="12.8" r=".3"/></g></svg>',
    zh:'<svg viewBox="0 0 30 20" aria-hidden="true"><rect width="30" height="20" fill="#de2910"/><g fill="#ffde00">'+star(5,5,3)+star(10,2,1,.9)+star(12,4,1,.4)+star(12,7,1,0)+star(10,9,1,.9)+'</g></svg>',
    en:(function(){var s='<svg viewBox="0 0 30 20" aria-hidden="true"><rect width="30" height="20" fill="#fff"/><g fill="#b22234">';for(var i=0;i<13;i+=2)s+='<rect y="'+(i*20/13).toFixed(3)+'" width="30" height="'+(20/13).toFixed(3)+'"/>';s+='</g><rect width="12" height="'+(140/13).toFixed(3)+'" fill="#3c3b6e"/><g fill="#fff">';for(var r=0;r<5;r++)for(var c=0;c<(r%2?5:6);c++)s+='<circle cx="'+(1+c*2+(r%2)).toFixed(1)+'" cy="'+(1.1+r*2.1).toFixed(2)+'" r=".42"/>';return s+'</g></svg>'})()
  };
  var LNAME={pt:['Português','PT'],en:['English','EN'],zh:['中文','中']};
  function flagBtn(l){return '<button class="flag" type="button" data-lang="'+l+'" aria-pressed="'+(l===LANG)+'" title="'+LNAME[l][0]+'" lang="'+(l==='zh'?'zh-CN':l==='en'?'en':'pt-BR')+'"><span class="fl"><span class="fl-f">'+FLAG[l]+'</span></span><span class="fl-c">'+LNAME[l][1]+'</span></button>'}
  function setLang(l,btn){
    if(LANGS.indexOf(l)<0||l===LANG){if(btn)waveFlag(btn);return}
    LANG=l;LI=l==='zh'?1:0;LOC=LOCS[l];
    try{localStorage.setItem(LS+'-lang',l)}catch(e){}
    document.documentElement.lang=l==='zh'?'zh-CN':l==='en'?'en':'pt-BR';
    i18nMaps();
    [].forEach.call(document.querySelectorAll('[data-i18n]'),function(e){e.textContent=tl(e.dataset.i18n)});
    [].forEach.call(document.querySelectorAll('.flag'),function(b){b.setAttribute('aria-pressed',String(b.dataset.lang===l))});
    if(btn)waveFlag(btn);
    setSave(mode);if(tab==='ct')render();setTab(tab);sxLang();
    setTimeout(function(){if(tab!=='ct')render();sheetRender()},0);
  }
  function waveFlag(b){b.classList.remove('wave');requestAnimationFrame(function(){requestAnimationFrame(function(){b.classList.add('wave')})})}
  var SYM={
    ok:'<svg viewBox="0 0 16 16" aria-hidden="true"><path d="M3.2 8.6l3 3 6.4-7.2" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"/></svg>',
    no:'<svg viewBox="0 0 16 16" aria-hidden="true"><circle cx="8" cy="8" r="6.2" fill="none" stroke="currentColor" stroke-width="1.6"/><path d="M5 8h6" stroke="currentColor" stroke-width="2" stroke-linecap="round"/></svg>',
    todo:'<svg viewBox="0 0 16 16" aria-hidden="true"><circle cx="8" cy="8" r="6.2" fill="none" stroke="currentColor" stroke-width="1.6" stroke-dasharray="2.4 2.1"/></svg>'
  };
  function ic(k){return '<span class="ic ic-'+k+'">'+SYM[k]+'</span>'}
  var NAME0={ok:'Feito',no:'Não necessário',todo:'Pendente'},NAME={};
  var NAMEP0={ok:'Feitos',no:'Não necessários',todo:'Pendentes'},NAMEP={};
  var RN0,RNP0,KN0,RN={},RNP={},KN={};
  function i18nMaps(){Object.keys(NAME0).forEach(function(k){NAME[k]=tl(NAME0[k]);NAMEP[k]=tl(NAMEP0[k])});if(RN0){Object.keys(RN0).forEach(function(k){RN[k]=tl(RN0[k])});Object.keys(RNP0).forEach(function(k){RNP[k]=tl(RNP0[k])});Object.keys(KN0).forEach(function(k){KN[k]=[tl(KN0[k][0]),tl(KN0[k][1])]})}}
  i18nMaps();

  var IDS=[];for(var i=1;i<=80;i++){IDS.push('C'+String(i).padStart(2,'0'));if(i===52)IDS.push('C52A')}
  var TOTAL=IDS.length;
  function lane(id){return parseInt(id.slice(1),10)%2?'A1':'A2'}
  function addr(id){return 'EXT'+lane(id)+id+'0P00'}


  /* Estado embutido: JSON simples, ou 'z1:<bytes>:<base64 deflate>' (página menor, cabe no limite do salvamento) */
  function readState(s){s=(s||'').trim();if(s.slice(0,3)!=='z1:')return JSON.parse(s);
    var p=s.indexOf(':',3),n=parseInt(s.slice(3,p),10),bin=atob(s.slice(p+1)),u=new Uint8Array(bin.length);
    for(var i=0;i<bin.length;i++)u[i]=bin.charCodeAt(i);
    var o=new Uint8Array(n);TINF(u,o);return JSON.parse(new TextDecoder().decode(o))}
  var state;try{state=readState(document.getElementById('state').textContent)}catch(e){state={}}
  if(!state||typeof state.c!=='object')state={v:1,c:{}};
  var ro=true;
  var local=null;try{local=JSON.parse(localStorage.getItem(LS)||'null')}catch(e){}
  var unsaved=false;
  if(local&&local.c){IDS.forEach(function(id){var l=local.c[id],p=state.c[id];if(l&&(!p||l.t>p.t)){state.c[id]=l;unsaved=true}})}
  if(!state.ru||typeof state.ru!=='object')state.ru={};
  /* Ruas apagadas (caio): não voltam pela cópia local do navegador */
  var RDEL=['R12A1'];RDEL.forEach(function(k){delete state.ru[k]});
  if(local&&local.ru&&typeof local.ru==='object'){Object.keys(local.ru).forEach(function(k){var l=local.ru[k],q=state.ru[k];if(RDEL.indexOf(k)>=0){delete local.ru[k];return}if(l&&(!q||(l.t||0)>(q.t||0))){state.ru[k]=l;unsaved=true}})}
  /* caio (04/12): galões sem letra que não existem mais (G25 e G26 da R04 A2 saíram; G25A, G26B... continuam). O Protheus não recria. */
  var GOFF={R04A2:['G25','G26']};
  function goffClean(){Object.keys(GOFF).forEach(function(r){var d=state.ru[r];if(d&&d.g)GOFF[r].forEach(function(k){delete d.g[k]})})}
  goffClean();
  function st(id){return (state.c[id]&&state.c[id].s)||'todo'}

  var brush='ok',filter='all';
  try{var b=localStorage.getItem(LS+'-brush');if(b==='ok'||b==='no')brush=b}catch(e){}

  var app=document.getElementById('app');
  function h(html){var d=document.createElement('div');d.innerHTML=html;return d.firstElementChild}
  function $(id){return document.getElementById(id)}

  var CX='<div class="cx" aria-hidden="true"><div class="cx-scene"><i class="cx-pad"><i class="cx-ring"></i></i><div class="cx-gspin"><i class="cx-gnd"><i class="cx-shd"></i></i></div><div class="cx-float"><div class="cx-spin"><div class="cx-f cx-b"></div><div class="cx-f cx-t"></div><div class="cx-f cx-s1"><div class="cx-lbl"><svg class="cx-lm" viewBox="0 0 100 100"><g transform="translate(14.64 14.64) scale(0.71) rotate(45 50 50)" fill="#eef3fa"><rect x="3" y="3" width="58" height="28" rx="7"/><rect x="67" y="3" width="30" height="58" rx="7"/><rect x="39" y="69" width="58" height="28" rx="7"/><rect x="3" y="39" width="30" height="58" rx="7"/><rect x="43" y="43" width="14" height="14" rx="3" fill="#ff6a1f"/></g></svg><svg class="cx-lw" viewBox="0 0 521 101"><g fill="none" stroke="#eef3fa" stroke-width="13" stroke-linecap="round" stroke-linejoin="round"><path d="M49.67 20.48 A22 22 0 1 0 29 50 A22 22 0 1 1 8.33 79.52"/><path d="M126.55 45.6 A29 29 0 1 0 126.55 84.4"/><path d="M212 65 A29 29 0 1 0 154 65 A29 29 0 1 0 212 65 M212 36 V94"/><path d="M239 94 V36 M239 61 A25 25 0 0 1 289 61 V94"/><path d="M318 6 V94 H356"/><path d="M514 65 A29 29 0 1 0 456 65 A29 29 0 1 0 514 65 M514 36 V104 A29 26 0 0 1 459 116"/><path d="M403 34 L434 65 L403 96 L372 65 Z" stroke="#ff6a1f"/></g><rect x="397.5" y="59.5" width="11" height="11" rx="2" fill="#ff6a1f" transform="rotate(45 403 65)"/></svg></div><div class="cx-cd">SCLU 052A 7<br>22G1</div><i class="cx-sh"></i></div><div class="cx-f cx-s2"><div class="cx-lbl"><svg class="cx-lm" viewBox="0 0 100 100"><g transform="translate(14.64 14.64) scale(0.71) rotate(45 50 50)" fill="#eef3fa"><rect x="3" y="3" width="58" height="28" rx="7"/><rect x="67" y="3" width="30" height="58" rx="7"/><rect x="39" y="69" width="58" height="28" rx="7"/><rect x="3" y="39" width="30" height="58" rx="7"/><rect x="43" y="43" width="14" height="14" rx="3" fill="#ff6a1f"/></g></svg><svg class="cx-lw" viewBox="0 0 521 101"><g fill="none" stroke="#eef3fa" stroke-width="13" stroke-linecap="round" stroke-linejoin="round"><path d="M49.67 20.48 A22 22 0 1 0 29 50 A22 22 0 1 1 8.33 79.52"/><path d="M126.55 45.6 A29 29 0 1 0 126.55 84.4"/><path d="M212 65 A29 29 0 1 0 154 65 A29 29 0 1 0 212 65 M212 36 V94"/><path d="M239 94 V36 M239 61 A25 25 0 0 1 289 61 V94"/><path d="M318 6 V94 H356"/><path d="M514 65 A29 29 0 1 0 456 65 A29 29 0 1 0 514 65 M514 36 V104 A29 26 0 0 1 459 116"/><path d="M403 34 L434 65 L403 96 L372 65 Z" stroke="#ff6a1f"/></g><rect x="397.5" y="59.5" width="11" height="11" rx="2" fill="#ff6a1f" transform="rotate(45 403 65)"/></svg></div><div class="cx-cd">SCLU 052A 7<br>22G1</div><i class="cx-sh"></i></div><div class="cx-f cx-e2"><i class="cx-sh"></i></div>'+cxIn()+'<div class="cx-f cx-e1"><i class="cx-d cx-dl"><i class="cx-sh"></i></i><i class="cx-d cx-dr"><i class="cx-sh"></i></i></div><i class="cx-scan"></i></div></div></div></div>';
  var IUS='<svg viewBox="0 0 20 20" aria-hidden="true"><path d="M16.4 8.6L18.5 8.9L18.5 11.1L16.4 11.4L15.6 13.5L16.8 15.3L15.3 16.8L13.5 15.6L11.4 16.4L11.1 18.5L8.9 18.5L8.6 16.4L6.5 15.6L4.7 16.8L3.2 15.3L4.4 13.5L3.6 11.4L1.5 11.1L1.5 8.9L3.6 8.6L4.4 6.5L3.2 4.7L4.7 3.2L6.5 4.4L8.6 3.6L8.9 1.5L11.1 1.5L11.4 3.6L13.5 4.4L15.3 3.2L16.8 4.7L15.6 6.5Z" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linejoin="round"/><circle cx="10" cy="10" r="2.6" fill="none" stroke="currentColor" stroke-width="1.5"/></svg>';
  var ICT='<svg viewBox="0 0 20 20" aria-hidden="true"><rect x="1.8" y="5" width="16.4" height="10.6" rx="1.5" fill="none" stroke="currentColor" stroke-width="1.6"/><path d="M5.4 7.7v5.2M8.4 7.7v5.2M11.4 7.7v5.2M14.4 7.7v5.2" stroke="currentColor" stroke-width="1.4" stroke-linecap="round"/></svg>';
  var IINV='<svg viewBox="0 0 20 20" aria-hidden="true"><path d="M3.2 17.4h13.6l-1.6-7.6H4.8z" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linejoin="round"/><circle cx="10" cy="13.4" r="1.9" fill="none" stroke="currentColor" stroke-width="1.4"/><path d="M10 9.8V5.2M5.6 5.2h8.8" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"/></svg>',IRU='<svg viewBox="0 0 20 20" aria-hidden="true"><path d="M2.6 2.5v15M17.4 2.5v15M2.6 9.4h14.8M2.6 16.6h14.8" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"/><rect x="4.6" y="4.6" width="4.2" height="4" rx=".8" fill="currentColor"/><circle cx="12.4" cy="6.7" r="1.9" fill="currentColor"/><rect x="9.6" y="11.8" width="5.6" height="4" rx=".8" fill="currentColor"/></svg>';
  var XI='<svg viewBox="0 0 20 20" aria-hidden="true"><path d="M5.5 5.5l9 9M14.5 5.5l-9 9" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/></svg>';
  /* Aberto pela aba Stoq do ScanLog: link de volta (o voltar do celular não sai do Stoq) */
  var VOLTA=typeof window.STOQ_VOLTAR==='string'&&/^\.\.\/$/.test(window.STOQ_VOLTAR)?'<a class="volta" href="'+window.STOQ_VOLTAR+'" aria-label="Voltar ao ScanLog"><svg viewBox="0 0 16 16" aria-hidden="true"><path d="M10 3.5 5.5 8l4.5 4.5" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/></svg><span>ScanLog</span></a>':'';
  app.appendChild(h('<header class="top"><div class="top-bar">'+VOLTA+'<div class="brand" role="img" aria-label="Stoq">'
    +'<svg class="brand-mark" viewBox="0 0 48 48" aria-hidden="true"><g fill="currentColor"><rect x="3" y="13" width="42" height="3"/><rect x="3" y="28" width="42" height="3"/><rect x="3" y="43" width="42" height="3"/><rect x="5" y="4" width="11" height="9" rx="1.5"/><rect x="18.5" y="4" width="11" height="9" rx="1.5"/><rect x="32" y="4" width="11" height="9" rx="1.5"/><rect x="5" y="19" width="11" height="9" rx="1.5"/><rect x="32" y="19" width="11" height="9" rx="1.5"/><rect x="5" y="34" width="11" height="9" rx="1.5"/><rect x="18.5" y="34" width="11" height="9" rx="1.5"/></g><rect x="18.5" y="19" width="11" height="9" rx="1.5" fill="var(--accent)"/></svg>'
    +'<span class="brand-word"><b>Stoq</b><small>LCA Solutions</small></span>'
    +'</div><div class="lang" id="lang" role="group" aria-label="Idioma / Language / 语言">'+LANGS.map(flagBtn).join('')+'</div><span class="save" id="save" data-k="loading"><i></i><span>'+tl('Carregando…')+'</span></span></div>'
    +'<h1 class="ttl"><span class="ttl-a">Relatório dos</span><span class="ttl-b"><span class="ttl-w">Containers</span></span></h1>'
    +'<p class="meta" id="meta"><span id="upd"></span><span id="esp"></span></p>'
    +'<div class="stage" id="stage" data-t="ct"><div class="sc sc-ct">'+CX+'</div><div class="sc sc-ru"><div class="rk" id="rk"></div></div><div class="sc sc-us"><svg class="us-g" viewBox="0 0 200 140" aria-hidden="true"><defs><radialGradient id="usSt"><stop offset="0" stop-color="#fff"/><stop offset=".6" stop-color="#d3d9dd"/><stop offset="1" stop-color="#8f98a0"/></radialGradient><radialGradient id="usSt2"><stop offset="0" stop-color="#f1f3f5"/><stop offset="1" stop-color="#b3bbc1"/></radialGradient><radialGradient id="usOr"><stop offset="0" stop-color="#ffb27a"/><stop offset=".6" stop-color="#ee6a1c"/><stop offset="1" stop-color="#a93f09"/></radialGradient><radialGradient id="usOr2"><stop offset="0" stop-color="#ffa569"/><stop offset="1" stop-color="#d5560f"/></radialGradient><radialGradient id="usHole"><stop offset="0" stop-color="#1b2024"/><stop offset="1" stop-color="#454d54"/></radialGradient><radialGradient id="usHub"><stop offset="0" stop-color="#fff"/><stop offset="1" stop-color="#7f8890"/></radialGradient></defs><g transform="translate(69.5 87.0)"><g class="us-r1"><path d="M33.6 -26.0L41.9 -28.1L45.3 -22.3L39.3 -16.1L41.6 -8.8L50.0 -7.2L50.5 -0.4L42.4 2.5L41.3 10.1L48.1 15.2L45.7 21.6L37.1 20.7L32.8 27.0L36.8 34.6L31.8 39.2L24.5 34.8L17.9 38.6L18.1 47.1L11.6 49.1L7.0 41.9L-0.6 42.5L-4.2 50.3L-10.9 49.3L-11.9 40.8L-19.0 38.0L-25.6 43.5L-31.2 39.7L-28.4 31.6L-33.6 26.0L-41.9 28.1L-45.3 22.3L-39.3 16.1L-41.6 8.8L-50.0 7.2L-50.5 0.4L-42.4 -2.5L-41.3 -10.1L-48.1 -15.2L-45.7 -21.6L-37.1 -20.7L-32.8 -27.0L-36.8 -34.6L-31.8 -39.2L-24.5 -34.8L-17.9 -38.6L-18.1 -47.1L-11.6 -49.1L-7.0 -41.9L0.6 -42.5L4.2 -50.3L10.9 -49.3L11.9 -40.8L19.0 -38.0L25.6 -43.5L31.2 -39.7L28.4 -31.6Z" fill="#000" opacity=".2"/></g></g><g transform="translate(136.2 48.5)"><g class="us-r2"><path d="M-12.2 23.0L-19.0 28.2L-24.5 23.6L-20.5 16.0L-24.1 9.7L-32.7 9.4L-33.9 2.4L-26.0 -0.9L-24.7 -8.0L-31.1 -13.8L-27.5 -20.0L-19.3 -17.4L-13.8 -22.0L-14.9 -30.6L-8.2 -33.0L-3.6 -25.7L3.6 -25.7L8.2 -33.0L14.9 -30.6L13.8 -22.0L19.3 -17.4L27.5 -20.0L31.1 -13.8L24.7 -8.0L26.0 -0.9L33.9 2.4L32.7 9.4L24.1 9.7L20.5 16.0L24.5 23.6L19.0 28.2L12.2 23.0L5.4 25.4L3.6 33.8L-3.6 33.8L-5.4 25.4Z" fill="#000" opacity=".2"/></g></g><g transform="translate(66.0 82.0)"><g class="us-r1"><path d="M33.6 -26.0L41.9 -28.1L45.3 -22.3L39.3 -16.1L41.6 -8.8L50.0 -7.2L50.5 -0.4L42.4 2.5L41.3 10.1L48.1 15.2L45.7 21.6L37.1 20.7L32.8 27.0L36.8 34.6L31.8 39.2L24.5 34.8L17.9 38.6L18.1 47.1L11.6 49.1L7.0 41.9L-0.6 42.5L-4.2 50.3L-10.9 49.3L-11.9 40.8L-19.0 38.0L-25.6 43.5L-31.2 39.7L-28.4 31.6L-33.6 26.0L-41.9 28.1L-45.3 22.3L-39.3 16.1L-41.6 8.8L-50.0 7.2L-50.5 0.4L-42.4 -2.5L-41.3 -10.1L-48.1 -15.2L-45.7 -21.6L-37.1 -20.7L-32.8 -27.0L-36.8 -34.6L-31.8 -39.2L-24.5 -34.8L-17.9 -38.6L-18.1 -47.1L-11.6 -49.1L-7.0 -41.9L0.6 -42.5L4.2 -50.3L10.9 -49.3L11.9 -40.8L19.0 -38.0L25.6 -43.5L31.2 -39.7L28.4 -31.6Z" fill="url(#usSt)" stroke="#2a3035" stroke-width="1.4" stroke-linejoin="round"/><circle r="39.5" fill="none" stroke="rgba(255,255,255,.6)" stroke-width="1.2"/><circle r="36.0" fill="url(#usSt2)" stroke="#4d565d" stroke-width="1"/><circle cx="27.0" cy="0.0" r="7.5" fill="url(#usHole)" stroke="rgba(255,255,255,.55)" stroke-width=".9"/><circle cx="8.3" cy="25.7" r="7.5" fill="url(#usHole)" stroke="rgba(255,255,255,.55)" stroke-width=".9"/><circle cx="-21.8" cy="15.9" r="7.5" fill="url(#usHole)" stroke="rgba(255,255,255,.55)" stroke-width=".9"/><circle cx="-21.8" cy="-15.9" r="7.5" fill="url(#usHole)" stroke="rgba(255,255,255,.55)" stroke-width=".9"/><circle cx="8.3" cy="-25.7" r="7.5" fill="url(#usHole)" stroke="rgba(255,255,255,.55)" stroke-width=".9"/><circle r="11" fill="url(#usHub)" stroke="#2a3035" stroke-width="1.3"/><path d="M6.1 0L3.0 5.3L-3.0 5.3L-6.1 0L-3.0 -5.3L3.0 -5.3Z" fill="#cfd5da" stroke="#2a3035" stroke-width=".9"/><circle r="1.3" fill="#2a3035"/></g></g><g transform="translate(132.7 43.5)"><g class="us-r2"><path d="M-12.2 23.0L-19.0 28.2L-24.5 23.6L-20.5 16.0L-24.1 9.7L-32.7 9.4L-33.9 2.4L-26.0 -0.9L-24.7 -8.0L-31.1 -13.8L-27.5 -20.0L-19.3 -17.4L-13.8 -22.0L-14.9 -30.6L-8.2 -33.0L-3.6 -25.7L3.6 -25.7L8.2 -33.0L14.9 -30.6L13.8 -22.0L19.3 -17.4L27.5 -20.0L31.1 -13.8L24.7 -8.0L26.0 -0.9L33.9 2.4L32.7 9.4L24.1 9.7L20.5 16.0L24.5 23.6L19.0 28.2L12.2 23.0L5.4 25.4L3.6 33.8L-3.6 33.8L-5.4 25.4Z" fill="url(#usOr)" stroke="#2a3035" stroke-width="1.4" stroke-linejoin="round"/><circle r="23" fill="none" stroke="rgba(255,255,255,.6)" stroke-width="1.2"/><circle r="19.5" fill="url(#usOr2)" stroke="#4d565d" stroke-width="1"/><circle cx="16.0" cy="0.0" r="4.4" fill="url(#usHole)" stroke="rgba(255,255,255,.55)" stroke-width=".9"/><circle cx="-8.0" cy="13.9" r="4.4" fill="url(#usHole)" stroke="rgba(255,255,255,.55)" stroke-width=".9"/><circle cx="-8.0" cy="-13.9" r="4.4" fill="url(#usHole)" stroke="rgba(255,255,255,.55)" stroke-width=".9"/><circle r="7" fill="url(#usHub)" stroke="#2a3035" stroke-width="1.3"/><path d="M3.9 0L1.9 3.4L-1.9 3.4L-3.9 0L-1.9 -3.4L1.9 -3.4Z" fill="#cfd5da" stroke="#2a3035" stroke-width=".9"/><circle r="1.3" fill="#2a3035"/></g></g></svg></div></div>'
    +'<div class="tabs" role="tablist" aria-label="Relatórios"><button type="button" role="tab" data-tab="ct">'+ICT+TL('Containers')+'</button><button type="button" role="tab" data-tab="ru">'+IRU+TL('Ruas')+'</button><button type="button" role="tab" data-tab="us">'+IUS+TL('Usinagem')+'</button><button type="button" role="tab" data-tab="ml">'+IRU+'MACLED</button>'+(IVON?'<button type="button" role="tab" data-tab="inv">'+IINV+TL('Inventário')+'</button>':'')+'</div>'
    +'</header>'));

  (function(){var cx=app.querySelector('.cx');if(cx&&'IntersectionObserver' in window)new IntersectionObserver(function(e){cx.classList.toggle('cx-off',!e[e.length-1].isIntersecting)}).observe(cx)})();

  (function(){var sc=app.querySelector('.sc-us');if(!sc||!sc.animate||(window.matchMedia&&matchMedia('(prefers-reduced-motion: reduce)').matches))return;
    var an=[],raf=0,inV=true;
    function mk(q,d,to){[].forEach.call(sc.querySelectorAll(q),function(e){an.push(e.animate([{transform:'rotate(0deg)'},{transform:'rotate('+to+'deg)'}],{duration:d,iterations:Infinity}))})}
    mk('.us-r1',28000,360);mk('.us-r2',18000,-360);
    function rate(r){an.forEach(function(a){a.updatePlaybackRate(r)})}
    function run(){an.forEach(function(a){inV&&!document.hidden?a.play():a.pause()})}
    if(window.IntersectionObserver)new IntersectionObserver(function(e){inV=e[e.length-1].isIntersecting;run()}).observe(sc);
    document.addEventListener('visibilitychange',run);
    sc.addEventListener('click',function(){var t0=performance.now();cancelAnimationFrame(raf);sc.classList.remove('us-pop');void sc.offsetWidth;sc.classList.add('us-pop');
      (function f(now){var k=Math.min(1,(now-t0)/1600);rate(1+7*Math.pow(1-k,2));if(k<1)raf=requestAnimationFrame(f)})(t0)});
  })();
  var vct=h('<div class="view" id="v-ct"></div>');app.appendChild(vct);

  vct.appendChild(h('<section class="panel prog" aria-label="Andamento"><div class="prog-top"><h2 class="h2">'+TL('Andamento')+'</h2><p class="pct" id="pct"></p></div><div class="bar" aria-hidden="true"><i class="b-ok" id="b-ok"></i><i class="b-no" id="b-no"></i></div><div class="legend" role="group" aria-label="Filtrar por situação">'
    +['ok','no','todo'].map(function(k){return '<button class="lg" type="button" data-f="'+k+'" aria-pressed="false"><span class="lg-n">'+ic(k)+'<span id="n-'+k+'">0</span></span><span class="lg-t">'+TL(NAMEP0[k])+'</span></button>'}).join('')
    +'</div><p class="filter-note" id="fnote" hidden></p></section>'));

  var tool=h('<div class="tool" id="tool" hidden><span class="tool-l">'+TL('Marcar como')+'</span><div class="seg" role="group" aria-label="Marcar como">'
    +['ok','no','todo'].map(function(k){return '<button type="button" data-b="'+k+'" aria-pressed="false">'+ic(k)+TL(NAME0[k])+'</button>'}).join('')
    +'</div></div>');
  vct.appendChild(tool);

  var yard=h('<div class="yard"></div>'),tiles={},lanes=[];
  ['A1','A2'].forEach(function(L){
    var sec=h('<section class="lane" aria-label="Fileira '+L+'"><div class="lane-h"><h2>'+TL('Fileira')+' '+L+'</h2><span class="lane-s">'+TL(L==='A1'?'ímpares':'pares')+'</span><span class="lane-c" id="lc-'+L+'"></span></div><div class="grid"></div><p class="empty" hidden>'+TL('Nenhum container nesta situação.')+'</p></section>');
    var g=sec.querySelector('.grid');
    IDS.filter(function(id){return lane(id)===L}).forEach(function(id){
      var t=h('<button class="ct" type="button" data-id="'+id+'"><span class="ct-s"></span>'+id+'</button>');
      t.title=addr(id)+' - CT01';tiles[id]=t;g.appendChild(t);
    });
    lanes.push({L:L,grid:g,empty:sec.querySelector('.empty')});
    yard.appendChild(sec);
  });
  vct.appendChild(yard);

  vct.appendChild(h('<section class="panel sum" id="sum" aria-label="Resumo" hidden><h2 class="h2">'+TL('Resumo')+'</h2><dl><div><dt>'+ic('no')+TL('Não necessários')+'</dt><dd id="l-no"></dd></div><div><dt>'+ic('todo')+TL('Pendentes')+'</dt><dd id="l-todo"></dd></div></dl><div class="acts"><button class="btn" type="button" id="copy">'+TL('Copiar resumo')+'</button><span class="msg" id="msg" aria-live="polite"></span><button class="btn-link" type="button" id="reset" hidden>'+TL('Zerar marcações')+'</button></div><textarea class="copybox" id="copyBox" readonly hidden aria-label="Resumo para copiar"></textarea></section>'));

  /* Fita da barra de andamento: cada pedaço com um corte, menos os vazios */
  function bw(el,f){el.style.width=(f*100)+'%';el.classList.toggle('z',!f)}
  function fmtWhen(t){var d=new Date(t);function p(n){return String(n).padStart(2,'0')}return p(d.getDate())+'/'+p(d.getMonth()+1)+' '+tl('às')+' '+p(d.getHours())+':'+p(d.getMinutes())}

  function render(changed){
    var n={ok:0,no:0,todo:0},per={A1:{ok:0,no:0,todo:0},A2:{ok:0,no:0,todo:0}},lists={no:[],todo:[]},last=0;
    IDS.forEach(function(id){
      var s=st(id),t=tiles[id],c=state.c[id];n[s]++;per[lane(id)][s]++;if(lists[s])lists[s].push(id);
      if(c&&c.s!=='todo'&&c.t>last)last=c.t;
      if(t.dataset.s!==s){t.dataset.s=s;t.firstChild.innerHTML=s==='todo'?'':SYM[s];t.setAttribute('aria-label',id+', '+NAME[s])}
      t.hidden=!(filter==='all'||filter===s);
    });
    if(changed&&tiles[changed]){var c=tiles[changed];c.classList.remove('paint');void c.offsetWidth;c.classList.add('paint')}
    lanes.forEach(function(l){var any=[].some.call(l.grid.children,function(t){return !t.hidden});l.empty.hidden=any;var p=per[l.L];$('lc-'+l.L).textContent=tl('{0} feitos · {1} não nec. · {2} pend.',p.ok,p.no,p.todo)});
    var done=n.ok+n.no;
    $('pct').innerHTML='<b>'+Math.round(done/TOTAL*100)+'%</b><span>'+tl('resolvido · {0} de {1}',done,TOTAL)+'</span>';
    bw($('b-ok'),n.ok/TOTAL);bw($('b-no'),n.no/TOTAL);
    ['ok','no','todo'].forEach(function(k){$('n-'+k).textContent=n[k]});
    [].forEach.call(app.querySelectorAll('.lg'),function(b){b.setAttribute('aria-pressed',String(b.dataset.f===filter))});
    var fn=$('fnote');fn.hidden=filter==='all';if(filter!=='all')fn.innerHTML=esc(tl('Mostrando só {0}.',NAMEP[filter].toLowerCase()))+' <button type="button" id="showAll">'+tl('Mostrar todos')+'</button>';
    $('l-no').textContent=lists.no.length?lists.no.join(', '):tl('Nenhum');
    $('l-todo').textContent=lists.todo.length?lists.todo.join(', '):tl('Nenhum. Pátio concluído.');
    $('upd').textContent=ro?'':last?tl('Atualizado em {0}',fmtWhen(last)):tl('Nenhuma marcação ainda');
    tool.hidden=ro;$('reset').hidden=ro;$('sum').hidden=ro;
    app.classList.toggle('ro',ro);app.classList.toggle('edit',!ro);
    [].forEach.call(tool.querySelectorAll('[data-b]'),function(b){b.setAttribute('aria-pressed',String(b.dataset.b===brush))});
  }

  /* Salvamento: a página se republica com o estado embutido; só quem pode editar salva */
  var art=null,timer=null,busy=false,again=false,mode='loading';
  var SAVE={loading:'Carregando…',ok:'Salvo',pending:'Salvando em instantes…',saving:'Salvando…',view:'Somente visualização',conflict:'Atualizando com a versão mais nova…',error:'Falha ao salvar. Toque para tentar de novo'};
  function setSave(k,x){mode=k;var e=$('save');e.dataset.k=k;e.lastChild.textContent=tl(SAVE[k])+(x?' ['+x+']':'');e.style.whiteSpace=x?'normal':'';e.style.maxWidth=x?'min(92vw,520px)':'';e.style.height=x?'auto':''}
  function toRO(){ro=true;art=null;clearTimeout(timer);try{state=readState(document.getElementById('state').textContent)}catch(e){state={v:1,c:{}}}if(!state.c)state.c={};if(!state.ru)state.ru={};setSave('view');render();ruEdit=false;if(rdb){ruLoad();ruRender();sheetRender()}}
  function keepLocal(){try{localStorage.setItem(LS,JSON.stringify({c:state.c,ru:state.ru}))}catch(e){}}
  function buildDoc(payload){
    var rs=document.head.querySelector('style');
    var reset=rs?rs.textContent:':root{color-scheme:light;padding-top:env(safe-area-inset-top);padding-bottom:env(safe-area-inset-bottom)}body{margin:0;font:14px system-ui,sans-serif}img{max-width:100%}[hidden]{display:none!important}';
    var json=payload!=null?payload:JSON.stringify(state).replace(/</g,'\\u003c');
    return '<!doctype html><html><head><meta charset=utf8><meta name=viewport content="width=device-width,initial-scale=1,viewport-fit=cover"><style>'+reset+'</style></head><body>'
      +'<title>'+TITLE+'</title>\n<link rel="icon" type="image/svg+xml" href="data:image/svg+xml,%3Csvg%20xmlns%3D%22http%3A%2F%2Fwww.w3.org%2F2000%2Fsvg%22%20viewBox%3D%220%200%2032%2032%22%20xmlns%3Ac2pa%3D%22http%3A%2F%2Fc2pa.org%2Fmanifest%22%3E%3Crect%20width%3D%2232%22%20height%3D%2232%22%20rx%3D%227%22%20fill%3D%22%2316181B%22%2F%3E%3Cg%20fill%3D%22%23F4F3F0%22%3E%3Crect%20x%3D%225%22%20y%3D%2211%22%20width%3D%2222%22%20height%3D%222%22%2F%3E%3Crect%20x%3D%225%22%20y%3D%2219%22%20width%3D%2222%22%20height%3D%222%22%2F%3E%3Crect%20x%3D%225%22%20y%3D%2227%22%20width%3D%2222%22%20height%3D%222%22%2F%3E%3Crect%20x%3D%226%22%20y%3D%226%22%20width%3D%225%22%20height%3D%225%22%2F%3E%3Crect%20x%3D%2213.5%22%20y%3D%226%22%20width%3D%225%22%20height%3D%225%22%2F%3E%3Crect%20x%3D%2221%22%20y%3D%226%22%20width%3D%225%22%20height%3D%225%22%2F%3E%3Crect%20x%3D%226%22%20y%3D%2214%22%20width%3D%225%22%20height%3D%225%22%2F%3E%3Crect%20x%3D%2221%22%20y%3D%2214%22%20width%3D%225%22%20height%3D%225%22%2F%3E%3Crect%20x%3D%226%22%20y%3D%2222%22%20width%3D%225%22%20height%3D%225%22%2F%3E%3Crect%20x%3D%2213.5%22%20y%3D%2222%22%20width%3D%225%22%20height%3D%225%22%2F%3E%3C%2Fg%3E%3Crect%20x%3D%2213.5%22%20y%3D%2214%22%20width%3D%225%22%20height%3D%225%22%20fill%3D%22%23F26B1D%22%2F%3E%3Cmetadata%3E%3Cc2pa%3Amanifest%3EAAAWgmp1bWIAAAAeanVtZGMycGEAEQAQgAAAqgA4m3EDYzJwYQAAABZcanVtYgAAAEdqdW1kYzJtYQARABCAAACqADibcQN1cm46YzJwYTowZGM1MmU2Ni0wMjM2LTQwYTYtYmFhYS00NzZlZmI0NmM1M2IAAAADl2p1bWIAAAApanVtZGMyYXMAEQAQgAAAqgA4m3EDYzJwYS5hc3NlcnRpb25zAAAAALxqdW1iAAAARGp1bWRjYm9yABEAEIAAAKoAOJtxE2MycGEuaW5ncmVkaWVudC52MwAAAAAYYzJzaLlZJr1XoFL0qbBM223PRHwAAABwY2JvcqNpZGM6Zm9ybWF0bWltYWdlL3N2Zyt4bWxqaW5zdGFuY2VJRHgseG1wOmlpZDoyMzk5N2Q1ZS1mZTNiLTRhMjAtYjE4Mi01NmEyYmNmZmU0MDhscmVsYXRpb25zaGlwaHBhcmVudE9mAAAB4mp1bWIAAABBanVtZGNib3IAEQAQgAAAqgA4m3ETYzJwYS5hY3Rpb25zLnYyAAAAABhjMnNokIm2KnbaxaajwLhVyU4s2gAAAZljYm9yomdhY3Rpb25zgqJmYWN0aW9ua2MycGEub3BlbmVkanBhcmFtZXRlcnOha2luZ3JlZGllbnRzgaJjdXJseC1zZWxmI2p1bWJmPWMycGEuYXNzZXJ0aW9ucy9jMnBhLmluZ3JlZGllbnQudjNkaGFzaFgg561%2FGPH9lAu2R7MU0xdvhVB5mQmWERsS0i3lgS88vE2kZmFjdGlvbngdY29tLmFudGhyb3BpYy5jbGF1ZGUucHJvdmlkZWRqcGFyYW1ldGVyc6F4H2NvbS5hbnRocm9waWMub3JpZ2luLWNvbmZpZGVuY2VndW5rbm93bmtkZXNjcmlwdGlvbnhmQ2xhdWRlIHByb3ZpZGVkIHRoaXMgZmlsZSBhdCB0aGUgcmVxdWVzdCBvZiBhIHVzZXIgYW5kIG1heSBoYXZlIGNyZWF0ZWQgb3IgbW9kaWZpZWQgdGhlIGZpbGUgY29udGVudHMubXNvZnR3YXJlQWdlbnShZG5hbWVmQ2xhdWRlcmFsbEFjdGlvbnNJbmNsdWRlZPUAAADIanVtYgAAAEBqdW1kY2JvcgARABCAAACqADibcRNjMnBhLmhhc2guZGF0YQAAAAAYYzJzaH3RenVNwdYXq%2FM9qf2ahpcAAACAY2JvcqVjYWxnZnNoYTI1NmNwYWRMAAAAAAAAAAAAAAAAZGhhc2hYIEFZfhk6vKNfb51nTZpBub6%2FIvm9t7c1ocA30fs5K84JZG5hbWVuanVtYmYgbWFuaWZlc3RqZXhjbHVzaW9uc4GiZXN0YXJ0GQKiZmxlbmd0aBkeBAAAAj5qdW1iAAAAJ2p1bWRjMmNsABEAEIAAAKoAOJtxA2MycGEuY2xhaW0udjIAAAACD2Nib3KlY2FsZ2ZzaGEyNTZpc2lnbmF0dXJleE1zZWxmI2p1bWJmPS9jMnBhL3VybjpjMnBhOjBkYzUyZTY2LTAyMzYtNDBhNi1iYWFhLTQ3NmVmYjQ2YzUzYi9jMnBhLnNpZ25hdHVyZWppbnN0YW5jZUlEeCx4bXA6aWlkOmJiMTFkNzYyLTFiZDMtNDIxZS1iZDY1LWZjYzQ3NTBlZmRhNHJjcmVhdGVkX2Fzc2VydGlvbnODomN1cmx4LXNlbGYjanVtYmY9YzJwYS5hc3NlcnRpb25zL2MycGEuaW5ncmVkaWVudC52M2RoYXNoWCDnrX8Y8f2UC7ZHsxTTF2%2BFUHmZCZYRGxLSLeWBLzy8TaJjdXJseCpzZWxmI2p1bWJmPWMycGEuYXNzZXJ0aW9ucy9jMnBhLmFjdGlvbnMudjJkaGFzaFggX4A%2FrZ7WNXDY94vnaKeiAbfb81VOuttPEUpFryMW9tCiY3VybHgpc2VsZiNqdW1iZj1jMnBhLmFzc2VydGlvbnMvYzJwYS5oYXNoLmRhdGFkaGFzaFggK4yFw%2F0ahH56TtOBb5PvBrEcBHiLVT54gYpdyejQXuV0Y2xhaW1fZ2VuZXJhdG9yX2luZm%2BjZG5hbWVvQW50aHJvcGljIEZpbGVzZ3ZlcnNpb25lMS4wLjBrc3BlY1ZlcnNpb25lMi40LjAAABA4anVtYgAAAChqdW1kYzJjcwARABCAAACqADibcQNjMnBhLnNpZ25hdHVyZQAAABAIY2JvctKEWQISogEmGCFZAgowggIGMIIBjaADAgECAhRA5aAK7sI50L64g%2FoGQgU9Z1UTADAKBggqhkjOPQQDAzBJMRcwFQYDVQQKEw5BbnRocm9waWMsIFBCQzEuMCwGA1UEAxMlQW50aHJvcGljIENvbnRlbnQgQ3JlZGVudGlhbHMgUm9vdCBDQTAeFw0yNjA4MDcxODQzNTZaFw0yODA4MDYxOTQzNTZaMEQxFzAVBgNVBAoTDkFudGhyb3BpYywgUEJDMSkwJwYDVQQDEyBBbnRocm9waWMgQ2xhdWRlIENvbnRlbnQgU2lnbmluZzBZMBMGByqGSM49AgEGCCqGSM49AwEHA0IABJh6CmvLUBgFFNU0vUKlOVtE6djd17L5SuwX0LemFisBM3dkd%2F3cyjxFA3Qo5S46fX0%2FihY0VZ7mfb9KF703t5OjWDBWMA4GA1UdDwEB%2FwQEAwIHgDAVBgNVHSUEDjAMBgorBgEEAYPoXgIBMAwGA1UdEwEB%2FwQCMAAwHwYDVR0jBBgwFoAUzlHiBIFOZFsj%2BOPEz5o%2BnMHXXMIwCgYIKoZIzj0EAwMDZwAwZAIwMXMdFJ4BetLLVY7ORuE9noqbbAZOZn%2FaArXyTwFAZfKrPzxF2vPoJNf1%2BUCdg1XGAjBwX1zd9WGqYkqmL5SFqw1QySjr1zJfpJM9%2B1rdDwSPLMOPOjKuiXjoU%2FpUUeG9RwmhY3BhZFkNngAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAPZYQLUMhQwQbMYjMvQdbGSra2J8Pf%2B5iV4rFPBHz0iliLnyTTAlMzZcE8mJTE0vYeRtYxEXEHyGqKecoT%2FwgjHgj4Y%3D%3C%2Fc2pa%3Amanifest%3E%3C%2Fmetadata%3E%3C%2Fsvg%3E">\n<meta name="claude:viewport-fit-sides" content="cover">\n<link rel="stylesheet" href="'+FONTS+'">\n'
      +'<style id="app-css">'+$('app-css').textContent+'</style>\n'
      +'<div id="app" class="page"></div>\n'
      +'<script type="application/json" id="state">'+json+'<\/script>\n'
      +'<script id="app-js">'+$('app-js').textContent+'<\/script>'
      +'</body></html>';
  }

  function b64(buf){var u=new Uint8Array(buf),s='';for(var i=0;i<u.length;i+=8192)s+=String.fromCharCode.apply(null,u.subarray(i,i+8192));return btoa(s)}
  function packState(){
    var j=JSON.stringify(state),plain=j.replace(/</g,'\\u003c');
    if(typeof CompressionStream!=='function')return Promise.resolve(plain);
    try{var by=new TextEncoder().encode(j),cs=new CompressionStream('deflate-raw'),w=cs.writable.getWriter();w.write(by);w.close();
      return new Response(cs.readable).arrayBuffer().then(function(b){return 'z1:'+by.length+':'+b64(b)},function(){return plain})}catch(e){return Promise.resolve(plain)}}
  function buildDocZ(){return packState().then(function(p){return buildDoc(p)})}
  function schedule(){clearTimeout(timer);if(!art)return;setSave('pending');timer=setTimeout(save,1500)}
  function save(){
    if(!art)return;
    if(busy){again=true;return}
    busy=true;setSave('saving');
    var sz=0;(art.web?art.publish():buildDocZ().then(function(d){sz=new TextEncoder().encode(d).length;return art.publish(d)})).then(function(){setSave('ok');espSync()},function(e){
      var c=e&&e.code;
      if(c==='conflict')setSave('conflict');
      else if(c==='not_granted'||c==='not_writer')toRO();
      else{var dd='';dd=' | bytes='+sz;setSave('error',(c||'?')+(e&&e.message?' '+String(e.message).slice(0,240):'')+dd)}
    }).then(function(){busy=false;if(again){again=false;schedule()}});
  }
  $('save').addEventListener('click',function(){if(mode==='error')save()});
  function donoOn(){ro=false;render();ruEdit=true;ruRender();sheetRender();setTimeout(apiSync,3000);if(unsaved)schedule();else{setSave('ok');espSync()}}
  if(NUVEM){
    /* Aba Stoq do ScanLog: grava direto no Supabase (só as partes que mudaram), sem o Artifact */
    NUVEM.dono().then(function(ok){if(!ok)return toRO();art={web:true,publish:webPush};donoOn()},toRO);
  }else if(window.claude&&window.claude.use){
    window.claude.use('artifact').then(function(a){art=a||null;if(!art)toRO();else donoOn()},toRO);
  }else toRO();
  function webPush(){
    var p=espParts(true);
    return NUVEM.hashes().then(function(have){
      var todo=[];Object.keys(p).forEach(function(k){var h=espHash(p[k]);if(have[k]!==h)todo.push([k,p[k],h])});
      return todo.length?NUVEM.gravar(todo):null;
    }).catch(function(e){throw {code:'nuvem',message:e&&e.message||String(e)}});
  }

  /* Cópia no site do ScanLog (abre em qualquer país, sem conta do Claude).
     Ao abrir como dono, manda ao Supabase do ScanLog, pelo conector do caio, só as partes que mudaram:
     'html' (esta página com o estado vazio), 's:<chave>' e 'ru:<endereço>'. Toda gravação recarrega a página, então isso roda depois de cada salvamento. */
  var ESP={proj:'pygedyytlcplfweibenv',srv:'Supabase',tbl:'public.relatorio_espelho',max:500000},espBusy=false;
  var ESPT={off:'',sync:'Site: enviando…',ok:'Site atualizado',err:'Site: falhou, toque para tentar de novo',auth:'Site: reconecte o Supabase em Configurações › Conectores',ask:'Site: toque para permitir o envio'};
  function espSet(k){var e=$('esp');if(!e)return;e.dataset.k=k;e.textContent=ESPT[k]?' · '+tl(ESPT[k]):''}
  function espHash(s){var a=0xdeadbeef,b=0x41c6ce57;for(var i=0;i<s.length;i++){var c=s.charCodeAt(i);a=Math.imul(a^c,2654435761);b=Math.imul(b^c,1597334677)}
    a=Math.imul(a^(a>>>16),2246822507)^Math.imul(b^(b>>>13),3266489909);b=Math.imul(b^(b>>>16),2246822507)^Math.imul(a^(a>>>13),3266489909);return (b>>>0).toString(36)+(a>>>0).toString(36)+s.length.toString(36)}
  function espParts(semHtml){
    var p={};Object.keys(state).forEach(function(k){if(k!=='ru')p['s:'+k]=JSON.stringify(state[k])});
    Object.keys(state.ru||{}).forEach(function(k){p['ru:'+k]=JSON.stringify(state.ru[k])});
    if(semHtml)return p;
    var d=buildDoc('{}'),a='<script type="application/json" id="state">',i=d.indexOf(a),j=d.indexOf('<\/script>',i);
    p.html=d.slice(0,i+a.length)+'{}'+d.slice(j);return p}
  function espRows(r){
    var t=r&&r.payload;if(t&&typeof t==='object'&&!Array.isArray(t))t=t.result!=null?t.result:t;
    if(Array.isArray(t))return t;t=String(t==null?'':t);
    var m=t.match(/<untrusted-data-[^>]*>\s*([\s\S]*?)\s*<\/untrusted-data/);if(m)t=m[1];
    var i=t.indexOf('['),j=t.lastIndexOf(']');return i<0||j<i?[]:JSON.parse(t.slice(i,j+1))}
  function espTag(vals){var t;do{t='$e'+Math.random().toString(36).slice(2,8)+'$'}while(vals.some(function(v){return v.indexOf(t)>=0}));return t}
/*PXS-INI*/
  var apiBusy=false;
  function apiSync(){
    var web=!!(art&&art.web&&NUVEM);
    if(ro||apiBusy||!window.PXA||!(web||(window.claude&&window.claude.use)))return;apiBusy=true;
    var mcp=null;function sql(q){return mcp.callTool(ESP.srv,'execute_sql',{project_id:ESP.proj,query:q},{cache:false})}
    function q(v){return "'"+String(v).replace(/'/g,"''")+"'"}
    var ex=null,cols='codigo,descricao,tipo,unidade,saldo_estoque,saldo_compra,custo,moeda,fab_importado,fab_nacional,enderecos';
    /* Mesmas leituras pelos dois caminhos: conector do Claude (Artifact) ou Supabase direto (aba Stoq do ScanLog) */
    var SRC=web?{
      exec:function(){return NUVEM.ultimaExec()},
      pag:function(depois){return NUVEM.estoque(depois)},
      cods:function(l){return NUVEM.codigos(l)},
      locais:function(l){return NUVEM.locais(l)},
      log:function(id,n){return NUVEM.apiLog(id,n)}
    }:{
      exec:function(){return sql('select id,terminado_em from public.protheus_execucoes where gravados>1000 and terminado_em is not null order by id desc limit 1').then(function(r){return espRows(r)[0]})},
      pag:function(depois){return sql('select '+cols+' from public.protheus_produtos where (descricao ilike \'%ESTOQUE%\' or saldo_estoque > 0) and codigo > '+q(depois)+' order by codigo limit 1000').then(espRows)},
      cods:function(l){return sql('select '+cols+' from public.protheus_produtos where codigo = any(array['+l.map(q).join(',')+']::text[])').then(espRows)},
      locais:function(l){return sql('select codigo,locais from public.painel_materiais where codigo = any(array['+l.map(q).join(',')+']::text[])').then(espRows)},
      log:function(id,n){return sql('insert into public.relatorio_api_log(exec,resumo) values('+(+id)+','+q(JSON.stringify(n))+'::jsonb) on conflict (exec) do update set em=now(),resumo=excluded.resumo')}
    };
    (web?Promise.resolve(1):window.claude.use('mcp')).then(function(m){mcp=m;if(!mcp)throw 0;
      return SRC.exec()
    }).then(function(r){ex=r;if(!ex||(state.api&&state.api.exec>=ex.id))throw 0;
      var cs=PXA.conhecidosDe(state),rows=[],tem={};
      function pag(depois){return SRC.pag(depois).then(function(p){p.forEach(function(x){tem[x.codigo]=1});rows=rows.concat(p);return p.length<1000?0:pag(p[p.length-1].codigo)})}
      function resto(){var f=Array.from(cs).filter(function(c){return !tem[c]}),ch=Promise.resolve();
        for(var i=0;i<f.length;i+=1000)(function(l){ch=ch.then(function(){return SRC.cods(l).then(function(r){rows=rows.concat(r)})})})(f.slice(i,i+1000));
        return ch.then(function(){return rows})}
      return pag('').then(resto)
    }).then(function(rows){if(!rows.length)throw 0;
      var x=PXA.aplicar(state,rows,{terminado_em:ex.terminado_em}),z=x.resumo;goffClean();
      /* Endereços vindos da API: substituem os da planilha; vazio ou sem campo mantém o que havia */
      var ne=0;state.ad=state.ad||{};state.aq=state.aq||{};rows.forEach(function(r){var l=r.enderecos;if(typeof l==='string')try{l=JSON.parse(l)}catch(_){l=null}if(!Array.isArray(l)||!l.length)return;var a=[],m={};l.forEach(function(x){if(x.endereco&&a.indexOf(x.endereco)<0){a.push(x.endereco);m[x.endereco]=x.qtd}});if(!a.length)return;if(JSON.stringify(a)!==JSON.stringify(state.ad[r.codigo]||[])||JSON.stringify(m)!==JSON.stringify(state.aq[r.codigo]||{}))ne++;state.ad[r.codigo]=a;state.aq[r.codigo]=m});if(ne)x.mudou=true;
      var n={ad:ne,d:z.descritivo.length,p:z.peso.length,e:z.entrou.length,s:z.saiu.length,i:z.inf,nv:z.novos.length};
      /* Endereço de prateleira dos produtos novos: vem do Painel (só acrescenta) */
      if(z.novos.length)SRC.locais(z.novos).then(function(r){var ch=false;state.ad=state.ad||{};r.forEach(function(m){var a=state.ad[m.codigo]||[];(m.locais||[]).forEach(function(l){if(!/^R\d\dA[12][GBC]\d{1,3}$/.test(l)&&a.indexOf(l)<0){a.push(l);ch=true}});if(a.length)state.ad[m.codigo]=a});if(ch){sxL=null;keepLocal();schedule()}}).catch(function(){});
      state.api={exec:ex.id,em:new Date().toISOString(),n:n};
      ruLoad();ruRender();sheetRender();keepLocal();schedule();
      if(x.mudou)toast('Relatório atualizado com o Protheus: '+n.d+' descritivos, '+n.p+' pesos, '+n.e+' entraram, '+n.s+' saíram'+(n.nv?', '+n.nv+' produtos novos na pesquisa':'')+(n.ad?', '+n.ad+' endereços':'')+'.');
      SRC.log(ex.id,n).catch(function(){});
      setTimeout(function(){trNew(false)},2500);
    }).catch(function(e){if(e!==0)console.warn('apiSync',e)}).then(function(){apiBusy=false});
  }
/*PXS-FIM*/
  function espSync(){
    if(ro||espBusy||!(window.claude&&window.claude.use))return;espBusy=true;
    var mcp=null,parts=espParts();
    function sql(q){return mcp.callTool(ESP.srv,'execute_sql',{project_id:ESP.proj,query:q},{cache:false})}
    window.claude.use('mcp').then(function(m){
      mcp=m;if(!mcp){espSet('off');return}
      espSet('sync');
      return sql('select chave,hash from '+ESP.tbl).then(function(r){
        var have={};espRows(r).forEach(function(x){have[x.chave]=x.hash});
        var todo=[],keys=Object.keys(parts);
        keys.forEach(function(k){var h=espHash(parts[k]);if(have[k]!==h)todo.push([k,parts[k],h])});
        var gone=Object.keys(have).filter(function(k){return !(k in parts)});
        var enc=new TextEncoder(),batches=[],cur=[],size=0;
        todo.forEach(function(r){var n=enc.encode(r[1]).length+200;if(cur.length&&size+n>ESP.max){batches.push(cur);cur=[];size=0}cur.push(r);size+=n});
        if(cur.length)batches.push(cur);
        var chain=Promise.resolve();
        batches.forEach(function(b){chain=chain.then(function(){
          var t=espTag(b.map(function(r){return r[0]+r[1]}));
          return sql('insert into '+ESP.tbl+'(chave,valor,hash) values '+b.map(function(r){return '('+t+r[0]+t+','+t+r[1]+t+','+t+r[2]+t+')'}).join(',')
            +' on conflict (chave) do update set valor=excluded.valor,hash=excluded.hash,atualizado=now();')})});
        if(gone.length)chain=chain.then(function(){var t=espTag(gone);return sql('delete from '+ESP.tbl+' where chave in ('+gone.map(function(k){return t+k+t}).join(',')+');')});
        return chain.then(function(){espSet('ok')});
      });
    }).catch(function(e){
      var c=e&&e.code;
      espSet(c==='needs_reauth'||c==='server_not_connected'||c==='selection_required'?'auth':c==='approval_required'||c==='not_in_manifest'?'ask':c==='not_granted'||c==='capability_disabled'||c==='capability_removed'?'off':'err');
    }).then(function(){espBusy=false});
  }
  document.addEventListener('click',function(ev){var e=ev.target&&ev.target.closest&&ev.target.closest('#esp');if(e&&/err|ask/.test(e.dataset.k||''))espSync()});

  function mark(id,s){state.c[id]={s:s,t:Date.now()};keepLocal();render(id);schedule()}

  app.addEventListener('click',function(e){
    /* só container (.ct com data-id); quadrado do Inventário também é .ct e abria "Marcar , como feito?" por trás */
    var t=e.target.closest('.ct[data-id]');
    if(t){if(ro)return;var id=t.dataset.id;ask(id,st(id)===brush?'todo':brush);return}
    var f=e.target.closest('.lg');if(f){filter=filter===f.dataset.f?'all':f.dataset.f;render();return}
    if(e.target.id==='showAll'){filter='all';render();return}
    var b=e.target.closest('[data-b]');if(b){brush=b.dataset.b;try{localStorage.setItem(LS+'-brush',brush)}catch(x){}render()}
  });

  var cf=h('<div class="cf" id="cf" hidden><div class="cf-box" role="dialog" aria-modal="true" aria-labelledby="cf-t"><p class="cf-t" id="cf-t"></p><p class="cf-d" id="cf-d"></p><div class="cf-a"><button class="btn-ghost" type="button" id="cf-no">'+TL('Cancelar')+'</button><button class="btn" type="button" id="cf-yes">'+TL('Confirmar')+'</button></div></div></div>'),pend=null;
  document.body.appendChild(cf);
  function pill(k){return '<span class="pill" data-s="'+k+'">'+ic(k)+NAME[k]+'</span>'}
  function ask(id,s){pend={id:id,s:s};$('cf-t').textContent=s==='todo'?tl('Desmarcar {0}?',id):tl('Marcar {0} como {1}?',id,NAME[s].toLowerCase());$('cf-d').innerHTML=pill(st(id))+'<span class="arr" aria-label="para">→</span>'+pill(s);cf.hidden=false;$('cf-yes').focus()}
  function closeCf(){cf.hidden=true;pend=null}
  $('cf-yes').addEventListener('click',function(){if(pend&&!ro)mark(pend.id,pend.s);closeCf()});
  $('cf-no').addEventListener('click',closeCf);
  cf.addEventListener('click',function(e){if(e.target===cf)closeCf()});
  document.addEventListener('keydown',function(e){if(e.key==='Escape'&&!cf.hidden)closeCf()});

  function summary(){
    var d=new Date(),ds=String(d.getDate()).padStart(2,'0')+'/'+String(d.getMonth()+1).padStart(2,'0')+'/'+d.getFullYear();
    var g={ok:[],no:[],todo:[]};IDS.forEach(function(id){g[st(id)].push(id)});
    return tl('Relatório dos Containers')+' · '+ds+'\n'
      +'✅ '+tl('Feitos')+': '+g.ok.length+'/'+TOTAL+'\n'
      +'➖ '+tl('Não necessários')+' ('+g.no.length+'): '+(g.no.join(', ')||tl('nenhum'))+'\n'
      +'⏳ '+tl('Pendentes')+' ('+g.todo.length+'): '+(g.todo.join(', ')||tl('nenhum'));
  }
  var msg=$('msg');
  $('copy').addEventListener('click',function(){
    var txt=summary(),box=$('copyBox');
    function fallback(){box.value=txt;box.hidden=false;box.focus();box.select();msg.textContent=tl('Selecionado. Copie pelo menu do aparelho.')}
    try{navigator.clipboard.writeText(txt).then(function(){box.hidden=true;msg.textContent=tl('Resumo copiado.')},fallback)}catch(e){fallback()}
  });
  var resetBtn=$('reset'),armed=false,armT=null;
  function disarm(){armed=false;resetBtn.classList.remove('armed');resetBtn.innerHTML=TL('Zerar marcações')}
  resetBtn.addEventListener('click',function(){
    if(ro)return;
    if(!armed){armed=true;resetBtn.classList.add('armed');resetBtn.textContent=tl('Toque de novo para zerar tudo');armT=setTimeout(disarm,4000);return}
    clearTimeout(armT);disarm();
    var now=Date.now();IDS.forEach(function(id){state.c[id]={s:'todo',t:now}});keepLocal();render();schedule();msg.textContent=tl('Marcações zeradas.');
  });

  render();

  /* Aba Ruas: um documento por endereço em ruas/R07A1 (só o dono grava). Cada rua tem tipos de posição
     (G galão, C caixa, B...) com numeração própria: k={G:{n:134}}, g={"G5":{v,i:[...]}}. Posição vazia na planilha = não feita.
     Itens com "m" foram adicionados ou editados aqui e saem na planilha de alterações (código, posição R07G05/R01C02, peso em kg). */
  RN0={ok:'Feito',sc:'Sem código',no:'Vazio',todo:'Não feito'};
  RNP0={ok:'Feito',sc:'Sem código',no:'Vazios',todo:'Não feitos',kg0:'Sem peso',cf:'Conferir'};
  var SC='SEM CODIGO';
  var SCI='<svg viewBox="0 0 16 16" aria-hidden="true"><rect x="2.2" y="3.2" width="11.6" height="9.6" rx="1.6" fill="none" stroke="currentColor" stroke-width="1.6"/><path d="M5 6.5v3M7.4 6.5v3M10.6 6.5v3" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-dasharray="1.2 1.4"/></svg>';
  var CFI='<svg viewBox="0 0 16 16" aria-hidden="true"><circle cx="8" cy="8" r="6.4" fill="currentColor"/><path d="M8 4.6v4.2" stroke="#fff" stroke-width="1.9" stroke-linecap="round"/><circle cx="8" cy="11.3" r="1.1" fill="#fff"/></svg>';
  KN0={G:['galão','galões'],C:['caixa','caixas'],B:['bombona','bombonas']};i18nMaps();
  var KG='<svg viewBox="0 0 16 16" aria-hidden="true"><circle cx="8" cy="3.7" r="1.6" fill="none" stroke="currentColor" stroke-width="1.4"/><path d="M4.9 5.6h6.2l1.8 7.6H3.1z" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linejoin="round"/></svg>';
  var XLSX_URL='https://cdnjs.cloudflare.com/ajax/libs/xlsx/0.18.5/xlsx.full.min.js';
  var rdb=null,rstate='loading',rdocs={},ruEdit=false,sel=null,sk=null,rf='all',openP=null,wq=Promise.resolve(),xl=null;
  /* As ruas moram no estado embutido da página: todo mundo vê sem login; o dono grava e a página se republica */
  function ruLoad(){var o={};Object.keys(state.ru||{}).forEach(function(k){if(okDoc(state.ru[k]))o[k]=state.ru[k]});rdocs=o;rstate='ok';rpC=null;sxL=null}
  function ruDone(){ruLoad();keepLocal();schedule();return Promise.resolve()}
  rdb={doc:function(path){var id=path.slice(5);return {
    set:function(d){if(ro)return Promise.reject({code:'not_writer'});state.ru[id]=JSON.parse(JSON.stringify(d));return ruDone()},
    update:function(u){if(ro)return Promise.reject({code:'not_writer'});var t=state.ru[id];if(!t)return Promise.reject({code:'not_found'});u=JSON.parse(JSON.stringify(u));
      Object.keys(u).forEach(function(k){var v=u[k];if(v&&typeof v==='object'&&!Array.isArray(v)&&t[k]&&typeof t[k]==='object'&&!Array.isArray(t[k]))Object.keys(v).forEach(function(x){t[k][x]=v[x]});else t[k]=v});return ruDone()}
  }}};
  ruLoad();
  try{sel=localStorage.getItem(LS+'-rua');sk=localStorage.getItem(LS+'-tipo')}catch(e){}
  var HDL=null;try{var hm=/[#&]baixar=(R\d{2}A[12])/i.exec(location.hash||'');if(hm){HDL=hm[1].toUpperCase();sel=HDL}}catch(e){}
  function keepSel(){try{localStorage.setItem(LS+'-rua',sel||'');localStorage.setItem(LS+'-tipo',sk||'')}catch(e){}}
  function p2(n){var s=String(n),m=/^(\d+)(\D*)$/.exec(s);return m?m[1].padStart(2,'0')+m[2]:s}
  function esc(s){return String(s==null?'':s).replace(/[&<>"]/g,function(c){return {'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]})}
  function kn(k,pl){var x=KN[k];return x?x[pl?1:0]:tl(pl?'posições':'posição')+' '+k}
  function cap(s){return s.charAt(0).toUpperCase()+s.slice(1)}
  function kord(a,b){var o='GCB',i=o.indexOf(a),j=o.indexOf(b);return ((i<0?9:i)-(j<0?9:j))||(a<b?-1:a>b?1:0)}
  function kinds(d){return Object.keys(d.k||{}).filter(function(k){return d.k[k]&&d.k[k].n>0}).sort(kord)}
  /* caio (11/12): sem a aba Bombonas na R08 (os dados ficam guardados) */
  function kindsV(d){var ks=kinds(d),v=ks.filter(function(k){return !(d.r==='08'&&k==='B')});return v.length?v:ks}
  function gcode(d,k,n){return 'R'+d.r+k+p2(n)}
  /* caio 29/12: R09 a R16 A2, endereço do galão no padrão do Protheus: R09A20000000G001 */
  function gEnd(r,a,n){r=String(r);var s=String(n),m=/^(\d+)(.*)$/.exec(s),g=m?('00'+m[1]).slice(-Math.max(3,m[1].length))+m[2]:s;
    if(a==='A2'&&/^(09|1[0-6])$/.test(r))return 'R'+r+'A20000000G'+g;return 'R'+r+a+'G'+p2(n)}
  function gal(d,k,n){return (d.g&&d.g[k+n])||null}
  /* Posição com só itens "SEM CODIGO" tem situação própria; "pc" guarda códigos da planilha de levantamento ainda não conferidos */
  function gst(d,k,n){var g=gal(d,k,n);if(g&&g.i&&g.i.length)return g.i.some(function(x){return x.c!==SC})?'ok':'sc';return g&&g.v?'no':'todo'}
  function gcf(d,k,n){var g=gal(d,k,n);return g&&g.pc&&g.pc.length?g.pc:null}
  function gkg(d,k,n){var g=gal(d,k,n);return !!(g&&g.i&&g.i.length&&g.i.every(function(x){return x.c===SC||x.p>0}))}
  function gclone(d,k,n){var g=gal(d,k,n),o={v:!!(g&&g.v),i:g&&g.i?JSON.parse(JSON.stringify(g.i)):[]};if(g&&g.pc)o.pc=JSON.parse(JSON.stringify(g.pc));return o}
  function pkey(key){var m=/^([A-Z])(\d+)([A-Z]?)$/.exec(key);return m?{k:m[1],n:m[3]?m[2]+m[3]:+m[2]}:null}
  /* caio (02/12): galão com letra (R04G25A) é posição própria, logo depois do número */
  function nord(a,b){return (parseInt(a,10)-parseInt(b,10))||(String(a)<String(b)?-1:String(a)>String(b)?1:0)}
  function nums(d,k){var N=d.k[k]?d.k[k].n:0,a=[],i,off=GOFF[d.e||('R'+d.r+d.a)]||[];for(i=1;i<=N;i++)if(off.indexOf(k+i)<0)a.push(i);Object.keys(d.g||{}).forEach(function(key){var p=pkey(key);if(p&&p.k===k&&typeof p.n==='string')a.push(p.n)});return a.sort(nord)}
  function andar(d){return tl('Andar {0}',d.a.slice(1))}
  function ids(){return Object.keys(rdocs).sort(function(a,b){var x=rdocs[a],y=rdocs[b];return (parseInt(x.r,10)-parseInt(y.r,10))||(x.a<y.a?-1:x.a>y.a?1:0)})}
  /* Peso digitado em gramas: "720", "0,5", "1.250,5". null = vazio, NaN = inválido */
  function numG(s){s=String(s==null?'':s).trim().replace(/\s*g$/i,'');if(!s)return null;if(s.indexOf(',')>=0)s=s.replace(/\./g,'').replace(',','.');if(!/^\d*\.?\d+$/.test(s))return NaN;var v=Number(s);return v>0?Math.round(v*1000)/1000:NaN}
  function pesoTxt(s){var m=/([\d.,]+)\s*(kg|g)\b/i.exec(String(s||''));if(!m)return null;var v=numG(m[1]);if(!(v>0))return null;return m[2].toLowerCase()==='kg'?Math.round(v*1e6)/1000:v}
  /* caio 11/12: no quadrado, o peso do item no lugar de "kg" */
  function gkgT(d,k,n){var g=gal(d,k,n),x=g&&g.i&&g.i.filter(function(y){return y.p>0})[0];return x?esc(fmtG(x.p)):'kg'}
  function fmtG(p){return p>0?p.toLocaleString(LOC,{maximumFractionDigits:3})+' g':tl('sem peso')}
  function fmtKg(p){return (p/1000).toLocaleString(LOC,{minimumFractionDigits:3,maximumFractionDigits:6})+' kg'}
  function okDoc(d){return d&&d.k&&typeof d.k==='object'&&kinds(d).length>0&&/^\d{2,3}$/.test(d.r)&&/^A[12]$/.test(d.a)}
    /* Pesquisa: núcleo do descritivo (sem PESO e *ESTOQUE), léxico de tipos e índice */
  function core(d){d=String(d||'');d=d.replace(/\s*\*?\s*ESTOQUE\b[\s\S]*$/i,'');d=d.replace(/[\s,.\-]*\bPESO\b\s*(?:IA\b)?\s*:?\s*(?:[\d.,]+\s*(?:KGS?|G)?\b)?/gi,' ');return d.replace(/\s+/g,' ').replace(/^[\s,.\-:]+|[\s,.\-:;]+$/g,'').trim()}
  if(!state.tr||typeof state.tr!=='object')state.tr={};
  if(local&&local.tr&&typeof local.tr==='object')Object.keys(local.tr).forEach(function(k){if(!state.tr[k]&&Array.isArray(local.tr[k])){state.tr[k]=local.tr[k];unsaved=true}});
  /* Pesquisa: tipo do item = primeiro substantivo do descritivo, pulando prefixos de linha (041, 042/16A, CAS, MAC.EXDE.148...).
     Cada tipo: [chave, singular, plural, inglês, chinês, sinônimos e abreviações PT, termos EN, termos ZH] */
  var TY=[
    ['prensa','Prensa-cabo','Prensa-cabos','Cable gland','电缆密封接头',['PRENSA CABO','PRENSA-CABO','PRENSACABO','PRENSA','PRENSA CABOS'],['CABLE GLAND','GLAND'],['电缆密封接头','格兰头','电缆接头','密封接头']],
    ['parafuso','Parafuso','Parafusos','Screw / bolt','螺丝 / 螺栓',['PARAFUSO','PARAF','PARAF.','PRF'],['SCREW','BOLT'],['螺丝','螺栓','螺钉']],
    ['contraporca','Contraporca','Contraporcas','Locknut','锁紧螺母',['CONTRA PORCA','CONTRAPORCA','CONTRA-PORCA'],['LOCKNUT','LOCK NUT'],['锁紧螺母','背母']],
    ['porca','Porca','Porcas','Nut','螺母',['PORCA'],['NUT'],['螺母','螺帽']],
    ['arruela','Arruela','Arruelas','Washer','垫圈',['ARRUELA','ARR'],['WASHER'],['垫圈','垫片']],
    ['rebite','Rebite (rivkle)','Rebites (rivkle)','Rivet nut','拉铆螺母',['RIVKLE','REBITE','REBITE ROSCA','PORCA REBITE'],['RIVET','RIVET NUT'],['拉铆螺母','铆钉','铆螺母']],
    ['adaptador','Adaptador','Adaptadores','Adapter','转接头',['ADAPTADOR','ADAPT'],['ADAPTER','ADAPTOR'],['转接头','转换接头']],
    ['bucha','Bucha','Buchas','Bushing','衬套',['BUCHA','BUCHA DE REDUCAO'],['BUSHING','BUSH','REDUCER'],['衬套','异径衬套']],
    ['luva','Luva','Luvas','Coupling','管接头',['LUVA','LUVA DE REDUCAO'],['COUPLING','SLEEVE'],['管接头','管箍']],
    ['uniao','União','Uniões','Union','活接头',['UNIAO'],['UNION'],['活接头']],
    ['tampao','Tampão','Tampões','Blanking plug','堵头',['TAMPAO','BUJAO'],['BLANKING PLUG','BLIND PLUG','STOPPING PLUG'],['堵头','堵塞']],
    ['tampa','Tampa','Tampas','Cover','盖',['TAMPA','TAMP','T.','TAMPA FINAL'],['COVER','LID','CAP COVER'],['盖','盖板','端盖']],
    ['vedacao','Vedação','Vedações','Seal / gasket','密封件',['VEDACAO','VEDANTE','JUNTA','JT','JUNTA DE VEDACAO','ANEL DE VEDACAO','O-RING','ORING','BORRACHA DE VEDACAO','DOBRADA VEDACAO','EXTRUDADA VEDACAO'],['SEAL','GASKET','O RING','ORING'],['密封件','密封圈','密封垫','密封条','O形圈']],
    ['anel','Anel','Anéis','Ring','环',['ANEL'],['RING'],['环','圈']],
    ['plugue','Plugue','Plugues','Plug','插头',['PLUGUE','PLUG'],['PLUG'],['插头']],
    ['tomada','Tomada','Tomadas','Socket','插座',['TOMADA','TMDA','TMAD'],['SOCKET','OUTLET','RECEPTACLE'],['插座']],
    ['miolo','Miolo','Miolos','Insert (core)','插芯',['MIOLO'],['INSERT CORE','CORE'],['插芯']],
    ['corpo','Corpo','Corpos','Body','本体',['CORPO','CORPO ACOPLADOR'],['BODY','HOUSING'],['本体','壳体']],
    ['pino','Pino','Pinos','Pin','插针 / 销',['PINO','PIN'],['PIN'],['插针','销']],
    ['mola','Mola','Molas','Spring','弹簧',['MOLA'],['SPRING'],['弹簧']],
    ['suporte','Suporte','Suportes','Bracket','支架',['SUPORTE','SUPT','SUP','BASE SUPORTE','CANTONEIRA','BOX SUPORTE'],['BRACKET','SUPPORT','MOUNT'],['支架','托架']],
    ['barra','Barra','Barras','Bar','排',['BARRA'],['BAR','BUSBAR'],['排','汇流排']],
    ['isolador','Isolador','Isoladores','Insulator','绝缘子',['ISOLADOR'],['INSULATOR','STANDOFF'],['绝缘子','绝缘体']],
    ['borne','Borne','Bornes','Terminal block','接线端子',['BORNE','CJ BORNE'],['TERMINAL BLOCK'],['接线端子','端子排']],
    ['terminal','Terminal','Terminais','Terminal','端子',['TERMINAL','TERMINAIS'],['TERMINAL','LUG'],['端子']],
    ['conector','Conector','Conectores','Connector','连接器',['CONECTOR','WAGO'],['CONNECTOR'],['连接器']],
    ['trava','Trava','Travas','Lock','锁扣',['TRAVA'],['LOCK','LATCH'],['锁扣','锁']],
    ['bloco','Bloco','Blocos','Block','模块',['BLOCO','BLC','BLOCO DE CONTATO'],['BLOCK'],['模块','触点块']],
    ['disjuntor','Disjuntor','Disjuntores','Circuit breaker','断路器',['DISJUNTOR','MINI DISJUNTOR','MINI-DISJUNTOR','MINIDISJUNTOR','DISJ'],['CIRCUIT BREAKER','BREAKER','MCB'],['断路器','空开','空气开关']],
    ['dr','Interruptor DR','Interruptores DR','Residual current device','剩余电流保护器',['INTERRUPTOR','INTERRUPTOR DIFERENCIAL','DR','IDR'],['RCD','RESIDUAL CURRENT'],['剩余电流保护器','漏电保护器','漏电开关']],
    ['contator','Contator','Contatores','Contactor','接触器',['CONTATOR','CONTACTOR'],['CONTACTOR'],['接触器']],
    ['rele','Relé','Relés','Relay','继电器',['RELE','MODULO DE RELE'],['RELAY'],['继电器']],
    ['modulo','Módulo','Módulos','Module','模组',['MODULO'],['MODULE'],['模组','模块']],
    ['fonte','Fonte','Fontes','Power supply','电源',['FONTE','FONTE CHAVEADA','FONTE DE ALIMENTACAO'],['POWER SUPPLY','PSU'],['电源','开关电源']],
    ['capa','Capa','Capas','Cap','护帽',['CAPA'],['CAP'],['护帽','帽']],
    ['engrenagem','Engrenagem','Engrenagens','Gear','齿轮',['ENGRENAGEM','ENGREN'],['GEAR'],['齿轮']],
    ['placa','Placa','Placas','Plate','板',['PLACA','CHAPA'],['PLATE','SHEET'],['板']],
    ['chave','Chave','Chaves','Switch / key','开关 / 钥匙',['CHAVE','CHAVE SELETORA','COMUTADOR','MICRO RUPTOR'],['SWITCH','KEY'],['开关','钥匙']],
    ['seletor','Seletor','Seletores','Selector','选择器',['SELETOR'],['SELECTOR'],['选择器','选择开关']],
    ['botao','Botão','Botões','Button','按钮',['BOTAO'],['BUTTON','PUSH BUTTON','PUSHBUTTON'],['按钮']],
    ['sinaleiro','Sinaleiro','Sinaleiros','Pilot light','信号灯',['SINALEIRO'],['PILOT LIGHT','INDICATOR LIGHT','SIGNAL LAMP'],['信号灯','指示灯']],
    ['dreno','Dreno','Drenos','Drain','排水阀',['DRENO'],['DRAIN'],['排水阀','排水']],
    ['cinta','Cinta','Cintas','Band','箍',['CINTA'],['BAND','STRAP'],['箍']],
    ['contato','Contato','Contatos','Contact','触点',['CONTATO','ARANHA DE CONTATO','PONTE DE CONTATO'],['CONTACT'],['触点']],
    ['dobradica','Dobradiça','Dobradiças','Hinge','铰链',['DOBRADICA'],['HINGE'],['铰链']],
    ['rodizio','Rodízio','Rodízios','Caster','脚轮',['RODIZIO'],['CASTER','CASTOR','WHEEL'],['脚轮','轮子']],
    ['inserto','Inserto','Insertos','Threaded insert','嵌件',['INSERTO'],['THREADED INSERT'],['嵌件']],
    ['presilha','Presilha','Presilhas','Clip','卡扣',['PRESILHA','CLICK'],['CLIP'],['卡扣']],
    ['abracadeira','Abraçadeira','Abraçadeiras','Clamp','夹',['ABRACADEIRA','GRAMPO','PARTE INFERIOR DA ABRACADEIRA','PARTE SUPERIOR DA ABRACADEIRA'],['CLAMP'],['夹','线夹','管夹']],
    ['moldura','Moldura','Molduras','Frame','框',['MOLDURA','MOLD','ARO'],['FRAME','BEZEL'],['框','外圈']],
    ['flange','Flange','Flanges','Flange','法兰',['FLANGE'],['FLANGE'],['法兰']],
    ['tubo','Tubo','Tubos','Tube','管',['TUBO'],['TUBE','HEAT SHRINK'],['管','热缩管']],
    ['janela','Janela','Janelas','Window','窗',['JANELA'],['WINDOW'],['窗']],
    ['guia','Guia','Guias','Guide','导向件',['GUIA'],['GUIDE'],['导向件']],
    ['haste','Haste','Hastes','Rod','杆',['HASTE','ALAVANCA','EIXO'],['ROD','LEVER','SHAFT'],['杆','轴']],
    ['disco','Disco','Discos','Disc','圆盘',['DISCO'],['DISC','DISK'],['圆盘']],
    ['acionador','Acionador','Acionadores','Actuator','驱动件',['ACIONADOR','DISPS','DISPOSITIVO','TORRE'],['ACTUATOR'],['驱动件','驱动装置']],
    ['embalagem','Embalagem','Embalagens','Packaging','包装',['EMBALAGEM','EMB'],['PACKAGING','PACKAGE','BOX PACKAGING'],['包装']],
    ['soquete','Porta-lâmpada','Porta-lâmpadas','Lamp holder','灯座',['SOQUETE','PORTA LAMPADA','PORTA-LAMPADA'],['LAMP HOLDER','SOCKET LAMP'],['灯座']],
    ['kit','Conjunto de peças','Conjuntos de peças','Parts kit','套装',['PCS METALICAS','CJ PCS METALICAS','PECAS METALICAS'],['KIT','PARTS KIT'],['套装','金属件']],
    ['borracha','Borracha','Borrachas','Rubber','橡胶',['BORRACHA'],['RUBBER'],['橡胶']],
    ['protetor','Protetor','Protetores','Protector','保护件',['PROTETOR'],['PROTECTOR'],['保护件','保护管']],
    ['difusor','Difusor','Difusores','Diffuser','扩散罩',['DIF','DIFUSOR'],['DIFFUSER'],['扩散罩']],
    ['peca','Peça','Peças','Part','零件',['PECA','PARTE'],['PART','PIECE'],['零件','部件']],
    ['manopla','Manopla','Manoplas','Grip','手柄',['MANOPLA'],['GRIP','HANDLE'],['手柄']],
    ['grelha','Grelha / filtro','Grelhas / filtros','Grille / filter','格栅 / 过滤器',['GRELHA','GRELHA/FILTRO','FILTRO'],['GRILLE','FILTER'],['格栅','过滤器']],
    ['identificador','Identificador','Identificadores','Marker','标识',['IDENTIFICADOR'],['MARKER'],['标识']],
    ['indicador','Indicador','Indicadores','Indicator','指示器',['INDIC','INDICADOR'],['INDICATOR'],['指示器']],
    ['limitador','Limitador','Limitadores','Limiter','限位器',['LIMITADOR'],['LIMITER'],['限位器']],
    ['longarina','Longarina','Longarinas','Rail','纵梁',['LONGARINA','TRILHO'],['RAIL'],['纵梁','导轨']],
    ['cilindro','Cilindro','Cilindros','Cylinder','圆柱',['CILINDRO'],['CYLINDER'],['圆柱']],
    ['rotor','Rotor','Rotores','Rotor','转子',['ROTOR'],['ROTOR'],['转子']],
    ['cabeceira','Cabeceira','Cabeceiras','End cap','端盖',['CABECEIRA'],['END CAP'],['端盖']],
    ['extensao','Extensão','Extensões','Extension','延长件',['EXTENS','EXTENSAO'],['EXTENSION'],['延长件']],
    ['bronze','Bronze','Bronzes','Bronze sheet','青铜板',['BRONZE'],['BRONZE'],['青铜','青铜板']],
    ['seladora','Unidade seladora','Unidades seladoras','Sealing fitting','密封接头',['UNIDADE SELADORA'],['SEALING FITTING'],['隔爆密封接头']],
    ['batoque','Batoque','Batoques','Plug cap','堵头组件',['BATOQUE'],['PLUG CAP'],['堵头组件']],
    ['acoplamento','Acoplamento','Acoplamentos','Coupling','连接件',['ACOP.','ACOPLAMENTO'],['COUPLING'],['连接件']]
  ];
  function sN(s){return String(s==null?'':s).toUpperCase().normalize('NFD').replace(/[̀-ͯ]/g,'').replace(/Ç/g,'C')}
  function sTok(s){return sN(s).replace(/[,;:()\[\]{}"'*!?|]+/g,' ').replace(/(^|\s)[.\-]+(?=\s|$)/g,' ').split(/\s+/).map(function(t){return t.replace(/^[.\-]+|[.\-]+$/g,'')}).filter(Boolean)}
  function stem(w){
    if(w.length<4||/\d/.test(w))return w;
    if(/OES$|AES$/.test(w))return w.slice(0,-3)+'AO';
    if(/EIS$/.test(w))return w.slice(0,-3)+'EL';
    if(/AIS$/.test(w))return w.slice(0,-3)+'AL';
    if(/OIS$/.test(w))return w.slice(0,-3)+'OL';
    if(/[RSZ]ES$/.test(w))return w.slice(0,-2);
    if(/NS$/.test(w))return w.slice(0,-2)+'M';
    if(/[^S]S$/.test(w))return w.slice(0,-1);
    return w;
  }
  var CJK=/[㐀-鿿]/;
  var TYK={},TYP=[];
  TY.forEach(function(t,i){TYK[t[0]]=t;t[5].concat(t[6]).forEach(function(p){var w=sTok(p).map(stem);if(w.length)TYP.push({k:t[0],w:w,pt:t[5].indexOf(p)>=0})})});
  TYP.sort(function(a,b){return b.w.length-a.w.length});
  var SKIP=/^(\d[\dA-Z\/.\-]*|[A-Z]\d+[A-Z]?|\d+\/\w+|CAS|ERJN?|GHB|MAS|AVF|E1F|NMM|LMS|ACS|A2F?|MAC\.[A-Z.]*\d*|TL\.[A-Z.]*\d*|TGV\/\d+|X+|NAO|COMERCIAL|USAR|COD|IT[A-Z0-9]+|TEMOS|ESSE|RANGE|GHB\/\w+|ERJ\/\w+|EXE|AI|LTN|NY|C|CJ|KIT|CONJ|CONJUNTO|DA|DO|DE|DOS|DAS|NOVO|NOVA|SOLDADO)$/;
  function matchAt(w,i,ptOnly){for(var j=0;j<TYP.length;j++){var p=TYP[j];if(ptOnly&&!p.pt)continue;var ok=p.w.length<=w.length-i;for(var x=0;ok&&x<p.w.length;x++)if(p.w[x]!==w[i+x])ok=false;if(ok)return p}return null}
  /* Tipo de um descritivo (PT): primeiro substantivo conhecido depois dos prefixos de linha */
  function typeOf(core){
    var s=sN(core).replace(/(^|\s)T\.\s/,' TAMPA ').replace(/\bACOP\.\s/,'ACOPLAMENTO ');
    var w=sTok(s).map(stem),i=0;
    if(w[0]==='PC'&&/^\d/.test(w[1]||''))return 'borne';
    while(i<w.length&&(SKIP.test(w[i])||(w[i]==='PC'&&false)))i++;
    if(w[i]==='PC')return 'prensa';
    var m=matchAt(w,i,true);
    if(m&&(m.k==='plugue'||m.k==='tomada')){for(var j=i+m.w.length;j<w.length;j++){var n=matchAt(w,j,true);if(n&&n.k!=='plugue'&&n.k!=='tomada'&&n.k!=='corpo'||n&&n.k==='corpo'&&j===i+m.w.length+1){return n.k}if(/^(DA|DO|DE|PARA|P\/|COM)$/.test(w[j]))break}}
    if(m)return m.k;
    for(var k=i+1;k<Math.min(w.length,i+4);k++){m=matchAt(w,k,true);if(m)return m.k}
    var f=w[i]||'';return f?'_'+f:'_';
  }
  function plEn(s){return s.replace(/([A-Za-z]+)(\s*\([^)]*\))?$/,function(m,w,p){return (/(s|x|ch|sh)$/i.test(w)?w+'es':/[^aeiou]y$/i.test(w)?w.slice(0,-1)+'ies':w+'s')+(p||'')})}
  function tyLabel(k,pl,lang){var t=TYK[k];if(!t){var f=k.slice(1);f=f.charAt(0)+f.slice(1).toLowerCase();return f||'—'}return lang==='en'?(pl?t[3].split(' / ').map(plEn).join(' / '):t[3]):lang==='zh'?t[4]:t[pl?2:1]}
  /* Sinônimos de atributos (material, cor, cabeça, acabamento) */
  var AL=[['INOX','AI','STAINLESS','不锈钢'],['LATAO','LTN','LT','BRASS','黄铜'],['ALUMINIO','AL','ALUMINUM','ALUMINIUM','铝'],['NYLON','NY','尼龙'],['POLIAMIDA','PA','POLYAMIDE','聚酰胺'],['CARBONO','AC','CARBON','碳钢'],
    ['SEXTAVADO','SEXTAVADA','SEXT','HEX','六角'],['PHILLIPS','PHILIPS','十字'],['ALLEN','内六角'],['PRETO','PRETA','PT','BLACK','黑色'],['AZUL','AZ','BLUE','蓝色'],['VERMELHO','VERMELHA','VM','RED','红色'],['AMARELO','AMARELA','AM','YELLOW','黄色'],
    ['CINZA','CZ','GREY','GRAY','灰色'],['BRANCO','BRANCA','WHITE','白色'],['VERDE','VD','GREEN','绿色'],['ROXO','ROXA','PURPLE','紫色'],['BORRACHA','RUBBER','橡胶'],['SILICONE','硅胶'],['BICROMATIZADO','BICROMATIZADA','BICHROMATED','镀彩锌'],
    ['ESCAREADO','ESCAREADA','ESC','COUNTERSUNK','沉头'],['CILINDRICA','CILINDRICO','CYLINDER','圆柱头'],['PAN','盘头'],['ATARRAXANTE','ATARR','SELF-TAPPING','自攻'],['MACHO','MALE','外螺纹'],['FEMEA','FEMALE','内螺纹'],['POLICARBONATO','POLIC','POLYCARBONATE','聚碳酸酯'],['FENDA','SLOTTED','一字'],['LONGO','LONG','长型'],['CURTO','SHORT','短型']];
  var ALI={};AL.forEach(function(g){var n=g.map(function(x){return CJK.test(x)?x:stem(sN(x))});n.forEach(function(x){ALI[x]=n})});
  var STOP={DE:1,DA:1,DO:1,DOS:1,DAS:1,EM:1,'P/':1,PARA:1,COM:1,E:1,A:1,O:1,OF:1,THE:1,FOR:1,WITH:1,AND:1,UM:1,UMA:1,'C/':1};
  var MATS=[['inox',['AI','INOX','STAINLESS']],['aco',['AC','CARBONO']],['latao',['LTN','LT','LTNQ','LATAO','BRASS']],['aluminio',['AL','ALUMINIO']],['nylon',['NY','NYLON']],['poliamida',['PA','POLIAMIDA','PA66','PA12','BMC','PBT']],['silicone',['SILICONE']],['borracha',['BORRACHA','SBR']],['cobre',['COBRE']],['policarbonato',['POLIC','POLICARBONATO']],['ferro',['FERRO']]];
  function matOf(toks){var o=[];MATS.forEach(function(m){if(m[1].some(function(x){return toks.indexOf(x)>=0}))o.push(m[0])});return o}
  /* Características do item, lidas do descritivo (para o filtro e a ficha): material, cabeça, medida, comprimento,
     acabamento, formato, cor, corrente, polos, proteção, curva, horas, linha, faixa de cabo e parte */
  var ADIM=['cab','fmt','rosca','comp','mat','acab','form','rt','amp','pol','hr','ip','curva','cor','faixa','pos','lin'];
  var ELEC={plugue:1,tomada:1,disjuntor:1,dr:1,contator:1,rele:1,miolo:1,corpo:1,tampa:1,trava:1,capa:1,contato:1,borne:1,terminal:1,conector:1,chave:1,seletor:1,botao:1,sinaleiro:1,fonte:1,modulo:1,bloco:1,inserto:1,pino:1,anel:1,vedacao:1};
  function attrsOf(cr,ty){
    var s=' '+sN(cr).replace(/[();]/g,' $& ').replace(/,(?=\D|$)|(^|\D),/g,function(x,p){return (p||'')+' , '}).replace(/METRICA (\d+)/g,'M$1').replace(/\s+/g,' ')+' ',a={},m;
    function has(re){return re.test(s)}
    /* material */
    var inox=has(/[\s\-]AI[\s\-]|INOX/),g316=has(/[\s\-]316L?[\s\-]/),g304=has(/[\s\-]304[\s\-]/);
    if(inox)a.mat=g316?'Inox 316':g304?'Inox 304':'Inox';
    else if(has(/[\s\-](LTN|LTNQ|LT|LATAO)[\s\-]/))a.mat='Latão';
    else if(has(/[\s\-](AL|ALUMINIO)[\s\-]/))a.mat='Alumínio';
    else if(has(/[\s\-](AC|CARBONO)[\s\-]/))a.mat='Aço carbono';
    else if(has(/[\s\-](POLIC|POLICARBONATO|LEXAN)[\s\-]/))a.mat='Policarbonato';
    else if(has(/[\s\-](PA|PA66|PA12|POLIAMIDA)[\s\-]/))a.mat='Poliamida';
    else if(has(/[\s\-](NY|NYLON)[\s\-]/))a.mat='Nylon';
    else if(has(/ SILICONE /))a.mat='Silicone';
    else if(has(/ (BORRACHA|SBR) /))a.mat='Borracha';
    else if(has(/ FERRO /))a.mat='Ferro';
    else if(has(/ COBRE /))a.mat='Cobre';
    /* cabeça (acionamento) e formato da cabeça */
    if(ty==='parafuso'){
      if(has(/ ALLEN /))a.cab='Allen';else if(has(/ PHIL(LIPS|IPS)? /))a.cab='Phillips';else if(has(/ FENDA /))a.cab='Fenda';else if(has(/ TORX /))a.cab='Torx';else if(has(/ SEXT(AVAD[OA])?(M\d+)? /))a.cab='Sextavado';
      if(has(/ CILINDRICA /))a.fmt='Cilíndrica';else if(has(/ PAN /))a.fmt='Panela';else if(has(/ ABAULADA /))a.fmt='Abaulada';else if(has(/ (ESC|ESCAREADA|ESCAREADO)(M?[\d,]+)? /))a.fmt='Escareada';else if(has(/ CHATA /))a.fmt='Chata';else if(a.cab==='Sextavado')a.fmt='Sextavada';
      if(has(/ AUTO ATARR| ATARRAXANTE| ATARR /))a.rt='Autoatarraxante';
      m=/ (?:M\d+|\d+,\d+(?: ?MM)?|ESC[\d,]+ MM|SEXTAVADOM\d+|ESCM\d+) (\d{1,3}(?:,\d)?) ?MM /.exec(s.replace(/ (\d{1,3}(?:,\d)?)MM /g,' $1 MM '))||/ M\d+X(\d{2,3}) /.exec(s)||/ M\d+ X (\d{1,3}) /.exec(s);
      if(m)a.comp=m[1].replace(/^0+(?=\d)/,'')+' mm';
    }
    if(ty==='tampao'){if(has(/ (CABECA|CAB) (REDONDA|RED|REDONDO) /))a.cab='Redonda';else if(has(/ SEXTAVAD[OA] /))a.cab='Sextavada'}
    if(ty==='porca'){if(has(/ BORBOLETA /))a.form='Borboleta';else if(has(/ (TRAVANTE|AUTOTRAVANTE|PARLOCK|NYLOCK) /))a.form='Travante';else if(has(/ (CEGA|CALOTA) /))a.form='Cega';else if(has(/ SEXTAVAD[OA] /))a.form='Sextavada'}
    if(ty==='arruela'){if(has(/ PRESSAO /))a.form='Pressão';else if(has(/ DENTADA /))a.form='Dentada';else if(has(/ ONDULADA /))a.form='Ondulada';else if(has(/ LISA /))a.form='Lisa'}
    if(has(/ BICROMATIZAD[OA] /))a.acab='Bicromatizado';else if(has(/ ZINCAD[OA] /))a.acab='Zincado';else if(has(/ GALVANIZAD[OA] /))a.acab='Galvanizado';else if(has(/ NIQUELAD[OA] /))a.acab='Niquelado';
    /* medida da rosca: métrica, NPT, PG, BSP ou diâmetro do autoatarraxante (só quando há uma medida) */
    var sz=[];
    s.replace(/(?:[\s\-]|SEXTAVAD[OA]|ESC)M(\d{1,3})(?:X\d+(?: ?,\d+)?)?(?=[\s\-]|P )/g,function(x,n){sz.push('M'+(+n))});
    s.replace(/[\s\-]NPT (\d+(?:\.\d\/\d|\/\d)?(?: \d\/\d)?)G?(?= )/g,function(x,n){sz.push('NPT '+n.replace(' ','.'))});
    s.replace(/ PG ?(\d{1,2})(?= )/g,function(x,n){sz.push('PG '+n)});
    s.replace(/ BSP ?(\d+(?:\/\d)?)(?= )/g,function(x,n){sz.push('BSP '+n)});
    if(ty==='parafuso'&&!sz.length&&(m=/ (?:ESC)?(\d,\d)(?: ?MM)? /.exec(s)))sz.push('Ø '+m[1]+' mm');
    var u={};sz=sz.filter(function(x){return u[x]?0:(u[x]=1)});
    if(sz.length&&sz.length<=2&&ty!=='vedacao'){a.rosca=sz[0];var k=sz[0].split(' ')[0];if(!a.rt&&k!=='Ø')a.rt=k.charAt(0)==='M'?'Métrica':k}
    /* cor */
    if(has(/ (PRETO|PRETA) /))a.cor='Preto';else if(has(/ CINZA /))a.cor='Cinza';else if(has(/ AZUL /))a.cor='Azul';else if(has(/ (VERMELHO|VERMELHA) /))a.cor='Vermelho';else if(has(/ (AMARELO|AMARELA) /))a.cor='Amarelo';else if(has(/ (BRANCO|BRANCA) /))a.cor='Branco';else if(has(/ VERDE /))a.cor='Verde';else if(has(/ LARANJA /))a.cor='Laranja';
    else if(has(/ PT /)&&ty!=='parafuso')a.cor='Preto';else if(has(/ CZ /))a.cor='Cinza';else if(has(/ AZ /))a.cor='Azul';else if(has(/ VM /))a.cor='Vermelho';
    /* elétricos */
    if(ty==='disjuntor')s=s.replace(/ (\d) (\d)(A|KA) /g,' $1$2$3 ');
    if(ELEC[ty]){
      if((m=/[\s\/](\d{1,3}) ?A(?= )/.exec(s))&&!/ \d+\/\d+A /.test(s))a.amp=(+m[1])+' A';
      if(has(/ 3P\+(N\+T|T\+N) /))a.pol='3P+N+T';else if(has(/ 3P\+T /))a.pol='3P+T';else if(has(/ 2P\+T /))a.pol='2P+T';
      else if((m=/ (\d) ?(?:POLOS?|P) /.exec(s)))a.pol=m[1]+'P';
      if((m=/ (\d{1,2})H /.exec(s)))a.hr=(+m[1])+'h';
      if((m=/ CURVA ([BCD]) /.exec(s)))a.curva=m[1];
    }
    if((m=/ (IP ?\d{2}W?(?:\/IP ?\d{2}W?)?) /.exec(s)))a.ip=m[1].replace(/ /g,'');
    if(ty==='prensa'||ty==='vedacao'){if((m=/ \( (\d+(?:,\d+)?) ?- ?(\d+(?:,\d+)?) \) /.exec(s)))a.faixa=m[1].replace(/,0$/,'')+'–'+m[2].replace(/,0$/,'')+' mm'}
    if(ty==='vedacao'||ty==='anel'){if(has(/ SUPERIOR /))a.pos='Superior';else if(has(/ INFERIOR /))a.pos='Inferior';else if(has(/ EXTERN[OA] /))a.pos='Externa';else if(has(/ INTERN[OA] /))a.pos='Interna'}
    if((m=/ MAC\.([A-Z]+)\.(\d{3})/.exec(s)))a.lin=m[1]+' '+m[2];else if((m=/^ (041|042|014|015R?|E1F)[\s\/]/.exec(s)))a.lin=m[1];
    return a;
  }
  var REL={porca:['contraporca','rebite'],contraporca:['porca'],tampa:['tampao','capa'],tampao:['tampa'],vedacao:['anel','borracha'],anel:['vedacao'],disjuntor:['dr'],dr:['disjuntor'],borne:['terminal'],terminal:['borne'],rele:['contator'],contator:['rele'],chave:['seletor','botao'],seletor:['chave'],plugue:['tomada'],tomada:['plugue'],bucha:['luva','adaptador'],luva:['bucha','uniao'],suporte:['placa'],abracadeira:['presilha'],presilha:['abracadeira']};
  function lev(a,b){if(Math.abs(a.length-b.length)>2)return 9;var p=[],i,j;for(j=0;j<=b.length;j++)p[j]=j;for(i=1;i<=a.length;i++){var q=[i];for(j=1;j<=b.length;j++)q[j]=Math.min(p[j]+1,q[j-1]+1,p[j-1]+(a[i-1]===b[j-1]?0:1));p=q}return p[b.length]}
  /* Índice: um registro por código, com todas as posições onde ele está */
  function itemToks(s){var t=sTok(String(s).replace(/METRICA\s*(\d+)/gi,'M$1 METRICA $1'));var o=[];t.forEach(function(x){o.push(stem(x));if(/^M\d+X/.test(x)){var p=x.split('X');o.push(p[0]);if(p[1])o.push(p[1])}if(x.indexOf('-')>0&&!/^\d/.test(x))x.split('-').forEach(function(y){if(y)o.push(stem(y))})});return o}
  /* Leitura de cada descritivo (tipo, medidas, palavras): guardada por código+descritivo+tradução */
  var MKC={};
  function mkBase(c,dd,tr){var t=tr&&tr[trKey(dd||'')],k=c+'\u0001'+(dd||'')+'\u0001'+(t?t[0]:''),b=MKC[k];if(b)return b;
    var cr=core(dd||''),e={c:c,d:dd||'',cr:cr,ty:typeOf(cr),en:t?t[0]:'',zh:t?t[1]:''};
    e.tk=itemToks(cr+' '+c+' '+e.en);e.mat=matOf(sTok(cr));e.zt=e.zh;var tw=sTok(cr),sw=tw.map(stem),q=0;while(q<tw.length-1&&SKIP.test(sw[q]))q++;var mm=matchAt(sw,q,true);e.sk=(mm?mm.k+' ':'')+tw.slice(q+(mm?mm.w.length:0)).join(' ');e.a=attrsOf(cr,e.ty);
    return MKC[k]=e}
  function buildIdx(docs,tr){
    var by={},list=[];
    Object.keys(docs).forEach(function(id){var d=docs[id];Object.keys(d.g||{}).forEach(function(key){var m=/^([A-Z])(\d+)([A-Z]?)$/.exec(key);if(!m)return;(d.g[key].i||[]).forEach(function(x){
      if(!x.c||x.c===SC)return;
      var e=by[x.c];if(!e){e=by[x.c]=mkE(x.c,x.d);list.push(e)}
      if(x.p>0&&!(e.p>0))e.p=x.p;
      e.pos.push({e:id,r:d.r,a:d.a,k:m[1],n:m[3]?m[2]+m[3]:+m[2]});
    })})});
    /* Itens dos containers (Consulta de estoque, só códigos não bloqueados): entram na pesquisa mesmo sem estar nas ruas */
    var CT=state.ct||{};Object.keys(CT).forEach(function(c){var v=CT[c],e=by[c];if(!e){e=by[c]=mkE(c,v[0]);list.push(e)}e.ct=v[1];if(!(e.p>0)&&v[2]>0)e.p=v[2]});
    /* Demais produtos da empresa (Protheus com saldo + Painel), sem galão: entram com o endereço da prateleira */
    var PXX=state.px||{};Object.keys(PXX).forEach(function(c){if(by[c])return;var v=PXX[c],e=by[c]=mkE(c,v[0]);e.x=1;if(v[1]>0)e.p=v[1];list.push(e)});
    function mkE(c,dd){var b=mkBase(c,dd,tr),e={},k;for(k in b)e[k]=b[k];e.p=null;e.pos=[];e.a={};for(k in b.a)e.a[k]=b.a[k];e.ad=((state.ad&&state.ad[c])||[]).concat(mlAd(c));var nf=state.inf&&state.inf[c];if(nf)e.a.fab=nf[5]&&nf[5].length?nf[5]:['Não informado'];return e}
    list.forEach(function(e){e.pos.sort(function(a,b){return (+a.r-+b.r)||(a.a<b.a?-1:a.a>b.a?1:0)||(a.k<b.k?-1:1)||a.n-b.n})});
    return list;
  }
  function tokHit(e,q){
    var alts=ALI[q]||[q],num=/\d/.test(q);
    for(var i=0;i<alts.length;i++){var a=alts[i];
      if(CJK.test(a)){if(e.zt.indexOf(a)>=0)return true;continue}
      for(var j=0;j<e.tk.length;j++){var t=e.tk[j];if(t===a)return true;if(!num&&a.length>=3&&t.indexOf(a)===0)return true;if(num&&t.indexOf(a)===0&&!/[\d.,]/.test(t.charAt(a.length))&&/^[A-Z]/.test(a))return true}}
    return false;
  }
  /* Lê a pesquisa: acha o tipo (sinônimo, plural, abreviação, inglês, chinês ou erro de digitação) e o resto vira filtro */
  function parseQ(q,counts){
    var raw=String(q||'').trim(),out={ty:null,attrs:[],fix:null,code:null};if(!raw)return out;
    var zh=raw.match(/[㐀-鿿]+/g)||[],rest=raw.replace(/[㐀-鿿]+/g,' ');
    zh.forEach(function(z){var best=null;TY.forEach(function(t){t[7].forEach(function(w){if(z.indexOf(w)>=0&&(!best||w.length>best.l))best={k:t[0],l:w.length,w:w}})});
      if(best&&!out.ty){out.ty=best.k;z=z.replace(best.w,'')}
      if(z)AL.forEach(function(g){g.forEach(function(w){if(CJK.test(w)&&z.indexOf(w)>=0)out.attrs.push(w)})})});
    var w=sTok(rest).map(stem).filter(function(x){return !STOP[x]});
    if(!out.ty){
      for(var i=0;i<w.length&&!out.ty;i++){var m=matchAt(w,i,false);if(m){out.ty=m.k;w.splice(i,m.w.length)}}
      if(!out.ty)for(i=0;i<w.length&&!out.ty;i++){var x=w[i];if(x.length<4||/\d/.test(x))continue;
        var cand={};TYP.forEach(function(p){if(p.w.length===1&&p.w[0].indexOf(x)===0)cand[p.k]=1});var ks=Object.keys(cand);
        if(ks.length){ks.sort(function(a,b){return (counts[b]||0)-(counts[a]||0)});out.ty=ks[0];w.splice(i,1);break}
        var bd=9,bk=null,bw=null;TYP.forEach(function(p){if(p.w.length!==1)return;var d=lev(x,p.w[0]),lim=x.length>=8?2:x.length>=5?1:0;if(d<=lim&&d<bd){bd=d;bk=p.k;bw=p.w[0]}});
        if(bk&&!ALI[x]){out.ty=bk;out.fix=x;w.splice(i,1)}}
    }
    out.attrs=out.attrs.concat(w);
    return out;
  }
  /* Endereço de container: EXTA2C300P00 = container 30 (lado 0), C52A = container 52A */
  function ctN(n){n=String(n).toUpperCase();var m=/^(\d+)(A?)$/.exec(n);return m?p2(+m[1])+m[2]:n}
  function ctNo(a){var m=/^EXTA[12]C(\d\d)([0-9A-Z])P\d\d$/.exec(a)||/^EXTA[12]C(\d\d)(ALTO)$/.exec(a);return m?m[1]+(m[2]==='A'?'A':''):null}
  function ctA(a){var m=/^EXT(A[12])/.exec(a);return m?m[1]:''}
  function ctLbl(a){var n=ctNo(a);if(n)return tl('Container {0}',n)+(/ALTO$/.test(a)?' · '+tl('alto'):'');if(a==='EXTCONSUMO')return tl('Consumo (área externa)');return a}
  function natCmp(a,b){return a.localeCompare(b,'pt',{numeric:true,sensitivity:'base'})}
  function runSearch(list,q){
    var counts={};list.forEach(function(e){counts[e.ty]=(counts[e.ty]||0)+1});
    var P=parseQ(q,counts),res={P:P,main:[],rel:{},men:[]};
    /* Posição (R07G05, R7 A2 C3) ou código parcial */
    var pq=/^R?0*(\d{1,3})\s*(A[12])?\s*([GCB])\s*0*(\d{1,4})$/.exec(sN(q).replace(/\s+/g,' ').trim());
    if(pq){P.pos={r:p2(+pq[1]),a:pq[2]||null,k:pq[3],n:+pq[4]};P.ty=null;P.attrs=[];
      list.forEach(function(e){if(e.pos.some(function(x){return x.r===P.pos.r&&x.k===P.pos.k&&x.n===P.pos.n&&(!P.pos.a||x.a===P.pos.a)}))res.main.push(e)});
      res.main.sort(function(a,b){return natCmp(a.sk,b.sk)});return res}
    var cq=/^(?:CONTAINERS?|CONTEINER(?:ES|S)?|CONT|CTN|CT|C)(?:0*(\d{1,2}A?))?$/.exec(sN(q).replace(/\s+/g,''));
    if(cq&&(cq[1]||!/^C$/.test(sN(q).trim()))){var cn=cq[1]?ctN(cq[1]):'*';P.ctn=cn;P.ty=null;P.attrs=[];
      list.forEach(function(e){if(e.ct&&e.ct.some(function(a){return cn==='*'||ctNo(a)===cn}))res.main.push(e)});
      res.main.sort(function(a,b){return natCmp(a.sk,b.sk)});return res}
    var Q=sN(q).replace(/\s+/g,'');
    if(!P.ty&&!P.attrs.length)return res;
    var syn=P.ty?TYK[P.ty][5].map(function(s){return sTok(s).map(stem).join(' ')}):[];
    list.forEach(function(e){
      if(!P.attrs.every(function(a){return tokHit(e,a)})){
        if(!P.ty&&Q.length>=4&&/\d/.test(Q)&&/[A-Z]/.test(Q)&&(e.c.indexOf(Q)>=0||(e.ct&&e.ct.some(function(a){return a.indexOf(Q)>=0}))||e.ad.some(function(a){return a.indexOf(Q)>=0})))res.main.push(e);
        return}
      if(!P.ty){res.main.push(e);return}
      if(e.ty===P.ty){res.main.push(e);return}
      if((REL[P.ty]||[]).indexOf(e.ty)>=0){(res.rel[e.ty]||(res.rel[e.ty]=[])).push(e);return}
      var j=' '+e.tk.join(' ')+' ';if(syn.some(function(s){return s.length>2&&j.indexOf(' '+s+' ')>=0}))res.men.push(e);
    });
    /* Sem tipo: códigos parecidos primeiro, depois quem tem o termo no nome do tipo */
    function bySk(a,b){return natCmp(a.sk,b.sk)}
    if(!P.ty){res.main.sort(function(a,b){function sc(e){return e.c===Q?0:e.c.indexOf(Q)===0?1:e.c.indexOf(Q)>=0?2:3}return sc(a)-sc(b)||bySk(a,b)})}
    else res.main.sort(bySk);
    Object.keys(res.rel).forEach(function(k){res.rel[k].sort(bySk)});res.men.sort(bySk);
    return res;
  }
  /* Tipo da posição pelo "*Estoque R01C02/G03" da descrição: a letra cujo número é a sequência desta linha, nesta rua */
  function kindOf(desc,r,s){
    var m=/ESTOQUE\s*:?\s*([\s\S]*)$/i.exec(desc||'');if(!m)return null;
    var cur=null,hit=null;
    m[1].toUpperCase().split(/[\/,;\s]+/).forEach(function(t){
      var x=/^(?:R0*(\d{1,3}))?([A-Z])0*(\d{1,4})S?$/.exec(t);if(!x)return;
      if(x[1])cur=+x[1];
      if((cur==null||cur===+r)&&+x[3]===s&&!hit)hit=x[2];
    });
    return hit;
  }

  var vru=h('<div class="view" id="v-ru" hidden>'
    +'<section class="ru-pick" id="ru-pick" aria-label="Escolher rua" hidden><div class="ru-lbl"><h2 class="h2">'+TL('Rua')+'</h2><span id="ru-pn"></span></div><div class="chips" id="ru-chips" role="group" aria-label="Rua"></div><div class="ru-sw"><div class="seg seg2" id="ru-and" role="group" aria-label="Andar"></div><div class="seg seg2" id="ru-kind" role="group" aria-label="Tipo"></div></div></section>'
    +'<p class="empty ru-msg" id="ru-msg">'+tl('Carregando as ruas…')+'</p>'
    +'<section class="panel prog" id="ru-prog" aria-label="Andamento" hidden><div class="prog-top"><h2 class="h2" id="ru-ph">'+tl('Andamento')+'</h2><p class="pct" id="ru-pct"></p></div><div class="bar" aria-hidden="true"><i class="b-ok" id="ru-bok"></i><i class="b-sc" id="ru-bsc"></i><i class="b-no" id="ru-bno"></i></div><div class="legend legend6" role="group" aria-label="Filtrar">'
    +['ok','sc','no','todo','kg0','cf'].map(function(k){return '<button class="rl" type="button" data-rf="'+k+'" aria-pressed="false"><span class="lg-n">'+(k==='kg0'?'<span class="ic ic-kg">'+KG+'</span>':k==='sc'?'<span class="ic ic-sc">'+SCI+'</span>':k==='cf'?'<span class="ic ic-cf">'+CFI+'</span>':ic(k))+'<span id="ru-n-'+k+'">0</span></span><span class="lg-t">'+TL(RNP0[k])+'</span></button>'}).join('')
    +'</div><p class="filter-note" id="ru-fnote" hidden></p></section>'
    +'<section class="lane" id="ru-lane" hidden><div class="lane-h"><h2 id="ru-title"></h2><span class="lane-s" id="ru-sub"></span><span class="lane-c" id="ru-cnt"></span></div>'+'<div class="ru-key" role="note" aria-label="Legenda das cores"><p class="ru-key-t">'+TL('O que cada cor quer dizer')+'</p><ul>'+'<li><span class="kt" data-s="ok">G01</span><span class="kt-x"><b>'+TL('Feito')+'</b><span>'+TL('Verde: colocado no sistema')+'</span></span></li>'+'<li><span class="kt" data-s="sc">G01</span><span class="kt-x"><b>'+TL('Sem código')+'</b><span>'+TL('Amarelo: material sem código no sistema')+'</span></span></li>'+'<li><span class="kt" data-s="no">G01</span><span class="kt-x"><b>'+TL('Vazio')+'</b><span>'+TL('Azul: sem material dentro do galão')+'</span></span></li>'+'<li><span class="kt" data-s="todo">G01</span><span class="kt-x"><b>'+TL('Não feito')+'</b><span>'+TL('Cinza: não colocado no sistema')+'</span></span></li>'+'<li><span class="kt" data-s="ok"><span class="gl-cf">'+CFI+'</span>G01</span><span class="kt-x"><b>'+TL('Conferir')+'</b><span>'+TL('Bolinha vermelha: conferir o código')+'</span></span></li>'+'<li><span class="kt" data-s="ok">G01<i class="gl-kg">12 g</i></span><span class="kt-x"><b>'+TL('Com peso')+'</b><span>'+TL('Embaixo: peso de 1 unidade')+'</span></span></li>'+'</ul></div>'+'<div class="ggrid" id="ru-grid"></div><p class="empty" id="ru-empty" hidden>'+TL('Nada nesta situação.')+'</p><div class="ru-dl">'+(ESPS?'<button class="btn" type="button" id="ru-map"><svg viewBox="0 0 20 20" aria-hidden="true"><path d="M6 7V3h8v4M6 14H4a1 1 0 0 1-1-1V8a1 1 0 0 1 1-1h12a1 1 0 0 1 1 1v5a1 1 0 0 1-1 1h-2M6 11h8v6H6z" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round"/></svg>'+TL('Imprimir mapa da rua')+'</button>':'')+'<button class="btn" type="button" id="ru-dl"><svg viewBox="0 0 20 20" aria-hidden="true"><path d="M10 3v9m0 0-3.5-3.5M10 12l3.5-3.5M4 14.5V16a1 1 0 0 0 1 1h10a1 1 0 0 0 1-1v-1.5" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/></svg>'+TL('Baixar planilha da rua')+'</button><button class="btn" type="button" id="ru-inv"><svg viewBox="0 0 20 20" aria-hidden="true"><path d="M10 3v9m0 0-3.5-3.5M10 12l3.5-3.5M4 14.5V16a1 1 0 0 0 1 1h10a1 1 0 0 0 1-1v-1.5" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/></svg>'+TL('Baixar para inventário')+'</button><button class="btn" type="button" id="ru-pr"><svg viewBox="0 0 20 20" aria-hidden="true"><path d="M6 7V3h8v4M6 14H4a1 1 0 0 1-1-1V8a1 1 0 0 1 1-1h12a1 1 0 0 1 1 1v5a1 1 0 0 1-1 1h-2M6 11h8v6H6z" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round"/></svg>'+TL('Imprimir não feitos')+'</button><button class="btn-ghost-s ru-more" type="button" id="ru-more" hidden>'+TL('Criar mais galões ou caixas')+'</button></div></section>'
    +'<section class="panel sum" id="ru-own" aria-label="Planilhas" hidden><h2 class="h2">'+TL('Planilhas')+'</h2><div class="acts"><button class="btn" type="button" id="ru-exp">'+tl('Exportar alterações')+'</button><button class="btn-ghost-s" type="button" id="ru-imp">'+TL('Importar planilha')+'</button><button class="btn-link" type="button" id="ru-new">'+TL('Criar rua sem planilha')+'</button><button class="btn-ghost-s" type="button" id="ru-tr" hidden></button></div><details class="chg" id="ru-chg" hidden><summary id="ru-chg-s"></summary><div id="ru-chg-b"></div></details><input type="file" id="ru-file" accept=".xlsx,.xls" hidden></section>'
    +'</div>');
  app.appendChild(vru);
  var US_N=[177,126,117,104,135,135],usSel=1;try{var u0=+localStorage.getItem(LS+'-us');if(u0>=1&&u0<=6)usSel=u0}catch(e){}
  var US_BG='<svg class="ub-d" viewBox="0 0 1600 1000" preserveAspectRatio="xMidYMid slice" fill="none" stroke="currentColor" stroke-width="1" stroke-linecap="round" stroke-linejoin="round"><defs><symbol id="ub-cal" viewBox="0 0 600 160" overflow="visible"><rect x="0" y="44" width="560" height="30" rx="2"/><path d="M40 44V31M48 44V38M56 44V38M64 44V38M72 44V38M80 44V31M88 44V38M96 44V38M104 44V38M112 44V38M120 44V31M128 44V38M136 44V38M144 44V38M152 44V38M160 44V31M168 44V38M176 44V38M184 44V38M192 44V38M200 44V31M208 44V38M216 44V38M224 44V38M232 44V38M240 44V31M248 44V38M256 44V38M264 44V38M272 44V38M280 44V31M288 44V38M296 44V38M304 44V38M312 44V38M320 44V31M328 44V38M336 44V38M344 44V38M352 44V38M360 44V31M368 44V38M376 44V38M384 44V38M392 44V38M400 44V31M408 44V38M416 44V38M424 44V38M432 44V38M440 44V31M448 44V38M456 44V38M464 44V38M472 44V38M480 44V31M488 44V38M496 44V38M504 44V38M512 44V38M520 44V31M528 44V38M536 44V38" stroke-width=".8"/><path d="M0 74V150H24L44 74M0 44V8H14L24 44"/><rect x="150" y="38" width="118" height="42" rx="4"/><path d="M150 80V150H172L190 80"/><path d="M160 80V89M166 80V85M172 80V85M178 80V85M184 80V85M190 80V89M196 80V85M202 80V85M208 80V85M214 80V85M220 80V89M226 80V85M232 80V85M238 80V85M244 80V85M250 80V89" stroke-width=".8"/><circle cx="214" cy="28" r="9"/><path d="M205 28H223M214 37V38"/><path d="M560 59H596"/><text x="300" y="66" font-family="Geist Mono,monospace" font-size="11" fill="currentColor" stroke="none">0,02 mm</text></symbol><symbol id="ub-mill" viewBox="0 0 340 80" overflow="visible"><path d="M10 12H160V58H10Z"/><path d="M160 14H300Q312 14 312 26V44Q312 56 300 56H160"/><path d="M170 12C180 26 186 44 196 58"/><path d="M192 12C202 26 208 44 218 58"/><path d="M214 12C224 26 230 44 240 58"/><path d="M236 12C246 26 252 44 262 58"/><path d="M258 12C268 26 274 44 284 58"/><path d="M280 12C290 26 296 44 306 58"/><path d="M0 35H330" stroke-dasharray="16 3 2 3" stroke-width=".7"/><path d="M10 4V0M160 4V0M10 2H160" stroke-width=".7"/><text x="62" y="-4" font-family="Geist Mono,monospace" font-size="11" fill="currentColor" stroke="none">Ø 12 h6</text></symbol><symbol id="ub-drill" viewBox="0 0 320 60" overflow="visible"><path d="M0 10H130V40H0Z"/><path d="M130 8H262L292 25L262 42H130"/><path d="M140 8Q156 25 146 42"/><path d="M160 8Q176 25 166 42"/><path d="M180 8Q196 25 186 42"/><path d="M200 8Q216 25 206 42"/><path d="M220 8Q236 25 226 42"/><path d="M240 8Q256 25 246 42"/><path d="M-10 25H305" stroke-dasharray="16 3 2 3" stroke-width=".7"/><path d="M262 8L292 25L262 42" /><path d="M292 25L312 6M292 25L312 44" stroke-width=".6"/><text x="300" y="0" font-family="Geist Mono,monospace" font-size="11" fill="currentColor" stroke="none">118°</text></symbol><symbol id="ub-nut" viewBox="-90 -90 180 180" overflow="visible"><path d="M60.0 0.0 30.0 52.0 -30.0 52.0 -60.0 0.0 -30.0 -52.0 30.0 -52.0Z"/><circle r="52"/><circle r="26"/><path d="M0 -32A32 32 0 1 1 -32 0" stroke-width=".7"/><path d="M-82 0H82M0 -82V82" stroke-dasharray="16 3 2 3" stroke-width=".6"/><text x="16" y="-66" font-family="Geist Mono,monospace" font-size="11" fill="currentColor" stroke="none">M25</text></symbol><symbol id="ub-flange" viewBox="-120 -120 240 240" overflow="visible"><circle r="92"/><circle r="34"/><circle r="66" stroke-dasharray="16 3 2 3" stroke-width=".6"/><circle cx="57.2" cy="33.0" r="8"/><circle cx="0.0" cy="66.0" r="8"/><circle cx="-57.2" cy="33.0" r="8"/><circle cx="-57.2" cy="-33.0" r="8"/><circle cx="-0.0" cy="-66.0" r="8"/><circle cx="57.2" cy="-33.0" r="8"/><path d="M-108 0H108M0 -108V108" stroke-dasharray="16 3 2 3" stroke-width=".6"/><path d="M-92 110H92" stroke-width=".7"/><path d="M-92 98V116M92 98V116" stroke-width=".6"/><path d="M-92 110L-84.0 112.6L-84.0 107.4Z" fill="currentColor" stroke="none"/><path d="M92 110L84.0 107.4L84.0 112.6Z" fill="currentColor" stroke="none"/><text x="-20" y="105" font-family="Geist Mono,monospace" font-size="11" fill="currentColor" stroke="none">Ø 184</text><text x="40" y="-74" font-family="Geist Mono,monospace" font-size="11" fill="currentColor" stroke="none">6x Ø16</text></symbol><symbol id="ub-dim" viewBox="0 0 240 110" overflow="visible"><path d="M10 30H200" stroke-width=".7"/><path d="M10 18V40M200 18V40" stroke-width=".6"/><path d="M10 30L18.0 32.6L18.0 27.4Z" fill="currentColor" stroke="none"/><path d="M200 30L192.0 27.4L192.0 32.6Z" fill="currentColor" stroke="none"/><text x="72" y="24" font-family="Geist Mono,monospace" font-size="11" fill="currentColor" stroke="none">120 ±0,05</text><rect x="10" y="62" width="118" height="22"/><path d="M34 62V84M86 62V84"/><circle cx="22" cy="73" r="6"/><path d="M14 73H30M22 65V81" stroke-width=".7"/><text x="40" y="77" font-family="Geist Mono,monospace" font-size="11" fill="currentColor" stroke="none">0,02</text><text x="102" y="77" font-family="Geist Mono,monospace" font-size="11" fill="currentColor" stroke="none">A</text><path d="M150 84L158 70L166 84M158 70L176 62H210" /><text x="180" y="58" font-family="Geist Mono,monospace" font-size="11" fill="currentColor" stroke="none">Ra 0,8</text></symbol><symbol id="ub-bolt" viewBox="0 0 230 64" overflow="visible"><path d="M0 6H52V58H0Z"/><path d="M0 22H52M0 42H52" stroke-width=".6"/><path d="M52 18H214L222 26V38L214 46H52"/><path d="M80 18L84 46M89 18L93 46M98 18L102 46M107 18L111 46M116 18L120 46M125 18L129 46M134 18L138 46M143 18L147 46M152 18L156 46M161 18L165 46M170 18L174 46M179 18L183 46M188 18L192 46M197 18L201 46" stroke-width=".6"/><path d="M-8 32H230" stroke-dasharray="16 3 2 3" stroke-width=".6"/></symbol><symbol id="ub-sec" viewBox="0 0 160 70" overflow="visible"><clipPath id="ub-c"><path d="M0 0H160V30H110V70H50V30H0Z"/></clipPath><path d="M0 0H160V30H110V70H50V30H0Z"/><path d="M14 0L-56 70M26 0L-44 70M38 0L-32 70M50 0L-20 70M62 0L-8 70M74 0L4 70M86 0L16 70M98 0L28 70M110 0L40 70M122 0L52 70M134 0L64 70M146 0L76 70M158 0L88 70M170 0L100 70M182 0L112 70" stroke-width=".6" clip-path="url(#ub-c)"/><text x="64" y="-6" font-family="Geist Mono,monospace" font-size="11" fill="currentColor" stroke="none">A–A</text></symbol></defs><use href="#ub-drill" x="-40" y="250" width="320" height="60" transform="rotate(90 120 280)"/><use href="#ub-nut" x="60" y="520" width="150" height="150"/><use href="#ub-dim" x="40" y="790" width="220" height="100.833"/><use href="#ub-mill" x="1290" y="260" width="330" height="77.6471" transform="rotate(-90 1455 298.824)"/><use href="#ub-flange" x="1370" y="560" width="210" height="210"/><use href="#ub-bolt" x="1340" y="860" width="220" height="61.2174"/><use href="#ub-cal" x="480" y="520" width="640" height="170.667" transform="rotate(-4 800 605.333)"/><use href="#ub-sec" x="720" y="880" width="150" height="65.625"/></svg><svg class="ub-m" viewBox="0 0 400 900" preserveAspectRatio="xMidYMid slice" fill="none" stroke="currentColor" stroke-width="1" stroke-linecap="round" stroke-linejoin="round"><defs><symbol id="um-cal" viewBox="0 0 600 160" overflow="visible"><rect x="0" y="44" width="560" height="30" rx="2"/><path d="M40 44V31M48 44V38M56 44V38M64 44V38M72 44V38M80 44V31M88 44V38M96 44V38M104 44V38M112 44V38M120 44V31M128 44V38M136 44V38M144 44V38M152 44V38M160 44V31M168 44V38M176 44V38M184 44V38M192 44V38M200 44V31M208 44V38M216 44V38M224 44V38M232 44V38M240 44V31M248 44V38M256 44V38M264 44V38M272 44V38M280 44V31M288 44V38M296 44V38M304 44V38M312 44V38M320 44V31M328 44V38M336 44V38M344 44V38M352 44V38M360 44V31M368 44V38M376 44V38M384 44V38M392 44V38M400 44V31M408 44V38M416 44V38M424 44V38M432 44V38M440 44V31M448 44V38M456 44V38M464 44V38M472 44V38M480 44V31M488 44V38M496 44V38M504 44V38M512 44V38M520 44V31M528 44V38M536 44V38" stroke-width=".8"/><path d="M0 74V150H24L44 74M0 44V8H14L24 44"/><rect x="150" y="38" width="118" height="42" rx="4"/><path d="M150 80V150H172L190 80"/><path d="M160 80V89M166 80V85M172 80V85M178 80V85M184 80V85M190 80V89M196 80V85M202 80V85M208 80V85M214 80V85M220 80V89M226 80V85M232 80V85M238 80V85M244 80V85M250 80V89" stroke-width=".8"/><circle cx="214" cy="28" r="9"/><path d="M205 28H223M214 37V38"/><path d="M560 59H596"/><text x="300" y="66" font-family="Geist Mono,monospace" font-size="11" fill="currentColor" stroke="none">0,02 mm</text></symbol><symbol id="um-mill" viewBox="0 0 340 80" overflow="visible"><path d="M10 12H160V58H10Z"/><path d="M160 14H300Q312 14 312 26V44Q312 56 300 56H160"/><path d="M170 12C180 26 186 44 196 58"/><path d="M192 12C202 26 208 44 218 58"/><path d="M214 12C224 26 230 44 240 58"/><path d="M236 12C246 26 252 44 262 58"/><path d="M258 12C268 26 274 44 284 58"/><path d="M280 12C290 26 296 44 306 58"/><path d="M0 35H330" stroke-dasharray="16 3 2 3" stroke-width=".7"/><path d="M10 4V0M160 4V0M10 2H160" stroke-width=".7"/><text x="62" y="-4" font-family="Geist Mono,monospace" font-size="11" fill="currentColor" stroke="none">Ø 12 h6</text></symbol><symbol id="um-drill" viewBox="0 0 320 60" overflow="visible"><path d="M0 10H130V40H0Z"/><path d="M130 8H262L292 25L262 42H130"/><path d="M140 8Q156 25 146 42"/><path d="M160 8Q176 25 166 42"/><path d="M180 8Q196 25 186 42"/><path d="M200 8Q216 25 206 42"/><path d="M220 8Q236 25 226 42"/><path d="M240 8Q256 25 246 42"/><path d="M-10 25H305" stroke-dasharray="16 3 2 3" stroke-width=".7"/><path d="M262 8L292 25L262 42" /><path d="M292 25L312 6M292 25L312 44" stroke-width=".6"/><text x="300" y="0" font-family="Geist Mono,monospace" font-size="11" fill="currentColor" stroke="none">118°</text></symbol><symbol id="um-nut" viewBox="-90 -90 180 180" overflow="visible"><path d="M60.0 0.0 30.0 52.0 -30.0 52.0 -60.0 0.0 -30.0 -52.0 30.0 -52.0Z"/><circle r="52"/><circle r="26"/><path d="M0 -32A32 32 0 1 1 -32 0" stroke-width=".7"/><path d="M-82 0H82M0 -82V82" stroke-dasharray="16 3 2 3" stroke-width=".6"/><text x="16" y="-66" font-family="Geist Mono,monospace" font-size="11" fill="currentColor" stroke="none">M25</text></symbol><symbol id="um-flange" viewBox="-120 -120 240 240" overflow="visible"><circle r="92"/><circle r="34"/><circle r="66" stroke-dasharray="16 3 2 3" stroke-width=".6"/><circle cx="57.2" cy="33.0" r="8"/><circle cx="0.0" cy="66.0" r="8"/><circle cx="-57.2" cy="33.0" r="8"/><circle cx="-57.2" cy="-33.0" r="8"/><circle cx="-0.0" cy="-66.0" r="8"/><circle cx="57.2" cy="-33.0" r="8"/><path d="M-108 0H108M0 -108V108" stroke-dasharray="16 3 2 3" stroke-width=".6"/><path d="M-92 110H92" stroke-width=".7"/><path d="M-92 98V116M92 98V116" stroke-width=".6"/><path d="M-92 110L-84.0 112.6L-84.0 107.4Z" fill="currentColor" stroke="none"/><path d="M92 110L84.0 107.4L84.0 112.6Z" fill="currentColor" stroke="none"/><text x="-20" y="105" font-family="Geist Mono,monospace" font-size="11" fill="currentColor" stroke="none">Ø 184</text><text x="40" y="-74" font-family="Geist Mono,monospace" font-size="11" fill="currentColor" stroke="none">6x Ø16</text></symbol><symbol id="um-dim" viewBox="0 0 240 110" overflow="visible"><path d="M10 30H200" stroke-width=".7"/><path d="M10 18V40M200 18V40" stroke-width=".6"/><path d="M10 30L18.0 32.6L18.0 27.4Z" fill="currentColor" stroke="none"/><path d="M200 30L192.0 27.4L192.0 32.6Z" fill="currentColor" stroke="none"/><text x="72" y="24" font-family="Geist Mono,monospace" font-size="11" fill="currentColor" stroke="none">120 ±0,05</text><rect x="10" y="62" width="118" height="22"/><path d="M34 62V84M86 62V84"/><circle cx="22" cy="73" r="6"/><path d="M14 73H30M22 65V81" stroke-width=".7"/><text x="40" y="77" font-family="Geist Mono,monospace" font-size="11" fill="currentColor" stroke="none">0,02</text><text x="102" y="77" font-family="Geist Mono,monospace" font-size="11" fill="currentColor" stroke="none">A</text><path d="M150 84L158 70L166 84M158 70L176 62H210" /><text x="180" y="58" font-family="Geist Mono,monospace" font-size="11" fill="currentColor" stroke="none">Ra 0,8</text></symbol><symbol id="um-bolt" viewBox="0 0 230 64" overflow="visible"><path d="M0 6H52V58H0Z"/><path d="M0 22H52M0 42H52" stroke-width=".6"/><path d="M52 18H214L222 26V38L214 46H52"/><path d="M80 18L84 46M89 18L93 46M98 18L102 46M107 18L111 46M116 18L120 46M125 18L129 46M134 18L138 46M143 18L147 46M152 18L156 46M161 18L165 46M170 18L174 46M179 18L183 46M188 18L192 46M197 18L201 46" stroke-width=".6"/><path d="M-8 32H230" stroke-dasharray="16 3 2 3" stroke-width=".6"/></symbol><symbol id="um-sec" viewBox="0 0 160 70" overflow="visible"><clipPath id="um-c"><path d="M0 0H160V30H110V70H50V30H0Z"/></clipPath><path d="M0 0H160V30H110V70H50V30H0Z"/><path d="M14 0L-56 70M26 0L-44 70M38 0L-32 70M50 0L-20 70M62 0L-8 70M74 0L4 70M86 0L16 70M98 0L28 70M110 0L40 70M122 0L52 70M134 0L64 70M146 0L76 70M158 0L88 70M170 0L100 70M182 0L112 70" stroke-width=".6" clip-path="url(#um-c)"/><text x="64" y="-6" font-family="Geist Mono,monospace" font-size="11" fill="currentColor" stroke="none">A–A</text></symbol></defs><use href="#um-cal" x="-60" y="470" width="420" height="112" transform="rotate(-12 150 526)"/><use href="#um-nut" x="250" y="40" width="130" height="130"/><use href="#um-mill" x="-60" y="720" width="240" height="56.4706"/><use href="#um-flange" x="280" y="560" width="190" height="190"/><use href="#um-dim" x="150" y="820" width="200" height="91.6667"/><use href="#um-drill" x="-50" y="250" width="200" height="37.5" transform="rotate(90 50 268.75)"/></svg>';
  var usBg=h('<div class="us-bg" aria-hidden="true" hidden></div>');document.body.insertBefore(usBg,document.body.firstChild);
  var UB_DEFS=US_BG.slice(US_BG.indexOf('<defs>'),US_BG.indexOf('</defs>')+7),UB_A={"cal": 0.2667, "mill": 0.2353, "drill": 0.1875, "nut": 1.0, "flange": 1.0, "dim": 0.4583, "bolt": 0.2783, "sec": 0.4375},usBgK='',usSy=null,usSyP=0;
  var UB_D=[['drill',-40,150,320,90],['nut',60,520,150,0],['dim',40,790,220,0],['mill',1290,160,330,-90],['flange',1370,560,210,0],['bolt',1340,860,220,0],['sec',90,1250,150,0],['cal',1250,1300,380,-90],['nut',1420,1050,120,0],['dim',1330,1640,220,0],['flange',40,1500,190,0],['bolt',30,1820,220,0],['mill',-80,1950,300,-90]];
  var UB_M=[['nut',250,60,130,0],['cal',-60,470,420,-12],['flange',280,700,190,0],['mill',-80,900,240,-90],['dim',150,1050,200,0],['drill',-60,1250,200,90],['sec',230,1420,150,0],['bolt',-40,1600,220,-8],['nut',-40,1760,120,0]];
  var UB_N=['drill','nut','dim','mill','flange','bolt','sec','cal'];
  function usBgBuild(){
    if(usBg.hidden)return;
    var mob=innerWidth<860,W=mob?400:1600,S=mob?1800:2100,P=mob?UB_M:UB_D,sc=innerWidth/W,Hp=app.getBoundingClientRect().bottom+scrollY,H=Math.ceil(Hp*1.3/sc),k=W+'x'+H;
    usBg.style.height=Math.ceil(Hp)+'px';if(k===usBgK)return;usBgK=k;
    var it=[];for(var s=0;s*S<H;s++)P.forEach(function(q,n){var nm=s?UB_N[(UB_N.indexOf(q[0])+s*3)%UB_N.length]:q[0],x=q[1],y=q[2]+s*S,w=q[3],hh=w*UB_A[nm],r=q[4]+(s%2?6:0);if(nm==='cal'){w=Math.min(w,mob?300:420);hh=w*UB_A[nm];var cx=x>W/2?W-hh/2-28:hh/2+28,cy=Math.min(y+w/2,H/1.3-w/2-40);if(cy-w/2<0)return;r=90;x=cx-w/2;y=cy-hh/2}else if(y+hh>H/1.3-20)return;var sw=Math.abs(Math.sin(r*Math.PI/180))>.7,bw=sw?hh:w,bh=sw?w:hh,cx2=x+w/2,cy2=y+hh/2;it.push({nm:nm,x:x,y:y,w:w,hh:hh,r:r,b:[cx2-bw/2-30,cy2-bh/2-30,cx2+bw/2+30,cy2+bh/2+30]})});
    var ov=function(o,c){return o.b[0]<c.b[2]&&o.b[2]>c.b[0]&&o.b[1]<c.b[3]&&o.b[3]>c.b[1]},cals=[],u='';it.forEach(function(o){if(o.nm==='cal'&&!cals.some(function(c){return ov(o,c)}))cals.push(o)});
    it.forEach(function(o){if(o.nm==='cal'?cals.indexOf(o)<0:cals.some(function(c){return ov(o,c)}))return;u+='<use href="#ub-'+o.nm+'" x="'+o.x+'" y="'+o.y+'" width="'+o.w+'" height="'+o.hh.toFixed(1)+'"'+(o.r?' transform="rotate('+o.r+' '+(o.x+o.w/2)+' '+(o.y+o.hh/2).toFixed(1)+')"':'')+'/>'});
    usBg.innerHTML='<svg class="ub" viewBox="0 0 '+W+' '+H+'" preserveAspectRatio="xMidYMin meet" fill="none" stroke="currentColor" stroke-width="1" stroke-linecap="round" stroke-linejoin="round">'+UB_DEFS+u+'</svg>';
    usSy=usBg.firstChild;usPar();
  }
  function usPar(){usSyP=0;if(usSy&&!usBg.hidden)usSy.style.transform='translate3d(0,'+(-scrollY*.18).toFixed(1)+'px,0)'}
  addEventListener('scroll',function(){if(!usSyP&&!usBg.hidden){usSyP=1;requestAnimationFrame(usPar)}},{passive:true});
  addEventListener('resize',function(){clearTimeout(usBg._t);usBg._t=setTimeout(usBgBuild,150)});
  var vus=h('<div class="view" id="v-us" hidden><section class="ru-pick" aria-label="Escolher rua"><div class="ru-lbl"><h2 class="h2">'+TL('Rua')+'</h2><span id="us-tot"></span></div><div class="us-plates" id="us-chips" role="group" aria-label="Rua"></div></section><section class="lane" id="us-lane"><div class="us-hd"><div class="us-hd-t"><h2 class="us-h" id="us-title"></h2><div class="us-hc" id="us-cnt"></div></div><dl class="us-cb" id="us-cb"></dl><div class="us-rule" aria-hidden="true"></div></div><section class="panel prog us-prog" aria-label="Andamento"><div class="prog-top"><h2 class="h2">'+TL('Andamento')+'</h2><p class="pct" id="us-pct"></p></div><div class="bar" aria-hidden="true"><i class="b-ok" style="width:0"></i></div><div class="legend us-leg" id="us-leg"></div></section><div class="us-gh"><h2 class="h2">'+TL('Galões')+'</h2></div><div class="us-gg" id="us-grid" aria-hidden="true"></div></section></div>');
  function usHx(){return '<span class="us-hx" aria-hidden="true"><b>U</b></span>'}
  function usRender(){
    var N=US_N[usSel-1],G=esc(tl('galões'));
    $('us-chips').innerHTML=US_N.map(function(n,k){var s=k+1;return '<button class="us-p" type="button" data-us="'+s+'" aria-pressed="'+(usSel===s)+'" aria-label="U0'+s+', '+n+' '+G+'"><span class="us-p-t"><span class="us-p-n"><small>U</small>0'+s+'</span></span><span class="us-p-c"><span><b>'+n+'</b> '+G+'</span><span>0%</span></span><span class="us-p-bar" aria-hidden="true"><i style="width:0%"></i></span></button>'}).join('');
    $('us-title').setAttribute('aria-label','U0'+usSel);$('us-title').innerHTML=usHx()+'<span class="us-n">0'+usSel+'</span>';
    $('us-cnt').innerHTML='<b>'+N+'</b><span>'+G+'</span>';
    $('us-cb').innerHTML=[['Setor',tl('Usinagem')],['Posições',tl('{0} a {1}',1,N)]].map(function(r){return '<div><dt>'+esc(tl(r[0]))+'</dt><dd>'+esc(r[1])+'</dd></div>'}).join('');
    $('us-pct').innerHTML='<b>0%</b> '+esc(tl('feito · {0} de {1}',0,N));
    $('us-leg').innerHTML=[['ok','Feitos',0,ic('ok')],['sc','Sem código',0,'<span class="ic ic-sc">'+SCI+'</span>'],['no','Vazios',0,ic('no')],['todo','Não feitos',N,ic('todo')]].map(function(r){return '<div class="lg"><span class="lg-n">'+r[3]+'<span>'+r[2]+'</span></span><span class="lg-t">'+esc(tl(r[1]))+'</span></div>'}).join('');
    var sq='';for(var i=1;i<=N;i++)sq+='<div class="us-sq">'+i+'</div>';$('us-grid').innerHTML=sq;setTimeout(usBgBuild,60);
  }
  vus.addEventListener('click',function(e){var b=e.target.closest&&e.target.closest('[data-us]');if(!b)return;usSel=+b.dataset.us;try{localStorage.setItem(LS+'-us',String(usSel))}catch(x){}usRender()});
  app.appendChild(vus);
  /* MACLED: galpão próprio, ruas LD1, LD2… com endereços de prateleira (LD1A0C01EP02 = rua LD1, andar 0, coluna 01, lado E, prateleira 02).
     Dados em state.ml = {t,f,p:{endereço:[{c,d,q,v,m}]}}, vindos da planilha "Saldo por Endereço" (Código, Descrição, Localização, Quantidade, Preço, Moeda).
     Planilha nova troca só os endereços que ela traz; endereço fora da planilha fica como está. */
  var mlSel=null,mlQ='';try{mlSel=localStorage.getItem(LS+'-ml')}catch(e){}
  var vml=h('<div class="view" id="v-ml" hidden><section class="ml-pick" aria-label="Escolher rua"><div class="ml-lbl"><h2 class="h2">'+TL('Rua')+'</h2><span id="ml-tot"></span></div><div class="ml-chips" id="ml-chips" role="group" aria-label="Rua"></div></section><section class="lane" id="ml-lane"><div class="lane-h"><h2 id="ml-title"></h2><span class="lane-s" id="ml-sub"></span></div>'+ml3dLink('ml-3d')+'<input class="ml-q" id="ml-q" type="search" autocomplete="off" placeholder="'+esc(tl('Filtrar código, descritivo ou endereço'))+'"><div id="ml-list"></div><p class="empty" id="ml-empty" hidden></p><div class="ru-dl" id="ml-act" hidden><button class="btn" type="button" id="ml-imp">'+TL('Importar planilha da MACLED')+'</button><input type="file" id="ml-file" accept=".xlsx,.xls,.csv" hidden></div></section></div>');
  /* caio 29/12: galpão da MACLED em 3D navegável (página própria em macled-3d/, abre no endereço com #LD…) */
  function ml3dLink(cls,ad){return '<a class="'+cls+'" href="macled-3d/'+(ad?'#'+encodeURIComponent(ad):'')+'"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 3l8 4.5v9L12 21l-8-4.5v-9z"/><path d="M12 12l8-4.5M12 12v9M12 12L4 7.5"/></svg>'+esc(tl('Andar pela MACLED em 3D'))+'</a>'}
  function mlData(){return (state.ml&&state.ml.p)||{}}
  function mlRua(a){var m=/^(LD\d+)/.exec(a);return m?m[1]:null}
  function mlRuas(){var o={};Object.keys(mlData()).forEach(function(a){var r=mlRua(a);if(r)(o[r]||(o[r]=[])).push(a)});return o}
  function mlPos(a){var m=/^LD\d+A(\d+)(?:C(\d+)([EDC])P(\d+)|([A-Z]+)([EDC])P(\d+))$/.exec(a);if(!m)return '';var L={E:'esquerdo',D:'direito',C:'centro'};
    return m[2]?tl('Coluna {0} · lado {1} · prateleira {2}',m[2],tl(L[m[3]]),m[4]):tl('{0} · lado {1} · prateleira {2}',m[5],tl(L[m[6]]),m[7])}
  var MLM={'Real':'R$','Dólar':'US$','Dolar':'US$','Yuan':'¥','Euro':'€'};
  function mlNum(v,dg){return Number(v).toLocaleString('pt-BR',{maximumFractionDigits:dg})}
  function mlPreco(x){if(!(x.v>0))return x.m==='Estrutura'?tl('Estrutura'):'';return (MLM[x.m]||x.m||'')+' '+mlNum(x.v,4)}
  var mlIx=null;function mlAd(c){if(!mlIx){mlIx={};var p=mlData();Object.keys(p).forEach(function(a){p[a].forEach(function(x){var l=mlIx[x.c]||(mlIx[x.c]=[]);if(l.indexOf(a)<0)l.push(a)})})}return mlIx[c]||[]}
  function mlRender(){
    if(vml.hidden)return;
    var R=mlRuas(),ks=Object.keys(R).sort(function(a,b){return +a.slice(2)-+b.slice(2)}),p=mlData();
    if(!mlSel||!R[mlSel])mlSel=ks[0]||null;
    $('ml-act').hidden=ro;
    var ni=0;ks.forEach(function(r){R[r].forEach(function(a){ni+=p[a].length})});
    $('ml-tot').textContent=ks.length?tl('{0} ruas · {1} itens',ks.length,ni):'';
    $('ml-chips').innerHTML=ks.map(function(r){var n=0;R[r].forEach(function(a){n+=p[a].length});return '<button class="ml-chip" type="button" data-ml="'+r+'" aria-pressed="'+(r===mlSel)+'"><b>'+r+'</b><small>'+n+' '+esc(tl(n>1?'itens':'item'))+'</small></button>'}).join('');
    var em=$('ml-empty'),list=$('ml-list');
    if(!mlSel){$('ml-title').textContent='MACLED';$('ml-sub').textContent='';list.innerHTML='';$('ml-q').hidden=true;em.hidden=false;em.textContent=tl('Nenhum dado da MACLED ainda.');return}
    $('ml-q').hidden=false;
    var ads=R[mlSel].slice().sort(),q=mlQ.trim().toUpperCase(),nE=0,nI=0,col={},ord=[];
    ads.forEach(function(a){var its=p[a].filter(function(x){return !q||a.indexOf(q)>=0||x.c.indexOf(q)>=0||String(x.d||'').toUpperCase().indexOf(q)>=0});if(!its.length)return;nE++;nI+=its.length;
      var m=/^LD\d+A\d+(C\d+|[A-Z]+)/.exec(a),k=m?m[1]:'?';if(!col[k]){col[k]=[];ord.push(k)}col[k].push({a:a,i:its})});
    $('ml-title').textContent=mlSel+' · MACLED';
    $('ml-sub').textContent=tl('{0} itens em {1} endereços',nI,nE);
    list.innerHTML=ord.map(function(k){var t=/^C(\d+)$/.exec(k);return '<div class="ml-col"><h3 class="ml-ch">'+esc(t?tl('Coluna {0}',t[1]):k)+'</h3>'+col[k].map(function(e){
      return '<article class="ml-pos"><header><span class="ml-ad">'+esc(e.a)+'</span><span class="ml-ps">'+esc(mlPos(e.a))+'</span></header><ul>'+e.i.map(function(x){var pr=mlPreco(x);
        return '<li><div class="ml-it"><span class="ml-c">'+esc(x.c)+'</span><span class="ml-q2">'+mlNum(x.q,3)+'</span></div><p class="ml-d">'+esc(x.d||'')+'</p>'+(pr?'<p class="ml-v">'+esc(pr)+'</p>':'')+'</li>'}).join('')+'</ul></article>'}).join('')+'</div>'}).join('');
    em.hidden=nE>0;if(!nE)em.textContent=tl('Nada encontrado nesta rua.');
  }
  function mlParse(X,wb){
    var ws=wb.Sheets[wb.SheetNames[0]],rows=X.utils.sheet_to_json(ws,{header:1,defval:''}),hi=-1,col={};
    for(var i=0;i<rows.length&&i<20&&hi<0;i++){var hs=rows[i].map(norm);if(hs.indexOf('codigo')>=0&&hs.some(function(v){return v.indexOf('localiza')===0||v.indexOf('endereco')===0})){hi=i;hs.forEach(function(v,j){if(v==='codigo')col.c=j;else if(v.indexOf('descri')===0)col.d=j;else if(v.indexOf('localiza')===0||v.indexOf('endereco')===0)col.a=j;else if(v.indexOf('quant')===0)col.q=j;else if(v.indexOf('preco')===0)col.v=j;else if(v==='moeda')col.m=j})}}
    if(hi<0)throw {user:'Não achei as colunas "Código" e "Localização".'};
    function num(v){if(typeof v==='number')return v;v=String(v||'').trim();if(!v)return 0;if(v.indexOf(',')>=0)v=v.replace(/\./g,'').replace(',','.');var n=parseFloat(v);return isNaN(n)?0:n}
    var p={},n=0;
    for(i=hi+1;i<rows.length;i++){var r=rows[i],c=String(r[col.c]||'').trim().toUpperCase().replace(/\s+/g,''),a=String(r[col.a]||'').trim().toUpperCase().replace(/\s+/g,'');
      if(!c||!/^LD\d+/.test(a))continue;
      var it={c:c,d:col.d!=null?String(r[col.d]||'').trim().replace(/\s+/g,' '):'',q:col.q!=null?num(r[col.q]):0,v:col.v!=null?num(r[col.v]):0,m:col.m!=null?String(r[col.m]||'').trim():''};
      var l=p[a]||(p[a]=[]),o=l.filter(function(x){return x.c===c})[0];if(o)o.q+=it.q;else l.push(it);n++}
    if(!n)throw {user:'A planilha não tem endereços da MACLED (LD1, LD2…).'};
    return p;
  }
  function mlImport(f){
    toast('Lendo a planilha…');
    Promise.all([loadX(),f.arrayBuffer()]).then(function(r){return mlParse(r[0],r[0].read(r[1],{type:'array'}))}).then(function(np){
      var old=mlData(),ads=Object.keys(np),rs={},ni=0,nv=0,tr=0;ads.forEach(function(a){rs[mlRua(a)]=1;ni+=np[a].length;if(old[a])tr++;else nv++});
      var ds=tl('{0} itens em {1} endereços ({2}).',ni,ads.length,Object.keys(rs).sort().join(', '))+' '+tl('{0} endereços novos, {1} atualizados. Endereços que não estão na planilha ficam como estão.',nv,tr);
      return confirmBox(tl('Importar planilha da MACLED?'),ds,'Importar').then(function(ok){
        if(!ok)return;var p={},k;for(k in old)p[k]=old[k];for(k in np)p[k]=np[k];
        state.ml={t:Date.now(),f:String(f.name||'').slice(0,120),p:p};mlIx=null;sxL=null;keepLocal();schedule();mlRender();toast(tl('MACLED atualizada: {0} endereços.',ads.length));
      });
    }).catch(function(e){if(e&&e.user)toast(e.user);else toast('Não consegui ler esta planilha.')});
  }
  vml.addEventListener('click',function(e){var b=e.target.closest&&e.target.closest('[data-ml]');if(b){mlSel=b.dataset.ml;try{localStorage.setItem(LS+'-ml',mlSel)}catch(x){}mlRender();return}if(e.target.closest&&e.target.closest('#ml-imp'))$('ml-file').click()});
  vml.addEventListener('input',function(e){if(e.target.id==='ml-q'){mlQ=e.target.value;mlRender()}});
  vml.addEventListener('change',function(e){if(e.target.id==='ml-file'&&e.target.files[0]){mlImport(e.target.files[0]);e.target.value=''}});
  app.appendChild(vml);

  var h1=app.querySelector('h1'),meta=$('meta'),tabs=app.querySelector('.tabs'),stage=$('stage');
  var tab='ct',tab0=true;try{var t0=localStorage.getItem(LS+'-tab');if(t0==='ru'||t0==='us'||(t0==='inv'&&ESPS))tab=t0}catch(e){}
  /* caio (11/12): o espelho mostra só o Inventário */
  if(ESPS){tab='inv';if(tabs)tabs.hidden=true}
  if(HDL){tab='ru';setTimeout(function(){var x=document.getElementById('ru-dl');if(x){x.scrollIntoView({block:'center'});toast('Toque em "Baixar planilha da rua" para baixar.')}},900)}

  /* Cena 3D da aba Ruas: estante de dois andares (A1 no chão, A2 em cima) com caixas vermelhas e embalagens de papelão,
     sobre o piso com faixa amarela. A placa da longarina mostra a rua e o andar escolhidos, a câmera vai até o andar
     e um feixe laranja passa lendo as posições. three.js vem do jsDelivr só quando a aba Ruas abre; sem WebGL a faixa some. */
  var RACK=(function(){
    var URL3='https://cdn.jsdelivr.net/npm/three@0.160.0/build/three.module.min.js',T=null,P=null;
    function load(){if(!P)P=import(URL3).then(function(m){T=m;return m});return P}
    function hasGL(){try{var c=document.createElement('canvas');return !!(window.WebGLRenderingContext&&(c.getContext('webgl2')||c.getContext('webgl')))}catch(e){return false}}
    var RM=window.matchMedia?window.matchMedia('(prefers-reduced-motion: reduce)'):{matches:false};
    function clamp(v,a,b){return v<a?a:v>b?b:v}
    function eOut(t){return t>=1?1:1-Math.pow(2,-10*t)}
    function eIO(t){return t<.5?4*t*t*t:1-Math.pow(-2*t+2,3)/2}

    /* Geometria: peças da mesma cor viram uma malha só */
    function merge(gs){
      var a=gs.map(function(g){return g.index?g.toNonIndexed():g}),n=0,o=0;
      a.forEach(function(g){n+=g.attributes.position.array.length});
      var p=new Float32Array(n),q=new Float32Array(n);
      a.forEach(function(g){p.set(g.attributes.position.array,o);q.set(g.attributes.normal.array,o);o+=g.attributes.position.array.length;g.dispose()});
      var m=new T.BufferGeometry();m.setAttribute('position',new T.BufferAttribute(p,3));m.setAttribute('normal',new T.BufferAttribute(q,3));return m;
    }
    function box(w,h,d,x,y,z){var g=new T.BoxGeometry(w,h,d);g.translate(x,y,z);return g}
    function rrect(w,h,r){var s=new T.Shape(),x=-w/2,y=-h/2;s.moveTo(x+r,y);s.lineTo(x+w-r,y);s.quadraticCurveTo(x+w,y,x+w,y+r);s.lineTo(x+w,y+h-r);s.quadraticCurveTo(x+w,y+h,x+w-r,y+h);s.lineTo(x+r,y+h);s.quadraticCurveTo(x,y+h,x,y+h-r);s.lineTo(x,y+r);s.quadraticCurveTo(x,y,x+r,y);return s}
    function mesh(g,m){var o=new T.Mesh(g,m);o.castShadow=true;o.receiveShadow=true;return o}

    /* Texturas desenhadas em canvas: papelão (fibras, ondulado, bordas gastas, impressão), concreto, aço */
    function rnd(seed){var x=seed>>>0||1;return function(){x^=x<<13;x^=x>>>17;x^=x<<5;return (x>>>0)/4294967296}}
    function ctex(c,srgb){var t=new T.CanvasTexture(c);if(srgb!==false)t.colorSpace=T.SRGBColorSpace;t.anisotropy=8;return t}
    function cv(w,h){var c=document.createElement('canvas');c.width=w;c.height=h;return c}
    function kraftFace(w,h,seed,kind){
      var c=cv(w,h),x=c.getContext('2d'),r=rnd(seed),i;
      var base=['#b8884f','#b0824b','#bd8d55'][seed%3];x.fillStyle=base;x.fillRect(0,0,w,h);
      for(i=0;i<w;i+=5){x.fillStyle='rgba(60,35,10,'+(.025+r()*.02)+')';x.fillRect(i,0,2,h)}
      for(i=0;i<w*h/30;i++){x.fillStyle=r()<.5?'rgba(255,235,200,.10)':'rgba(70,40,10,.10)';x.fillRect(r()*w,r()*h,1+r()*3,1)}
      for(i=0;i<6;i++){var gx=r()*w,gy=r()*h,gr=20+r()*60,g=x.createRadialGradient(gx,gy,0,gx,gy,gr);g.addColorStop(0,'rgba(90,55,20,.07)');g.addColorStop(1,'rgba(90,55,20,0)');x.fillStyle=g;x.fillRect(0,0,w,h)}
      var e=Math.max(4,Math.min(w,h)*.04);
      [[0,0,w,e,0,0,0,e],[0,h-e,w,e,0,h,0,h-e],[0,0,e,h,0,0,e,0],[w-e,0,e,h,w,0,w-e,0]].forEach(function(q){var g=x.createLinearGradient(q[4],q[5],q[6],q[7]);g.addColorStop(0,'rgba(60,35,12,.32)');g.addColorStop(1,'rgba(60,35,12,0)');x.fillStyle=g;x.fillRect(q[0],q[1],q[2],q[3])});
      if(kind==='top'){x.fillStyle='rgba(40,22,8,.55)';x.fillRect(0,h/2-1.5,w,3);x.fillStyle='rgba(255,240,215,.18)';x.fillRect(0,h/2+1.5,w,2)}
      if(kind==='front'){
        var s=Math.min(w,h)*.16,px=w-s*1.55,py=h*.12;x.save();x.globalAlpha=.78;x.fillStyle='#24201b';x.strokeStyle='#24201b';x.lineWidth=s*.07;
        x.strokeRect(px-s*.12,py-s*.08,s*1.24,s*1.16);
        [0,.52].forEach(function(o){x.beginPath();x.moveTo(px+s*(.1+o),py+s*.42);x.lineTo(px+s*(.24+o),py+s*.12);x.lineTo(px+s*(.38+o),py+s*.42);x.closePath();x.fill();x.fillRect(px+s*(.205+o),py+s*.4,s*.07,s*.38)});
        x.fillRect(px+s*.06,py+s*.86,s*.88,s*.07);x.restore();
        x.fillStyle='rgba(36,32,27,.55)';x.font='600 '+Math.round(h*.055)+'px Geist,system-ui,sans-serif';x.fillText('PAPELÃO ONDULADO',w*.06,h*.93);
      }
      return ctex(c);
    }
    function concreteTex(){
      var w=1024,h=512,c=cv(w,h),x=c.getContext('2d'),r=rnd(7),i;
      x.fillStyle='#c4c6c3';x.fillRect(0,0,w,h);
      for(i=0;i<60;i++){var gx=r()*w,gy=r()*h,gr=30+r()*140,g=x.createRadialGradient(gx,gy,0,gx,gy,gr),d=r()<.5;g.addColorStop(0,d?'rgba(80,82,80,.08)':'rgba(255,255,255,.1)');g.addColorStop(1,'rgba(0,0,0,0)');x.fillStyle=g;x.fillRect(0,0,w,h)}
      for(i=0;i<w*h/14;i++){x.fillStyle=r()<.5?'rgba(255,255,255,.12)':'rgba(40,42,40,.12)';x.fillRect(r()*w,r()*h,1,1)}
      x.fillStyle='rgba(60,62,60,.35)';x.fillRect(w*.62,0,2,h);
      return ctex(c);
    }
    function fadeTex(){
      var c=cv(256,128),x=c.getContext('2d'),g=x.createRadialGradient(128,64,10,128,64,128);
      g.addColorStop(0,'#fff');g.addColorStop(.55,'#ddd');g.addColorStop(1,'#000');x.fillStyle=g;x.fillRect(0,0,256,128);return ctex(c,false);
    }
    function steelTex(){
      var w=512,h=128,c=cv(w,h),x=c.getContext('2d'),r=rnd(3),i;
      x.fillStyle='#9aa1a6';x.fillRect(0,0,w,h);
      for(i=0;i<900;i++){x.fillStyle=r()<.5?'rgba(255,255,255,.08)':'rgba(30,34,38,.08)';x.fillRect(r()*w,r()*h,20+r()*90,1)}
      x.fillStyle='rgba(30,34,38,.5)';[.25,.5,.75].forEach(function(f){x.fillRect(w*f,0,2,h)});x.fillStyle='rgba(255,255,255,.35)';[.25,.5,.75].forEach(function(f){x.fillRect(w*f+2,0,1,h)});
      return ctex(c);
    }
    function crate(mat){
      var W=.6,D=.4,H=.3,t=.014,g=[],i,s;
      g.push(box(W-.05,.022,D-.05,0,.011,0),box(W-.012,.02,D-.012,0,.03,0));
      for(s=-1;s<=1;s+=2){
        g.push(box(W,H-.04,t,0,.04+(H-.04)/2,s*(D/2-t/2)));
        for(i=0;i<9;i++)g.push(box(.016,H-.1,.012,-W/2+.07+i*(W-.14)/8,.05+(H-.1)/2,s*(D/2+.005)));
        g.push(box(W-.02,.014,.01,0,.13,s*(D/2+.006)));
        var x=s*(W/2-t/2),hh=.048,hy=H-.075,hw=.15,lo=hy-hh/2-.04,side=(D-2*t-hw)/2,up=H-(hy+hh/2);
        g.push(box(t,lo,D-2*t,x,.04+lo/2,0),box(t,up,D-2*t,x,hy+hh/2+up/2,0),box(t,hh,side,x,hy,-(hw/2+side/2)),box(t,hh,side,x,hy,hw/2+side/2));
        for(i=0;i<4;i++)g.push(box(.012,lo-.03,.016,s*(W/2+.005),.055+(lo-.03)/2,-D/2+.08+i*(D-.16)/3));
      }
      [[1,1],[1,-1],[-1,1],[-1,-1]].forEach(function(q){var cy=new T.CylinderGeometry(.02,.02,H-.04,14);cy.translate(q[0]*(W/2-.012),.04+(H-.04)/2,q[1]*(D/2-.012));g.push(cy)});
      var r=.024,lh=.03;
      g.push(box(W+.014,lh,r,0,H-lh/2,D/2-r/2+.007),box(W+.014,lh,r,0,H-lh/2,-D/2+r/2-.007),box(r,lh,D,W/2-r/2+.007,H-lh/2,0),box(r,lh,D,-W/2+r/2-.007,H-lh/2,0));
      return mesh(merge(g),mat);
    }
    /* Embalagem de papelão: caixa com aba no topo, fita, etiqueta com código de barras na frente */
    function carton(M,W,H,D,seed){
      var o=new T.Group(),k=900;o.userData.fp=[W*1.3,D*1.4];
      function m(t){return new T.MeshStandardMaterial({map:t,roughness:.9,envMapIntensity:.4})}
      var side=m(kraftFace(Math.round(Math.min(512,D*k)),Math.round(Math.min(512,H*k)),seed,'side')),
          front=m(kraftFace(Math.round(Math.min(512,W*k)),Math.round(Math.min(512,H*k)),seed+1,'front')),
          top=m(kraftFace(Math.round(Math.min(512,W*k)),Math.round(Math.min(512,D*k)),seed+2,'top'));
      var body=new T.Mesh(new T.BoxGeometry(W,H,D),[side,side,top,side,front,side]);body.position.y=H/2;body.castShadow=body.receiveShadow=true;o.add(body);
      var tw=Math.min(.055,W*.15);
      o.add(mesh(merge([box(W+.003,.0015,tw,0,H+.0008,0),box(.0015,.09,tw,W/2+.0008,H-.045,0),box(.0015,.09,tw,-W/2-.0008,H-.045,0)]),M.tape));
      var lw=Math.min(.15,W*.4),lh=lw*.62,lb=new T.Mesh(new T.PlaneGeometry(lw,lh),M.label);lb.position.set(-W/2+lw/2+.035,H*.5,D/2+.001);o.add(lb);
      return o;
    }
    /* Placa da longarina: rua grande em estêncil, andar ao lado; a ativa tem a faixa laranja */
    function drawPlate(cv,r,a,on){
      var c=cv.getContext('2d'),w=cv.width,h=cv.height,SF='"Merriweather",Georgia,"Times New Roman",serif';
      c.fillStyle=on?'#ffffff':'#e6e8ea';c.fillRect(0,0,w,h);
      c.fillStyle=on?'#e0560f':'#9aa1a7';c.fillRect(0,0,h*.15,h);
      c.textBaseline='middle';
      var t=r?'R'+r:'R—',y=h*.52;
      c.fillStyle=on?'#14181b':'#262b2f';
      c.font='900 '+Math.round(h*.66)+'px '+SF;c.fillText(t,h*.34,y);
      var tw=c.measureText(t).width,bx=h*.34+tw+h*.2,bh=h*.66;
      c.font='900 '+Math.round(h*.44)+'px '+SF;
      var aw=c.measureText(a).width,pad=h*.16;
      c.fillStyle=on?'#e0560f':'#262b2f';c.fillRect(bx,(h-bh)/2,aw+pad*2,bh);
      c.fillStyle='#ffffff';c.fillText(a,bx+pad,y);
      c.strokeStyle='rgba(0,0,0,.22)';c.lineWidth=h*.03;c.strokeRect(0,0,w,h);
    }
    function envMap(rd){
      var sc=new T.Scene(),g=new T.BoxGeometry();g.deleteAttribute('uv');
      var room=new T.Mesh(g,new T.MeshStandardMaterial({side:T.BackSide,color:0x9ea3a8}));room.position.set(0,9,0);room.scale.set(30,22,30);sc.add(room);
      var pl=new T.PointLight(0xffffff,700,30,2);pl.position.set(0,16,0);sc.add(pl);
      [[60,-14.5,11,6,.1,3,5],[30,14.5,10,-2,.1,4,7],[36,0,9,14.5,7,4,.1],[90,0,19.8,0,9,.1,9]].forEach(function(v){
        var m=new T.Mesh(g,new T.MeshBasicMaterial({color:new T.Color().setScalar(v[0])}));m.position.set(v[1],v[2],v[3]);m.scale.set(v[4],v[5],v[6]);sc.add(m);
      });
      var pm=new T.PMREMGenerator(rd),tx=pm.fromScene(sc,.04).texture;pm.dispose();return tx;
    }
    function labelTex(){
      var c=cv(512,320),x=c.getContext('2d');
      x.fillStyle='#f6f5f0';x.fillRect(0,0,512,320);x.fillStyle='#1b1d1f';
      x.fillRect(36,34,260,22);x.fillRect(36,72,170,14);x.fillRect(330,34,146,52);x.fillStyle='#f6f5f0';x.fillRect(338,42,130,36);x.fillStyle='#1b1d1f';
      for(var i=0,px=36;px<476;i++){var w=3+((i*7)%3)*3;x.fillRect(px,120,w,150);px+=w+3+((i*5)%2)*3}
      x.fillStyle='rgba(0,0,0,.12)';x.fillRect(0,0,512,3);x.fillRect(0,317,512,3);
      return ctex(c);
    }
    function perfTex(){
      var c=cv(64,128),x=c.getContext('2d');
      x.fillStyle='#d3dae0';x.fillRect(0,0,64,128);x.fillStyle='rgba(255,255,255,.35)';x.fillRect(0,0,6,128);x.fillStyle='rgba(40,46,52,.18)';x.fillRect(58,0,6,128);
      x.fillStyle='#262c31';x.beginPath();x.moveTo(24,28);x.lineTo(40,28);x.lineTo(40,60);x.lineTo(32,72);x.lineTo(24,60);x.closePath();x.fill();
      x.fillStyle='rgba(255,255,255,.5)';x.fillRect(24,73,16,2);
      var t=ctex(c);t.wrapS=t.wrapT=T.RepeatWrapping;return t;
    }

    function mount(host){
      if(!hasGL())return Promise.resolve(null);
      return load().then(function(){return build(host)},function(){return null});
    }

    function build(host){
      var rd;try{rd=new T.WebGLRenderer({antialias:true,alpha:true,powerPreference:'low-power'})}catch(e){return null}
      rd.setClearColor(0x000000,0);rd.toneMapping=T.ACESFilmicToneMapping;rd.toneMappingExposure=1;
      rd.shadowMap.enabled=true;rd.shadowMap.type=T.PCFSoftShadowMap;rd.shadowMap.autoUpdate=false;rd.shadowMap.needsUpdate=true;
      var cv=rd.domElement;cv.className='rk-cv';cv.setAttribute('aria-hidden','true');host.appendChild(cv);
      var sc=new T.Scene();sc.environment=envMap(rd);
      var cam=new T.PerspectiveCamera(24,2,.1,40);

      var M={
        red:new T.MeshPhysicalMaterial({color:0xb3141f,roughness:.46,clearcoat:.3,clearcoatRoughness:.35,sheen:.3,sheenRoughness:.6,sheenColor:0xff6a5a,envMapIntensity:.6}),
        tape:new T.MeshPhysicalMaterial({color:0xcfa26a,roughness:.18,clearcoat:1,clearcoatRoughness:.12,transparent:true,opacity:.82,envMapIntensity:.9}),
        label:new T.MeshStandardMaterial({map:labelTex(),roughness:.7}),
        post:new T.MeshStandardMaterial({color:0xc8d4e6,map:perfTex(),metalness:.5,roughness:.38,envMapIntensity:.8}),
        beam:new T.MeshPhysicalMaterial({color:0xd9500c,metalness:.15,roughness:.42,clearcoat:.4,clearcoatRoughness:.3,envMapIntensity:.7}),
        deck:new T.MeshStandardMaterial({color:0xaab0b5,map:steelTex(),metalness:.35,roughness:.5,envMapIntensity:.6}),
        paint:new T.MeshStandardMaterial({color:0xf0b000,roughness:.8}),
        edge:new T.MeshStandardMaterial({color:0xeef0f2,roughness:.6})
      };
      M.post.map.repeat.set(1,46);M.post.map.anisotropy=8;

      /* Estante: 2,66 m de vão, andar 1 no chão, andar 2 a 1,04 m */
      var LV={A1:.155,A2:1.195},rack=new T.Group(),i;
      [-1.36,1.36].forEach(function(x){[-.38,.38].forEach(function(z){rack.add(mesh(box(.07,2.3,.06,x,1.15,z),M.post))});
        [.32,1.0,1.75].forEach(function(y){rack.add(mesh(box(.026,.026,.7,x,y,0),M.post))});
      });
      var plates={};
      ['A1','A2'].forEach(function(a){
        var y=LV[a]-.055;
        var bmm=mesh(merge([box(2.66,.11,.05,0,y,.405),box(2.66,.11,.05,0,y,-.405)]),M.beam);bmm.castShadow=false;rack.add(bmm);
        var dk=mesh(new T.BoxGeometry(2.64,.022,.78),M.deck);dk.position.set(0,LV[a]-.011,0);dk.castShadow=false;rack.add(dk);
        var c=document.createElement('canvas');c.width=640;c.height=176;
        var tx=new T.CanvasTexture(c);tx.colorSpace=T.SRGBColorSpace;tx.anisotropy=Math.min(8,rd.capabilities.getMaxAnisotropy());
        var face=new T.MeshStandardMaterial({map:tx,roughness:.5});
        var pl=new T.Mesh(new T.BoxGeometry(.4,.11,.008),[M.edge,M.edge,M.edge,M.edge,face,M.edge]);
        pl.position.set(-.64,y,.435);pl.castShadow=true;rack.add(pl);
        plates[a]={m:pl,cv:c,tx:tx};
      });
      sc.add(rack);

      /* Objetos: caixas vermelhas (C) e embalagens de papelão para o realce ao trocar de tipo */
      var objs=[];
      var ac=document.createElement('canvas');ac.width=ac.height=128;var ax=ac.getContext('2d'),ag=ax.createRadialGradient(64,64,0,64,64,64);
      ag.addColorStop(0,'rgba(0,0,0,.55)');ag.addColorStop(.55,'rgba(0,0,0,.28)');ag.addColorStop(1,'rgba(0,0,0,0)');ax.fillStyle=ag;ax.fillRect(0,0,128,128);
      var aoM=new T.MeshBasicMaterial({map:new T.CanvasTexture(ac),transparent:true,depthWrite:false,opacity:.75});
      function ao(x,y,z,w,d,ry){var m=new T.Mesh(new T.PlaneGeometry(w,d),aoM);m.rotation.set(-Math.PI/2,0,ry||0);m.position.set(x,y+.002,z);m.renderOrder=1;sc.add(m)}
      function put(o,k,x,y,z,ry){o.position.set(x,y,z);o.rotation.y=ry||0;sc.add(o);
        var fp=k==='C'?[.78,.56]:o.userData.fp;if(Math.abs(y-LV.A1)<.05||Math.abs(y-LV.A2)<.05)ao(x,y,z,fp[0],fp[1],ry);objs.push({o:o,k:k,x:x,y:y});return o}
      var y1=LV.A1,y2=LV.A2;
      put(crate(M.red),'C',-.78,y1,.03,.05);put(crate(M.red),'C',-.79,y1+.3,.01,-.03);
      put(carton(M,.48,.34,.4,11),'E',-.12,y1,.02,.04);put(carton(M,.34,.2,.28,16),'E',-.1,y1+.34,0,-.1);
      put(crate(M.red),'C',.47,y1,.03,-.03);
      put(carton(M,.38,.28,.34,21),'E',1.0,y1,.04,-.06);
      put(carton(M,.5,.36,.4,26),'E',-.84,y2,.02,-.04);put(carton(M,.32,.22,.3,31),'E',-.86,y2+.36,.01,.12);
      put(crate(M.red),'C',-.17,y2,.02,.03);put(crate(M.red),'C',-.16,y2+.3,0,-.04);
      put(carton(M,.4,.3,.36,36),'E',.46,y2,.04,.08);
      put(carton(M,.36,.26,.34,41),'E',.98,y2,.02,-.05);

      /* Piso de concreto que some nas bordas, com a faixa amarela pintada */
      var floor=new T.Mesh(new T.PlaneGeometry(6,3.2),new T.MeshStandardMaterial({color:0x7d807c,map:concreteTex(),alphaMap:fadeTex(),transparent:true,roughness:.9,envMapIntensity:.35}));floor.position.z=.35;floor.rotation.x=-Math.PI/2;floor.receiveShadow=true;sc.add(floor);
      var lane=new T.Mesh(new T.PlaneGeometry(5.2,.09),new T.MeshStandardMaterial({color:0xf0b000,roughness:.7,alphaMap:fadeTex(),transparent:true}));lane.rotation.x=-Math.PI/2;lane.position.set(0,.002,.48);lane.receiveShadow=true;sc.add(lane);

      /* Luz: sol quase a pino (faz as sombras no tabuleiro), luz de frente à esquerda, contraluz fria */
      sc.add(new T.HemisphereLight(0xf4f6ff,0xa9a296,.22));
      var sun=new T.DirectionalLight(0xfff1e0,1.5);sun.position.set(-3.2,4,-.3);sun.target.position.set(0,.6,.2);sc.add(sun,sun.target);
      sun.castShadow=true;sun.shadow.mapSize.set(2048,2048);sun.shadow.bias=-.0003;sun.shadow.normalBias=.015;sun.shadow.radius=3;
      var sh=sun.shadow.camera;sh.left=-2;sh.right=2;sh.top=1.8;sh.bottom=-1.6;sh.near=1;sh.far=10;
      var key=new T.DirectionalLight(0xfff8ef,.35);key.position.set(-3,2.4,4.2);sc.add(key);
      var rim=new T.DirectionalLight(0xdce6ff,1.1);rim.position.set(2.8,2.4,-3);sc.add(rim);
      /* Luminária de cada andar: luz de frente que cai das bordas para o centro, como foto de armazém */
      ['A1','A2'].forEach(function(lv){var sp=new T.SpotLight(0xfff3e2,9,6,.75,.95,1.6);sp.position.set(-.5,LV[lv]+1.05,1.9);sp.target.position.set(.15,LV[lv]+.12,-.1);sc.add(sp,sp.target)});

      /* Feixe de leitura: linha laranja viva, cortina translúcida na profundidade do andar e luz que tinge o que passa */
      var beam=new T.Group(),bm=new T.MeshBasicMaterial({color:0xff5a0a,transparent:true,opacity:1,depthWrite:false,toneMapped:false});
      var slab=new T.Mesh(new T.BoxGeometry(.012,.86,.012),bm);slab.position.set(0,.43,.42);beam.add(slab);
      var foot=new T.Mesh(new T.BoxGeometry(.012,.003,.8),bm);foot.position.set(0,.002,0);beam.add(foot);
      var gc=document.createElement('canvas');gc.width=64;gc.height=64;var gx=gc.getContext('2d'),gg=gx.createLinearGradient(0,0,64,0);
      gg.addColorStop(0,'rgba(255,90,10,.04)');gg.addColorStop(1,'rgba(255,90,10,.4)');gx.fillStyle=gg;gx.fillRect(0,0,64,64);
      gx.globalCompositeOperation='destination-in';var gv=gx.createLinearGradient(0,0,0,64);gv.addColorStop(0,'rgba(0,0,0,0)');gv.addColorStop(.45,'rgba(0,0,0,1)');gx.fillStyle=gv;gx.fillRect(0,0,64,64);
      var gm=new T.MeshBasicMaterial({map:new T.CanvasTexture(gc),transparent:true,depthWrite:false,side:T.DoubleSide,toneMapped:false});
      var sheet=new T.Mesh(new T.PlaneGeometry(.82,.86),gm);sheet.rotation.y=Math.PI/2;sheet.position.set(0,.43,.01);beam.add(sheet);
      var bl=new T.PointLight(0xff8c4a,0,1.05,2);bl.position.set(0,.5,.55);sc.add(bl);
      sc.add(beam);try{rd.compile(sc,cam)}catch(e){}beam.visible=false;

      var S={r:null,a:'A1',k:'G'},camY=.52,yFrom=.52,yTo=.52,yT0=-1,born=performance.now(),az=0,azV=0,drag=null,sweep=-1,kPulse=-1,flip=null,on=false,vis=true,raf=0,tmo=0;
      var ORB=.26,ELEV=.16;
      function lvY(a){return a==='A2'?1.56:.47}
      function paint(){['A1','A2'].forEach(function(a){drawPlate(plates[a].cv,S.r,a,a===S.a);plates[a].tx.needsUpdate=true})}
      paint();if(document.fonts&&document.fonts.load)Promise.all([document.fonts.load('900 60px Merriweather'),document.fonts.load('800 60px "Big Shoulders Stencil Display"')]).then(function(){paint();kick()},function(){});
      else paint();

      function size(){
        var w=host.clientWidth,h=host.clientHeight;if(!w||!h)return;
        rd.setPixelRatio(Math.min(window.devicePixelRatio||1,2));rd.setSize(w,h,false);rd.shadowMap.needsUpdate=true;cam.aspect=w/h;cam.updateProjectionMatrix();
      }
      var ro=window.ResizeObserver?new ResizeObserver(function(){size();kick()}):null;if(ro)ro.observe(host);else window.addEventListener('resize',function(){size();kick()});
      size();

      function frame(now){
        raf=0;
        var reduce=RM.matches,t=(now-born)/1000,intro=reduce?1:eOut(clamp((now-born)/1300,0,1));
        if(yT0>=0){var k=reduce?1:clamp((now-yT0)/900,0,1);camY=yFrom+(yTo-yFrom)*eIO(k);if(k>=1){yT0=-1;camY=yTo;sweep=now}}
        if(!drag){azV+=(-az*16-azV*8)*.016;az+=azV*.016}
        var drift=reduce?0:.05*Math.sin(t*2*Math.PI/17);
        var tan=Math.tan(cam.fov*Math.PI/360),dist=Math.max(1.34/(tan*cam.aspect),.62/tan);
        dist*=1+.28*(1-intro);
        var a=ORB+drift+az-.3*(1-intro),e=ELEV+.1*(1-intro)+(reduce?0:.012*Math.sin(t*2*Math.PI/23));
        cam.position.set(Math.sin(a)*Math.cos(e)*dist,camY+Math.sin(e)*dist,Math.cos(a)*Math.cos(e)*dist);
        cam.lookAt(0,camY,0);
        /* Feixe: atravessa o andar ativo em 1,6 s */
        var bx=null;
        if(sweep>=0&&!reduce&&now>=sweep){var s=(now-sweep)/1600;if(s>=1){sweep=-1}else{bx=-1.45+2.9*eIO(clamp(s,0,1));var fade=Math.min(1,s*6,(1-s)*6);beam.visible=true;beam.position.set(bx,LV[S.a],0);bl.position.set(bx,LV[S.a]+.5,.55);bm.opacity=fade;gm.opacity=fade;bl.intensity=2.6*fade}}
        if(bx===null){beam.visible=false;bl.intensity=0}
        var kp=kPulse>=0?clamp((now-kPulse)/560,0,1):1;if(kp>=1)kPulse=-1;
        /* Ao trocar o tipo, as peças daquele tipo no andar dão um pulinho */
        objs.forEach(function(o){var up=0;if(kPulse>=0&&o.k===S.k&&Math.abs(o.y-LV[S.a])<.5)up=.035*(kp<.3?eOut(kp/.3):1-eIO((kp-.3)/.7));o.o.position.y=o.y+up});if(kPulse>=0||kp<1)rd.shadowMap.needsUpdate=true;
        if(flip){var f=clamp((now-flip.t)/520,0,1),ang=f<.5?Math.PI/2*Math.pow(f*2,2):-Math.PI/2*(1-eOut((f-.5)*2));['A1','A2'].forEach(function(a){plates[a].m.rotation.x=ang});if(f>=.5&&!flip.done){flip.done=true;paint()}if(f>=1)flip=null}
        rd.render(sc,cam);
        var busy=intro<1||yT0>=0||sweep>=0||kPulse>=0||flip||drag||Math.abs(az)>.001||Math.abs(azV)>.001;
        if(on&&vis){if(busy)raf=requestAnimationFrame(frame);else if(!reduce)tmo=setTimeout(function(){tmo=0;raf=requestAnimationFrame(frame)},50)}
      }
      function kick(){if(!on||!vis)return;if(tmo){clearTimeout(tmo);tmo=0}if(!raf)raf=requestAnimationFrame(frame)}

      /* Arrastar para girar um pouco; volta sozinho */
      cv.style.touchAction='pan-y';
      cv.addEventListener('pointerdown',function(e){drag={x:e.clientX,a:az};azV=0;try{cv.setPointerCapture(e.pointerId)}catch(x){}kick()});
      cv.addEventListener('pointermove',function(e){if(!drag)return;az=clamp(drag.a+(e.clientX-drag.x)*.006,-.55,.55);kick()});
      function up(){drag=null;kick()}
      cv.addEventListener('pointerup',up);cv.addEventListener('pointercancel',up);
      if('IntersectionObserver' in window)new IntersectionObserver(function(es){vis=es[es.length-1].isIntersecting;kick()}).observe(host);
      document.addEventListener('visibilitychange',function(){vis=!document.hidden;kick()});

      var first=true;
      return {
        set:function(o){
          var now=performance.now(),ch=false;
          if(o.r!==S.r){var had=S.r!==null;S.r=o.r;ch=true;if(had&&!RM.matches&&!first)flip={t:now,done:false};else paint();if(!first)sweep=now+(flip?300:0)}
          if(o.a&&o.a!==S.a){S.a=o.a;yFrom=camY;yTo=lvY(o.a);yT0=first?-1:now;if(first){camY=yTo}paint()}
          if(o.k&&o.k!==S.k){S.k=o.k;if(!first)kPulse=now}
          if(first){first=false;camY=yTo=lvY(S.a);sweep=now+500}
          kick();
        },
        active:function(v){on=!!v;if(on){size();kick()}}
      };
    }
    return {mount:mount};
  })();

  /* A estante 3D só carrega quando a aba Ruas abre; o container 3D fica só na aba Containers */
  var rk=null,rkP=null,rkT=0,rpC=null;
  function ensureRack(){
    if(rkP)return;
    rkP=RACK.mount($('rk')).then(function(c){rk=c;if(!c){stage.classList.add('no3d');return}stage.classList.add('rk-on');rk.active(tab==='ru'||tab==='inv');ruRender();invRender()},function(){stage.classList.add('no3d')});
  }
  function sxMove(t){var s=$('sx');if(!s||!vinv)return;var iv=t==='inv';if(iv&&s.parentNode!==$('iv-scan'))$('iv-scan').appendChild(s);else if(!iv&&s.parentNode!==vru)vru.insertBefore(s,vru.firstChild);
    var cb=$('iv-cam');if(cb)cb.hidden=!(iv&&navigator.mediaDevices&&navigator.mediaDevices.getUserMedia);$('sx-q').placeholder=tl(iv?'Pesquisar código ou descritivo':'Pesquisar item, código ou posição');sxSync();if(sxR&&!sxAway)sxDraw()}
  function setTab(t){
    if(ESPS&&vinv)t='inv';
    if(t==='inv'&&!vinv)t='ru';
    var moved=!tab0&&t!==tab;tab=t;tab0=false;vct.hidden=t!=='ct';vru.hidden=t!=='ru';vus.hidden=t!=='us';vml.hidden=t!=='ml';if(vinv)vinv.hidden=t!=='inv';sxMove(t);document.documentElement.classList.toggle('ivn',!ESPS&&t==='inv');usBg.hidden=t!=='us';setTimeout(usBgBuild,60);meta.hidden=t!=='ct';
    h1.firstChild.textContent=t==='ct'?tt('Relatório dos'):t==='us'?tt('Relatório da'):t==='ml'?tt('Relatório do galpão'):t==='inv'?tt('Inventário das'):tt('Relatório das');
    var w=h1.querySelector('.ttl-w');w.textContent=t==='ct'?tt('Containers'):t==='us'?tt('Usinagem'):t==='ml'?'MACLED':tt('Ruas');
    stage.dataset.t=t==='inv'||t==='ml'?'ru':t;if(t!=='inv'){delete stage.dataset.ia;h1.classList.remove('ttl-lg');if(typeof ivGearsRun==='function')ivGearsRun(false);if(t==='ct'){var cx0=stage.querySelector('.sc-ct .cx');if(cx0)cx0.classList.remove('cx-off')}}
    if(moved){[w,stage.querySelector(t==='ct'?'.sc-ct':t==='us'?'.sc-us':'.sc-ru')].forEach(function(e){e.classList.remove('in');void e.offsetWidth;e.classList.add('in')})}
    [].forEach.call(tabs.children,function(b){b.setAttribute('aria-selected',String(b.dataset.tab===t))});
    try{localStorage.setItem(LS+'-tab',t)}catch(e){}
    if(t==='ru'||t==='inv')ensureRack();
    if(rk)rk.active(t==='ru'||t==='inv');
    usRender();ruRender();invRender();mlRender();
  }
  tabs.addEventListener('click',function(e){var b=e.target.closest('[data-tab]');if(b&&b.dataset.tab!==tab)setTab(b.dataset.tab)});

  var tst=h('<div class="toast" role="status" hidden></div>'),tstT=null;document.body.appendChild(tst);
  function toast(m){tst.textContent=txl(m);tst.hidden=false;clearTimeout(tstT);tstT=setTimeout(function(){tst.hidden=true},2800)}

  function changes(){
    var out=[];
    ids().forEach(function(id){
      var d=rdocs[id];
      Object.keys(d.g||{}).map(pkey).filter(Boolean).sort(function(a,b){return kord(a.k,b.k)||nord(a.n,b.n)}).forEach(function(p){
        var g=d.g[p.k+p.n];(g&&g.i||[]).forEach(function(x){if(x.m)out.push({e:id,d:d,k:p.k,n:p.n,x:x})});
      });
    });
    return out;
  }
  function renderChg(){
    var ch=changes(),N=ch.length,b=$('ru-exp');
    b.textContent=tl('Exportar alterações ({0})',N);b.disabled=!N;
    $('ru-chg').hidden=!N;
    $('ru-chg-s').textContent=tl(N>1?'Ver {0} itens adicionados ou editados':'Ver {0} item adicionado ou editado',N);
    $('ru-chg-b').innerHTML=N?'<table><thead><tr><th>'+tl('Endereço')+'</th><th>'+tl('Posição')+'</th><th>'+tl('Código')+'</th><th>'+tl('Peso')+'</th></tr></thead><tbody>'+ch.map(function(c){return '<tr><td>'+c.e+'</td><td>'+gcode(c.d,c.k,c.n)+'</td><td>'+esc(c.x.c)+'</td><td>'+(c.x.p>0?fmtKg(c.x.p):'—')+'</td></tr>'}).join('')+'</tbody></table>':'';
  }

  /* Espelho: texto embaixo do número. Com material ou "conferir": só o(s) código(s); senão a situação por extenso */
  /* Espelho: etiqueta da posição. Faixa colorida com o número (cor = situação), corpo branco com o código
     ou a situação por extenso e, na folha impressa, linhas para escrever à mão. */
  function gxTile(d,k,n,s,cf,kg,gc,vi){
    return '<button class="ct gl gx" type="button" style="--i:'+Math.min(vi,24)+'" data-n="'+n+'" data-s="'+s+'" title="'+gc+'" aria-label="'+gc+', '+RN[s]+(s==='ok'?', '+tl(kg?'com peso':'sem peso'):'')+(cf?', '+tl('conferir'):'')+'">'
      +'<span class="gx-h">'+(cf?'<span class="gl-cf">'+CFI+'</span>':'')+'<b class="gx-n">'+k+p2(n)+'</b>'+(kg?'<i class="gx-kg">'+gkgT(d,k,n)+'</i>':'')+'<span class="ct-s">'+(s==='todo'?'':s==='sc'?SCI:SYM[s])+'</span></span>'
      +'<span class="gx-b">'+gxTxt(d,k,n,s,cf)+'<span class="gx-w" aria-hidden="true"></span></span></button>';
  }
  var gxK='';
  function gxTxt(d,k,n,s,cf){
    var g=gal(d,k,n),cs=((g&&g.i)||[]).map(function(x){return x.c}).filter(function(c){return c&&c!==SC});
    /* caio (10/12): descritivo embaixo do código */
    var dsc={};((g&&g.i)||[]).forEach(function(x){if(x.c&&x.d&&!dsc[x.c])dsc[x.c]=x.d});
    var pc=cf&&gcf(d,k,n);if(pc&&!cs.length)cs=pc.map(function(x){return x&&x.c}).filter(Boolean);
    if(cs.length){
      var M=cs.length>3?2:cs.length,lg=Math.max.apply(null,cs.slice(0,M).map(function(c){return c.length}));
      return '<span class="gx-t gx-c'+(lg>15?' gx-l':lg>12?' gx-m':'')+'">'+cs.slice(0,M).map(function(c){var dd=core(trD(dsc[c]||(state.px&&state.px[c]&&state.px[c][0])||'')).replace(/[\s*]+$/,'');return '<span>'+esc(c)+(dd?'<small class="iv-dd">'+esc(dd)+'</small>':'')+'</span>'}).join('')+(cs.length>M?'<span class="gx-m">+'+(cs.length-M)+'</span>':'')+'</span>';
    }
    return '<span class="gx-t">'+esc(tl(s==='no'?'Vazio e sem código':s==='sc'?'Sem código':s==='todo'?'Não colocado no sistema':''))+'</span>';
  }
  function ruRender(){
    if(vru.hidden)return;
    var list=ids(),has=list.length>0,msg=$('ru-msg');
    if(sel&&!rdocs[sel])sel=null;
    if(!sel&&has)sel=list[0];
    $('ru-pick').hidden=!has;$('ru-prog').hidden=!sel;$('ru-lane').hidden=!sel;
    $('ru-own').hidden=!(ruEdit&&rdb);
    msg.hidden=has;
    if(!has)msg.textContent=tl(rstate==='loading'?'Carregando as ruas…':rstate==='off'?'As ruas não abrem nesta visualização. Abra o link do relatório entrando na sua conta do Claude.':ruEdit?'Nenhuma rua ainda. Use "Importar planilha" abaixo.':'Nenhuma rua cadastrada ainda.');
    if(ruEdit&&rdb)renderChg();
    if(!sel)return;
    var d=rdocs[sel],ruas={},ks=kindsV(d);
    if(ks.indexOf(sk)<0)sk=ks[0];
    list.forEach(function(id){var x=rdocs[id];(ruas[x.r]||(ruas[x.r]=[])).push(id)});
    /* Cada rua mostra quanto já foi feito (todos os andares e tipos) na linha de baixo do botão */
    var rp=rpC;if(!rp){rp=rpC={};list.forEach(function(id){var x=rdocs[id],p=rp[x.r]||(rp[x.r]={t:0,d:0});kindsV(x).forEach(function(k){var L=nums(x,k);p.t+=L.length;L.forEach(function(j){if(gst(x,k,j)!=='todo')p.d++})})})}
    var rk0=Object.keys(ruas).sort(function(a,b){return a-b});
    $('ru-pn').textContent=tl(rk0.length>1?'{0} ruas':'{0} rua',rk0.length);
    $('ru-chips').innerHTML=rk0.map(function(r){var p=rp[r],pc=p&&p.t?Math.round(p.d/p.t*100):0;return '<button class="chip" type="button" data-rua="'+r+'" aria-pressed="'+(d.r===r)+'" aria-label="Rua '+r+', '+pc+'% feita"><span>R'+r+'</span><i style="width:'+pc+'%"></i></button>'}).join('');
    var ands=ruas[d.r],ae=$('ru-and'),one=ands.length<2;
    ae.style.gridTemplateColumns='repeat('+ands.length+',minmax(0,1fr))';
    ae.innerHTML=ands.map(function(id){return '<button type="button" data-and="'+id+'" aria-pressed="'+(id===sel)+'"'+(one?' data-one="1"':'')+'>'+andar(rdocs[id])+'</button>'}).join('');
    var ke=$('ru-kind');
    ke.style.gridTemplateColumns='repeat('+ks.length+',minmax(0,1fr))';ke.innerHTML=ks.map(function(k){return '<button type="button" data-kind="'+k+'" aria-pressed="'+(k===sk)+'"'+(ks.length<2?' data-one="1"':'')+'><span>'+cap(kn(k,1))+'</span><small>'+k+'</small></button>'}).join('');
    if(rk){var rs={r:d.r,a:d.a,k:sk};clearTimeout(rkT);rkT=setTimeout(function(){rk.set(rs)},60)}
    var c={ok:0,sc:0,no:0,todo:0,kg0:0,cf:0},html='',L=nums(d,sk),N=L.length;
    for(var li=0,vi=0;li<N;li++){var i=L[li];
      var s=gst(d,sk,i),kg=s==='ok'&&gkg(d,sk,i),cf=!!gcf(d,sk,i),gc=gcode(d,sk,i);c[s]++;if(s==='ok'&&!kg)c.kg0++;if(cf)c.cf++;
      if(!(rf==='all'||rf===s||(rf==='kg0'&&s==='ok'&&!kg)||(rf==='cf'&&cf)))continue;
      html+=ESPS?gxTile(d,sk,i,s,cf,kg,gc,vi++):'<button class="ct gl" type="button" data-n="'+i+'" data-s="'+s+'" title="'+gc+'" aria-label="'+gc+', '+RN[s]+(s==='ok'?', '+tl(kg?'com peso':'sem peso'):'')+(cf?', '+tl('conferir'):'')+'"><span class="ct-s">'+(s==='todo'?'':s==='sc'?SCI:SYM[s])+'</span>'+(cf?'<span class="gl-cf">'+CFI+'</span>':'')+sk+p2(i)+(kg?'<i class="gl-kg">'+gkgT(d,sk,i)+'</i>':'')+'</button>';
    }
    /* Espelho: as etiquetas entram em sequência só quando muda a rua, o andar, o tipo ou o filtro (não a cada redesenho) */
    var gk=sel+'|'+sk+'|'+rf,gg=$('ru-grid');
    gg.innerHTML=html;$('ru-empty').hidden=!!html;
    if(ESPS){gg.classList.remove('gx-in');if(gk!==gxK){gxK=gk;void gg.offsetWidth;gg.classList.add('gx-in')}}
    $('ru-title').textContent='R'+d.r+' · '+andar(d)+' · '+cap(kn(sk,1));
    $('ru-sub').textContent=N+' '+kn(sk,N>1)+' · '+tl('endereço')+' R'+d.r+d.a;
    $('ru-cnt').textContent=ruEdit&&d.t?tl('Atualizado em {0}',fmtWhen(d.t)):'';
    $('ru-ph').textContent=tl('Andamento dos {0}',kn(sk,1));
    var done=c.ok+c.sc+c.no;
    $('ru-pct').innerHTML='<b>'+Math.round(done/N*100)+'%</b><span>'+tl('feito · {0} de {1}',done,N)+'</span>';
    bw($('ru-bok'),c.ok/N);bw($('ru-bsc'),c.sc/N);bw($('ru-bno'),c.no/N);
    ['ok','sc','no','todo','kg0','cf'].forEach(function(k){$('ru-n-'+k).textContent=c[k]});
    [].forEach.call(vru.querySelectorAll('.rl'),function(b){b.setAttribute('aria-pressed',String(b.dataset.rf===rf))});
    var fn=$('ru-fnote');fn.hidden=rf==='all';if(rf!=='all')fn.innerHTML=esc(tl('Mostrando só {0}.',rf==='kg0'?tl('{0} com material sem peso',kn(sk,1)):rf==='cf'?tl('{0} para conferir (código na sua planilha, em branco no relatório)',kn(sk,1)):RNP[rf].toLowerCase()))+' <button type="button" id="ru-all">'+tl('Mostrar todos')+'</button>';
    $('ru-more').hidden=!ruEdit;
    trBtn();
  }

  /* Gravação: uma escrita por vez; o snapshot redesenha a tela */
  function write(id,fn){
    var run=wq.then(function(){return fn(rdb.doc('ruas/'+id))});
    wq=run.catch(function(){});
    return run.catch(function(e){var c=e&&e.code;toast(c==='quota_exceeded'?'Espaço do relatório cheio.':c==='invalid_argument'?'Sem permissão para salvar.':'Não foi possível salvar. Verifique a internet e tente de novo.');throw e});
  }
  function saveG(id,k,n,g){var p={t:Date.now(),g:{}};p.g[k+n]={v:!!g.v,i:g.i,pc:g.pc&&g.pc.length?g.pc:[]};return write(id,function(ref){return ref.update(p)})}

  /* Janela de formulário / confirmação, acima da posição aberta */
  var fb=h('<div class="cf cf2" hidden><form class="cf-box" role="dialog" aria-modal="true" aria-labelledby="fb-t" novalidate autocomplete="off"><p class="cf-t" id="fb-t"></p><p class="cf-d" id="fb-d"></p><div class="fm" id="fb-f"></div><p class="fb-err" id="fb-e" role="alert" hidden></p><div class="cf-a"><button class="btn-ghost" type="button" id="fb-no">'+TL('Cancelar')+'</button><button class="btn" type="submit" id="fb-ok">'+tl('Confirmar')+'</button></div></form></div>');
  document.body.appendChild(fb);
  var fbForm=fb.querySelector('form'),fbDone=null,fbOpt=null;
  function formBox(o){
    return new Promise(function(res){
      if(fbDone)fbDone(null);
      fbOpt=o;fbDone=function(v){fbDone=null;fb.hidden=true;res(v)};
      $('fb-t').textContent=txl(o.title);var dd=$('fb-d');dd.hidden=!o.desc;dd.textContent=txl(o.desc||'');
      $('fb-ok').textContent=txl(o.ok||'Confirmar');
      var fs=o.fields||[];
      $('fb-f').hidden=!fs.length;
      $('fb-f').innerHTML=fs.map(function(f){
        if(f.checks)return f.checks.map(function(c){return '<label class="ck"><input type="checkbox" name="'+f.k+'" value="'+c[0]+'"'+(c[3]===false?'':' checked')+'>'+(c[2]!=null?'<span class="dot d-'+c[0]+'"></span>':'')+'<b>'+esc(txl(c[1]))+'</b>'+(c[2]!=null?'<i>'+c[2]+'</i>':'')+'</label>'}).join('');
        var ctl=f.opts?'<select name="'+f.k+'">'+f.opts.map(function(p){return '<option value="'+p[0]+'"'+(p[0]===f.value?' selected':'')+'>'+esc(txl(p[1]))+'</option>'}).join('')+'</select>'
          :f.area?'<textarea name="'+f.k+'" rows="2">'+esc(f.value)+'</textarea>'
          :'<input name="'+f.k+'" type="text" value="'+esc(f.value)+'" '+(f.attrs||'')+'>';
        return '<label><span>'+esc(txl(f.label))+'</span>'+ctl+(f.hint?'<span class="hint" id="fb-h-'+f.k+'"></span>':'')+'</label>';
      }).join('');
      $('fb-e').hidden=true;fb.hidden=false;
      if(o.onInput)o.onInput(null);
      var first=fs.length&&fbForm.querySelector('input,textarea,select');
      (first||$('fb-ok')).focus();
    });
  }
  function fbVals(){var v={};[].forEach.call(fbForm.querySelectorAll('[name]'),function(e){if(e.type==='checkbox'){v[e.name]=v[e.name]||[];if(e.checked)v[e.name].push(e.value)}else v[e.name]=e.value});return v}
  function fbField(k){return fbForm.querySelector('[name="'+k+'"]')}
  fbForm.addEventListener('submit',function(e){
    e.preventDefault();if(!fbDone)return;
    var v=fbVals(),err=fbOpt.check&&fbOpt.check(v);
    if(err){var el=$('fb-e');el.textContent=txl(err);el.hidden=false;return}
    fbDone(fbOpt.fields&&fbOpt.fields.length?v:true);
  });
  fbForm.addEventListener('input',function(e){if(fbOpt&&fbOpt.onInput)fbOpt.onInput(e.target.name)});
  fbForm.addEventListener('change',function(e){if(e.target.tagName==='SELECT'&&fbOpt&&fbOpt.onInput)fbOpt.onInput(e.target.name)});
  $('fb-no').addEventListener('click',function(){if(fbDone)fbDone(null)});
  fb.addEventListener('click',function(e){if(e.target===fb&&fbDone)fbDone(null)});
  function confirmBox(t,d,ok){return formBox({title:t,desc:d,ok:ok})}
  var KOPTS=[['G','Galão (G)'],['C','Caixa (C)'],['B','Bombona (B)']];

  /* Posição aberta (galão ou caixa) */
  var gs=h('<div class="cf gs" hidden><div class="cf-box" role="dialog" aria-modal="true" aria-labelledby="gs-t"><div class="gs-h"><div class="gs-hd"><p class="gs-code" id="gs-t"></p><p class="gs-sub" id="gs-sub"></p></div><button class="gs-x" type="button" id="gs-x" aria-label="Fechar">'+XI+'</button></div><div class="pcb" id="gs-pc" hidden></div><ul class="its" id="gs-its"></ul><div class="gs-acts" id="gs-acts" hidden><button class="btn" type="button" id="gs-add">'+TL('Adicionar item')+'</button><button class="btn-ghost" type="button" id="gs-vz"></button></div></div></div>');
  document.body.appendChild(gs);
  function openSheet(k,n){openP={k:k,n:n};gs.hidden=false;sheetRender();gs.querySelector('.cf-box').scrollTop=0;$('gs-x').focus()}
  function closeSheet(){gs.hidden=true;openP=null}
  function sheetRender(){
    if(!openP)return;
    var d=rdocs[sel],k=openP.k,n=openP.n;if(!d||!d.k[k]||n>d.k[k].n){closeSheet();return}
    var g=gal(d,k,n),s=gst(d,k,n),its=(g&&g.i)||[];
    $('gs-t').textContent=gcode(d,k,n);
    $('gs-sub').innerHTML='<span class="pill" data-s="'+s+'">'+(s==='sc'?'<span class="ic ic-sc">'+SCI+'</span>':ic(s))+RN[s]+'</span><span>R'+d.r+d.a+' · '+cap(kn(k))+(s==='ok'?' · '+tl(gkg(d,k,n)?'com peso':'sem peso'):'')+'</span>';
    var pc=gcf(d,k,n),pb=$('gs-pc');pb.hidden=!pc;
    if(pc)pb.innerHTML='<p class="pcb-t"><span class="ic ic-cf">'+CFI+'</span>'+tl('Conferir')+'</p><p class="pcb-d">'+esc(tl('Na sua planilha de levantamento {0} abaixo, mas o relatório {1} aqui. Nada foi adicionado.',tl(pc.length>1?'aparecem os códigos':'aparece o código'),tl(its.length?'não tinha':'está em branco')))+'</p><ul class="pcb-l">'+pc.map(function(x){return '<li>'+esc(x.c)+'</li>'}).join('')+'</ul>'+(ruEdit?'<button class="btn-ghost-s" type="button" id="gs-pcok">'+tl('Marcar como conferido')+'</button>':'');
    $('gs-its').innerHTML=its.length?its.map(function(x,i){
      var tags=(x.m?'<span class="tag tag-m">'+tl(x.o?'Editado em {0}':'Adicionado em {0}',fmtWhen(x.m))+'</span>':'')+(/USAR\s+C[OÓ]D/i.test(x.d||'')?'<span class="tag tag-w">'+tl('Código obsoleto')+'</span>':'')+(x.c===SC?'<span class="tag tag-sc">'+tl('Sem código')+'</span>':'');
      return '<li class="it"><div class="it-top">'+(x.c!==SC?'<button class="it-c it-fi" type="button" data-fi="'+esc(x.c)+'">'+esc(x.c)+CHV+'</button>':'<span class="it-c">'+esc(x.c)+'</span>')+'<span class="it-p'+(x.p>0?'':' none')+'">'+(x.c===SC&&!(x.p>0)?'':fmtG(x.p))+'</span></div>'
        +(x.d&&x.c!==SC?'<p class="it-d"'+(LANG!=='pt'&&!hasTr(x.d)?' data-pt="1"':'')+'>'+esc(trD(x.d))+'</p>':'')+(x.c!==SC?(function(e){return e.length?'<p class="it-e"><span>'+tl(e.length>1?'Endereços':'Endereço')+'</span>'+e.map(function(v){return '<b>'+esc(v)+adQ(x.c,v)+'</b>'}).join('')+'</p>':'<p class="it-e none">'+tl('Endereço não informado nesta rua')+'</p>'})(addrs(x.c,d)):'')+(tags?'<div class="tags">'+tags+'</div>':'')
        +(ruEdit?'<div class="it-a"><button class="btn-link" type="button" data-ed="'+i+'">'+tl('Editar')+'</button><button class="btn-link" type="button" data-rm="'+i+'">'+tl('Remover')+'</button></div>':'')+'</li>';
    }).join(''):'<li class="it-none">'+(s==='no'?tl('{0} marcado como vazio.',cap(kn(k))):tl('Nenhum item aqui ainda.'))+'</li>';
    $('gs-acts').hidden=!ruEdit;
    $('gs-vz').textContent=tl(s==='no'?'Desmarcar vazio':'Marcar vazio');
  }
  /* Endereço completo (prateleira) de cada código, da Consulta de estoque: mostra só o da rua aberta */
  /* Saldo em cada endereço (API do Protheus, campo Enderecos) */
  function adQ(c,v){var q=state.aq&&state.aq[c]&&state.aq[c][v];return q==null?'':' <small class="ad-q">'+esc(String(+q).replace('.',','))+' '+esc(tl('un'))+'</small>'}
  function addrs(c,d){var a=(state.ad&&state.ad[c])||[],p='R'+d.r,x=a.filter(function(e){return e.indexOf(p+d.a)===0});return x.length?x:a.filter(function(e){return e.indexOf(p)===0})}
  function known(){var K={};ids().forEach(function(id){var d=rdocs[id];Object.keys(d.g||{}).forEach(function(key){(d.g[key].i||[]).forEach(function(x){if(x.c&&(!K[x.c]||(!K[x.c].p&&x.p)))K[x.c]={d:x.d||'',p:x.p||null}})})});return K}
  function itemForm(i){
    var id=sel,d=rdocs[id],k=openP.k,n=openP.n,g=gclone(d,k,n),x=i>=0?g.i[i]:null,K=known(),auto={d:false,p:false};
    formBox({title:(x?'Editar item · ':'Adicionar item · ')+gcode(d,k,n),ok:'Salvar',fields:[
      {k:'c',label:'Código (sem código: SEM CODIGO)',value:x?x.c:'',attrs:'autocapitalize="characters" spellcheck="false" autocomplete="off"'},
      {k:'d',label:'Descrição (opcional)',value:x?x.d||'':'',area:true},
      {k:'p',label:'Peso unitário em gramas (opcional)',value:x&&x.p>0?String(x.p).replace('.',','):'',attrs:'inputmode="decimal" autocomplete="off"',hint:true}
    ],onInput:function(f){
      if(f==='c'){var c=fbField('c').value.trim().toUpperCase(),hit=K[c],fd=fbField('d'),fp=fbField('p');
        if(hit&&(!fd.value||auto.d)){fd.value=hit.d;auto.d=true}else if(!hit&&auto.d){fd.value='';auto.d=false}
        if(hit&&hit.p&&(!fp.value||auto.p)){fp.value=String(hit.p).replace('.',',');auto.p=true}else if(!hit&&auto.p){fp.value='';auto.p=false}}
      if(f==='d')auto.d=false;if(f==='p')auto.p=false;
      var p=numG(fbField('p').value);$('fb-h-p').textContent=txl(p>0?'Na planilha: '+fmtKg(p):Number.isNaN(p)?'Use só números, ex.: 720 ou 0,5':'Sem peso');
    },check:function(v){
      if(!v.c.trim())return 'Digite o código do item.';
      if(Number.isNaN(numG(v.p)))return 'Peso inválido. Use só números, ex.: 720 ou 0,5.';
    }}).then(function(v){
      if(!v)return;
      var c=v.c.trim().toUpperCase().replace(/\s+/g,'');if(/^SEMC[OÓ]DIGO$/.test(c))c=SC;var dd=v.d.trim().replace(/\s+/g,' '),p=numG(v.p);
      if(x&&x.c===c&&(x.d||'')===dd&&(x.p||null)===p)return;
      var it={c:c,d:dd,p:p,m:Date.now()};if(x&&x.t)it.t=x.t;if(x&&(x.o||!x.m))it.o=1;
      if(x)g.i[i]=it;else g.i.push(it);
      g.v=false;
      saveG(id,k,n,g).then(function(){toast(x?'Item atualizado.':'Item adicionado.');if(dd&&!hasTr(dd))trNew()},function(){});
    });
  }
  function removeItem(i){
    var id=sel,d=rdocs[id],k=openP.k,n=openP.n,g=gclone(d,k,n),x=g.i[i];if(!x)return;
    confirmBox('Remover '+x.c+' de '+gcode(d,k,n)+'?',x.m?'Ele também sai da planilha de alterações.':'O item sai desta posição.','Remover').then(function(ok){
      if(!ok)return;g.i.splice(i,1);saveG(id,k,n,g).then(function(){toast('Item removido.')},function(){});
    });
  }
  function pcDone(){
    var id=sel,d=rdocs[id],k=openP.k,n=openP.n,g=gclone(d,k,n),gc=gcode(d,k,n);
    confirmBox('Marcar '+gc+' como conferido?','A marca "Conferir" sai desta posição. Os itens não mudam.','Conferido').then(function(ok){
      if(!ok)return;g.pc=[];saveG(id,k,n,g).then(function(){toast(gc+' conferido.')},function(){});
    });
  }
  function toggleVazio(){
    var id=sel,d=rdocs[id],k=openP.k,n=openP.n,s=gst(d,k,n),g=gclone(d,k,n),q=g.i.length,gc=gcode(d,k,n);
    var t=s==='no'?'Desmarcar '+gc+' como vazio?':'Marcar '+gc+' como vazio?';
    var ds=s==='no'?'Vazio → Não feito':q?RN[s]+' → Vazio. '+(q>1?'Os '+q+' itens daqui serão removidos.':'O item daqui será removido.'):RN[s]+' → Vazio';
    confirmBox(t,ds,'Confirmar').then(function(ok){
      if(!ok)return;saveG(id,k,n,s==='no'?{v:false,i:[],pc:g.pc}:{v:true,i:[],pc:g.pc}).then(function(){toast(s==='no'?'Vazio desmarcado.':gc+' marcado como vazio.')},function(){});
    });
  }
  gs.addEventListener('click',function(e){
    if(e.target===gs||e.target.closest('#gs-x')){closeSheet();return}
    if(!ruEdit)return;
    var b=e.target.closest('button');if(!b)return;
    if(b.id==='gs-add')itemForm(-1);
    else if(b.id==='gs-vz')toggleVazio();
    else if(b.id==='gs-pcok')pcDone();
    else if(b.dataset.ed!=null)itemForm(+b.dataset.ed);
    else if(b.dataset.rm!=null)removeItem(+b.dataset.rm);
  });
  document.addEventListener('keydown',function(e){if(e.key!=='Escape')return;if(!fb.hidden&&fbDone)fbDone(null);else if(!gs.hidden)closeSheet()});

  /* Planilhas: leitura e exportação com SheetJS, carregado só quando usado */
  function loadX(){
    if(window.XLSX)return Promise.resolve(window.XLSX);
    if(!xl)xl=new Promise(function(res,rej){var s=document.createElement('script');s.src=XLSX_URL;s.onload=function(){window.XLSX?res(window.XLSX):rej({user:'Não consegui abrir o leitor de planilhas.'})};s.onerror=function(){xl=null;rej({user:'Sem internet para abrir o leitor de planilhas.'})};document.head.appendChild(s)});
    return xl;
  }
  function norm(s){return String(s==null?'':s).trim().toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g,'')}
  function parseInv(X,wb,name){
    var ws=wb.Sheets[wb.SheetNames[0]],rows=X.utils.sheet_to_json(ws,{header:1,defval:'',raw:false}),adr=null,hi=-1,col={},i,m;
    for(i=0;i<rows.length&&i<40;i++){
      m=/endere[cç]o\s*:?\s*r\s*0*(\d{1,3})\s*a\s*0*([12])(?!\d)/i.exec(rows[i].join(' '));
      if(m&&!adr)adr={r:p2(+m[1]),a:'A'+m[2]};
      if(hi<0){var hs=rows[i].map(norm);if(hs.indexOf('sequencia')>=0){hi=i;hs.forEach(function(v,j){if(v==='sequencia')col.s=j;else if(v==='codigo')col.c=j;else if(v.indexOf('descri')===0)col.d=j;else if(v.indexOf('peso')===0&&col.p==null)col.p=j;else if(v==='tipo')col.t=j})}}
    }
    if(!adr){m=/r\s*0*(\d{1,3})\s*a\s*([12])(?!\d)/i.exec(name);if(m)adr={r:p2(+m[1]),a:'A'+m[2]}}
    if(!adr)throw {user:'Não achei o endereço na planilha (ex.: "Endereço: r07a1").'};
    if(hi<0||col.s==null||col.c==null)throw {user:'Não achei as colunas "Sequencia" e "Codigo".'};
    var rowsIt=[],n=0,cnt={},top={};
    for(i=hi+1;i<rows.length;i++){
      var r=rows[i],s=parseInt(String(r[col.s]).trim(),10);if(!(s>0&&s<1000))continue;if(s>n)n=s;
      var c=String(r[col.c]||'').trim().toUpperCase().replace(/\s+/g,'');if(!c)continue;if(/^SEMC[OÓ]DIGO$/.test(c))c=SC;
      var d=col.d!=null?String(r[col.d]||'').trim().replace(/\s+/g,' '):'';
      var p=pesoTxt(col.p!=null?r[col.p]:'')||pesoTxt((/PESO\s*:?\s*([\d.,]+\s*(?:KG|G))\b/i.exec(d)||[])[1]);
      var it={c:c,d:d,p:p||null},t=col.t!=null?String(r[col.t]||'').trim():'';if(t)it.t=t;
      var k=kindOf(d,adr.r,s);if(k){cnt[k]=(cnt[k]||0)+1;if(s>(top[k]||0))top[k]=s}
      rowsIt.push({s:s,k:k,it:it});
    }
    if(!n)throw {user:'A planilha não tem posições.'};
    /* Tipo principal (mais itens) fica com a numeração toda da planilha; os outros vão até o maior número achado */
    var main=Object.keys(cnt).sort(function(a,b){return cnt[b]-cnt[a]||kord(a,b)})[0]||'G',K={},g={};
    K[main]={n:n};Object.keys(top).forEach(function(k){if(k!==main)K[k]={n:top[k]}});
    rowsIt.forEach(function(x){var key=(x.k||main)+x.s;(g[key]||(g[key]={v:false,i:[]})).i.push(x.it)});
    var now=Date.now(),doc={e:'R'+adr.r+adr.a,r:adr.r,a:adr.a,k:K,g:g,t:now,imp:{t:now,f:String(name||'').slice(0,120)}};
    if(JSON.stringify(doc).length>240000)throw {user:'Planilha grande demais para uma rua.'};
    return doc;
  }
  function importFile(f){
    toast('Lendo a planilha…');
    Promise.all([loadX(),f.arrayBuffer()]).then(function(r){return parseInv(r[0],r[0].read(r[1],{type:'array'}),f.name)}).then(function(doc){
      var old=rdocs[doc.e],lost=0;
      if(old)Object.keys(old.g||{}).forEach(function(key){(old.g[key].i||[]).forEach(function(x){if(x.m)lost++})});
      var parts=kinds(doc).map(function(k){var L=nums(doc,k),N=L.length,ok=0;L.forEach(function(i){if(doc.g[k+i])ok++});return N+' '+kn(k,N>1)+' ('+ok+' com material)'});
      var ds=parts.join(', ')+'.'+(old?' A rua atual será trocada por esta planilha.'+(lost?' '+(lost>1?'As '+lost+' alterações':'A alteração')+' que você fez nesta rua '+(lost>1?'serão apagadas':'será apagada')+'; exporte antes se precisar.':''):'');
      tst.hidden=true;
      return confirmBox((old?'Substituir ':'Importar ')+doc.e+'?',ds,old?'Substituir':'Importar').then(function(ok){
        if(!ok)return;
        return write(doc.e,function(ref){return ref.set(doc)}).then(function(){sel=doc.e;sk=null;rf='all';keepSel();ruRender();toast(doc.e+' importada.');trNew()});
      });
    }).catch(function(e){if(e&&e.user)toast(e.user);else if(!(e&&e.code))toast('Não consegui ler esta planilha.')});
  }
  function exportX(){
    var ch=changes();if(!ch.length){toast('Nenhuma alteração para exportar.');return}
    loadX().then(function(X){
      var wb=X.utils.book_new(),by={},order=[];
      ch.forEach(function(c){if(!by[c.e]){by[c.e]=[];order.push(c.e)}by[c.e].push(c)});
      order.forEach(function(e){
        var aoa=[['Código','Galão','Peso (kg)']];
        by[e].forEach(function(c){aoa.push([c.x.c,gcode(c.d,c.k,c.n),c.x.p>0?Math.round(c.x.p*1000)/1e6:''])});
        var ws=X.utils.aoa_to_sheet(aoa);ws['!cols']=[{wch:18},{wch:10},{wch:11}];
        for(var r=2;r<=aoa.length;r++){var cl=ws['C'+r];if(cl&&cl.t==='n')cl.z='0.000###'}
        X.utils.book_append_sheet(wb,ws,e);
      });
      var dt=new Date(),fn='galoes-alterados-'+dt.getFullYear()+'-'+p2(dt.getMonth()+1)+'-'+p2(dt.getDate())+'.xlsx';
      var blob=new Blob([X.write(wb,{type:'array',bookType:'xlsx'})],{type:'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'});
      return baixar(fn,blob);
    }).catch(function(e){toast(e&&e.user||'Não foi possível gerar a planilha.')});
  }

  /* Planilha da rua aberta (rua + andar, todos os tipos): uma linha por item; posição sem item sai com a situação.
     ExcelJS vem do jsDelivr só no clique (precisa de estilos: cabeçalho, faixas, cores da situação). */
  var XJ_URL='https://cdn.jsdelivr.net/npm/exceljs@4.4.0/dist/exceljs.min.js',xj=null;
  function loadXJ(){
    if(window.ExcelJS)return Promise.resolve(window.ExcelJS);
    if(!xj)xj=new Promise(function(res,rej){var s=document.createElement('script');s.src=XJ_URL;s.onload=function(){window.ExcelJS?res(window.ExcelJS):rej({user:'Não consegui abrir o gerador de planilhas.'})};s.onerror=function(){xj=null;rej({user:'Sem internet para gerar a planilha.'})};document.head.appendChild(s)});
    return xj;
  }
  /* Baixar para todos (não só o dono): tenta o salvamento do Claude; se não vier ou falhar, pede a permissão
     de downloads uma vez e tenta de novo; por último baixa direto pelo navegador (site espelho, cópia .html). */
  function baixar(fn,blob){
    var C=window.claude&&window.claude.use?window.claude:null;
    function direto(){var a=document.createElement('a');a.href=URL.createObjectURL(blob);a.download=fn;document.body.appendChild(a);a.click();setTimeout(function(){URL.revokeObjectURL(a.href);a.remove()},4000);toast('Planilha pronta.')}
    function usar(){return C?C.use('downloads').catch(function(){return null}):Promise.resolve(null)}
    function salvar(dl){return dl.save({filename:fn,data:blob}).then(function(){toast('Planilha pronta.');return true},function(e){if(e&&e.code==='declined')return true;if(e&&e.code==='rate_limited'){toast('Aguarde um instante e toque de novo.');return true}return false})}
    function siteDl(){
      var u='https://caiolcs7.github.io/ScanLog/relatorio/#baixar='+(sel||'');
      var w=document.createElement('div');w.className='cf';w.innerHTML='<div class="cf-box" role="dialog" aria-modal="true"><p class="cf-t">'+TL('Baixar pelo site')+'</p><p class="cf-d">'+TL('Aqui o Claude só deixa membros baixarem. Abra o site do Relatório: a mesma rua já vem aberta e o download funciona.')+'</p><div class="cf-a"><button class="btn-ghost" type="button" data-x>'+TL('Cancelar')+'</button><a class="btn" href="'+u+'" target="_blank" rel="noopener">'+TL('Abrir site')+'</a></div></div>';
      w.addEventListener('click',function(e){if(e.target===w||e.target.closest('[data-x]')||e.target.closest('a'))setTimeout(function(){w.remove()},50)});
      document.body.appendChild(w);
    }
    function pedir(){return C?C.use('permissions').then(function(p){return p&&p.request?p.request(['downloads']):null}).catch(function(){return null}):Promise.resolve(null)}
    return usar().then(function(dl){return dl?salvar(dl):false}).then(function(ok){
      if(ok)return;
      return pedir().then(usar).then(function(dl){return dl?salvar(dl):false}).then(function(ok2){if(ok2)return;if(C)siteDl();else direto()});
    }).catch(direto);
  }
  function ruaXlsx(){
    var d=rdocs[sel];if(!d){toast('Escolha uma rua.');return}
    var b=$('ru-dl');b.disabled=true;
    loadXJ().then(function(EX){
      var C={ink:'FF14181B',mut:'FF5A6267',line:'FFD9DDD7',band:'FFF6F7F4',acc:'FFE0560F',
        ok:['FFDCF3E4','FF15803D'],sc:['FFFEF6C7','FF7A5A00'],no:['FFDBE7FE','FF1D4ED8'],todo:['FFEFF1F2','FF4B5358']};
      var wb=new EX.Workbook();wb.creator='Relatório dos Containers';wb.created=new Date();
      var nome='R'+d.r+' '+d.a,ws=wb.addWorksheet(nome,{views:[{state:'frozen',ySplit:4,showGridLines:false}],
        pageSetup:{orientation:'portrait',paperSize:9,fitToPage:true,fitToWidth:1,fitToHeight:0,margins:{left:.4,right:.4,top:.5,bottom:.6,header:.3,footer:.3}}});
      ws.headerFooter.oddFooter='&L&8'+nome+'&R&8'+tl('Página &P de &N');
      ws.columns=[{key:'g',width:14},{key:'c',width:24},{key:'d',width:50},{key:'p',width:12},{key:'s',width:16}];
      var linhas=[],cnt={ok:0,sc:0,no:0,todo:0},pos=0,itens=0;
      kinds(d).forEach(function(k){
        nums(d,k).forEach(function(n){
          var g=gal(d,k,n),s=gst(d,k,n),gc=gcode(d,k,n);pos++;cnt[s]++;
          if(g&&g.i&&g.i.length)g.i.forEach(function(x){itens++;linhas.push({g:gc,c:x.c,d:trD(x.d||''),p:x.p>0?x.p/1000:null,s:s})});
          else linhas.push({g:gc,c:'',d:'',p:null,s:s});
        });
      });
      var dt=new Date(),hoje=p2(dt.getDate())+'/'+p2(dt.getMonth()+1)+'/'+dt.getFullYear();
      ws.mergeCells('A1:E1');var t=ws.getCell('A1');
      t.value=tt('Rua {0}',d.r)+' · '+andar(d);t.font={name:'Calibri',size:26,bold:true,color:{argb:C.ink}};t.alignment={vertical:'middle'};ws.getRow(1).height=42;
      ws.mergeCells('A2:E2');var st=ws.getCell('A2');
      st.value=tl('{0} posições · {1} itens · {2} com material · {3} sem código · {4} vazias · {5} não feitas · gerado em {6}',pos,itens,cnt.ok,cnt.sc,cnt.no,cnt.todo,hoje);
      st.font={name:'Calibri',size:12,color:{argb:C.mut}};st.alignment={vertical:'top'};ws.getRow(2).height=24;
      ws.getRow(3).height=6;
      for(var c=1;c<=5;c++)ws.getCell(3,c).border={top:{style:'thick',color:{argb:C.acc}}};
      var hr=ws.getRow(4);hr.values=['Galão','Código','Descritivo','Peso (kg)','Situação'].map(function(x){return tl(x)});hr.height=30;
      hr.eachCell(function(cl,i){cl.font={name:'Calibri',size:13,bold:true,color:{argb:'FFFFFFFF'}};cl.fill={type:'pattern',pattern:'solid',fgColor:{argb:C.ink}};
        cl.alignment={vertical:'middle',horizontal:i===4?'right':i===3?'left':i===5?'center':'left',indent:i===3||i===2?1:0}});
      var prev=null,band=false;
      linhas.forEach(function(l){
        if(l.g!==prev){band=!band;prev=l.g}
        var r=ws.addRow({g:l.g,c:l.c||(l.s==='no'?'—':''),d:l.d,p:l.p,s:RN[l.s]});
        var fill=band?C.band:'FFFFFFFF',sc=C[l.s];
        r.eachCell({includeEmpty:true},function(cl,i){
          cl.font={name:i<=2?'Consolas':'Calibri',size:16,bold:i===1,color:{argb:i===1||i===2?C.ink:'FF2C3236'}};
          cl.fill={type:'pattern',pattern:'solid',fgColor:{argb:fill}};
          cl.border={bottom:{style:'thin',color:{argb:C.line}}};
          cl.alignment={vertical:'middle',wrapText:i===3||i===5,horizontal:i===4?'right':i===5?'center':'left',indent:i===3||i===2?1:0};
        });
        r.height=42;var sx=r.getCell(5);sx.fill={type:'pattern',pattern:'solid',fgColor:{argb:sc[0]}};sx.font={name:'Calibri',size:14,bold:true,color:{argb:sc[1]}};
        r.getCell(4).numFmt='0.000###';
        if(l.c===SC)r.getCell(2).font={name:'Calibri',size:16,italic:true,color:{argb:C.sc[1]}};
      });
      ws.autoFilter={from:'A4',to:'E'+(4+linhas.length)};
      ws.pageSetup.printTitlesRow='4:4';
      return wb.xlsx.writeBuffer().then(function(buf){
        var fn='rua-'+d.r+'-'+d.a+'-'+dt.getFullYear()+'-'+p2(dt.getMonth()+1)+'-'+p2(dt.getDate())+'.xlsx';
        return baixar(fn,new Blob([buf],{type:'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'}));
      });
    }).catch(function(e){toast(e&&e.user||'Não foi possível gerar a planilha.')}).then(function(){b.disabled=false});
  }
  /* Planilha para o inventário do Protheus (.xls): B7_COD, B7_QUANT (quantidade contada no Inventário),
     B7_LOCAL (armazém A1), B7_LOCALIZ (endereço completo), B7_XXOBS. Só o que foi contado nesta rua+andar. */
  function ruaInvXls(){
    var d=rdocs[sel];if(!d){toast('Escolha uma rua.');return}
    var b=$('ru-inv');b.disabled=true;
    loadX().then(function(X){
      var dt=new Date(),ob='AJUSTE DA SALDO - INVENT '+dt.getFullYear()+'_'+p2(dt.getMonth()+1),
        rows=[['B7_COD','B7_QUANT','B7_LOCAL','B7_LOCALIZ','B7_XXOBS']],pre='R'+d.r+d.a,sm={},ord=[];
      ivLinhasRua(d.r).linhas.forEach(function(l){if(!l.c||l.qt==null||!isFinite(+l.qt))return;
        var gm=/^R(\d\d) (A[12]) ([GBC])0*(\d+[A-Z]?)$/.exec(String(l.e||'')),
          e=gm?'R'+gm[1]+gm[2]+'0000000'+gm[3]+('000'+gm[4]).slice(-Math.max(3,gm[4].length)):String(l.fa||'').split(',')[0].trim().toUpperCase();
        if(e?e.indexOf(pre)!==0:String(l.e||'').indexOf(' '+d.a+' ')<0)return;
        var k=l.c+'|'+e;if(!(k in sm)){sm[k]=0;ord.push(k)}sm[k]+=+l.qt});
      if(!ord.length)throw {user:tl('Nada contado no Inventário nesta rua ainda.')};
      ord.forEach(function(k){var p=k.split('|');rows.push([p[0],sm[k],'A1',p[1],ob])});
      var ws=X.utils.aoa_to_sheet(rows),wb=X.utils.book_new();ws['!cols']=[{wch:18},{wch:10},{wch:8},{wch:16},{wch:36}];
      X.utils.book_append_sheet(wb,ws,'Inventario');
      var buf=X.write(wb,{bookType:'biff8',type:'array'});
      return baixar('inventario-rua-'+d.r+'-'+d.a+'-'+dt.getFullYear()+'-'+p2(dt.getMonth()+1)+'-'+p2(dt.getDate())+'.xls',new Blob([buf],{type:'application/vnd.ms-excel'}));
    }).catch(function(e){toast(e&&e.user||'Não foi possível gerar a planilha.')}).then(function(){b.disabled=false});
  }
  /* Folha para imprimir: só as posições não feitas (azul, cinza, amarelo) da
     rua+andar aberto, em ordem de número, com linha alta para escrever à mão.
     Galão vai completo (R11G26S no A2) para a foto ser lida sem dúvida. */
  function ruaPrint(){
    var d=rdocs[sel];if(!d){toast('Escolha uma rua.');return}
    var linhas=[];
    kinds(d).forEach(function(k){
      nums(d,k).forEach(function(n){var s=gst(d,k,n);if(s!=='ok')linhas.push({g:gcode(d,k,n)+(d.a==='A2'&&typeof n!=='string'?'S':''),s:s})});
    });
    if(!linhas.length){toast('Nada para imprimir: todas as posições estão feitas.');return}
    /* caio (16/11): escolher quais situações saem na folha, em qualquer combinação. */
    var qt={sc:0,no:0,todo:0};linhas.forEach(function(l){qt[l.s]++});
    formBox({title:'O que imprimir?',desc:'Marque as situações que devem sair na folha.',ok:'Imprimir',
      fields:[{k:'s',checks:['sc','no','todo'].filter(function(s){return qt[s]}).map(function(s){return [s,RN0[s],qt[s]]})}],
      check:function(v){return v.s&&v.s.length?'':'Marque pelo menos uma opção.'}
    }).then(function(v){
      if(!v)return;
      var pick=linhas.filter(function(l){return v.s.indexOf(l.s)>=0});
      if(pick.length)ruaPrintGo(d,pick);
    });
  }
  function ruaPrintGo(d,linhas){
    var b=$('ru-pr');b.disabled=true;
    loadXJ().then(function(EX){
      var C={ink:'FF14181B',mut:'FF5A6267',line:'FF8A9196',acc:'FFE0560F',sc:'FFFEF6C7',no:'FFDBE7FE',todo:'FFFFFFFF'};
      var wb=new EX.Workbook();wb.creator='Relatório dos Containers';wb.created=new Date();
      var nome='R'+d.r+' '+d.a,ws=wb.addWorksheet(nome,{views:[{state:'frozen',ySplit:3,showGridLines:false}],
        pageSetup:{orientation:'portrait',paperSize:9,fitToPage:true,fitToWidth:1,fitToHeight:0,horizontalCentered:true,margins:{left:.35,right:.35,top:.45,bottom:.55,header:.25,footer:.25}}});
      ws.headerFooter.oddFooter='&L&9'+nome+'&R&9'+tl('Página &P de &N');
      ws.columns=[{key:'g',width:18},{key:'c',width:34},{key:'d',width:74}];
      var dt=new Date(),hoje=p2(dt.getDate())+'/'+p2(dt.getMonth()+1)+'/'+dt.getFullYear();
      ws.mergeCells('A1:C1');var t=ws.getCell('A1');
      var sel3={};linhas.forEach(function(l){sel3[l.s]=1});var ks=Object.keys(sel3);
      t.value=tt('Rua {0}',d.r)+' · '+andar(d)+' · '+(ks.length===3?tl('Galões não feitos para preencher à mão'):ks.map(function(s){return RN[s]}).join(' + ')+' · '+tl('para preencher à mão'));t.font={name:'Calibri',size:22,bold:true,color:{argb:C.ink}};t.alignment={vertical:'middle'};ws.getRow(1).height=38;
      ws.mergeCells('A2:C2');var st=ws.getCell('A2');
      st.value=tl('{0} posições para preencher · gerado em {1}',linhas.length,hoje);st.font={name:'Calibri',size:13,color:{argb:C.mut}};ws.getRow(2).height=24;
      var hr=ws.getRow(3);hr.values=['GALÃO','CÓDIGO','DESCRITIVO'];hr.height=32;
      var bd={style:'medium',color:{argb:C.ink}},bl={style:'thin',color:{argb:C.line}};
      hr.eachCell(function(cl){cl.font={name:'Calibri',size:14,bold:true,color:{argb:'FFFFFFFF'}};cl.fill={type:'pattern',pattern:'solid',fgColor:{argb:C.ink}};cl.alignment={vertical:'middle',horizontal:'center'};cl.border={top:bd,left:bd,bottom:bd,right:bd}});
      linhas.forEach(function(l){
        var r=ws.addRow({g:{richText:[{text:l.g,font:{name:'Consolas',size:20,bold:true,color:{argb:C.ink}}},{text:'\n'+RN[l.s],font:{name:'Calibri',size:11,color:{argb:C.mut}}}]},c:'',d:''});
        r.height=64;
        r.eachCell({includeEmpty:true},function(cl,i){
          cl.border={top:bl,left:i===1?bd:bl,bottom:bl,right:i===3?bd:bl};
          if(i===1){cl.alignment={vertical:'middle',horizontal:'center',wrapText:true};cl.fill={type:'pattern',pattern:'solid',fgColor:{argb:C[l.s]}}}
        });
      });
      ws.getRow(3+linhas.length).eachCell({includeEmpty:true},function(cl,i){cl.border=Object.assign({},cl.border,{bottom:bd})});
      ws.pageSetup.printTitlesRow='3:3';
      return wb.xlsx.writeBuffer().then(function(buf){
        var fn='nao-feitos-rua-'+d.r+'-'+d.a+'-'+dt.getFullYear()+'-'+p2(dt.getMonth()+1)+'-'+p2(dt.getDate())+'.xlsx';
        return baixar(fn,new Blob([buf],{type:'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'}));
      });
    }).catch(function(e){toast(e&&e.user||'Não foi possível gerar a planilha.')}).then(function(){b.disabled=false});
  }
  function newRua(){
    formBox({title:'Criar rua sem planilha',ok:'Criar',fields:[
      {k:'r',label:'Rua (número)',value:'',attrs:'inputmode="numeric"'},
      {k:'a',label:'Andar',value:'A1',opts:[['A1','Andar 1 (A1)'],['A2','Andar 2 (A2)']]},
      {k:'k',label:'Tipo',value:'G',opts:KOPTS},
      {k:'n',label:'Quantidade',value:'80',attrs:'inputmode="numeric"'}
    ],check:function(v){
      var r=parseInt(v.r,10),n=parseInt(v.n,10);
      if(!(r>0&&r<1000))return 'Digite o número da rua.';
      if(!(n>0&&n<1000))return 'Quantidade entre 1 e 999.';
      if(rdocs['R'+p2(r)+v.a])return 'Essa rua já existe. Para criar caixas ou galões nela, use "Criar mais galões ou caixas".';
    }}).then(function(v){
      if(!v)return;
      var r=p2(parseInt(v.r,10)),e='R'+r+v.a,K={};K[v.k]={n:parseInt(v.n,10)};
      var doc={e:e,r:r,a:v.a,k:K,g:{},t:Date.now()};
      write(e,function(ref){return ref.set(doc)}).then(function(){sel=e;sk=v.k;rf='all';keepSel();ruRender();toast(e+' criada.')},function(){});
    });
  }
  function moreGal(){
    var id=sel,d=rdocs[id];
    function cur(k){return d.k[k]?d.k[k].n:0}
    function hint(){var k=fbField('k').value,c=cur(k);$('fb-h-k').textContent=txl(c?'Hoje vai até '+gcode(d,k,c)+'.':'Esta rua ainda não tem '+KN0[k][1]+'.')}
    formBox({title:'Criar mais em R'+d.r+d.a,ok:'Criar',fields:[
      {k:'k',label:'Tipo',value:sk,opts:KOPTS,hint:true},
      {k:'n',label:'Ir até o nº',value:String(Math.min(999,cur(sk)+10)),attrs:'inputmode="numeric"'}
    ],onInput:function(f){hint();if(f==='k')fbField('n').value=String(Math.min(999,cur(fbField('k').value)+10))},check:function(v){
      var n=parseInt(v.n,10),c=cur(v.k);if(!(n>c))return 'Digite um número maior que '+c+'.';if(n>999)return 'O máximo é 999.';
    }}).then(function(v){
      if(!v)return;var n=parseInt(v.n,10),p={t:Date.now(),k:{}};p.k[v.k]={n:n};
      write(id,function(ref){return ref.update(p)}).then(function(){sk=v.k;keepSel();ruRender();toast('Agora vai até '+gcode(d,v.k,n)+'.')},function(){});
    });
  }

  /* Pesquisa de itens (aba Ruas): o tipo do item vem do descritivo, então "parafuso" traz só parafusos;
     tipos vizinhos (porca → contraporca) e quem só cita a palavra ficam à parte. Filtros por rua, andar e pelas
     características lidas do descritivo (cabeça, medida, material...). Tocar no item abre a ficha completa. */
  var sxL=null,sxM=null,sxR=null,sxF={r:'',a:'',o:'d',at:{}},sxAway=false,sxTm=null,sxList=[],sxShown=0,sxIO=null,sxTerms=null,sxLastQ='';
  var ADL={cab:'Cabeça',fmt:'Formato da cabeça',rosca:'Medida',comp:'Comprimento',mat:'Material',acab:'Acabamento',form:'Formato',rt:'Tipo de rosca',amp:'Corrente',pol:'Polos',hr:'Posição (horas)',ip:'Proteção',curva:'Curva',cor:'Cor',faixa:'Faixa de cabo',pos:'Parte',lin:'Linha',fab:'Fabricante'};
  var FDIM=['fab'].concat(ADIM);
  var FABI='<svg viewBox="0 0 16 16" aria-hidden="true"><path d="M1.6 14.4V7.2l3.6 2.2V7.2l3.6 2.2V3.2h2.6l.8 11.2z" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linejoin="round"/><path d="M1 14.4h14" stroke="currentColor" stroke-width="1.5" stroke-linecap="round"/></svg>';
  var FLTI='<svg viewBox="0 0 16 16" aria-hidden="true"><path d="M2 4h12M4.5 8h7M7 12h2" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/></svg>';
  var SXI='<svg viewBox="0 0 20 20" aria-hidden="true"><circle cx="8.6" cy="8.6" r="5.6" fill="none" stroke="currentColor" stroke-width="1.9"/><path d="M12.8 12.8l4.4 4.4" stroke="currentColor" stroke-width="2" stroke-linecap="round"/></svg>';
  var PINI='<svg viewBox="0 0 16 16" aria-hidden="true"><path d="M8 14.6s4.6-4.2 4.6-7.6a4.6 4.6 0 1 0-9.2 0c0 3.4 4.6 7.6 4.6 7.6z" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linejoin="round"/><circle cx="8" cy="7" r="1.7" fill="currentColor"/></svg>';
  var CHV='<svg viewBox="0 0 16 16" aria-hidden="true"><path d="M6.2 3.4 10.8 8l-4.6 4.6" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"/></svg>';
  var SXEX=['parafuso inox M6','porca','prensa-cabo','R07G05','container 30'];
  vru.insertBefore(h('<section class="sx" id="sx" role="search" aria-label="Pesquisar"><div class="sx-box">'+SXI
    +'<input id="sx-q" type="search" autocomplete="off" autocorrect="off" spellcheck="false" enterkeyhint="search" placeholder="'+esc(tl('Pesquisar item, código ou posição'))+'" aria-label="'+esc(tl('Pesquisar'))+'">'
    +'<button class="sx-x" type="button" id="sx-x" hidden aria-label="'+esc(tl('Limpar'))+'">'+XI+'</button></div>'
    +'<p class="sx-hint" id="sx-hint"><span>'+TL('Exemplos:')+'</span><span id="sx-ex"></span></p>'
    +'<button class="sx-back" type="button" id="sx-back" hidden><svg viewBox="0 0 16 16" aria-hidden="true"><path d="M9.8 3.4 5.2 8l4.6 4.6" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"/></svg>'+TL('Voltar à pesquisa')+'</button>'
    +'<div class="sx-res" id="sx-res" aria-live="polite" hidden></div></section>'),vru.firstChild);
  var sxIn=$('sx-q'),sxBox=$('sx-res');
  function sxEx(){$('sx-ex').innerHTML=SXEX.map(function(q){var v=/^R\d/.test(q)?q:tl(q);return '<button class="sx-eg" type="button" data-q="'+esc(v)+'">'+esc(v)+'</button>'}).join('')}
  sxEx();
  /* Prepara a pesquisa aos poucos logo depois de abrir (fatias de ~8 ms), para a 1ª busca não travar */
  function sxWarm(){
    var tr=state.tr||{},jobs=[];
    Object.keys(rdocs).forEach(function(id){var d=rdocs[id];Object.keys(d.g||{}).forEach(function(k){(d.g[k].i||[]).forEach(function(x){if(x.c&&x.c!==SC)jobs.push([x.c,x.d])})})});
    var CT=state.ct||{};Object.keys(CT).forEach(function(c){jobs.push([c,CT[c][0]])});
    var PX=state.px||{};Object.keys(PX).forEach(function(c){jobs.push([c,PX[c][0]])});
    var i=0;
    (function step(){var t=performance.now();while(i<jobs.length&&performance.now()-t<8){mkBase(jobs[i][0],jobs[i][1],tr);i++}
      if(i<jobs.length)setTimeout(step,16);else setTimeout(function(){if(!sxL)sxIdx()},16)})();
  }
  setTimeout(sxWarm,1200);
  function sxIdx(){if(!sxL){sxL=buildIdx(rdocs,state.tr||{});sxM={};sxL.forEach(function(e){sxM[e.c]=e})}return sxL}
  function sxPP(x){return (!sxF.r||x.r===sxF.r)&&(!sxF.a||x.a===sxF.a)}
  function aHas(e,k,v){var x=e.a[k];return Array.isArray(x)?x.indexOf(v)>=0:x===v}
  function sxAt(e,skip){for(var k in sxF.at)if(k!==skip&&sxF.at[k]&&!aHas(e,k,sxF.at[k]))return false;return true}
  var M3N={BRL:['Real','R$'],USD:['Dólar','US$'],CNY:['Yuan','¥'],EUR:['Euro','€']},m3dCss=false;
  function m3dNome(m){return m&&M3N[m]?tl(M3N[m][0])+' · '+M3N[m][1]:tl('Moeda a definir')}
  function m3dTag(m,px){var c=m&&M3N[m]?m:'XXX';return '<i class="m3d m3d-'+c.toLowerCase()+'" data-m="'+c+'" style="--m3d:'+px+'px" aria-hidden="true"></i>'}
  function m3dGira(el){if(!el||!el.classList.contains('m3d-ok'))return;el.classList.remove('m3d-vai');void el.offsetWidth;el.classList.add('m3d-vai')}
  function m3dMount(root,entrada){
    if(!m3dCss){m3dCss=true;var st=document.createElement('style');st.textContent=M3D.keyframes('m3d-gira');document.head.appendChild(st)}
    [].forEach.call(root.querySelectorAll('.m3d[data-m]:not(.m3d-ok)'),function(el,k){
      var px=parseFloat(el.style.getPropertyValue('--m3d'))||20;
      M3D.tira(el.dataset.m,M3D.ladoPara(px)).then(function(u){
        el.style.backgroundImage='url('+u+')';el.classList.add('m3d-ok');
        el.addEventListener('animationend',function(){el.classList.remove('m3d-vai')});
        if(entrada){el.style.animationDelay=(k*.12)+'s';m3dGira(el)}
      },function(){});
    });
  }
  function fabOf(e){var f=e.a.fab;return !f?null:f[0]==='Não informado'?'':f.join(' · ')}
  function sxCT(e){return !!(e.ct&&e.ct.length)&&(!sxF.r||sxF.r==='CT')&&(!sxF.a||e.ct.some(function(a){return ctA(a)===sxF.a}))}
  function sxCL(e){var o=[];if(sxCT(e))e.ct.forEach(function(a){if(sxF.a&&ctA(a)!==sxF.a)return;var l=ctLbl(a);if(o.indexOf(l)<0)o.push(l)});return o}
  function sxAD(e){if(!e.x||sxF.r==='CT')return false;if(!sxF.r&&!sxF.a)return true;return e.ad.some(function(v){var m=/^R(\d\d)(A[12])/.exec(v);return m&&(!sxF.r||m[1]===sxF.r)&&(!sxF.a||m[2]===sxF.a)})}
  function sxLoc(e){return e.pos.some(sxPP)||sxCT(e)||sxAD(e)}
  function sxPass(e,skip){return sxAt(e,skip)&&sxLoc(e)}
  /* A mesma pesquisa serve a aba Inventário (23/12): lá, tocar no item abre a contagem */
  function sxDireto(v){var s=String(v||'').trim();if(!s)return false;if(/[\x1d;]|~1|^\]d2|^251/.test(s))return true;var c=s.replace(/\s+/g,'').toUpperCase();sxIdx();return !!(sxM[c]||(state.inf&&state.inf[c])||(state.px&&state.px[c]))}
  function sxInv(){return !!(vinv&&!vinv.hidden)}
  function sxSync(){var q=sxIn.value.trim(),on=!!q&&!sxAway,iv=sxInv();vru.classList.toggle('searching',on&&!iv);if(vinv)vinv.classList.toggle('ivsx',on&&iv);sxBox.hidden=!on;$('sx-hint').hidden=!!q;$('sx-back').hidden=!(q&&sxAway);$('sx-x').hidden=!q}
  function sxRun(){
    var q=sxIn.value.trim();
    if(q!==sxLastQ){sxF.r='';sxF.a='';sxF.at={};sxLastQ=q}
    sxSync();
    if(!q){sxR=null;sxBox.innerHTML='';ruRender();return}
    if(sxAway)return;
    sxIvAug();sxR=runSearch(sxIdx(),q);if(sxInv())sxIvEnd(sxR,q);sxTerms=sxTermsOf(sxR.P);sxDraw();
  }
  /* caio 29/12: no Inventário a pesquisa traz todo produto do Protheus (com ou sem saldo), pinta de verde o que
     já foi contado (com a quantidade), aceita endereço (R14A1) e imprime contados / não contados da pesquisa. */
  var sxIvN=-1,sxIvC={};
  function sxIvAug(){if(!sxInv()||typeof IVP==='undefined'||!IVP)return;var ks=Object.keys(IVP);if(ks.length===sxIvN)return;sxIvN=ks.length;sxIdx();
    ks.forEach(function(c){if(sxM[c])return;var v=IVP[c],bb=mkBase(c,v[0],state.tr||{}),e={},k;for(k in bb)e[k]=bb[k];e.p=v[3]>0?v[3]:null;e.pos=[];e.a={};for(k in bb.a)e.a[k]=bb.a[k];e.ad=((state.ad&&state.ad[c])||[]).slice();e.sv=[v[2],v[1]];e.x=1;sxM[c]=e;sxL.push(e)})}
  function sxIvAdr(x){if(x.ea)return x.ea;var m=/^([A-Z]+\d*A?\d*)\|([A-Z]+)(\d+)$/.exec(x.pk||x.end||'');if(m)return m[1]+m[2]+('00'+m[3]).slice(-3);var k=x.end||'';return k.indexOf('AD|')===0?k.slice(3):k==='AV'?tl('Avulso'):k.replace('|','')}
  function sxIvCt(){var O={};if(typeof ivAtivos!=='function')return O;var G={};
    ivAtivos().forEach(function(x){if(!x||!x.cod||x.sc||x.vz||x.tp)return;var g=x.cod+'|'+(x.pk||x.end||'')+'|'+(x.ea||'');if(!G[g]||(x.t||0)>=(G[g].t||0))G[g]=x});
    Object.keys(G).forEach(function(g){var x=G[g],q=x.qt==null||x.qt===''?NaN:+x.qt,o=O[x.cod]||(O[x.cod]={q:0,un:x.un||'',L:[]});if(isFinite(q))o.q+=q;if(!o.un)o.un=x.un||'';o.L.push({a:sxIvAdr(x),q:isFinite(q)?q:null,un:x.un||''})});return O}
  function sxIvEnd(R,q){var Q=q.replace(/\s+/g,'').toUpperCase();if(!/^[A-Z]{1,4}\d[A-Z0-9]*$/.test(Q))return;var has={},C=sxIvCt();R.main.forEach(function(e){has[e.c]=1});
    var m=/^R0*(\d{1,2})(A[12])$/.exec(Q),r=m?p2(+m[1]):null;
    sxL.forEach(function(e){if(has[e.c])return;var ok=(m&&e.pos.some(function(x){return x.r===r&&x.a===m[2]}))||e.ad.some(function(a){return a.indexOf(Q)===0})||(C[e.c]&&C[e.c].L.some(function(l){return String(l.a).toUpperCase().indexOf(Q)===0}));if(ok){has[e.c]=1;R.main.push(e)}})}
  function sxIvEnds(e){var o=[];e.pos.forEach(function(x){var v='R'+x.r+x.a+x.k+p2(x.n);if(o.indexOf(v)<0)o.push(v)});e.ad.forEach(function(v){if(o.indexOf(v)<0)o.push(v)});(e.ct||[]).forEach(function(v){if(o.indexOf(v)<0)o.push(v)});return o}
  function sxIvPrint(cont){var C=sxIvCt(),L=sxList.filter(function(e){return !!C[e.c]===cont});if(!L.length){toast(tl(cont?'Nenhum contado nesta pesquisa.':'Todos desta pesquisa já foram contados.'));return}
    var q=sxIn.value.trim(),dt=new Date().toLocaleString(LOC),rows=L.map(function(e){var k=C[e.c];
      return cont?'<tr><td>'+esc(e.c)+'</td><td>'+esc(e.d||'')+'</td><td>'+k.L.map(function(l){return esc(l.a)+(l.q!=null?' <b>'+esc(ivF(l.q)+' '+(l.un||''))+'</b>':'')}).join('<br>')+'</td><td class="n">'+esc(ivF(k.q)+' '+(k.un||''))+'</td></tr>'
        :'<tr><td>'+esc(e.c)+'</td><td>'+esc(e.d||'')+'</td><td>'+esc(sxIvEnds(e).join(', ')||'—')+'</td><td class="n">'+(e.sv&&e.sv[0]!=null?esc(ivF(+e.sv[0])+' '+(e.sv[1]||'')):'—')+'</td><td class="w"></td></tr>'}).join('');
    var d=document.getElementById('sx-print');if(d)d.remove();d=document.createElement('div');d.id='sx-print';
    d.innerHTML='<h1>'+esc(tl(cont?'Contados':'Não contados'))+' · '+esc(q)+'</h1><p>'+esc(L.length+' '+tl(L.length!==1?'itens':'item')+' · '+dt)+'</p><table><thead><tr><th>'+esc(tl('Código'))+'</th><th>'+esc(tl('Descritivo'))+'</th><th>'+esc(tl(cont?'Endereço contado':'Endereço'))+'</th><th>'+esc(tl(cont?'Quantidade contada':'Saldo Protheus'))+'</th>'+(cont?'':'<th>'+esc(tl('Contado'))+'</th>')+'</tr></thead><tbody>'+rows+'</tbody></table>';
    document.body.appendChild(d);document.body.classList.add('sxpr');
    function fim(){document.body.classList.remove('sxpr');var x=document.getElementById('sx-print');if(x)x.remove();window.removeEventListener('afterprint',fim)}
    window.addEventListener('afterprint',fim);setTimeout(function(){window.print()},50)}
  function sxTermsOf(P){
    var w=[],z=[];
    if(P.ty){var t=TYK[P.ty];t[5].concat(t[6]).forEach(function(s){sTok(s).forEach(function(x){w.push(stem(x))})});z=z.concat(t[7])}
    P.attrs.forEach(function(a){(ALI[a]||[a]).forEach(function(x){if(CJK.test(x))z.push(x);else w.push(x)})});
    return {w:w.filter(function(x){return x.length>=2||/\d/.test(x)}),z:z.filter(function(x){return x.length})};
  }
  /* Destaca no texto as palavras pesquisadas (aceita abreviação e plural) */
  function hl(s){
    var T=sxTerms;if(!T)return esc(s);
    var o=String(s).split(/([A-Za-zÀ-ÖØ-öø-ÿ0-9]+)/).map(function(p,i){
      if(!(i%2))return esc(p);
      var n=sN(p),k=stem(n),hit=T.w.some(function(x){return k===x||n===x||(x.length>=3&&!/\d/.test(x)&&(k.indexOf(x)===0||n.indexOf(x)===0))});
      return hit?'<mark>'+esc(p)+'</mark>':esc(p);
    }).join('');
    T.z.forEach(function(x){o=o.split(x).join('<mark>'+x+'</mark>')});
    return o;
  }
  function sxSort(L){
    var o=sxF.o;
    function fp(e){for(var i=0;i<e.pos.length;i++)if(sxPP(e.pos[i]))return e.pos[i];return {r:'999',a:'',k:'',n:0}}
    if(o==='c')L.sort(function(a,b){return natCmp(a.c,b.c)});
    else if(o==='r')L.sort(function(a,b){var x=fp(a),y=fp(b);return (+x.r-+y.r)||(x.a<y.a?-1:x.a>y.a?1:0)||kord(x.k,y.k)||x.n-y.n||natCmp(a.sk,b.sk)});
    else if(o==='p')L.sort(function(a,b){return ((b.p||0)-(a.p||0))||natCmp(a.sk,b.sk)});
    else if(o==='n')L.sort(function(a,b){return (b.pos.filter(sxPP).length+sxCL(b).length-a.pos.filter(sxPP).length-sxCL(a).length)||natCmp(a.sk,b.sk)});
    return L;
  }
  function sxSel(k,opts,lab){return '<label class="sx-sel"><span class="sr-only">'+esc(lab)+'</span><select data-sx="'+k+'">'+opts.map(function(p){return '<option value="'+esc(p[0])+'"'+(p[0]===sxF[k]?' selected':'')+'>'+esc(p[1])+'</option>'}).join('')+'</select></label>'}
  function av(v){return LANG!=='pt'&&I18[v]?I18[v][LI]:v}
  function avN(v){return (v.match(/\d+(?:,\d+)?/g)||[]).map(function(x){return parseFloat(x.replace(',','.'))})}
  function avCmp(d){return function(a,b){if(d==='comp'||d==='amp'||d==='faixa'){var x=avN(a),y=avN(b);return (x[0]-y[0])||((x[1]||0)-(y[1]||0))}return natCmp(a,b)}}
  /* Características em fichas: uma linha por característica, só as que separam os resultados */
  function sxFacets(all){
    var html='';
    FDIM.forEach(function(d){
      var cnt={},n=0,tot=0;
      all.forEach(function(e){if(!sxLoc(e))return;tot++;if(!sxAt(e,d))return;var v=e.a[d];if(v)(Array.isArray(v)?v:[v]).forEach(function(w){cnt[w]=(cnt[w]||0)+1;n++})});
      var vs=Object.keys(cnt),cur=sxF.at[d];
      if(!cur&&(vs.length<2&&!(vs.length===1&&cnt[vs[0]]<tot&&cnt[vs[0]]>1)))return;
      if(cur&&vs.indexOf(cur)<0)vs.push(cur);
      vs.sort(d==='fab'?function(a,b){return a==='Não informado'?1:b==='Não informado'?-1:(cnt[b]||0)-(cnt[a]||0)||natCmp(a,b)}:avCmp(d));
      html+='<div class="fc-r"><span class="fc-l">'+esc(tl(ADL[d]))+'</span><div class="fc-ch" role="group" aria-label="'+esc(tl(ADL[d]))+'">'
        +vs.map(function(v){return '<button class="fc-c" type="button" data-fd="'+d+'" data-fv="'+esc(v)+'" aria-pressed="'+(cur===v)+'">'+esc(av(v))+'<small>'+(cnt[v]||0)+'</small></button>'}).join('')+'</div></div>';
    });
    return html?'<div class="fc" id="sx-fc"><p class="fc-t">'+TL('Características')+(Object.keys(sxF.at).length?'<button class="fc-clr" type="button" id="fc-clr">'+tl('Limpar filtros')+'</button>':'')+'</p>'+html+'</div>':'';
  }
  function attrChips(e,max){
    var o=[];ADIM.forEach(function(d){if(e.a[d]&&d!=='lin'&&d!=='rt')o.push(e.a[d])});
    return o.slice(0,max||5).map(function(v){return '<span class="at">'+esc(av(v))+'</span>'}).join('');
  }
  function sxCard(e){
    var pos=e.pos.filter(sxPP),rs={};pos.forEach(function(x){rs['R'+x.r]=1});var rk=Object.keys(rs);
    var ivk=sxInv()?sxIvC[e.c]:null;
    return '<article class="sr'+(ivk?' sr-ok':'')+'" role="button" tabindex="0" data-fi="'+esc(e.c)+'" aria-label="'+esc(tl('Ver ficha')+': '+e.c)+'"><div class="sr-top"><span class="sr-c">'+esc(e.c)+'</span><span class="sr-ty">'+esc(tyLabel(e.ty,false,LANG))+'</span><span class="sr-p'+(e.p>0?'':' none')+'">'+fmtG(e.p)+'</span></div>'
      +(ivk?'<p class="sr-ct">'+esc(tl('Contado'))+' <b>'+esc(ivF(ivk.q)+' '+(ivk.un||''))+'</b><span>'+esc(tl(ivk.L.length!==1?'em {0} endereços':'em {0} endereço',ivk.L.length))+'</span></p>':'')
      +'<p class="sr-d">'+hl(trD(e.d))+'</p>'
      +(attrChips(e)?'<div class="sr-at">'+attrChips(e)+'</div>':'')
      +(fabOf(e)!=null?'<p class="sr-fb'+(fabOf(e)?'':' none')+'">'+FABI+'<span>'+tl('Fabricante')+'</span><b>'+esc(fabOf(e)||tl('Não informado'))+'</b></p>':'')
      +'<div class="sr-f"><span class="sr-w">'+PINI+(function(){var cl=sxCL(e);if(!pos.length&&!cl.length&&e.x)return e.ad.length?'<b>'+esc(e.ad.slice(0,2).join(', ')+(e.ad.length>2?'…':''))+'</b>':'<span>'+esc(tl('Endereço não informado'))+'</span>';if(!pos.length)return '<b>'+esc(cl.slice(0,2).join(', ')+(cl.length>2?'…':''))+'</b>';return '<b>'+esc(tl(pos.length!==1?'{0} posições':'{0} posição',pos.length))+'</b><span>'+esc(rk.slice(0,4).join(', ')+(rk.length>4?'…':'')+(cl.length?' · '+cl[0]+(cl.length>1?'…':''):''))+'</span>'})()+'</span><span class="sr-more">'+tl('Ver ficha')+CHV+'</span></div>'
      +'</article>';
  }
  function sxMore(){
    var box=$('sx-list');if(!box)return;
    var n=Math.min(sxList.length,sxShown+60),html='';
    for(var i=sxShown;i<n;i++)html+=sxCard(sxList[i]);
    box.insertAdjacentHTML('beforeend',html);sxShown=n;
    var s=$('sx-sent');if(s)s.hidden=sxShown>=sxList.length;
  }
  function sxDraw(){
    var R=sxR,P=R.P,q=sxIn.value.trim(),all=R.main,html='';sxIvC=sxInv()?sxIvCt():{};
    if(!all.length&&!R.men.length&&!Object.keys(R.rel).length){
      sxBox.innerHTML='<div class="sx-none"><p class="sx-nt">'+esc(tl('Nada encontrado para "{0}".',q))+'</p><p>'+esc(tl('Tente o nome do item (ex.: parafuso), parte do código ou uma posição (ex.: R07G05).'))+'</p>'+(sxInv()&&/^[A-Z0-9.\-]{4,}$/.test(q.replace(/\s+/g,'').toUpperCase())?'<button class="btn sx-ivgo" type="button" data-ivgo="'+esc(q.replace(/\s+/g,'').toUpperCase())+'">'+esc(tl('Contar {0} mesmo assim',q.replace(/\s+/g,'').toUpperCase()))+'</button>':'')+'</div>';return;
    }
    var L=sxSort(all.filter(function(e){return sxPass(e)})),rs={},as={},np=0,nr={};
    var hc=false,nc={};
    all.forEach(function(e){e.pos.forEach(function(x){rs[x.r]=1;as[x.a]=1});if(e.x)e.ad.forEach(function(v){var m=/^R(\d\d)(A[12])/.exec(v);if(m){rs[m[1]]=1;as[m[2]]=1}});if(e.ct&&e.ct.length){hc=true;e.ct.forEach(function(a){var z=ctA(a);if(z)as[z]=1})}});
    L.forEach(function(e){e.pos.forEach(function(x){if(sxPP(x)){np++;nr[x.r]=1}});sxCL(e).forEach(function(l){nc[l]=1})});
    var nrr=Object.keys(nr).length,ncc=Object.keys(nc).length;
    var title=P.ctn?esc(P.ctn==='*'?tl('Itens nos containers'):tl('Itens do container {0}',P.ctn)):P.pos?esc(tl('Itens da posição {0}','R'+P.pos.r+(P.pos.a||'')+P.pos.k+p2(P.pos.n))):'<b>'+L.length+'</b> '+esc(P.ty?tyLabel(P.ty,L.length!==1,LANG):tl(L.length!==1?'itens':'item'));
    html+='<div class="sx-head"><p class="sx-t">'+title+'</p><p class="sx-s">'+(np?esc(tl(np!==1?'em {0} posições':'em {0} posição',np))+(nrr?' · '+esc(tl(nrr>1?'{0} ruas':'{0} rua',nrr)):'')+(ncc?' · ':''):'')+(ncc?esc(tl(np?(ncc>1?'{0} containers':'{0} container'):(ncc>1?'em {0} containers':'em {0} container'),ncc)):'')+'</p></div>';
    if(P.fix)html+='<p class="sx-fix">'+esc(tl('Você digitou "{0}". Mostrando {1}.',P.fix.toLowerCase(),tyLabel(P.ty,true,LANG).toLowerCase()))+'</p>';
    if(P.ty&&P.attrs.length)html+='<p class="sx-fl">'+esc(tl('Com o filtro: {0}',P.attrs.join(' + ')))+'</p>';
    var rel=Object.keys(R.rel);
    if(rel.length)html+='<div class="sx-rel"><span>'+tl('Parecidos:')+'</span>'+rel.map(function(k){var v=tyLabel(k,false,LANG);return '<button class="sx-eg" type="button" data-q="'+esc(v+(P.attrs.length?' '+P.attrs.join(' '):''))+'">'+esc(tyLabel(k,true,LANG))+' <small>'+R.rel[k].length+'</small></button>'}).join('')+'</div>';
    if(all.length){
      var rk=Object.keys(rs).sort(function(a,b){return a-b}),ak=Object.keys(as).sort();
      html+='<div class="sx-fs">'
        +(rk.length+(hc?1:0)>1?sxSel('r',[['',tl(hc?'Ruas e containers':'Todas as ruas')]].concat(rk.map(function(r){return [r,tl('Rua {0}',r)]}),hc?[['CT',tl('Só containers')]]:[]),tl('Rua')):'')
        +(ak.length>1?sxSel('a',[['',tl('Todos os andares')]].concat(ak.map(function(a){return [a,tl('Andar {0}',a.slice(1))+' ('+a+')']})),'A'):'')
        +(all.length>1?sxSel('o',[['d',tl('Ordenar: descritivo')],['c',tl('Ordenar: código')],['r',tl('Ordenar: rua')],['p',tl('Ordenar: peso')],['n',tl('Ordenar: mais posições')]],'O'):'')
        +'</div>';
      var fc=all.length>1?sxFacets(all):'',na=Object.keys(sxF.at);
      if(fc)html+='<button class="fc-tg" type="button" id="fc-tg" aria-expanded="'+!!sxF.fo+'">'+FLTI+'<span>'+tl('Filtrar por características e fabricante')+'</span>'+(na.length?'<b>'+na.length+'</b>':'')+CHV+'</button>'
        +(sxF.fo?fc:(na.length?'<div class="fc-on">'+na.map(function(d){var v=sxF.at[d];return '<button class="fc-c" type="button" data-fd="'+d+'" data-fv="'+esc(v)+'" aria-pressed="true">'+esc(tl(ADL[d]))+': '+esc(av(v))+' '+XI+'</button>'}).join('')+'</div>':''));
    }
    html+=L.length?'<div class="sx-list" id="sx-list"></div><div class="sx-sent" id="sx-sent"></div>':(all.length?'<p class="sx-none sx-nf">'+tl('Nenhum com esses filtros.')+'</p>':'');
    if(L.length&&sxInv()){var nct=L.filter(function(e){return sxIvC[e.c]}).length;html+='<div class="sx-ivp"><button class="btn" type="button" data-sxpr="1"'+(nct?'':' disabled')+'>'+esc(tl('Imprimir contados ({0})',nct))+'</button><button class="btn-ghost" type="button" data-sxpr="0"'+(nct<L.length?'':' disabled')+'>'+esc(tl('Imprimir não contados ({0})',L.length-nct))+'</button></div>'}
    var men=R.men.filter(function(e){return sxPass(e)});
    if(men.length)html+='<details class="sx-men"><summary>'+esc(tl('Também citam "{0}" no descritivo ({1})',tyLabel(P.ty,false,LANG).toLowerCase(),men.length))+'</summary><div class="sx-list">'+men.map(sxCard).join('')+'</div></details>';
    var fcs=$('sx-fc'),sl=fcs?[].map.call(fcs.querySelectorAll('.fc-ch'),function(x){return x.scrollLeft}):null;
    sxBox.innerHTML=html;sxList=L;sxShown=0;sxMore();
    if(sl&&$('sx-fc'))[].forEach.call($('sx-fc').querySelectorAll('.fc-ch'),function(x,i){if(sl[i])x.scrollLeft=sl[i]});
    var s=$('sx-sent');
    if(s){if('IntersectionObserver' in window){if(sxIO)sxIO.disconnect();sxIO=new IntersectionObserver(function(en){if(en[en.length-1].isIntersecting)sxMore()},{rootMargin:'800px 0px'});sxIO.observe(s)}else while(sxShown<sxList.length)sxMore()}
  }

  /* Ficha do item: tudo de um código num lugar só, em blocos claros */
  var fi=h('<div class="cf gs fi" hidden><div class="cf-box" role="dialog" aria-modal="true" aria-labelledby="fi-c"><div id="fi-b"></div></div></div>');
  document.body.appendChild(fi);
  var fiCode=null,fiCnt=null;/* fiCnt: ficha aberta pelas Barras do Inventário mostra o botão Contar (caio 28/12) */
  function adrTxt(a){var m=/^R(\d+)A(\d)C(\d+)([DE])P(\d+)$/.exec(a);if(!m)return '';return tl('Coluna {0}',+m[3])+' · '+tl(m[4]==='D'?'Lado direito':'Lado esquerdo')+' · '+tl('Prateleira {0}',m[5])}
  function nf(v){return v==null?'—':Number(v).toLocaleString(LOC,{maximumFractionDigits:3})}
  function openFi(c){sxIdx();if(!sxM[c])return;fiCode=c;fi.hidden=false;fiRender();fi.querySelector('.cf-box').scrollTop=0;$('fi-x').focus()}
  function closeFi(){fi.hidden=true;fiCode=null;fiCnt=null}
  function fiRender(){
    if(!fiCode)return;
    var e=sxM&&sxM[fiCode];if(!e){sxIdx();e=sxM[fiCode]}if(!e){closeFi();return}
    var inf=(state.inf&&state.inf[e.c])||null,ad=((state.ad&&state.ad[e.c])||[]).slice(),grp={},ord=[];
    e.pos.forEach(function(x){var g=grp[x.e];if(!g){g=grp[x.e]={r:x.r,a:x.a,ps:[],ad:[]};ord.push(x.e)}g.ps.push(x)});
    ord.forEach(function(id){var g=grp[id],p='R'+g.r+g.a;g.ad=ad.filter(function(v){return v.indexOf(p)===0});ad=ad.filter(function(v){return v.indexOf(p)!==0})});
    var solo=!ord.length&&!(e.ct&&e.ct.length),sad=solo?ad:[];if(solo)ad=[];
    var nR={};e.pos.forEach(function(x){nR[x.r]=1});
    var at=ADIM.filter(function(d){return e.a[d]});
    var tr=LANG!=='pt'&&hasTr(e.d);
    var html='<div class="fi-h"><div class="fi-hd"><span class="sr-ty">'+esc(tyLabel(e.ty,false,LANG))+'</span><p class="fi-c" id="fi-c">'+esc(e.c)+'</p></div><button class="gs-x" type="button" id="fi-x" aria-label="'+esc(tl('Fechar'))+'">'+XI+'</button></div>'
      +'<p class="fi-d">'+esc(trD(e.d))+'</p>'+(tr?'<p class="fi-o"><span>'+tl('Original:')+'</span> '+esc(e.d)+'</p>':'')
      +(fabOf(e)!=null?'<div class="fi-fb'+(fabOf(e)?'':' none')+'">'+FABI+'<div><span>'+tl('Fabricante')+'</span>'+(fabOf(e)?'<p>'+e.a.fab.map(function(f,i){var m=inf&&inf[6]?inf[6][i]:undefined;return m===undefined?'<b>'+esc(f)+'</b>':'<b class="fi-fm">'+m3dTag(m,26)+'<i class="fi-fn">'+esc(f)+'<small>'+esc(m3dNome(m))+'</small></i></b>'}).join('')+'</p>':'<p>'+tl('Fabricante não informado')+'</p>')+'</div></div>':'')
      +'<div class="fi-k">'
        +'<div class="fi-t"><span class="fi-tl">'+tl('Peso unitário')+'</span><b>'+(e.p>0?fmtG(e.p).replace(/ g$/,'<small>g</small>'):'—')+'</b><span class="fi-ts">'+(e.p>0?fmtKg(e.p):tl('Sem informação'))+'</span></div>'
        +'<div class="fi-t"><span class="fi-tl">'+tl('Saldo no sistema')+'</span><b>'+(inf&&inf[0]!=null?nf(inf[0]):e.sv&&e.sv[0]!=null?nf(e.sv[0]):'—')+'</b><span class="fi-ts">'+(!inf&&e.sv?esc(e.sv[1]||''):inf?esc(inf[1]||'')+(state.infT?' · '+esc(state.infT.split(',')[0].slice(0,5)):''):tl('Sem informação'))+'</span></div>'
        +(inf&&inf[7]?'<div class="fi-t"><span class="fi-tl">'+tl('Preço no Protheus')+'</span><b class="fi-fm">'+m3dTag(inf[7][1],22)+esc({BRL:'R$ ',USD:'US$ ',CNY:'¥ ',EUR:'€ '}[inf[7][1]]||'')+inf[7][0].toLocaleString('pt-BR',{minimumFractionDigits:2,maximumFractionDigits:4})+'</b><span class="fi-ts">'+esc(m3dNome(inf[7][1]))+' · '+tl('por')+' '+esc(inf[1]||'UN')+'</span></div>':'')
      +'</div>'
      +(function(){var k=sxInv()?sxIvCt()[e.c]:null;return k?'<section class="fi-s fi-ct2"><h3>'+tl('Contado no inventário')+' · '+esc(ivF(k.q)+' '+(k.un||''))+'</h3><ul class="fi-ad">'+k.L.map(function(l){return '<li><span class="fi-ac">'+esc(l.a)+'</span><span>'+(l.q!=null?esc(ivF(l.q)+' '+(l.un||'')):esc(tl('sem quantidade')))+'</span></li>'}).join('')+'</ul></section>':''})()
      +(at.length?'<section class="fi-s"><h3>'+tl('Características')+'</h3><dl class="fi-at">'+at.map(function(d){return '<div><dt>'+esc(tl(ADL[d]))+'</dt><dd>'+esc(av(e.a[d]))+'</dd></div>'}).join('')+'</dl></section>':'')
      +'<section class="fi-s"><h3>'+tl('Onde encontrar')+'</h3>'
      +ord.map(function(id){var g=grp[id];return '<div class="fi-l"><p class="fi-lh"><b>'+esc(tl('Rua {0}',g.r))+'</b><span>'+esc(tl('Andar {0}',g.a.slice(1)))+'</span><small>'+esc(id)+'</small></p>'
        +'<div class="fi-ps">'+g.ps.map(function(x){return '<button class="fi-p" type="button" data-go="'+x.e+'|'+x.k+'|'+x.n+'"><small>'+esc(cap(kn(x.k)))+'</small><b>'+x.k+p2(x.n)+'</b>'+CHV+'</button>'}).join('')+'</div>'
        +(g.ad.length?'<ul class="fi-ad">'+g.ad.map(function(v){return '<li><span class="fi-ac">'+esc(v)+adQ(e.c,v)+'</span><span>'+esc(adrTxt(v))+'</span></li>'}).join('')+'</ul>':'<p class="fi-na">'+tl('Endereço não informado nesta rua')+'</p>')
        +'</div>'}).join('')
      +(e.ct&&e.ct.length?'<div class="fi-l"><p class="fi-lh"><b>'+esc(tl('Containers'))+'</b>'+(state.ctT?'<small>'+esc(tl('Consulta de {0}',state.ctT.split(',')[0]))+'</small>':'')+'</p><ul class="fi-ad">'+e.ct.map(function(a){var z=ctA(a);return '<li><span class="fi-ac">'+esc(a)+'</span><span>'+esc(ctLbl(a)+(z?' · '+tl('Andar {0}',z.slice(1)):''))+'</span></li>'}).join('')+'</ul></div>':'')
      +(solo?(sad.length?'<div class="fi-l"><ul class="fi-ad">'+sad.map(function(v){return '<li><span class="fi-ac">'+esc(v)+adQ(e.c,v)+'</span><span>'+esc((/^R(\d+)A(\d)/.exec(v)?tl('Rua {0}',/^R(\d+)/.exec(v)[1])+' · '+tl('Andar {0}',/^R\d+A(\d)/.exec(v)[1])+' · ':'')+adrTxt(v))+'</span></li>'}).join('')+'</ul></div>':'<p class="fi-na">'+tl('Endereço não informado')+'</p>'):'')
      +'</section>'
      +(ad.length?'<section class="fi-s"><h3>'+tl('Também cadastrado em')+'</h3><ul class="fi-ad">'+ad.map(function(v){return '<li><span class="fi-ac">'+esc(v)+adQ(e.c,v)+'</span><span>'+esc((/^R(\d+)A(\d)/.exec(v)?tl('Rua {0}',/^R(\d+)/.exec(v)[1])+' · '+tl('Andar {0}',/^R\d+A(\d)/.exec(v)[1])+' · ':'')+adrTxt(v))+'</span></li>'}).join('')+'</ul></section>':'')
      +(inf&&(inf[2]||inf[3])?'<dl class="fi-x2">'+(inf[2]?'<div><dt>'+tl('Em pedido de compra')+'</dt><dd>'+nf(inf[2])+'</dd></div>':'')+(inf[3]?'<div><dt>'+tl('Embarcado')+'</dt><dd>'+nf(inf[3])+'</dd></div>':'')+'</dl>':'')
      +(state.aq&&state.aq[e.c]?'':'<p class="fi-n">'+esc(tl('O saldo é o total do código na Consulta de estoque de {0}; o sistema não informa a quantidade de cada endereço.',state.infT?state.infT.split(',')[0]:'—'))+'</p>')
      +(fiCnt&&fiCnt.c===e.c?'<button class="btn fi-ct" type="button" id="fi-ct">'+esc(tl('Contar'))+'</button>':'')
      +'<button class="btn-ghost fi-cp" type="button" id="fi-cp">'+tl('Copiar código')+'</button>';
    $('fi-b').innerHTML=html;
    m3dMount($('fi-b'),true);
  }
  fi.addEventListener('click',function(e){
    if(e.target===fi||e.target.closest('#fi-x')){closeFi();return}
    var mc=e.target.closest('.fi-fm');if(mc){m3dGira(mc.querySelector('.m3d'));return}
    var b=e.target.closest('button');if(!b)return;
    if(b.id==='fi-ct'&&fiCnt){var go=fiCnt.go;closeFi();go();return}
    if(b.id==='fi-cp'){var c=fiCode;try{navigator.clipboard.writeText(c).then(function(){toast(tl('Código copiado.'))},function(){})}catch(x){}return}
    if(b.dataset.go){var p=b.dataset.go.split('|');if(!rdocs[p[0]])return;closeFi();sel=p[0];sk=p[1];rf='all';keepSel();if(sxIn.value.trim())sxAway=true;sxSync();ruRender();openSheet(sk,+p[2])}
  });
  document.addEventListener('keydown',function(e){if(e.key==='Escape'&&!fi.hidden&&fb.hidden){e.stopImmediatePropagation();closeFi()}},true);
  /* Na posição aberta, o código do item abre a ficha */
  gs.addEventListener('click',function(e){var b=e.target.closest('[data-fi]');if(b){e.stopPropagation();openFi(b.dataset.fi)}},true);

  function sxLang(){
    sxIn.placeholder=tl('Pesquisar item, código ou posição');sxIn.setAttribute('aria-label',tl('Pesquisar'));$('sx-x').setAttribute('aria-label',tl('Limpar'));
    sxEx();if(sxR&&!sxAway){sxTerms=sxTermsOf(sxR.P);sxDraw()}
    fiRender();tutLang();trBtn();
  }
  sxIn.addEventListener('input',function(){sxAway=false;clearTimeout(sxTm);sxTm=setTimeout(sxRun,140)});
  sxIn.addEventListener('keydown',function(e){if(e.key==='Escape'&&sxIn.value){e.stopPropagation();sxIn.value='';sxAway=false;sxRun()}else if(e.key==='Enter'){clearTimeout(sxTm);if(sxInv()&&sxDireto(sxIn.value)){var v=sxIn.value;sxIn.value='';sxAway=false;sxRun();sxIn.blur();ivGo(v);return}sxAway=false;sxRun();sxIn.blur()}});
  $('sx').addEventListener('click',function(e){
    e.stopPropagation();
    var pr=e.target.closest('[data-sxpr]');if(pr){sxIvPrint(pr.dataset.sxpr==='1');return}
    var c=e.target.closest('[data-fi]');if(c){openFi(c.dataset.fi);return}
    var b=e.target.closest('button');if(!b)return;
    if(b.id==='iv-cam'){ivCam();return}
    if(b.dataset.ivgo){ivGo(b.dataset.ivgo);return}
    if(b.id==='sx-x'){sxIn.value='';sxAway=false;sxRun();sxIn.focus();return}
    if(b.id==='sx-back'){sxAway=false;sxRun();$('sx').scrollIntoView({block:'start',behavior:'smooth'});return}
    if(b.id==='fc-clr'){sxF.at={};sxDraw();return}
    if(b.id==='fc-tg'){sxF.fo=!sxF.fo;sxDraw();return}
    if(b.dataset.fd){var d=b.dataset.fd,v=b.dataset.fv;if(sxF.at[d]===v)delete sxF.at[d];else sxF.at[d]=v;sxDraw();return}
    if(b.dataset.q){sxIn.value=b.dataset.q;sxAway=false;sxRun();return}
  });
  $('sx').addEventListener('keydown',function(e){if((e.key==='Enter'||e.key===' ')&&e.target.dataset&&e.target.dataset.fi){e.preventDefault();openFi(e.target.dataset.fi)}});
  sxBox.addEventListener('change',function(e){var k=e.target.dataset&&e.target.dataset.sx;if(!k)return;sxF[k]=e.target.value;sxDraw()});
  $('lang').addEventListener('click',function(e){var b=e.target.closest('.flag');if(b)setLang(b.dataset.lang,b)});
  document.documentElement.lang=LANG==='zh'?'zh-CN':LANG==='en'?'en':'pt-BR';
  /* Tradução dos descritivos novos (só o dono): pede ao Claude em lotes e guarda em state.tr */
  var trBusy=false;
  function trMissing(){var o={},n=[];Object.keys(state.ct||{}).forEach(function(c){var x=state.ct[c][0];if(!x)return;var k=trKey(x);if(k&&!(state.tr&&state.tr[k])&&!o[k]){o[k]=1;n.push(k)}});ids().forEach(function(id){var d=rdocs[id];Object.keys(d.g||{}).forEach(function(k){(d.g[k].i||[]).forEach(function(x){if(!x.d||x.c===SC)return;var c=trKey(x.d);if(c&&!(state.tr&&state.tr[c])&&!o[c]){o[c]=1;n.push(c)}})})});return n}
  function trBtn(){
    var b=$('ru-tr');if(!b)return;
    if(trBusy){b.hidden=false;return}
    /* Fora do Claude (aba Stoq do ScanLog) não há quem traduza: o botão some, os textos novos ficam em português */
    if(!ruEdit||!(window.claude&&window.claude.use)){b.hidden=true;return}
    var n=trMissing().length;b.hidden=!n;if(n)b.textContent=tl(n>1?'Traduzir {0} descritivos novos':'Traduzir {0} descritivo novo',n);
  }
  function trPrompt(ch){
    var ex=Object.keys(state.tr||{}).filter(function(k){return /^(PARAF|PORCA|041 PLUGUE|PRENSA|ARRUELA|TERMINAL)/.test(k)}).slice(0,8);
    return 'Translate these Brazilian Portuguese warehouse item descriptions (industrial plugs and sockets, screws, nuts, washers, cable glands, terminals, enclosures) into English and Simplified Chinese, as short catalog lines.\n'
      +'Rules: never change codes, model numbers, sizes, units, ratings or part numbers (M6, 16A, 2P+T, 042/32A, IP67, 6H, 220V). Expand the usual abbreviations: PARAF=parafuso (screw), CAB=cabeça (head), AI=inox (stainless steel), AC=aço carbono (carbon steel), LTN/LT=latão (brass), NY=nylon, PA=poliamida (polyamide), SEXT=sextavado (hex), ATARR=atarraxante (self-tapping), PHIL=Phillips, ESC=escareado (countersunk), CJ=conjunto (assembly), PC=prensa-cabo (cable gland), TMDA=tomada (socket), FEM=fêmea (female), MAC=macho (male), POLIC=policarbonato (polycarbonate), C/=com (with), S/=sem (without), P/=para (for).\n'
      +'Use the same terms as these existing translations:\n'+ex.map(function(k){return '- '+k+' => '+state.tr[k][0]+' | '+state.tr[k][1]}).join('\n')+'\n\n'
      +'Return JSON only: an array with one item per line, [number, "english", "chinese"].\n\n'+ch.map(function(c,i){return (i+1)+'. '+c}).join('\n');
  }
  function trNew(force){
    if(!ruEdit||trBusy)return;
    var list=trMissing(),b=$('ru-tr');
    if(!list.length){if(force)toast('Todos os descritivos já estão traduzidos.');trBtn();return}
    if(!(window.claude&&window.claude.use)){if(force)toast('Tradução automática indisponível aqui.');return}
    trBusy=true;var N=list.length,done=0,got=0;b.hidden=false;b.disabled=true;b.textContent=tl('Traduzindo… {0} de {1}',0,N);
    window.claude.use('sample').then(function(sample){
      if(!sample)throw {code:'unavailable'};
      var chunks=[];for(var i=0;i<N;i+=40)chunks.push(list.slice(i,i+40));
      return chunks.reduce(function(p,ch){return p.then(function(){
        return sample.json(trPrompt(ch)).then(function(r){
          var arr=Array.isArray(r)?r:(r&&(r.items||r.lines))||[];
          arr.forEach(function(x){var n=Array.isArray(x)?x[0]:x&&(x.n||x.i||x.number),en=Array.isArray(x)?x[1]:x&&(x.en||x.english),zh=Array.isArray(x)?x[2]:x&&(x.zh||x.chinese),k=ch[(+n)-1];
            if(k&&typeof en==='string'&&typeof zh==='string'&&en.trim()&&zh.trim()){state.tr[k]=[en.trim(),zh.trim()];got++}});
          done+=ch.length;b.textContent=tl('Traduzindo… {0} de {1}',Math.min(done,N),N);
        })})},Promise.resolve());
    }).then(function(){toast(got?'Descritivos traduzidos.':'A tradução parou. Tente de novo mais tarde.')},function(e){var c=e&&e.code;toast(c==='unavailable'||c==='not_granted'?'Tradução automática indisponível aqui.':'A tradução parou. Tente de novo mais tarde.')}).then(function(){
      trBusy=false;b.disabled=false;
      if(got){sxL=null;keepLocal();schedule();sheetRender();if(sxR&&!sxAway)sxRun()}
      trBtn();
    });
  }
  /* Tutorial na prática: passeia pela tela de verdade. Cada passo escurece o resto, destaca uma parte e diz para que
     ela serve; nos passos de tocar, a pessoa toca no destaque e a tela reage de verdade (ou toca em Próximo). */
  function inTab(t){return function(){closeFi();closeSheet();if(tab!==t)setTab(t)}}
  function q1(s){return document.querySelector(s)}
  function clk(s){return function(){var e=q1(s);if(e)e.click()}}
  var TS=[
    {t:['Vamos aprender na prática','Let\'s learn by doing','边做边学'],b:['Vou passar pela tela com você e mostrar para que serve cada parte. Toque no que estiver destacado ou em Próximo.','I will walk you through the screen and show what each part is for. Tap the highlighted part or Next.','我会带你浏览页面，说明每个部分的用途。点击高亮部分或“下一步”。']},
    {q:'.tabs',pre:inTab('ct'),t:['Duas abas','Two tabs','两个标签页'],b:['Containers mostra o pátio de fora. Ruas mostra as prateleiras do almoxarifado.','Containers shows the outside yard. Aisles shows the warehouse shelves.','“集装箱”是室外堆场，“巷道”是仓库货架。']},
    {q:'#v-ct .legend',pre:inTab('ct'),t:['Como estão os containers','Container status','集装箱状态'],b:['Verde: feito. Azul: não precisa. Cinza: ainda falta. Tocar num número mostra só aqueles.','Green: done. Blue: not needed. Grey: still to do. Tapping a number shows only those.','绿色：已完成。蓝色：无需处理。灰色：还没做。点击数字只显示这一类。']},
    {q:'#v-ct .grid',pre:inTab('ct'),t:['Cada quadrado é um container','Each square is a container','每个方块是一个集装箱'],b:['A cor de cada um mostra a situação dele.','Its color shows its status.','颜色表示它的状态。']},
    {q:'.tabs [data-tab="ru"]',pre:inTab('ct'),tap:1,act:clk('.tabs [data-tab="ru"]'),t:['Agora, as ruas','Now, the aisles','接下来是巷道'],b:['Toque em Ruas.','Tap Aisles.','点击“巷道”。']},
    {q:'#ru-chips',pre:inTab('ru'),tap:1,t:['Escolha a rua','Choose the aisle','选择巷道'],b:['Toque no número da rua. A barrinha verde embaixo de cada uma mostra quanto já foi feito.','Tap the aisle number. The green bar under each one shows how much is done.','点击巷道编号。每个下面的绿色条表示完成了多少。']},
    {q:'#v-ru .ru-sw',pre:inTab('ru'),t:['Andar e tipo','Level and type','楼层和类型'],b:['Escolha o andar (1 ou 2) e se quer ver galões ou caixas.','Choose the level (1 or 2) and whether to see canisters or boxes.','选择楼层（1 或 2），以及查看桶还是箱。']},
    {q:'#v-ru .ru-key',pre:inTab('ru'),t:['O que cada cor quer dizer','What each color means','颜色含义'],b:['Verde: colocado no sistema. Amarelo: sem código. Azul: vazio. Cinza tracejado: não colocado no sistema. Bolinha vermelha: conferir.','Green: in the system. Yellow: no code. Blue: empty. Dashed grey: not in the system yet. Red dot: to check.','绿色：已录入系统。黄色：无编码。蓝色：空。灰色虚线：尚未录入系统。红点：待核对。']},
    {q:'#ru-grid',pre:inTab('ru'),tap:1,act:function(){var g=q1('#ru-grid .gl[data-s="ok"]')||q1('#ru-grid .gl');if(g)g.click()},t:['Abra um lugar','Open a spot','打开一个位置'],b:['Toque num quadrado verde para ver o que tem dentro.','Tap a green square to see what is inside.','点击一个绿色方块，查看里面有什么。']},
    {q:'.gs:not(.fi) .cf-box',pre:function(){closeFi()},t:['Dentro do lugar','Inside the spot','位置里面'],b:['Aqui aparecem os itens: código, descrição, peso e endereço. Tocar no código abre a ficha do item.','Here are the items: code, description, weight and address. Tapping the code opens the item details.','这里显示物料：编码、描述、重量和地址。点击编码可打开物料详情。']},
    {q:'#sx .sx-box',pre:function(){closeFi();closeSheet();if(tab!=='ru')setTab('ru')},type:1,t:['Pesquisar','Search','搜索'],b:['Digite o nome do item, parte do código ou a posição. Pode ser no plural, abreviado ou com erro. Vou escrever "{0}" para você.','Type the item name, part of the code or the position. Plurals, abbreviations and typos are fine. I will type "{0}" for you.','输入物料名称、部分编码或位置，复数、缩写或拼错都可以。我来帮你输入“{0}”。']},
    {q:'#fc-tg',pre:function(){closeFi();if(sxF.fo){sxF.fo=false;sxDraw()}},tap:1,act:clk('#fc-tg'),t:['Filtros','Filters','筛选'],b:['Toque aqui para abrir os filtros: cabeça, medida, material, fabricante e mais.','Tap here to open the filters: head, size, material, manufacturer and more.','点击这里打开筛选：头型、规格、材质、制造商等。']},
    {q:'#sx-fc',pre:function(){closeFi()},t:['Escolha o que precisa','Pick what you need','选择你需要的'],b:['Toque numa opção (ex.: Allen) para ver só ela. Toque de novo para tirar. O número mostra quantos itens têm aquilo.','Tap an option (e.g. Allen) to see only that. Tap again to remove it. The number shows how many items have it.','点击一个选项（如内六角）只看它，再点一次取消。数字表示有多少物料。']},
    {q:'#sx-list .sr',pre:function(){closeFi()},tap:1,act:clk('#sx-list .sr'),t:['Ficha do item','Item details','物料详情'],b:['Toque no item para ver tudo sobre ele.','Tap the item to see everything about it.','点击物料查看全部信息。']},
    {q:'.fi .cf-box',t:['Tudo sobre o item','Everything about the item','物料全部信息'],b:['Peso, saldo, fabricante e onde encontrar, com o endereço completo. Tocar na posição verde leva até ela.','Weight, stock, manufacturer and where to find it, with the full address. Tapping the green position takes you there.','重量、库存、制造商和存放位置（含完整地址）。点击绿色位置即可前往。']},
    {q:'#lang',pre:function(){closeFi()},t:['Idioma','Language','语言'],b:['Toque numa bandeira para trocar o idioma.','Tap a flag to change the language.','点击国旗即可切换语言。']},
    {q:'#tut-b',t:['Pronto!','All set!','完成！'],b:['Sempre que precisar, toque aqui para fazer este passo a passo de novo.','Whenever you need, tap here to do this walkthrough again.','需要时点击这里，可再次查看本教程。']}
  ];
  var TUTX={next:['Próximo','Next','下一步'],back:['Voltar','Back','上一步'],skip:['Sair','Exit','退出'],done:['Começar a usar','Start using','开始使用'],of:['{0} de {1}','{0} of {1}','{0}/{1}'],tap:['Toque no destaque','Tap the highlight','点击高亮处'],btn:['Como usar','How to use','使用教程'],tip:['Novo aqui? Aprenda na prática em 1 minuto.','New here? Learn by doing in 1 minute.','第一次使用？1 分钟上手。']};
  function tx3(a){return a[LANG==='en'?1:LANG==='zh'?2:0]}
  var TUTB='<svg viewBox="0 0 20 20" aria-hidden="true"><circle cx="10" cy="10" r="8.2" fill="none" stroke="currentColor" stroke-width="1.7"/><path d="M7.7 7.6a2.4 2.4 0 1 1 3.4 2.2c-.7.4-1.1.9-1.1 1.7v.4" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/><circle cx="10" cy="14.6" r="1.1" fill="currentColor"/></svg>';
  $('lang').insertAdjacentHTML('afterend','<div class="tut-w"><button class="tut-b" type="button" id="tut-b" aria-haspopup="dialog">'+TUTB+'<span id="tut-bl"></span></button><div class="tut-tip" id="tut-tip" hidden><span id="tut-tipt"></span><button type="button" id="tut-tipx" aria-label="OK">'+XI+'</button></div></div>');
  var tour=h('<div class="tour" hidden><div class="tour-dim" id="tour-dim"></div><div class="tour-ring" id="tour-ring"></div><div class="tour-b" id="tour-b" role="dialog" aria-modal="false" aria-labelledby="tour-t" aria-live="polite"><div class="tour-top"><div class="tut-pg" id="tut-pg"></div><span class="tut-n" id="tut-n"></span><button class="btn-link tut-skip" type="button" id="tut-skip"></button></div><h2 class="tour-t" id="tour-t"></h2><p class="tour-p" id="tour-p"></p><p class="tour-tap" id="tour-tap" hidden></p><div class="tut-a"><button class="btn-ghost" type="button" id="tut-prev"></button><button class="btn tut-next" type="button" id="tut-next"></button></div></div></div>');
  document.body.appendChild(tour);
  var tI=0,tEl=null,tRaf=0,tTyped=false,tTm=null,tLock=false;
  function vis(e){return e&&e.getClientRects().length&&!e.closest('[hidden]')}
  function tTarget(s){if(!s.q)return null;var e=q1(s.q);return vis(e)?e:null}
  function tPlace(){
    tRaf=0;var dim=$('tour-dim'),ring=$('tour-ring'),bx=$('tour-b'),W=innerWidth,H=innerHeight;
    if(!tEl||!vis(tEl)){dim.style.clipPath='none';ring.hidden=true;bx.style.width=bx.style.left=bx.style.top='';bx.className='tour-b mid';return}
    var r=tEl.getBoundingClientRect(),p=6,x1=Math.max(4,r.left-p),y1=Math.max(4,r.top-p),x2=Math.min(W-4,r.right+p),y2=Math.min(H-4,r.bottom+p);
    dim.style.clipPath='polygon(evenodd,0 0,'+W+'px 0,'+W+'px '+H+'px,0 '+H+'px,0 0,'+x1+'px '+y1+'px,'+x1+'px '+y2+'px,'+x2+'px '+y2+'px,'+x2+'px '+y1+'px,'+x1+'px '+y1+'px)';
    ring.hidden=false;ring.style.cssText='left:'+x1+'px;top:'+y1+'px;width:'+(x2-x1)+'px;height:'+(y2-y1)+'px';
    var sL=x1-16,sR=W-x2-16,sw=Math.min(400,Math.max(sL,sR)-12);
    if(W>=760&&sw>=280){bx.className='tour-b side';bx.style.width=sw+'px';var bh2=bx.offsetHeight;bx.style.left=(sR>=sL?x2+16:x1-16-sw)+'px';bx.style.top=Math.max(12,Math.min(H-bh2-12,(y1+y2)/2-bh2/2))+'px';return}
    bx.style.width=bx.style.left=bx.style.top='';
    var bh=bx.offsetHeight,up=(y1+y2)/2>H/2;
    if(!up&&H-y2<bh+20&&y1>bh+20)up=true;if(up&&y1<bh+20&&H-y2>bh+20)up=false;
    bx.className='tour-b '+(up?'up':'dn');
  }
  function tSched(){if(!tour.hidden&&!tRaf)tRaf=requestAnimationFrame(tPlace)}
  function tType(){
    var w=tl('parafuso'),i=0;tTyped=true;sxAway=false;sxIn.value='';
    clearInterval(tTm);tTm=setInterval(function(){i++;sxIn.value=w.slice(0,i);if(i>=w.length){clearInterval(tTm);clearTimeout(sxTm);sxRun();tSched()}},RMq.matches?1:95);
  }
  var RMq=window.matchMedia?window.matchMedia('(prefers-reduced-motion: reduce)'):{matches:false};
  function tShow(dir){
    var N=TS.length,s=TS[tI];
    if(s.pre)s.pre();
    tEl=tTarget(s);
    if(s.q&&!tEl){var n=tI+(dir<0?-1:1);if(n>=0&&n<N){tI=n;tShow(dir);return}}
    $('tut-pg').innerHTML=TS.map(function(x,i){return '<i class="'+(i<tI?'d':i===tI?'c':'')+'"></i>'}).join('');
    $('tut-n').textContent=tx3(TUTX.of).replace('{0}',tI+1).replace('{1}',N);
    $('tut-skip').textContent=tx3(TUTX.skip);$('tut-skip').hidden=tI===N-1;
    $('tour-t').textContent=tx3(s.t);$('tour-p').textContent=tx3(s.b).replace('{0}',tl('parafuso'));
    $('tour-tap').hidden=!s.tap;$('tour-tap').textContent=tx3(TUTX.tap);
    $('tut-prev').textContent=tx3(TUTX.back);$('tut-prev').hidden=tI===0;
    $('tut-next').textContent=tI===N-1?tx3(TUTX.done):tx3(TUTX.next);
    $('tour-ring').classList.toggle('tap',!!s.tap);
    if(tEl)tEl.scrollIntoView({block:tEl.offsetHeight>innerHeight*.55?'start':'center'});
    var bx=$('tour-b');bx.classList.remove('in');void bx.offsetWidth;
    tPlace();bx.classList.add('in');
    if(s.type)setTimeout(function(){if(!tour.hidden&&TS[tI]===s)tType()},500);
  }
  function tutOpen(){tipOff();tI=0;tTyped=false;tour.hidden=false;document.documentElement.classList.add('touring');tShow(1);$('tut-next').focus()}
  function tutClose(){
    tour.hidden=true;document.documentElement.classList.remove('touring');clearInterval(tTm);tEl=null;
    closeFi();closeSheet();
    if(tTyped){sxF.fo=false;sxIn.value='';sxAway=false;sxRun()}
    try{localStorage.setItem(LS+'-tut','1')}catch(e){}
    $('tut-b').focus();
  }
  function tGo(d){
    if(tLock)return;var s=TS[tI],n=tI+d;if(n<0)return;tLock=true;
    if(d>0&&s.tap&&s.act)s.act();
    if(d>0&&s.type){clearInterval(tTm);tTyped=true;sxAway=false;sxIn.value=tl('parafuso');clearTimeout(sxTm);sxRun()}
    if(d>0&&s.q==='.fi .cf-box')closeFi();
    if(n>=TS.length){tLock=false;tutClose();return}
    tI=n;setTimeout(function(){tLock=false;tShow(d)},d>0&&s.act?280:0);
  }
  function tipOff(){$('tut-tip').hidden=true;try{localStorage.setItem(LS+'-tut','1')}catch(e){}}
  function tutLang(){$('tut-bl').textContent=tx3(TUTX.btn);$('tut-b').setAttribute('aria-label',tx3(TUTX.btn));$('tut-tipt').textContent=tx3(TUTX.tip);if(!tour.hidden){var s=TS[tI];$('tour-t').textContent=tx3(s.t);$('tour-p').textContent=tx3(s.b).replace('{0}',tl('parafuso'));$('tut-next').textContent=tI===TS.length-1?tx3(TUTX.done):tx3(TUTX.next);$('tut-prev').textContent=tx3(TUTX.back);$('tut-skip').textContent=tx3(TUTX.skip);$('tour-tap').textContent=tx3(TUTX.tap);tSched()}}
  tutLang();
  try{if(!localStorage.getItem(LS+'-tut'))$('tut-tip').hidden=false}catch(e){}
  $('tut-b').addEventListener('click',function(){if(tour.hidden)tutOpen();else if(TS[tI].q==='#tut-b')tutClose()});
  $('tut-tipx').addEventListener('click',function(e){e.stopPropagation();tipOff()});
  $('tut-tip').addEventListener('click',function(e){if(!e.target.closest('#tut-tipx'))tutOpen()});
  $('tour-b').addEventListener('click',function(e){
    var b=e.target.closest('button');if(!b)return;
    if(b.id==='tut-next')tGo(1);else if(b.id==='tut-prev')tGo(-1);else if(b.id==='tut-skip')tutClose();
  });
  /* Toque de verdade no destaque: deixa a tela reagir e segue para o próximo passo */
  document.addEventListener('click',function(e){
    if(tour.hidden||tLock)return;var s=TS[tI];
    if(!s.tap||!tEl||!tEl.contains(e.target))return;
    if(s.q==='#ru-grid'&&!e.target.closest('.gl'))return;
    tI++;tLock=true;setTimeout(function(){tLock=false;if(!tour.hidden)tShow(1)},320);
  },true);
  addEventListener('scroll',tSched,{passive:true,capture:true});addEventListener('resize',tSched);
  document.addEventListener('keydown',function(e){if(tour.hidden)return;if(e.key==='Escape'){e.stopImmediatePropagation();tutClose()}else if(e.key==='ArrowRight'&&e.target.tagName!=='INPUT')tGo(1);else if(e.key==='ArrowLeft'&&e.target.tagName!=='INPUT')tGo(-1)},true);
  vru.addEventListener('click',function(e){
    e.stopPropagation();
    var b=e.target.closest('button');if(!b)return;
    if(b.dataset.rua){var cur=rdocs[sel],want='R'+b.dataset.rua+(cur?cur.a:'A1');sel=rdocs[want]?want:ids().filter(function(id){return rdocs[id].r===b.dataset.rua})[0];rf='all';keepSel();ruRender();return}
    if(b.dataset.and){sel=b.dataset.and;keepSel();ruRender();return}
    if(b.dataset.kind){sk=b.dataset.kind;rf='all';keepSel();ruRender();return}
    if(b.dataset.rf){rf=rf===b.dataset.rf?'all':b.dataset.rf;ruRender();return}
    if(b.id==='ru-all'){rf='all';ruRender();return}
    if(b.dataset.n){var bn=b.dataset.n;openSheet(sk,/^\d+$/.test(bn)?+bn:bn);return}
    if(b.id==='ru-dl'){ruaXlsx();return}
    if(b.id==='ru-inv'){ruaInvXls();return}
    if(b.id==='ru-pr'){ruaPrint();return}
    if(b.id==='ru-map'){window.print();return}
    if(!ruEdit)return;
    if(b.id==='ru-tr'){trNew(true);return}
    if(b.id==='ru-more')moreGal();
    else if(b.id==='ru-imp')$('ru-file').click();
    else if(b.id==='ru-new')newRua();
    else if(b.id==='ru-exp')exportX();
  });
  $('ru-file').addEventListener('change',function(){var f=this.files&&this.files[0];this.value='';if(f&&ruEdit)importFile(f)});

  /* ===== Inventário (só no site espelho; pedido do dono da empresa, 10/12/2026) =====
     Igual à aba Ruas, mas cada posição abre a contagem: peso unitário já preenchido (PESO do descritivo, que já traz o
     Peso Líquido do Protheus; acima de 1 kg o descritivo vence), recipiente com a tara da calculadora Bombcal, peso bruto
     e a quantidade sai sozinha, ao lado do saldo do Protheus e da diferença. Também conta por quantidade (mostra os kg),
     escolhe o endereço quando o código está em mais de um lugar da rua e conta avulso (código ou Data Matrix).
     Contagens ficam no aparelho (localStorage + IndexedDB, armazenamento persistente: o navegador não apaga sozinho)
     e saem em planilha (rua inteira ou avulsos). */
  var TARAS=[{id:'ba',n:'Bombona azul',kg:6.4,img:'bombona-azul'},{id:'bm',n:'Bombona marrom',kg:9.2,img:'bombona-marrom'},{id:'cv',n:'Caixa vermelha',kg:3,img:'caixa-vermelha'},{id:'cp',n:'Caixa preta',kg:1.7,img:'caixa-preta'},{id:'cm',n:'Caixa marrom',kg:1.7,img:'caixa-marrom'},{id:'ga',n:'Galão azul',kg:1,img:'galao'},{id:'',n:'Sem recipiente',kg:0}];
  function taraDe(id){for(var i=0;i<TARAS.length;i++)if(TARAS[i].id===id)return TARAS[i];return TARAS[TARAS.length-1]}
  var IVK='stoq-inventario-v1',IV={v:1,quem:'',ta:'ba',c:[],u:0},ivPer=false,vinv=null;
  /* caio 18/12: ruas reordenadas, novo cadastro. Só no Inventário: estas ruas começam com galões sem código e sem endereço (G1 até o número). Relatório não muda. */
  var IVZ={R12A1:584,R13A1:544,R14A1:584},ivZD={};
  /* MACLED (caio 23/12): ruas LD1, LD2… entram no Inventário. Sem galão: cada posição é um endereço completo (LD1A0C01EP02), tipo "E". */
  var ivLD=null,ivLDk='';
  function ivLDs(){var p=(state.ml&&state.ml.p)||{},key=state.ml&&state.ml.t||0;if(ivLD&&ivLDk===key)return ivLD;ivLD={};ivLDk=key;
    Object.keys(p).sort().forEach(function(a){var m=/^(LD\d+)(A\d+)/.exec(a);if(!m)return;var id=m[1]+m[2],d=ivLD[id]||(ivLD[id]={e:id,r:m[1],a:m[2],k:{E:{n:0}},g:{},ld:[]});
      /* caio 23/12: um produto por quadrado; o endereço se repete */
      p[a].forEach(function(x){d.ld.push(a);d.k.E.n=d.ld.length;d.g['E'+d.ld.length]={v:false,i:[{c:x.c,d:x.d||''}]}})});return ivLD}
  function ivLDa(d,n){return d&&d.ld?d.ld[n-1]||'':''}
  function ivRo(a,b){var x=/^LD/.test(a),y=/^LD/.test(b);if(x!==y)return x?1:-1;return (parseInt(String(a).replace(/\D/g,''),10)-parseInt(String(b).replace(/\D/g,''),10))||(a<b?-1:a>b?1:0)}
  function ivD(id){if(/^LD/.test(id))return ivLDs()[id];if(IVZ[id])return ivZD[id]||(ivZD[id]={e:id,r:id.slice(1,3),a:id.slice(3),k:{G:{n:IVZ[id]}},g:{},z:1});return rdocs[id]}
  function ivIds(){if(ivArea==='ml')return Object.keys(ivLDs()).sort(ivRo);var a=ids().slice();Object.keys(IVZ).forEach(function(id){if(a.indexOf(id)<0)a.push(id)});a.sort();return ivArea==='ru'?a:a.concat(Object.keys(ivLDs()).sort(ivRo))}
  /* ===== Palco 3D ao vivo: Usinagem (engrenagens) e MACLED (luminárias) — caio 28/12 =====
     A cena (vendor/stoq-3d.js) é feita uma vez por área e reaproveitada: sair e voltar não recria nem fica branco.
     Roda só com a área aberta e visível; aba oculta ou fora da tela, para. DPR até 1,5, nada criado dentro do laço. */
  /* Interior do container em CSS 3D de verdade (caio 28/12): paredes, piso de madeira, palete e caixas como cubos.
     [x, z, largura, altura, profundidade, sombra %, altura da base, tipo] — x vai da porta (+4,9) ao fundo (-4,9) */
  function cxIn(){var B=[[3,.55,1.9,.16,1.6,8,0,'pl'],[3.45,.95,.8,.75,.7,0,.16],[3.4,.15,.85,.7,.75,6,.16],[2.45,.6,.9,.8,1.2,12,.16],[3.4,.55,.75,.6,.7,4,.91],[3.6,-1.35,.7,1,.6,0,0,'bl'],
      [.6,1.2,1.1,1.1,1.1,28,0],[.6,1.2,1,.9,1,32,1.1],[-.6,-1.1,1.2,1.3,1.3,38,0],[-.6,-1.1,1,.8,1.1,42,1.3],[.9,-1,1,.7,1,30,0],[-2.4,.5,1.3,1.4,1.6,50,0],[-2.4,.5,1.2,1,1.4,55,1.4],[-3.9,-.9,1.4,1.8,1.6,60,0]];
    return '<b class="cx-in"><i class="cx-w cx-wf"></i><i class="cx-w cx-wc"></i><i class="cx-w cx-wl"></i><i class="cx-w cx-wr"></i><i class="cx-w cx-wb"></i>'+B.map(function(b){
      return '<b class="cx-bx'+(b[7]?' cx-'+b[7]:'')+'" style="transform:translate3d('+b[0]+'em,'+(2.05-b[6]).toFixed(2)+'em,'+b[1]+'em);--w:'+b[2]+'em;--h:'+b[3]+'em;--d:'+b[4]+'em;--k:'+b[5]+'%"><i class="cx-q q-t"></i><i class="cx-q q-f"></i><i class="cx-q q-b"></i><i class="cx-q q-r"></i><i class="cx-q q-l"></i></b>'}).join('')+'</b>'}
  var ivG={k:null,on:false,want:false,raf:0,sc:{}};
  function ivGcur(){return ivG.k?ivG.sc[ivG.k]:null}
  function ivGearsRun(on){var k=on&&(ivArea==='us'||ivArea==='ml')?ivArea:null;ivG.k=k;ivG.want=!!k&&!ivG.rm;var c=ivGcur();if(c&&c.size)c.size();ivGTick()}
  function ivGTick(){var c=ivGcur(),go=!!(ivG.want&&c&&c.vis&&!document.hidden&&c.draw);
    if(go&&!ivG.on){ivG.on=true;var last=performance.now();(function f(now){if(!ivG.on)return;var c=ivGcur();if(!c||!c.draw){ivG.on=false;return}if(ivG.scr||(c.lo&&now-last<30)){if(ivG.scr)last=now;ivG.raf=requestAnimationFrame(f);return}var dt=Math.min(.05,Math.max(0,(now-last)/1000));last=now;c.draw(dt);ivG.raf=requestAnimationFrame(f)})(last)}
    else if(!go&&ivG.on){ivG.on=false;cancelAnimationFrame(ivG.raf)}}
  document.addEventListener('visibilitychange',ivGTick);
  function ivGears(sc,k){k=k||'us';var o=ivG.sc[k];
    if(o){if(o.cv.parentNode!==sc)sc.appendChild(o.cv);if(o.draw)sc.classList.add('ia-live');return}
    o=ivG.sc[k]={vis:true,cv:document.createElement('canvas')};var cv=o.cv;cv.className='ia-3d';cv.setAttribute('aria-hidden','true');sc.appendChild(cv);
    ivG.rm=!!(window.matchMedia&&matchMedia('(prefers-reduced-motion: reduce)').matches);
    /* Sem travar a troca de aba (caio 28/12, Android antigo): o trabalho pesado vai em etapas, uma por quadro,
       os shaders compilam em paralelo (compileAsync) e a imagem parada fica na tela até o 3D estar pronto */
    var lo=ivLow(),T,Q,R,S,D,U,M,C,base=[0,0,8],px=0,py=0,tx=0,ty=0;
    function nx(f){return new Promise(function(res){requestAnimationFrame(function(){setTimeout(function(){res(f())},0)})})}
    ivG3Mods().then(function(x){T=x[0];Q=x[1];return nx(function(){
      var bg=getComputedStyle(document.body).backgroundColor||'#efeeec';
      R=new T.WebGLRenderer({canvas:cv,antialias:!lo,alpha:false,powerPreference:lo?'default':'high-performance'});
      R.setClearColor(new T.Color(bg),1);R.outputColorSpace=T.SRGBColorSpace;R.toneMapping=T.ACESFilmicToneMapping;R.toneMappingExposure=k==='ml'?1:1.05;
      R.shadowMap.enabled=true;R.shadowMap.type=lo?T.PCFShadowMap:T.PCFSoftShadowMap;R.shadowMap.autoUpdate=!lo;
      S=new T.Scene();D=[];U=Q.ivG3(T,R,S,D)})}).then(function(){return nx(function(){M=(k==='ml'?Q.ivSceneMl:Q.ivSceneUs)(T,S,U);
      if(lo)S.traverse(function(x){if(x.isLight&&x.castShadow){x.shadow.mapSize.set(512,512)}});
      C=new T.PerspectiveCamera(26,2,.1,60);size()})}).then(function(){return R.compileAsync?R.compileAsync(S,C).catch(function(){}):null}).then(function(){return nx(function(){
      var fr=0;
      function frame(){px+=(tx-px)*.05;py+=(ty-py)*.05;C.position.set(base[0]+px*.45,base[1]-py*.25,base[2]);C.lookAt(M.look);M.pose();if(lo&&fr++%3===0)R.shadowMap.needsUpdate=true;R.render(S,C)}
      addEventListener('resize',size);
      addEventListener('pointermove',function(e){if(!ivG.on)return;tx=(e.clientX/innerWidth-.5)*2;ty=(e.clientY/innerHeight-.5)*2},{passive:true});
      o.size=function(){size();if(!ivG.on)frame()};
      o.draw=function(dt){M.tick(dt);frame()};
      o.dispose=function(){if(ivG.k===k)ivGearsRun(false);D.forEach(function(x){if(x&&x.dispose)x.dispose()});S.traverse(function(x){if(x.geometry)x.geometry.dispose()});R.dispose();o.draw=null};
      if(ivG.rm)M.tick(4);frame();if(cv.parentNode)cv.parentNode.classList.add('ia-live');
      if(window.IntersectionObserver)new IntersectionObserver(function(e){o.vis=e[e.length-1].isIntersecting;ivGTick()}).observe(cv);
      o.lo=lo;ivGTick();
    })}).catch(function(){/* sem WebGL ou sem módulo: fica a imagem parada */});
    function size(){var w=cv.clientWidth,h=cv.clientHeight;if(!w||!h||!R||!C)return;R.setPixelRatio(Math.min(window.devicePixelRatio||1,lo?1:1.5));R.setSize(w,h,false);C.aspect=w/h;base=M.base(C.aspect);C.updateProjectionMatrix();if(lo)R.shadowMap.needsUpdate=true}
  }
  /* aparelho fraco: pouca memória/núcleos ou Android antigo → sem antialias, DPR 1, sombra 512 e 30 qps */
  function ivLow(){var n=navigator,m=/Android (\d+)/.exec(n.userAgent||'');return !!((n.deviceMemory&&n.deviceMemory<=4)||(n.hardwareConcurrency&&n.hardwareConcurrency<=4)||(m&&+m[1]<11))}
  /* Scroll liso (caio 29/12): enquanto a página rola, o 3D não desenha (a GPU fica toda pro scroll) e volta 150 ms depois.
     Em aparelho fraco (html.lo) o vidro desfocado vira fundo sólido e o container para de girar durante o scroll. */
  (function(){var tm=0,de=document.documentElement;if(ivLow())de.classList.add('lo');
    addEventListener('scroll',function(){if(!ivG.scr){ivG.scr=true;de.classList.add('scr')}clearTimeout(tm);tm=setTimeout(function(){ivG.scr=false;de.classList.remove('scr')},150)},{passive:true,capture:true})})();
  var ivG3P=null;function ivG3Mods(){return ivG3P||(ivG3P=Promise.all([import(new URL('vendor/three.module.min.js',location.href).href),import(new URL('vendor/stoq-3d.js',location.href).href)]))}
  /* baixa e prepara os módulos 3D com o aparelho ocioso, antes de abrir MACLED/Usinagem */
  (window.requestIdleCallback||function(f){setTimeout(f,2500)})(function(){if(typeof IVON!=='undefined'&&IVON)ivG3Mods().catch(function(){ivG3P=null})},{timeout:6000});
  /* Palco do topo: rack 3D só nas Ruas; Containers, MACLED e Usinagem mostram o render da área (imagem parada, sem gastar bateria) */
  function ivStage(){var st=$('stage');if(!st)return;var a=null;IVAR.forEach(function(x){if(x.k===ivArea)a=x});
    var sc=st.querySelector('.sc-ia');if(!sc){sc=document.createElement('div');sc.className='sc sc-ia';st.appendChild(sc)}
    if(tab==='inv'){st.dataset.ia=ivArea;
      /* caio 29/12: botão do 3D fica na linha de Andar/Endereços, com o nome "MACLED 3D" */
      (function(){var k=document.getElementById('iv-kind'),rs=k&&k.parentNode;if(!rs)return;var g=rs.querySelector('.ml-go');
        if(ivArea==='ml'){if(!g){rs.insertAdjacentHTML('beforeend','<a class="ml-go" href="macled-3d/"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 3l8 4.5v9L12 21l-8-4.5v-9z"/><path d="M12 12l8-4.5M12 12v9M12 12L4 7.5"/></svg>MACLED 3D</a>');rs.classList.add('has-go')}}
        else if(g){g.remove();rs.classList.remove('has-go')}})();if(a&&(a.k==='ml'||a.k==='us')&&sc.dataset.k!==a.k){sc.dataset.k=a.k;sc.classList.remove('ia-live');sc.innerHTML=a.k==='us'?'<img src="areas/usinagem.webp" alt="" decoding="async" class="ia-st">':'<img src="areas/'+a.img+'.webp" alt="" decoding="async" class="ia-st">';sc.classList.remove('in');void sc.offsetWidth;sc.classList.add('in')}
      if(a&&(a.k==='us'||a.k==='ml'))ivGears(sc,a.k);
      ivGearsRun(ivArea==='us'||ivArea==='ml');
      /* Containers: volta o container 3D antigo da aba Containers, girando */
      var cx=st.querySelector('.sc-ct .cx');if(cx)cx.classList.toggle('cx-off',ivArea!=='cn');
      if(rk)rk.active(ivArea==='ru');if(h1)h1.classList.toggle('ttl-lg',ivArea==='cn');var cn3=ivArea==='cn'&&LANG==='pt';if(h1)h1.classList.toggle('ttl-3',cn3);var w=h1&&h1.querySelector('.ttl-w');if(w){if(cn3)h1.firstChild.innerHTML=esc(tt('Inventário'))+'<span class="ttl-dos">'+esc(tt('dos'))+'</span>';else h1.firstChild.textContent=tt(ivArea==='ru'?'Inventário das':ivArea==='us'?'Inventário da':ivArea==='ml'?'Inventário da':'Inventário dos');w.textContent=ivArea==='ml'?'MACLED':tt(a.n)}}
    else{delete st.dataset.ia;if(h1)h1.classList.remove('ttl-lg')}}
  function ivKs(d){return d.ld?['E']:d.z?['G']:kindsV(d)}
  if(!KN.E)KN.E=[tl('endereço'),tl('endereços')];
  try{var iv0=JSON.parse(localStorage.getItem(IVK)||'null');if(iv0&&Array.isArray(iv0.c))IV=iv0}catch(e){}
  function ivDb(){return new Promise(function(res,rej){if(!window.indexedDB)return rej(0);var r=indexedDB.open('stoq-inventario',1);r.onupgradeneeded=function(){r.result.createObjectStore('kv')};r.onsuccess=function(){res(r.result)};r.onerror=function(){rej(r.error)}})}
  function ivIdb(mode,fn){return ivDb().then(function(db){return new Promise(function(res,rej){var tx=db.transaction('kv',mode),q=fn(tx.objectStore('kv'));tx.oncomplete=function(){res(q&&q.result)};tx.onerror=function(){rej(tx.error)}})})}
  /* Duas cópias no aparelho: se uma sumir (limpeza do navegador), a outra repõe. Junta por id, nunca apaga. */
  function ivMerge(x){if(!x||!Array.isArray(x.c))return false;var have={},add=false;IV.c.forEach(function(r){have[r.id]=1});x.c.forEach(function(r){if(r&&r.id&&!have[r.id]){IV.c.push(r);add=true}});
    if(x.del)(IV.del=IV.del||[]),x.del.forEach(function(id){if(IV.del.indexOf(id)<0){IV.del.push(id);add=true}});
    if(!IV.quem&&x.quem){IV.quem=x.quem;add=true}if(add)IV.c.sort(function(a,b){return a.t-b.t});return add}
  function ivSave(){IV.u=Date.now();try{localStorage.setItem(IVK,JSON.stringify(IV))}catch(e){}
    ivIdb('readwrite',function(s){return s.put(JSON.parse(JSON.stringify(IV)),'inv')}).catch(function(){});
    if(!ivPer&&navigator.storage&&navigator.storage.persist){ivPer=true;navigator.storage.persist().catch(function(){})}}
  if(IVON)ivIdb('readonly',function(s){return s.get('inv')}).then(function(x){if(ivMerge(x)){ivSave();invRender()}else if(IV.c.length&&!(x&&x.c&&x.c.length))ivSave()}).catch(function(){});
  function ivAtivos(){var d=IV.del||[];return IV.c.filter(function(r){return d.indexOf(r.id)<0})}

  /* ---------- Online (caio 21/12): todos os celulares veem as mesmas contagens ----------
     Supabase só acrescenta (inventario_gravar / inventario_ler). Cada aparelho guarda a cópia local
     e uma fila do que ainda não subiu (IV.pend): sem internet continua contando e envia depois. */
  function ivId(){return Date.now().toString(36)+Math.random().toString(36).slice(2,7)}
  function ivAdd(rec){IV.c.push(rec);(IV.pend=IV.pend||[]).push(rec);ivSave();ivSync()}
  var ivSy={on:null,busy:false,again:false,err:0};
  function ivOnTxt(){var e=$('iv-on');if(!e)return;var n=(IV.pend||[]).length;
    e.dataset.v=ivSy.on===false?'off':n?'pend':'ok';
    e.textContent=ivSy.on===false?tl(n?'Sem internet · {0} para enviar (guardado no aparelho)':'Sem internet · guardado no aparelho',n):n?tl('Enviando {0}…',n):ivSy.on?tl('Online · tudo salvo'):tl('Conectando…')}
  function ivSync(){if(!IVON)return;if(ivSy.busy){ivSy.again=true;return}ivSy.busy=true;
    if(!IV.up){IV.up=1;var P=IV.pend=IV.pend||[],have={};P.forEach(function(x){have[x.id]=1});IV.c.forEach(function(x){if(!have[x.id])P.push(x)});if(IV.del&&IV.del.length)P.push({id:ivId(),t:Date.now(),del:IV.del.slice()});ivSave()}
    function push(){var P=IV.pend||[];if(!P.length)return Promise.resolve();var lote=P.slice(0,200);
      return etRpc('inventario_gravar',{p_regs:lote}).then(function(){var ids={};lote.forEach(function(x){ids[x.id]=1});IV.pend=(IV.pend||[]).filter(function(x){return !ids[x.id]});ivSave();return push()})}
    function pull(){return etRpc('inventario_ler',{p_desde:IV.seq||0}).then(function(rows){var add=false,have={};IV.c.forEach(function(r){have[r.id]=1});
      (rows||[]).forEach(function(w){var x=w.dado;if(w.seq>(IV.seq||0))IV.seq=w.seq;if(!x||!x.id)return;
        if(x.del){IV.del=IV.del||[];x.del.forEach(function(id){if(IV.del.indexOf(id)<0){IV.del.push(id);add=true}})}
        else if(!have[x.id]){have[x.id]=1;IV.c.push(x);add=true}});
      if(rows&&rows.length){if(add)IV.c.sort(function(a,b){return a.t-b.t});ivSave();if(add&&!ivFw)invRender()}
      if(rows&&rows.length>=3000)return pull()})}
    push().then(pull).then(function(){ivSy.on=true;ivSy.err=0},function(){ivSy.on=false;ivSy.err++}).then(function(){ivSy.busy=false;ivOnTxt();if(ivSy.again){ivSy.again=false;ivSync()}});
    ivOnTxt()}
  if(IVON){setTimeout(ivSync,400);setInterval(function(){if(!document.hidden)ivSync()},5000);document.addEventListener('visibilitychange',function(){if(!document.hidden)ivSync()});addEventListener('online',ivSync)}

  /* Números: "1.234,5", "12,5", "0.35" */
  function ivNum(s){s=String(s==null?'':s).trim().replace(/\s+/g,'').replace(/[^\d.,-]/g,'');if(!s||!/\d/.test(s))return null;
    var c=s.lastIndexOf(','),p=s.lastIndexOf('.');if(c>=0&&p>=0){s=c>p?s.replace(/\./g,'').replace(',','.'):s.replace(/,/g,'')}else if(c>=0)s=s.replace(/\./g,'').replace(',','.');
    var v=Number(s);return isFinite(v)?v:NaN}
  function ivF(v,dec){if(v==null||v==='')return '—';return (+v).toLocaleString(LOC,{minimumFractionDigits:0,maximumFractionDigits:dec==null?3:dec})}
  function ivSg(v,dec){return (v>0?'+':v<0?'−':'')+ivF(Math.abs(v),dec)}
  function ivWhen(t){var d=new Date(t);return p2(d.getDate())+'/'+p2(d.getMonth()+1)+' '+p2(d.getHours())+':'+p2(d.getMinutes())}
  /* Mesmo critério do Relatório para o "PESO ..." do descritivo (sem unidade = kg) */
  function ivPesoG(d){var re=/\bPESO\b\s*(?:IA\b)?\s*:?\s*([\d.,]+)\s*(KGS?|G)?\b/gi,v={},n=0,x,last=null;
    while((x=re.exec(String(d||'')))){var g=(x[2]||'KG').toUpperCase()==='G';if(g&&/[.,]/.test(x[1]))continue;var num=/\..*,/.test(x[1])?x[1].replace(/\./g,''):x[1];num=num.replace(',','.');
      if((num.match(/\./g)||[]).length>1)continue;var f=parseFloat(num);if(!isFinite(f)||f<=0)continue;var gg=Math.round((g?f:f*1000)*1000)/1000;if(!v[gg]){v[gg]=1;n++;last=gg}}
    return n===1?last:null}
  /* Margem de erro da calculadora Bombcal (caio): resultado final × 0,95, truncado */
  var IV_REND=0.95;
  var IV_INT={KG:0,G:0,MT:0,M:0,M2:0,M3:0,LT:0,L:0,ML:0};
  function ivInt(un){return !(un in IV_INT)}
  /* caio 28/12: unidade de medida por extenso na contagem (cabo = metro) */
  var IV_UNN={UN:'Unidade',UND:'Unidade',PC:'Peça',PCS:'Peça',MT:'Metro',M:'Metro',CM:'Centímetro',MM:'Milímetro',M2:'Metro quadrado',M3:'Metro cúbico',KG:'Quilo',G:'Grama',GR:'Grama',TN:'Tonelada',LT:'Litro',L:'Litro',ML:'Mililitro',CX:'Caixa',RL:'Rolo',PR:'Par',CJ:'Conjunto',JG:'Jogo',KT:'Kit',KIT:'Kit',FL:'Folha',BR:'Barra',PT:'Pacote',PCT:'Pacote',TB:'Tubo',GL:'Galão',SC:'Saco',BB:'Bobina',CT:'Cento',MI:'Milheiro',FD:'Fardo',LA:'Lata',FR:'Frasco',BD:'Balde'};
  function ivUnN(un){un=String(un||'UN').toUpperCase();return tl(IV_UNN[un]||un)}
  function ivUnTag(un){un=String(un||'UN').toUpperCase();var n=IV_UNN[un];return '<p class="iv-un"><span>'+esc(tl('Unidade de medida'))+'</span><b>'+esc(n?tl(n):un)+'</b>'+(n?'<i>'+esc(un)+'</i>':'')+'</p>'}

  /* Índice código → descritivo, peso e posições nas ruas (montado uma vez; o espelho recarrega quando chega dado novo) */
  var ivIx=null;
  function ivIndex(){if(ivIx)return ivIx;var o={};
    ids().forEach(function(id){var d=rdocs[id],z0=!!IVZ[id];kinds(d).forEach(function(k){nums(d,k).forEach(function(n){var g=gal(d,k,n);((g&&g.i)||[]).forEach(function(x){
      if(!x.c||x.c===SC)return;var e=o[x.c]||(o[x.c]={d:x.d||'',p:x.p>0?x.p:null,L:[]});if(!e.p&&x.p>0)e.p=x.p;if(!e.d&&x.d)e.d=x.d;
      /* ruas do inventário novo: só aproveita descritivo/peso, sem posição antiga */
      if(!z0)e.L.push({k:id+'|'+k+n,r:d.r,a:d.a,e:id,t:k,n:n,lb:'R'+d.r+' '+d.a+' '+k+p2(n)})})})})});
    var LD=ivLDs();Object.keys(LD).forEach(function(id){var d=LD[id];d.ld.forEach(function(a,j){var n=j+1;d.g['E'+n].i.forEach(function(x){
      var e=o[x.c]||(o[x.c]={d:x.d||'',p:null,L:[]});if(!e.d&&x.d)e.d=x.d;e.L.push({k:id+'|E'+n,r:d.r,a:d.a,e:id,t:'E',n:n,lb:a})})})});
    return ivIx=o}
  /* Descritivo, unidade e saldo direto do Protheus (códigos com estoque ou galão); o Protheus vence o resto */
  var IVP={},ivPl=0;
  function ivRpc(body){return fetch(ET_SB+'protheus_consulta',{method:'POST',headers:{apikey:ET_K,'Content-Type':'application/json'},body:JSON.stringify(body)}).then(function(r){if(!r.ok)throw r.status;return r.json()})}
  function ivPut(a){(a||[]).forEach(function(x){if(x&&x.codigo)IVP[String(x.codigo).trim().toUpperCase()]=[String(x.descricao_api||x.descricao||'').trim(),x.unidade,x.saldo_estoque,ivPesoG(x.descricao)||(x.peso_liquido>0?Math.round(x.peso_liquido*1e6)/1e3:null)]})}
  function ivProt(){if(ivPl)return;ivPl=1;var n=0;
    (function pg(dep){ivRpc(dep?{p_modo:'estoque',p_depois:dep}:{p_modo:'estoque'}).then(function(a){ivPut(a);
      if(a&&a.length>=1000&&++n<40)return pg(a[a.length-1].codigo);ivIx=null;ivSx=null;invRender()}).catch(function(){ivIx=null;ivSx=null})})(null)}
  function ivInfo(c){var x=ivIndex()[c],px=state.px&&state.px[c],ct=state.ct&&state.ct[c],inf=state.inf&&state.inf[c],pv=IVP[c];
    var d=(pv&&pv[0])||(x&&x.d)||(px&&px[0])||(ct&&ct[0])||(IVBR&&IVBR[c])||ivFix(c)||'',p=ivPesoG(d)||(pv&&pv[3])||(x&&x.p)||(px&&px[1]>0?px[1]:0)||(ct&&ct[2]>0?ct[2]:0)||null;
    return {c:c,d:d,p:p,un:inf&&inf[1]?String(inf[1]).toUpperCase():pv&&pv[1]?String(pv[1]).toUpperCase():'UN',sd:inf&&isFinite(+inf[0])?+inf[0]:pv&&pv[2]!=null&&isFinite(+pv[2])?+pv[2]:null,L:x?x.L:[],ok:!!(x||px||ct||inf||pv)}}
  /* Endereços do código: posições das ruas (galão/caixa) + prateleiras do Painel (R16A2C06EP01). r = só desta rua */
  function ivEnds(c,r){var out=ivInfo(c).L.filter(function(l){return r==null||l.r===r}).map(function(l){return {k:l.k,lb:l.lb}});
    /* Prateleira só conta como endereço à parte quando o código não tem galão/caixa naquela rua e andar
       (o galão fica na prateleira: seria o mesmo material contado duas vezes) */
    var tem={};out.forEach(function(e){tem[e.k.slice(0,5)]=1});
    ((state.ad&&state.ad[c])||[]).forEach(function(a){var m=/^R(\d\d)(A[12])/.exec(a);if(m&&(r==null||m[1]===r)&&!IVZ['R'+m[1]+m[2]]&&!tem['R'+m[1]+m[2]])out.push({k:'AD|'+a,lb:a})});return out}
  /* Endereço completo (prateleira, ex. R14A1C01EP01) do código: k = chave da posição, AD|..., AV ou null (todos) */
  function ivAdr(c,k){if(k&&k.indexOf('AD|')===0)return [k.slice(3)];var lm=k&&/^(LD\d+A\d+)\|E(\d+)$/.exec(k);if(lm){var la=ivLDa(ivD(lm[1]),+lm[2]);return la?[la]:[]}
    /* caio 29/12: galão da R09 a R16 A2 conta no endereço do próprio galão (R09A20000000G001) */
    var gm=k&&/^R(09|1[0-6])A2\|G(\d+[A-Z]?)$/.exec(k);if(gm)return [gEnd(gm[1],'A2',gm[2])];var a=(state.ad&&state.ad[c])||[];if(!k||k==='AV')return a.slice();
    var L=ivInfo(c).L;for(var j=0;j<L.length;j++)if(L[j].k===k)return addrs(c,{r:L[j].r,a:L[j].a});return []}
  /* Histórico por código@endereço (avulso = @AV), em ordem de hora */
  function ivHist(){var H={},P={};ivAtivos().forEach(function(x){(H[x.cod+'@'+x.end]||(H[x.cod+'@'+x.end]=[])).push(x);if(x.pk)(P[x.pk]||(P[x.pk]={}))[x.cod]=x});Object.defineProperty(H,'_pk',{value:P});return H}
  function ivTol(un,sd){return ivInt(un)?0:Math.max(.0005,Math.abs(sd||0)*.005)}
  /* Situação do código somando todos os endereços das ruas: só compara com o Protheus quando todos foram contados */
  function ivCode(c,H){var i=ivInfo(c),E=ivEnds(c,null),q=0,dn=0,rec=true;
    E.forEach(function(e){var h=H[c+'@'+e.k];if(h){dn++;q+=h[h.length-1].qt;var n=h.length;if(!(n>1&&Math.abs(h[n-1].qt-h[n-2].qt)<1e-9))rec=false}});
    var o={i:i,q:q,dn:dn,N:E.length,df:null,s:dn?'ct':'todo'};
    if(dn&&dn===E.length&&i.sd!=null){o.df=q-i.sd;o.s=Math.abs(o.df)<=ivTol(i.un,i.sd)?'ok':rec?'cf':'dv'}
    return o}
  function ivCodes(d,k,n){var g=gal(d,k,n);return ((g&&g.i)||[]).map(function(x){return x.c}).filter(function(c){return c&&c!==SC}).filter(function(c,j,a){return a.indexOf(c)===j})}
  /* Situação da posição: cada código precisa estar contado aqui; a pior situação vence */
  var IVR={todo:0,pa:1,ct:2,ok:3,cf:4,dv:5};
  /* Ruas do inventário novo: vale a última contagem feita naquela posição (uma caixa = um produto) */
  /* Posições que não têm galão no lugar (caio 22/12): verde, "Sem galão" */
  var IVSG={'R12A1|G294':1};
  /* R13A1 do G294 ao último (caio 23/12) */
  function ivSg(e,k,n){return IVSG[e+'|'+k+n]||(e==='R13A1'&&k==='G'&&n>=294)}
  function ivZr(H,key){var P=H._pk&&H._pk[key],L=null;if(P)Object.keys(P).forEach(function(c){var x=P[c];if(!L||x.t>L.t)L=x});return L}
  function ivPos(d,k,n,H){var cs=ivCodes(d,k,n),key=d.e+'|'+k+n;if(!cs.length){var pk=H._pk&&H._pk[key],vc=pk?Object.keys(pk):[];if(d.z){if(ivSg(d.e,k,n))return {s:'ct',cs:[],qs:[],z:1,sg:1};var zr=ivZr(H,key);return {s:zr?'ct':'todo',cs:[],qs:[],z:1,zr:zr}}return {s:'vz',cs:vc,qs:vc.map(function(c){return pk[c]}),fe:vc.length>0}}
    var aqui=0,st='ok',qs=[];cs.forEach(function(c){var h=H[c+'@'+key];if(!h){qs.push(null);return}aqui++;qs.push(h[h.length-1]);var s=ivCode(c,H).s;if(s==='ct'&&st==='ok')st='ct';if(IVR[s]>IVR[st]&&s!=='ct')st=s});
    return {s:!aqui?'todo':aqui<cs.length?'pa':st,cs:cs,qs:qs,aqui:aqui}}

  var IVN={todo:'Não contados',feito:'Contados'};
  var ivMode='rua',ivSel=null,ivK=null,ivF0='all',ivGK='';
  try{var m0=localStorage.getItem(IVK+'-modo');if(m0==='av'||m0==='et'||m0==='us'||m0==='cn')ivMode=m0}catch(e){}
  /* caio 28/12: o Inventário se divide em quatro áreas, cada uma com marca, cor e render próprios.
     Dentro de cada área: Inventário, Etiquetas e Avulso. ivMode continua sendo a tela de baixo. */
  var IVAR=[
    {k:'ru',n:'Ruas',s:'R01 a R18',img:'',
      svg:'<svg viewBox="0 0 48 48" aria-hidden="true"><path d="M7 5v38M41 5v38" stroke="currentColor" stroke-width="3" stroke-linecap="round"/><path d="M7 17h34M7 30h34M7 43h34" stroke="currentColor" stroke-width="3" stroke-linecap="round"/><rect x="10" y="8" width="9" height="7" rx="1.2" fill="currentColor" opacity=".35"/><rect x="21" y="8" width="9" height="7" rx="1.2" fill="var(--ac)"/><rect x="10" y="21" width="12" height="7" rx="1.2" fill="currentColor" opacity=".35"/><rect x="26" y="34" width="12" height="7" rx="1.2" fill="currentColor" opacity=".35"/></svg>'},
    {k:'cn',n:'Containers',s:'Pátio C01 a C80',img:'container',
      svg:'<svg viewBox="0 0 48 48" aria-hidden="true"><path d="M5 17l14-7 24 7v19L29 43 5 36z" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linejoin="round"/><path d="M5 17l24 7 14-7M29 24v19" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linejoin="round"/><path d="M10 21.5v12M14.5 22.8v12M19 24.1v12M23.5 25.4v12" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" opacity=".55"/><path d="M33 26.5v11M38 24v11" stroke="var(--ac)" stroke-width="2.6" stroke-linecap="round"/></svg>'},
    {k:'ml',n:'MACLED',s:'Galpão LD1 a LD4',img:'macled',
      svg:'<svg viewBox="0 0 48 48" aria-hidden="true"><rect x="5" y="9" width="38" height="30" rx="4" fill="none" stroke="currentColor" stroke-width="2.4"/><circle cx="10" cy="14" r="1.6" fill="currentColor"/><circle cx="38" cy="14" r="1.6" fill="currentColor"/><circle cx="10" cy="34" r="1.6" fill="currentColor"/><circle cx="38" cy="34" r="1.6" fill="currentColor"/><path d="M16.5 19.5h15M16.5 28.5h15M16.5 19.5v9M31.5 19.5v9" stroke="currentColor" stroke-width="1.4" opacity=".45"/><g fill="var(--ac)"><rect x="13.5" y="16.5" width="6" height="6" rx="1.2"/><rect x="28.5" y="16.5" width="6" height="6" rx="1.2"/><rect x="13.5" y="25.5" width="6" height="6" rx="1.2"/><rect x="28.5" y="25.5" width="6" height="6" rx="1.2"/></g><path d="M5 24H2.5M45.5 24H43" stroke="currentColor" stroke-width="2.4" stroke-linecap="round"/></svg>'},
    {k:'us',n:'Usinagem',s:'Ruas U01 a U06',img:'usinagem',
      svg:'<svg viewBox="0 0 48 48" aria-hidden="true"><path d="M19.18 9.16L21.46 8.61L21.87 4.11L26.13 4.11L26.54 8.61L28.82 9.16L30.99 10.06L33.96 6.66L37.41 9.17L35.10 13.04L36.62 14.83L37.85 16.83L42.25 15.83L43.57 19.88L39.42 21.66L39.60 24.00L39.42 26.34L43.57 28.12L42.25 32.17L37.85 31.17L36.62 33.17L35.10 34.96L37.41 38.83L33.96 41.34L30.99 37.94L28.82 38.84L26.54 39.39L26.13 43.89L21.87 43.89L21.46 39.39L19.18 38.84L17.01 37.94L14.04 41.34L10.59 38.83L12.90 34.96L11.38 33.17L10.15 31.17L5.75 32.17L4.43 28.12L8.58 26.34L8.40 24.00L8.58 21.66L4.43 19.88L5.75 15.83L10.15 16.83L11.38 14.83L12.90 13.04L10.59 9.17L14.04 6.66L17.01 10.06Z" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linejoin="round"/><circle cx="24" cy="24" r="9.5" fill="none" stroke="currentColor" stroke-width="1.4" opacity=".4"/><circle cx="24" cy="24" r="5" fill="none" stroke="var(--ac)" stroke-width="3"/></svg>'}];
  var ivArea='ru',ivSub='inv';
  try{var a0=localStorage.getItem(IVK+'-area'),s0=localStorage.getItem(IVK+'-sub');if(/^(ru|cn|ml|us)$/.test(a0))ivArea=a0;if(/^(inv|et|av)$/.test(s0))ivSub=s0}catch(e){}
  function ivAreaMode(){return ivSub==='et'?'et':ivSub==='av'?'av':ivArea==='cn'?'cn':ivArea==='us'?'us':'rua'}
  ivMode=ivAreaMode();
  function ivAreaSet(a,s){if(a)ivArea=a;if(s)ivSub=s;ivMode=ivAreaMode();if(ivMode==='et'&&(ivArea==='cn'||ivArea==='us')){IE.m='cd';IE.t='e'}else if(ivMode==='et'&&IE.m==='cd'&&!ieLst().length)IE.m='ru';IE.id=null;IE.de=1;IE.ate=0;ivSel=null;
    try{localStorage.setItem(IVK+'-area',ivArea);localStorage.setItem(IVK+'-sub',ivSub);localStorage.setItem(IVK+'-modo',ivMode)}catch(e){}invRender()}
  function ivAreasHtml(){return '<nav class="iv-areas" aria-label="'+esc(tl('Áreas'))+'">'+IVAR.map(function(a){return '<button type="button" class="iv-ar" data-ivarea="'+a.k+'" data-ar="'+a.k+'" aria-pressed="'+(a.k===ivArea)+'"><span class="iv-arl">'+a.svg+'</span><span class="iv-art"><b>'+esc(tl(a.n))+'</b><small>'+esc(tl(a.s))+'</small></span></button>'}).join('')+'</nav>'
    +'<div class="iv-sub" role="tablist" aria-label="'+esc(tl('O que fazer'))+'" style="--i:'+IVSUB.indexOf(ivSub)+'"><i class="iv-sgl" aria-hidden="true"></i>'+[['inv','Inventário'],['et','Etiquetas'],['av','Avulso']].map(function(x){return '<button type="button" role="tab" data-ivsub="'+x[0]+'" aria-selected="'+(x[0]===ivSub)+'">'+esc(tl(x[1]))+'</button>'}).join('')+'</div>'}
  var IVSUB=['inv','et','av'];
  /* Troca de área/aba sem redesenhar o topo: a pílula de vidro desliza até a aba nova */
  function ivAhSync(){var ah=$('iv-ah'),sb=ah&&ah.querySelector('.iv-sub');if(!sb){ah.innerHTML=ivAreasHtml();return}
    [].forEach.call(ah.querySelectorAll('[data-ivarea]'),function(b){b.setAttribute('aria-pressed',String(b.dataset.ivarea===ivArea))});
    [].forEach.call(sb.querySelectorAll('[data-ivsub]'),function(b){b.setAttribute('aria-selected',String(b.dataset.ivsub===ivSub))});sb.style.setProperty('--i',IVSUB.indexOf(ivSub))}
  var CAM='<svg viewBox="0 0 20 20" aria-hidden="true"><path d="M3 6.5h2.6l1.4-2h6l1.4 2H17v9H3z" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linejoin="round"/><circle cx="10" cy="10.8" r="2.9" fill="none" stroke="currentColor" stroke-width="1.5"/></svg>';
  if(IVON){
    vinv=h('<div class="view iv-v" id="v-inv" hidden>'
      +'<section class="iv-bar" aria-label="Inventário"><div id="iv-ah"></div>'
      +'<div class="iv-scan" id="iv-scan"></div>'
      +'<p class="iv-on" id="iv-on" role="status"></p></section>'
      +'<div id="iv-rua" class="view">'
      +'<section class="ru-pick" aria-label="Escolher rua"><div class="ru-lbl"><h2 class="h2">'+TL('Rua')+'</h2><span id="iv-pn"></span></div><div class="chips" id="iv-chips" role="group" aria-label="Rua"></div><div class="ru-sw"><div class="seg seg2" id="iv-and" role="group" aria-label="Andar"></div><div class="seg seg2" id="iv-kind" role="group" aria-label="Tipo"></div></div></section>'
      +'<section class="panel prog" aria-label="Andamento do inventário"><div class="prog-top"><h2 class="h2" id="iv-ph"></h2><p class="pct" id="iv-pct"></p></div><div class="bar iv-bar5" aria-hidden="true"><i class="b-iok" id="iv-bok"></i></div>'
      +'<div class="legend iv-leg" role="group" aria-label="Filtrar">'+['todo','feito'].map(function(k){return '<button class="rl" type="button" data-ivf="'+k+'" aria-pressed="false"><span class="lg-n"><i class="iv-dot" data-v="'+(k==='feito'?'ok':k)+'"></i><span id="iv-n-'+k+'">0</span></span><span class="lg-t">'+TL(IVN[k])+'</span></button>'}).join('')+'</div><p class="filter-note" id="iv-fnote" hidden></p></section>'
      +'<section class="lane"><div class="lane-h"><h2 id="iv-title"></h2><span class="lane-s" id="iv-sub"></span></div><div class="ggrid iv-grid" id="iv-grid"></div><p class="empty" id="iv-empty" hidden>'+TL('Nada aqui com esse filtro.')+'</p></section>'
      +'<section class="panel iv-out"><div><h2 class="h2">'+TL('Planilha da contagem')+'</h2><p class="iv-out-d" id="iv-out-d"></p></div><button class="btn" type="button" id="iv-xr"></button></section>'
      +'</div>'
      +'<div id="iv-av" class="view" hidden><section class="panel iv-calc" id="iv-calc"></section><section class="panel iv-avp"><div class="prog-top"><h2 class="h2">'+TL('Contagem avulsa')+'</h2><p class="pct" id="iv-avn"></p></div><div id="iv-avl"></div></section>'
      +'<section class="panel iv-out"><div><h2 class="h2">'+TL('Planilha da contagem')+'</h2><p class="iv-out-d">'+TL('Os códigos avulsos com o saldo do Protheus.')+'</p></div><button class="btn" type="button" id="iv-xa">'+TL('Baixar planilha dos avulsos')+'</button></section></div>'
      +'<div id="iv-et" class="view" hidden></div>'
      +'<div id="iv-lc" class="view" hidden></div>'
      +'</div>');
    app.appendChild(vinv);
    ivVoltar();
    var ivHasCam=!!(navigator.mediaDevices&&navigator.mediaDevices.getUserMedia);$('sx').querySelector('.sx-box').insertAdjacentHTML('beforeend','<button class="sx-cam" type="button" id="iv-cam" hidden aria-label="'+esc(tl('Ler com a câmera'))+'">'+CAM+'</button>');
  }

  /* Voltar do celular (caio 23/12): a seta fecha a janela aberta ou limpa a pesquisa; na tela principal pede um segundo toque para sair */
  function ivVoltar(){
    if(!window.history||!history.pushState)return;
    var ult=0,av=null;
    function vis(w){return w.isConnected&&!w.hidden&&getComputedStyle(w).display!=='none'}
    function topo(){var l=[].filter.call(document.querySelectorAll('body > .cf'),vis);return l.length?l[l.length-1]:null}
    function fecha(w){var x=w.querySelector('[data-x]');if(x)x.click();else document.dispatchEvent(new KeyboardEvent('keydown',{key:'Escape'}));if(vis(w)){if(w.id)w.hidden=true;else w.remove()}}
    function aviso(){if(!av){av=document.createElement('p');av.className='iv-volta';av.setAttribute('role','status');document.body.appendChild(av)}
      av.textContent=tl('Toque em voltar de novo para sair');av.hidden=false;clearTimeout(av._t);av._t=setTimeout(function(){av.hidden=true},2000)}
    try{history.replaceState({iv:0},'');history.pushState({iv:1},'')}catch(e){return}
    /* Uma entrada só no histórico: cada voltar desfaz um passo e a entrada volta */
    window.addEventListener('popstate',function(){
      var w=topo();
      if(w){fecha(w);history.pushState({iv:1},'');return}
      var xs=$('sx-x');
      if(xs&&!xs.hidden){xs.click();history.pushState({iv:1},'');return}
      if(Date.now()-ult<2000){history.back();return}
      ult=Date.now();history.pushState({iv:1},'');aviso();
    });
  }

  function invRender(){
    if(!vinv||vinv.hidden)return;ivProt();
    ivMode=ivAreaMode();ivAhSync();vinv.dataset.ar=ivArea;ivStage();
    $('iv-rua').hidden=ivMode!=='rua';$('iv-av').hidden=ivMode!=='av';$('iv-et').hidden=ivMode!=='et';$('iv-lc').hidden=ivMode!=='us'&&ivMode!=='cn';$('iv-scan').hidden=ivMode==='et';
    if(ivMode==='et')return ivEtRender();
    if(ivMode==='us'||ivMode==='cn')return ivLcRender(ivHist());
    var H=ivHist();
    if(ivMode==='av')return ivAvRender(H);
    if(!ids().length){$('iv-title').textContent=tl('Carregando as ruas…');return}
    var list=ivIds();
    if(!ivSel||!ivD(ivSel))ivSel=sel&&ivD(sel)?sel:list[0];
    var d=ivD(ivSel),ks=ivKs(d);if(ks.indexOf(ivK)<0)ivK=ks.indexOf(sk)>=0?sk:ks[0];
    var ruas={};list.forEach(function(id){var x=ivD(id);(ruas[x.r]||(ruas[x.r]=[])).push(id)});
    /* Andamento de cada rua (todas as posições com código, todos os andares) na linha de baixo do botão */
    var rk0=Object.keys(ruas).sort(ivRo);
    $('iv-pn').textContent=tl(rk0.length>1?'{0} ruas':'{0} rua',rk0.length);
    $('iv-chips').innerHTML=rk0.map(function(r){var t=0,dn=0;ruas[r].forEach(function(id){var x=ivD(id);ivKs(x).forEach(function(k){nums(x,k).forEach(function(n){var p=ivPos(x,k,n,H);if(p.s==='vz')return;t++;if(p.s!=='todo'&&p.s!=='pa')dn++})})});
      var pc=t?Math.round(dn/t*100):0;return '<button class="chip" type="button" data-ivr="'+r+'" aria-pressed="'+(d.r===r)+'" aria-label="Rua '+r+', '+pc+'%"><span>'+(/^LD/.test(r)?r:'R'+r)+'</span><i style="width:'+pc+'%"></i></button>'}).join('');
    var ands=ruas[d.r],ae=$('iv-and'),one=ands.length<2;ae.style.gridTemplateColumns='repeat('+ands.length+',minmax(0,1fr))';
    ae.innerHTML=ands.map(function(id){return '<button type="button" data-iva="'+id+'" aria-pressed="'+(id===ivSel)+'"'+(one?' data-one="1"':'')+'>'+andar(ivD(id))+'</button>'}).join('');
    var ke=$('iv-kind');ke.style.gridTemplateColumns='repeat('+ks.length+',minmax(0,1fr))';
    ke.innerHTML=ks.map(function(k){return '<button type="button" data-ivk="'+k+'" aria-pressed="'+(k===ivK)+'"'+(ks.length<2?' data-one="1"':'')+'><span>'+cap(kn(k,1))+'</span><small>'+k+'</small></button>'}).join('');
    if(rk){var rs={r:d.r,a:d.a,k:ivK};clearTimeout(rkT);rkT=setTimeout(function(){rk.set(rs)},60)}
    var c={todo:0,feito:0},html='',L=nums(d,ivK),N=0,vi=0;
    L.forEach(function(n){var p=ivPos(d,ivK,n,H);if(p.s!=='vz'){N++;c[p.s==='pa'||p.s==='todo'?'todo':'feito']++}
      var f=p.s==='pa'||p.s==='todo'?'todo':p.s==='vz'?'vz':'feito';if(!(ivF0==='all'||ivF0===f))return;html+=ivTile(d,ivK,n,p,vi++)});
    /* caio 29/12: paletes sem galão (P03 pra cima) entram na mesma grade, depois dos galões, com o endereço no lugar do número */
    if(ivK==='G')ivPlList(d,H).forEach(function(x){var r=ivLcCnt(H,x.c,x.a);N++;c[r?'feito':'todo']++;if(!(ivF0==='all'||ivF0===(r?'feito':'todo')))return;html+=ivPlTile(x,r,vi++)});
    var gg=$('iv-grid'),gk=ivSel+'|'+ivK+'|'+ivF0;gg.innerHTML=html;$('iv-empty').hidden=!!html;
    gg.classList.remove('gx-in');if(gk!==ivGK){ivGK=gk;void gg.offsetWidth;gg.classList.add('gx-in')}
    $('iv-title').textContent=d.ld?d.r+' · MACLED · '+cap(kn('E',1)):'R'+d.r+' · '+andar(d)+' · '+cap(kn(ivK,1));
    $('iv-sub').textContent=tl('{0} para contar',N);
    $('iv-ph').textContent=tl('Andamento do inventário');
    var dn=N-c.todo;$('iv-pct').innerHTML='<b>'+(N?Math.round(dn/N*100):0)+'%</b><span>'+esc(tl('contado · {0} de {1}',dn,N))+'</span>';
    bw($('iv-bok'),N?c.feito/N:0);
    ['todo','feito'].forEach(function(k){$('iv-n-'+k).textContent=c[k]});
    [].forEach.call(vinv.querySelectorAll('[data-ivf]'),function(b){b.setAttribute('aria-pressed',String(b.dataset.ivf===ivF0))});
    var fn=$('iv-fnote');fn.hidden=ivF0==='all';if(ivF0!=='all')fn.innerHTML=esc(tl('Mostrando só: {0}.',tl(IVN[ivF0]).toLowerCase()))+' <button type="button" data-ivf="all">'+esc(tl('Mostrar todos'))+'</button>';
    var tot=0;ruas[d.r].forEach(function(id){if(!d.ld&&id!==ivSel)return;var x=ivD(id);ivKs(x).forEach(function(k){nums(x,k).forEach(function(n){var p=ivPos(x,k,n,H);if(p.s!=='vz'&&p.s!=='todo')tot++})})});
    $('iv-out-d').textContent=d.ld?tl('Rua {0} inteira (todos os andares): {1} posições contadas.',d.r,tot):tl('Só R{0} {1}: {2} posições contadas.',d.r,d.a,tot);
    $('iv-xr').textContent=d.ld?tl('Baixar planilha da {0}',d.r):tl('Baixar planilha da R{0}',d.r)+' '+d.a;
    ivPlRender(d,H);
  }
  /* ===== Paletes R09–R15 A2, prateleira P03 pra cima (caio 29/12) =====
     Não estão em galão. Lista fixa em paletes.json (Protheus, só endereço com saldo).
     Produto achado a mais entra como avulso com o endereço do palete (igual ao container). */
  var IVPL=null,ivPlL=0,IVPLRE=/^R(09|1[0-5])A2C\d+[DE]P0[3-9]$/;
  function ivPlLoad(){if(ivPlL)return;ivPlL=1;fetch('paletes.json',{cache:'no-cache'}).then(function(r){return r.ok?r.json():null}).then(function(j){if(j){IVPL=j;invRender()}}).catch(function(){})}
  function ivPlQ(c,a){var L=IVPL&&IVPL[a];if(L)for(var j=0;j<L.length;j++)if(L[j][0]===c)return +L[j][1];return null}
  function ivPlD(c){if(IVPL)for(var a in IVPL)for(var j=0;j<IVPL[a].length;j++)if(IVPL[a][j][0]===c)return IVPL[a][j][2];return ''}
  function ivPlOn(d){return !d.ld&&d.a==='A2'&&/^(09|1[0-5])$/.test(String(d.r))}
  function ivPlList(d,H){if(!ivPlOn(d))return [];if(!IVPL){ivPlLoad();return []}
    var pre='R'+d.r+'A2',out=[],seen={};function put(a,c){if(seen[a+'|'+c])return;seen[a+'|'+c]=1;out.push({c:c,a:a})}
    Object.keys(IVPL).forEach(function(a){if(a.indexOf(pre)===0)IVPL[a].forEach(function(x){put(a,x[0])})});
    ivAtivos().forEach(function(x){if(x.end!=='AV'||!x.cod||x.cod.charAt(0)==='#'||!x.ea)return;var a=String(x.ea).toUpperCase().replace(/\s+/g,'');if(a.indexOf(pre)===0&&IVPLRE.test(a))put(a,x.cod)});
    return out.sort(function(x,y){return x.a<y.a?-1:x.a>y.a?1:x.c<y.c?-1:1})}
  function ivPlTile(x,r,vi){var i=ivInfo(x.c),dd=core(i.d)||core(ivPlD(x.c)),q=ivLcQ(x.c,x.a),un=ivUnN(i.un).toLowerCase();
    return '<button class="ct gl gx ivt iv-plt" type="button" style="--i:'+Math.min(vi,24)+'" data-ivlc="'+esc(x.c)+'" data-ivlce="'+esc(x.a)+'" data-s="ok" data-v="'+(r?'ct':'todo')+'" aria-label="'+esc(x.a)+', '+esc(tl(r?'contado':'não contado'))+'">'
      +'<span class="gx-h"><span class="iv-nw">'+(function(){var m=/C(\d+)([DE])P(\d+)$/.exec(x.a);return m?'<b class="gx-n iv-pla">C'+m[1]+m[2]+'<br>P'+m[3]+'</b>':'<b class="gx-n iv-pla">'+esc(x.a)+'</b>'})()+'</span><span class="iv-st" aria-hidden="true">'+(r?'✓':'')+'</span></span>'
      +'<span class="gx-b"><span class="gx-t gx-c"><span>'+esc(x.c)+'<small class="iv-ad">'+esc(x.a)+'</small>'+(dd?'<small class="iv-dd">'+esc(dd)+'</small>':'')+'<em class="iv-q">'+(r?ivF(r.qt)+' '+esc(r.un||''):q==null?'':ivF(q)+' '+esc(un))+'</em></span></span></span></button>'}
  /* caio 29/12: um botão só, "Adicionar produto" */
  function ivPlRender(d,H){var el=$('iv-pl');if(!el){var g=$('iv-grid');if(!g)return;el=document.createElement('div');el.id='iv-pl';el.className='iv-plp';g.parentNode.insertBefore(el,g.nextSibling)}
    el.hidden=!!d.ld;if(d.ld)return;var pre='R'+d.r+d.a;
    /* abre a calculadora (código, endereço já com a rua, quantidade) */
    el.innerHTML='<button type="button" class="iv-add" data-ivpa="'+esc(pre)+'"><span aria-hidden="true">+</span>'+esc(tl('Adicionar produto'))+'</button>'}
  function ivGL(d){return !d.ld&&d.a==='A2'&&/^(09|1[0-6])$/.test(String(d.r))}
  function ivTile(d,k,n,p,vi){var h=ivTile0(d,k,n,p,vi);if(k!=='G'||!ivGL(d))return h;
    return h.replace('<span class="gx-b">','<span class="gx-b"><small class="iv-ge">'+esc(gEnd(d.r,d.a,n))+'</small>')}
  function ivTile0(d,k,n,p,vi){
    var gc=d.ld?ivLDa(d,n):gcode(d,k,n),body,badge='';
    /* caio 21/12: código padrão do galão, pequeno, embaixo do número (R14A1G001) */
    /* R09–R16 A2: o endereço longo (R09A20000000G001) não cabe no quadrado; vai como 1ª linha do texto (ivTile) */
    var cod=k==='G'&&!ivGL(d)?'<small class="iv-cod">R'+d.r+d.a+'G'+String(n).replace(/^\d+/,function(x){return ('00'+x).slice(-Math.max(3,x.length))})+'</small>':'';
    if(p.sg)return '<button class="ct gl gx ivt" type="button" style="--i:'+Math.min(vi,24)+'" data-s="ok" data-v="ct" aria-label="'+gc+', '+esc(tl('sem galão'))+'"><span class="gx-h"><span class="iv-nw"><b class="gx-n">'+k+p2(n)+'</b>'+cod+'</span><span class="iv-st" aria-hidden="true">✓</span></span><span class="gx-b"><span class="gx-t">'+esc(tl('Sem galão'))+'</span></span></button>';
    if(p.z){var zr=p.zr;
      if(!zr)body='<span class="gx-t">'+esc(tl('Sem código'))+'</span><span class="gx-t iv-vzh">'+esc(tl('Toque para contar'))+'</span>';
      else if(zr.vz)body='<span class="gx-t">'+esc(tl('Vazio'))+'</span>';
      else body='<span class="gx-t gx-c"><span>'+esc(zr.sc?zr.dt:zr.cod)+(zr.sc?'<small class="iv-dd">'+esc(tl('Código a identificar'))+'</small>':'<small class="iv-dd">'+esc(core(ivInfo(zr.cod).d))+'</small>')+'<em class="iv-q">'+ivF(zr.qt)+' '+esc(zr.un||'')+'</em></span></span>';
      var ZV=!zr?'todo':zr.ds?'ds':zr.sc?'sc':'ct';
      return '<button class="ct gl gx ivt" type="button" style="--i:'+Math.min(vi,24)+'" data-ivp="'+k+'|'+n+'" data-s="ok" data-v="'+ZV+'" aria-label="'+gc+', '+esc(tl(!zr?'não contado':zr.sc?'código a identificar':'contado'))+'"><span class="gx-h"><span class="iv-nw"><b class="gx-n">'+k+p2(n)+'</b>'+cod+'</span><span class="iv-st" aria-hidden="true">'+(zr?'✓':'')+'</span></span><span class="gx-b">'+body+'</span></button>'}
    else if(p.s==='vz'&&!p.fe){var s=gst(d,k,n);body='<span class="gx-t">'+esc(tl(s==='sc'?'Sem código':s==='no'?'Vazio':'Não colocado no sistema'))+'</span><span class="gx-t iv-vzh">'+esc(tl('Toque para contar'))+'</span>'}
    else{var M=p.cs.length>3?2:p.cs.length,lg=Math.max.apply(null,p.cs.slice(0,M).map(function(c){return c.length}));
      body='<span class="gx-t gx-c'+(lg>15?' gx-l':lg>12?' gx-m':'')+'">'+p.cs.slice(0,M).map(function(c,j){var q=p.qs[j];var dd=core(ivInfo(c).d),ad=q&&q.fa?[q.fa]:addrs(c,d);return '<span>'+esc(c)+(ad.length?'<small class="iv-ad">'+esc(ad.slice(0,2).join(' · '))+(ad.length>2?' +'+(ad.length-2):'')+'</small>':'')+(dd?'<small class="iv-dd">'+esc(dd)+'</small>':'')+(q?'<em class="iv-q">'+ivF(q.qt)+' '+esc(q.un||'')+'</em>':'')+'</span>'}).join('')+(p.cs.length>M?'<span class="gx-m">+'+(p.cs.length-M)+'</span>':'')+'</span>';
      if(p.s==='pa')badge='<i class="gx-kg">'+p.aqui+'/'+p.cs.length+'</i>'}
    /* Só verde (contado aqui) ou vermelho (falta contar) — caio 10/12 */
    var V=p.s==='vz'?(p.fe?'ct':'vz'):p.s==='todo'||p.s==='pa'?'todo':'ct',lab={vz:'sem código',todo:'não contado',ct:'contado'}[V];if(V==='ct'&&p.qs&&p.qs.some(function(q){return q&&q.ds})){V='ds';lab='material em desuso'}
    return '<button class="ct gl gx ivt" type="button" style="--i:'+Math.min(vi,24)+'" data-ivp="'+k+'|'+n+'" data-s="'+(V==='vz'?'todo':'ok')+'" data-v="'+V+'"'+(V==='vz'?' data-g="'+gst(d,k,n)+'"':'')+' aria-label="'+gc+', '+esc(tl(lab))+'">'
      +'<span class="gx-h"><span class="iv-nw">'+(d.ld?'<b class="gx-n iv-lda">'+esc(gc)+'</b>':'<b class="gx-n">'+k+p2(n)+'</b>')+cod+(function(){var g=gal(d,k,n),x=g&&g.i&&g.i.filter(function(y){return y.p>0})[0];return x?'<small class="iv-pw">'+esc(fmtG(x.p))+'</small>':''})()+'</span>'+badge+'<span class="iv-st" aria-hidden="true">'+(V==='ct'?'✓':'')+'</span></span>'
      +'<span class="gx-b">'+body+'</span></button>';
  }
  /* Avulso: um por código + endereço digitado (o mesmo código em ruas diferentes conta separado) */
  function ivAvG(x){return x.cod+'|'+(x.ea||'')}
  /* caio 28/12 (4ª rodada): a "calculadora" do Avulso é a tela de pesagem. Tocar em Avulso já abre ela vazia,
     com código e endereço para preencher (os dois opcionais). */
  var IVSC='<svg viewBox="0 0 24 24"><path d="M4 18.5h16l-1.6-7.2a2 2 0 0 0-2-1.6H7.6a2 2 0 0 0-2 1.6z" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linejoin="round"/><path d="M9 9.7V7.5a3 3 0 0 1 6 0v2.2" fill="none" stroke="currentColor" stroke-width="1.7"/><path d="M12 12.6v2.6" stroke="currentColor" stroke-width="1.7" stroke-linecap="round"/></svg>';
  function ivAvNew(){ivOpen('','AV',null,null,'','AVN|'+Date.now().toString(36))}
  function ivAvRender(H){
    var cc=$('iv-calc');if(cc&&!cc.firstChild)cc.innerHTML='<button type="button" class="iv-avnew" data-ivnew><span class="iv-avi" aria-hidden="true">'+IVSC+'</span><span class="iv-avt"><b>'+esc(tl('Nova contagem avulsa'))+'</b><small>'+esc(tl('Pesar ou contar. Código e endereço são opcionais.'))+'</small></span><span aria-hidden="true" class="iv-avg">›</span></button>';
    var av=ivAtivos().filter(function(x){return x.end==='AV'}),last={},nn={},ord=[];
    av.forEach(function(x){var g=ivAvG(x);if(!last[g])ord.push(g);last[g]=x;nn[g]=(nn[g]||0)+1});
    ord.sort(function(a,b){return last[b].t-last[a].t});
    $('iv-avn').innerHTML='<b>'+ord.length+'</b><span>'+esc(tl(ord.length===1?'código contado':'códigos contados'))+'</span>';
    $('iv-xa').disabled=!ord.length;
    if(!ord.length){$('iv-avl').innerHTML='<p class="empty">'+esc(tl('Nenhum avulso contado ainda. Leia ou digite um código acima.'))+'</p>';return}
    $('iv-avl').innerHTML='<div class="iv-tw"><table class="iv-tb"><thead><tr><th>'+esc(tl('Código'))+'</th><th class="n">'+esc(tl('Contado'))+'</th><th class="n">'+esc(tl('Protheus'))+'</th><th class="n">'+esc(tl('Diferença'))+'</th><th>'+esc(tl('Quando'))+'</th><th></th></tr></thead><tbody>'
      +ord.map(function(g){var x=last[g],c=x.cod,i=ivInfo(c),df=i.sd==null?null:x.qt-i.sd,h={length:nn[g]},tol=ivTol(i.un,i.sd);
        return '<tr data-iva-c="'+esc(c)+'"><td><button type="button" class="iv-cl" data-ivo="'+esc(c)+'" data-ivoe="'+esc(x.ea||'')+'">'+esc(c)+'</button>'+(x.ea?'<small class="iv-ad">'+esc(x.ea)+'</small>':'')+'<small>'+esc(core(i.d)||tl('sem descritivo'))+'</small></td><td class="n"><b>'+ivF(x.qt)+'</b> '+esc(x.un||i.un)+(h.length>1?'<small>'+esc(tl('{0}ª contagem',h.length))+'</small>':'')+'</td><td class="n">'+(i.sd==null?'—':ivF(i.sd))+'</td>'
          +'<td class="n">'+(df==null?'—':'<span class="iv-df" data-v="'+(Math.abs(df)<=tol?'ok':'dv')+'">'+ivSg(df)+'</span>')+'</td><td><small>'+esc(ivWhen(x.t))+'</small></td><td><button type="button" class="btn-link iv-rm" data-ivrm="'+esc(g)+'">'+esc(tl('Remover'))+'</button></td></tr>'}).join('')
      +'</tbody></table></div>';
  }

  /* ===== Usinagem e Containers no Inventário (caio 28/12) =====
     Endereços vêm do Protheus (state.ad / state.aq = quantidade por endereço) e da aba Containers (state.ct[c][1]).
     Tocar no produto abre a contagem avulsa já com o endereço preenchido. */
  var ivLcS={us:null,cn:null},ivLcX=null,ivLcK='';
  function ivCtId(a){var m=/^EXTA[12]C(\d\d)(A?)\d?P/.exec(String(a||'').toUpperCase());return m?'C'+m[1]+m[2]:null}
  function ivUsR(a){var m=/^U(\d\d)A\d/.exec(String(a||'').toUpperCase());return m?'U'+m[1]:null}
  function ivLcIdx(){var AV=ivAtivos().filter(function(x){return x.end==='AV'&&x.ea&&x.cod&&x.cod.charAt(0)!=='#'}),key=(state.infT||'')+'|'+Object.keys(state.ad||{}).length+'|'+Object.keys(state.ct||{}).length+'|'+AV.length;if(ivLcX&&ivLcK===key)return ivLcX;
    var o={us:{},cn:{}};function put(m,g,a,c){var L=o[m][g]||(o[m][g]=[]);for(var j=0;j<L.length;j++)if(L[j].c===c&&L[j].a===a)return;L.push({c:c,a:a})}
    function one(c,a){a=String(a||'').toUpperCase().replace(/\s+/g,'');var u=ivUsR(a),k=ivCtId(a);if(u)put('us',u,a,c);else if(k)put('cn',k,a,c)}
    var AD=state.ad||{};Object.keys(AD).forEach(function(c){(AD[c]||[]).forEach(function(a){one(c,a)})});
    var CT=state.ct||{};Object.keys(CT).forEach(function(c){var l=CT[c]&&CT[c][1];(Array.isArray(l)?l:[]).forEach(function(a){one(c,a)})});
    /* caio 28/12: produto que não está no sistema, adicionado na hora dentro do container (contagem avulsa com o endereço dele) */
    AV.forEach(function(x){one(x.cod,x.ea)});
    ['us','cn'].forEach(function(m){Object.keys(o[m]).forEach(function(g){o[m][g].sort(function(x,y){return x.a<y.a?-1:x.a>y.a?1:x.c<y.c?-1:1})})});
    ivLcX=o;ivLcK=key;return o}
  /* Quantidade do Protheus naquele endereço; sem saldo por endereço e com um endereço só, vale o saldo total */
  function ivLcQ(c,a){var pq=ivPlQ(c,a);if(pq!=null)return pq;var q=state.aq&&state.aq[c]&&state.aq[c][a];if(q!=null&&isFinite(+q))return +q;var i=ivInfo(c),ad=(state.ad&&state.ad[c])||[],ct=(state.ct&&state.ct[c]&&state.ct[c][1])||[];
    return i.sd!=null&&ad.concat(ct).filter(function(x,j,l){return l.indexOf(x)===j}).length<=1?i.sd:null}
  function ivLcCnt(H,c,a){var h=(H[c+'@AV']||[]).filter(function(x){return (x.ea||'')===a});return h.length?h[h.length-1]:null}
  function ivLcStat(H,g,X){var L=X[g]||[],dn=0,q=0;L.forEach(function(x){if(ivLcCnt(H,x.c,x.a))dn++});return {n:L.length,dn:dn,v:!L.length?'vz':dn>=L.length?'ct':dn?'pa':'todo'}}
  var ivCnF='all',ivLcQ0='';
  /* Linha de produto (Containers e Usinagem): tocar abre a contagem com o endereço preenchido */
  function ivLcRows(H,L,q){q=ivNorm(q||'');var out=L.filter(function(x){if(!q)return true;var i=ivInfo(x.c);return ivNorm(x.c+' '+x.a+' '+(i.d||'')).indexOf(q)>=0});
    if(!out.length)return '<p class="iv-cxe">'+esc(tl(L.length?'Nenhum produto com esse filtro.':'Nenhum produto cadastrado aqui.'))+'</p>';
    return '<ul class="iv-pl">'+out.map(function(x,j){var i=ivInfo(x.c),qv=ivLcQ(x.c,x.a),r=ivLcCnt(H,x.c,x.a),un=ivUnN(i.un).toLowerCase();
      return '<li style="--i:'+j+'"><button type="button" class="iv-pr" data-ivlc="'+esc(x.c)+'" data-ivlce="'+esc(x.a)+'" data-v="'+(r?'ct':'todo')+'">'
        +'<span class="iv-pr-i"><b class="iv-pr-c">'+esc(x.c)+'</b><span class="iv-pr-d">'+esc(core(i.d)||core(ivPlD(x.c))||tl('sem descritivo'))+'</span><code class="iv-pr-a">'+esc(x.a)+'</code></span>'
        +'<span class="iv-pr-q"><span class="iv-pr-n">'+(qv==null?'—':ivF(qv))+'</span><span class="iv-pr-u">'+esc(qv==null?tl('sem saldo'):un)+'</span>'+(r?'<span class="iv-pr-ok">✓ '+esc(tl('contado'))+' '+ivF(r.qt)+'</span>':'<span class="iv-pr-go">'+esc(tl('Contar'))+' ›</span>')+'</span></button></li>'}).join('')+'</ul>'}
  /* Endereço do container para um produto novo: o mesmo dos outros itens dele, ou EXT + fileira + container */
  function ivCxAd(g,X){var L=X[g]||[];return L.length?L[0].a:'EXT'+((typeof lane==='function'&&lane(g))||'A1')+'C'+g.slice(1)+'0P00'}
  function ivTa0(){for(var j=0;j<TARAS.length;j++)if(!TARAS[j].kg)return TARAS[j].id;return null}
  /* op = acabou de abrir: as portas abrem e os itens saem de dentro (uma vez, rápido) */
  function ivCxDet(H,g,X,sheet,op){var L=X[g]||[],k=ivLcStat(H,g,X),ad=ivCxAd(g,X),ln=(typeof lane==='function'&&/^C\d/.test(g))?lane(g):'';
    return '<div class="iv-cxd'+(sheet?' cf-box':'')+(op?' iv-op':'')+'"'+(sheet?' role="dialog" aria-modal="true" aria-labelledby="iv-cxt"':'')+' data-v="'+k.v+'">'
      +'<header class="iv-cxh"><span class="iv-cxo" aria-hidden="true"><i class="iv-cxo-in"></i><i class="iv-cxo-l"></i><i class="iv-cxo-r"></i></span><div><p class="iv-cxk">'+esc(ln?tl('Fileira')+' '+ln+' · ':'')+'<code>'+esc(ad)+'</code></p><h3 class="iv-cxn" id="iv-cxt">'+esc(g)+'</h3>'
      +'<p class="iv-cxs">'+(k.n?'<b>'+k.dn+'</b> '+esc(tl('de {0} produtos contados',k.n)):esc(tl('Nenhum produto cadastrado aqui.')))+'</p>'+(k.n?'<span class="iv-cxbar" aria-hidden="true"><i style="width:'+(k.dn/k.n*100)+'%"></i></span>':'')+'</div>'
      +(sheet?'<button type="button" class="iv-x" data-x aria-label="'+esc(tl('Fechar'))+'">✕</button>':'')+'</header>'
      +(L.length>5?'<label class="iv-cxf">'+SXI+'<input type="search" data-ivlq placeholder="'+esc(tl('Filtrar código ou descrição'))+'" value="'+esc(ivLcQ0)+'" autocomplete="off" spellcheck="false"></label>':'')
      +'<div class="iv-cxl">'+(L.length?ivLcRows(H,L,ivLcQ0):'')+'</div>'
      +'<button type="button" class="iv-add" data-ivadd="'+esc(g)+'"><span aria-hidden="true">+</span>'+esc(tl('Adicionar produto neste container'))+'</button></div>'}
  function ivCxAdd(g){ivOpen('','AV',null,null,ivCxAd(g,ivLcIdx().cn),'CX|'+g,ivTa0())}
  var ivCxW=null,ivCxL=null;
  function ivCxClose(){if(ivCxW){ivCxW.remove();ivCxW=null;ivLcS.cn=null;document.removeEventListener('keydown',ivCxEsc)}}
  function ivCxEsc(e){if(e.key==='Escape'&&!ivW)ivCxClose()}
  function ivWide(){return !!(window.matchMedia&&matchMedia('(min-width: 960px)').matches)}
  function ivCxOpen(g){ivLcS.cn=g;ivLcQ0='';if(ivWide()){invRender();return}
    var H=ivHist(),X=ivLcIdx().cn;ivCxClose();ivLcS.cn=g;var w=document.createElement('div');w.className='cf iv-cxw';w.innerHTML=ivCxDet(H,g,X,true,true);ivCxW=w;
    w.addEventListener('click',function(e){if(e.target===w||e.target.closest('[data-x]')){ivCxClose();invRender();return}var ad=e.target.closest('[data-ivadd]');if(ad){ivCxAdd(ad.dataset.ivadd);return}var it=e.target.closest('[data-ivlc]');if(it)ivOpen(it.dataset.ivlc,'AV',null,null,it.dataset.ivlce)});
    w.addEventListener('input',function(e){if(e.target.hasAttribute('data-ivlq')){ivLcQ0=e.target.value;w.querySelector('.iv-cxl').innerHTML=ivLcRows(ivHist(),X[g]||[],ivLcQ0)}});
    document.addEventListener('keydown',ivCxEsc);document.body.appendChild(w);ivLock();invRender()}
  function ivLcRender(H){
    var m=ivMode,X=ivLcIdx()[m],el=$('iv-lc');
    if(m==='cn'){
      var gs=(typeof IDS!=='undefined'?IDS.slice():[]);Object.keys(X).forEach(function(g){if(gs.indexOf(g)<0)gs.push(g)});
      var T={n:0,it:0,dn:0,pc:0,vz:0,ct:0,todo:0},S={};gs.forEach(function(g){var k=S[g]=ivLcStat(H,g,X);T.it+=k.n;T.dn+=k.dn;if(k.n)T.n++;T[k.v==='pa'?'todo':k.v]++});
      var sel0=ivLcS.cn&&gs.indexOf(ivLcS.cn)>=0?ivLcS.cn:null,wide=ivWide();
      function tile(g){var k=S[g];if(ivCnF!=='all'&&!(ivCnF===k.v||(ivCnF==='todo'&&k.v==='pa')))return '';
        return '<button type="button" class="iv-cx" data-ivcx="'+g+'" data-v="'+k.v+'" aria-pressed="'+(g===sel0)+'" aria-label="'+esc(g+', '+(k.n?tl(k.n===1?'{0} produto':'{0} produtos',k.n):tl('vazio')))+'">'
          +'<span class="iv-cxb"><b>'+esc(g)+'</b><small>'+(k.n?esc(tl(k.n===1?'{0} item':'{0} itens',k.n)):esc(tl('vazio')))+'</small></span>'
          +(k.n?'<i class="iv-cxp" aria-hidden="true"><i style="width:'+(k.dn/k.n*100)+'%"></i></i>':'')+'</button>'}
      var lanes=[['A1','ímpares'],['A2','pares']].map(function(l){var t=gs.filter(function(g){return typeof lane==='function'?lane(g)===l[0]:true}).map(tile).join('');
        return t?'<section class="iv-ln"><h3 class="iv-lnh"><span>'+esc(tl('Fileira'))+' '+l[0]+'</span><small>'+esc(tl(l[1]))+'</small></h3><div class="iv-yd">'+t+'</div></section>':''}).join('');
      /* caio 28/12: no lugar de "73 com produtos / 1.013 itens / 0%": quanto falta, qual o próximo e o último contado */
      var cn=T.n-T.ct,nx=null,ul=null;gs.forEach(function(g){var k=S[g];if(!nx&&k.n&&k.v!=='ct')nx=g});
      ivAtivos().forEach(function(x){if(x.end==='AV'&&ivCtId(x.ea)&&(!ul||x.t>ul.t))ul=x});
      var pa=0;gs.forEach(function(g){if(S[g].v==='pa')pa++});var pf=T.n?T.ct/T.n*100:0,pp=T.n?pa/T.n*100:0;
      var ap=wide&&ivLcS.cn&&ivLcS.cn!==ivCxL,ax=el.querySelector('.iv-cxa'),ay=ax&&!ap?ax.scrollTop:0;ivCxL=wide?ivLcS.cn:null;
      el.innerHTML='<div class="iv-cxg'+(wide&&sel0?' has-d':'')+'"><div class="iv-cxm"><section class="panel iv-yh">'
        +'<div class="iv-yt"><div class="iv-yb"><p class="iv-yk">'+esc(tl('Pátio dos containers'))+'</p><p class="iv-yn">'+(cn?'<b>'+cn+'</b> '+esc(tl(cn===1?'container falta contar':'containers faltam contar')):'<b>✓</b> '+esc(tl('Todos os containers contados')))+'</p>'
        +'<p class="iv-yd2">'+esc(tl('{0} de {1} contados',T.ct,T.n))+(pa?' · '+esc(tl(pa===1?'{0} pela metade':'{0} pela metade',pa)):'')+' · '+esc(tl(T.it-T.dn===1?'{0} item a contar':'{0} itens a contar',ivF(T.it-T.dn)))+'</p></div>'
        +'</div>'
        +'<span class="iv-ybar" aria-hidden="true"><i class="ok" style="width:'+pf+'%"></i><i class="pa" style="width:'+pp+'%"></i></span>'
        +(ul?'<p class="iv-yl">'+esc(tl('Última contagem'))+': <button type="button" class="btn-link" data-ivcx="'+ivCtId(ul.ea)+'">'+ivCtId(ul.ea)+'</button> · <code>'+esc(ul.cod)+'</code> '+ivF(ul.qt)+' '+esc(ivUnN(ul.un||'UN').toLowerCase())+' · '+esc(ivWhen(ul.t))+'</p>':'')
        +'<div class="iv-fl" role="group" aria-label="'+esc(tl('Mostrar'))+'">'+[['all','Todos',gs.length],['todo','A contar',T.todo],['ct','Contados',T.ct],['vz','Vazios',T.vz]].map(function(f){return '<button type="button" data-ivcf="'+f[0]+'" aria-pressed="'+(ivCnF===f[0])+'">'+esc(tl(f[1]))+'<small>'+f[2]+'</small></button>'}).join('')+'</div></section>'
        +(lanes||'<p class="empty">'+esc(tl('Nada aqui com esse filtro.'))+'</p>')+'</div>'
        +(wide?(sel0?'<aside class="iv-cxa">'+ivCxDet(H,sel0,X,false,ap)+'</aside>':'<aside class="iv-cxa iv-cxa0"><img src="areas/container.webp" alt="" decoding="async"><p>'+esc(tl('Toque num container para ver os produtos e as quantidades.'))+'</p></aside>'):'')+'</div>';
      if(ay){var ax2=el.querySelector('.iv-cxa');if(ax2)ax2.scrollTop=ay}
      if(ivCxW&&ivLcS.cn){var bx=ivCxW.querySelector('.iv-cxl');if(bx)bx.innerHTML=ivLcRows(H,X[ivLcS.cn]||[],ivLcQ0)}
      return}
    /* Usinagem (caio 28/12): placas U01–U06, cabeçalho da rua (porca laranja com U) e os galões no mesmo visual das Ruas.
       Os galões estão vazios: tocar abre a pesagem com código e endereço para preencher. */
    var gs=Object.keys(IVUG);Object.keys(X).forEach(function(g){if(gs.indexOf(g)<0)gs.push(g)});gs.sort();gs.push('BR');gs.push('CH');
    var sel0=ivLcS.us&&gs.indexOf(ivLcS.us)>=0?ivLcS.us:(ivLcS.us=gs[0]);
    var BRS=ivBarras(),CHS=ivChapas();
    function gst0(g){if(g==='CH'){var t2=0;CHS.forEach(function(b){if(ivZr(H,'CH|'+b.c))t2++});return {N:CHS.length,dn:t2}}if(g==='BR'){var t=0;BRS.forEach(function(b){if(ivZr(H,'BR|'+b.c))t++});return {N:BRS.length,dn:t}}var N=IVUG[g]||0,dn=0;for(var n=1;n<=N;n++)if(ivZr(H,g+'|G'+n))dn++;return {N:N,dn:dn}}
    var UPS='<section class="iv-ups" role="group" aria-label="'+esc(tl('Rua'))+'">'+gs.map(function(g){var s=gst0(g);
      if(g==='CH')return '<button type="button" class="iv-up iv-upb iv-upc" data-ivlg="CH" data-v="'+(!s.N?'vz':s.dn>=s.N?'ct':'todo')+'" aria-pressed="'+(g===sel0)+'"><span class="iv-upn">'+esc(tl('Chapas'))+'</span><small>'+esc(tl('{0} chapas',s.N))+'</small><i class="iv-cxp" aria-hidden="true"><i style="width:'+(s.N?s.dn/s.N*100:0)+'%"></i></i></button>';
      if(g==='BR')return '<button type="button" class="iv-up iv-upb" data-ivlg="BR" data-v="'+(!s.N?'vz':s.dn>=s.N?'ct':'todo')+'" aria-pressed="'+(g===sel0)+'"><span class="iv-upn">'+esc(tl('Barras'))+'</span><small>'+esc(tl('{0} barras',s.N))+'</small><i class="iv-cxp" aria-hidden="true"><i style="width:'+(s.N?s.dn/s.N*100:0)+'%"></i></i></button>';
      return '<button type="button" class="iv-up" data-ivlg="'+g+'" data-v="'+(!s.N?'vz':s.dn>=s.N?'ct':'todo')+'" aria-pressed="'+(g===sel0)+'"><span class="iv-upn"><i>U</i>'+g.slice(1)+'</span><small>'+esc(tl('{0} galões',s.N))+'</small><i class="iv-cxp" aria-hidden="true"><i style="width:'+(s.N?s.dn/s.N*100:0)+'%"></i></i></button>'}).join('')+'</section>';
    if(sel0==='BR'){el.innerHTML=UPS+ivBrHtml(H,BRS);return}
    if(sel0==='CH'){el.innerHTML=UPS+ivChHtml(H,CHS);return}
    var S0=gst0(sel0),N=S0.N,tiles='';
    for(var n=1;n<=N;n++){var zr=ivZr(H,sel0+'|G'+n),V=!zr?'todo':zr.ds?'ds':zr.sc?'sc':'ct',body;
      if(!zr)body='<span class="gx-t">'+esc(tl('Vazio'))+'</span><span class="gx-t iv-vzh">'+esc(tl('Toque para contar'))+'</span>';
      else if(zr.vz)body='<span class="gx-t">'+esc(tl('Vazio'))+'</span>';
      else body='<span class="gx-t gx-c"><span>'+esc(zr.sc?tl('Sem código'):zr.cod)+'<small class="iv-dd">'+esc(zr.sc?(zr.ea||''):core(ivInfo(zr.cod).d))+'</small><em class="iv-q">'+ivF(zr.qt)+' '+esc(zr.un||'')+'</em></span></span>';
      tiles+='<button class="ct gl gx ivt" type="button" style="--i:'+Math.min(n-1,24)+'" data-ivug="'+n+'" data-s="ok" data-v="'+V+'" aria-label="G'+p2(n)+', '+esc(tl(zr?'contado':'não contado'))+'"><span class="gx-h"><span class="iv-nw"><b class="gx-n">G'+p2(n)+'</b><small class="iv-cod">'+sel0+'G'+('00'+n).slice(-3)+'</small></span><span class="iv-st" aria-hidden="true">'+(zr?'✓':'')+'</span></span><span class="gx-b">'+body+'</span></button>'}
    var L=X[sel0]||[];setTimeout(function(){ivUgK=sel0},0);
    el.innerHTML=UPS
      +'<section class="us-hd iv-ush"><div class="us-hd-t"><h3 class="us-h">'+IVUHX+'<span class="us-n">'+esc(sel0.slice(1))+'</span></h3><p class="us-hc"><b>'+N+'</b>'+esc(tl('galões'))+'</p></div>'
      +'<dl class="us-cb"><div><dt>'+esc(tl('Setor'))+'</dt><dd>'+esc(tl('Usinagem'))+'</dd></div><div><dt>'+esc(tl('Posições'))+'</dt><dd>'+(N?'1 '+esc(tl('a'))+' '+N:'—')+'</dd></div><div><dt>'+esc(tl('Contados'))+'</dt><dd>'+esc(tl('{0} de {1}',S0.dn,N))+'</dd></div></dl><span class="us-rule" aria-hidden="true"></span></section>'
      +'<section class="lane iv-ugl"><div class="lane-h"><h2>'+esc(tl('Galões'))+'</h2><span class="lane-s">'+esc(tl('{0} para contar',N-S0.dn))+'</span></div><div class="ggrid iv-grid'+(ivUgK!==sel0?' gx-in':'')+'" id="iv-ugg">'+tiles+'</div></section>'
      +(L.length?'<section class="panel iv-usd"><header class="iv-cxh"><div><p class="iv-cxk">'+esc(tl('Produtos com endereço {0} no Protheus',sel0))+'</p></div></header>'
        +(L.length>5?'<label class="iv-cxf">'+SXI+'<input type="search" data-ivlq placeholder="'+esc(tl('Filtrar código ou descrição'))+'" value="'+esc(ivLcQ0)+'" autocomplete="off" spellcheck="false"></label>':'')
        +'<div class="iv-cxl" id="iv-lcp">'+ivLcRows(H,L,ivLcQ0)+'</div></section>':'');
  }
  /* Galões por rua da Usinagem (mesmos números da aba Usinagem; caio 24/11) */
  var ivUgK='';
  var IVUG={U01:180,U02:126,U03:117,U04:104,U05:140,U06:140};
  var IVUHX='<svg class="iv-uhx" viewBox="0 0 64 64" aria-hidden="true"><defs><linearGradient id="ivuh-a" x1="0" y1="0" x2=".35" y2="1"><stop offset="0" stop-color="#ff9d5e"/><stop offset=".5" stop-color="#ec6316"/><stop offset="1" stop-color="#b8430a"/></linearGradient><linearGradient id="ivuh-b" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#fff" stop-opacity=".55"/><stop offset=".5" stop-color="#fff" stop-opacity="0"/><stop offset="1" stop-color="#000" stop-opacity=".25"/></linearGradient><radialGradient id="ivuh-c" cx=".5" cy=".42" r=".55"><stop offset="0" stop-color="#ffb07a"/><stop offset="1" stop-color="#e2580d"/></radialGradient></defs>'
    +'<path d="M59.00 26.80Q62.00 32.00 59.00 37.20L50.00 52.78Q47.00 57.98 41.00 57.98L23.00 57.98Q17.00 57.98 14.00 52.78L5.00 37.20Q2.00 32.00 5.00 26.80L14.00 11.22Q17.00 6.02 23.00 6.02L41.00 6.02Q47.00 6.02 50.00 11.22Z" fill="url(#ivuh-a)"/>'
    +'<path d="M55.25 28.10Q57.50 32.00 55.25 35.90L47.00 50.19Q44.75 54.08 40.25 54.08L23.75 54.08Q19.25 54.08 17.00 50.19L8.75 35.90Q6.50 32.00 8.75 28.10L17.00 13.81Q19.25 9.92 23.75 9.92L40.25 9.92Q44.75 9.92 47.00 13.81Z" fill="none" stroke="url(#ivuh-b)" stroke-width="1.6"/>'
    +'<circle cx="32" cy="32" r="19.5" fill="url(#ivuh-c)"/><circle cx="32" cy="32" r="19.5" fill="none" stroke="#8f3206" stroke-opacity=".35" stroke-width="1"/><circle cx="32" cy="32" r="16" fill="none" stroke="#fff" stroke-opacity=".14" stroke-width=".8"/><circle cx="32" cy="32" r="12.5" fill="none" stroke="#fff" stroke-opacity=".1" stroke-width=".8"/>'
    +'<path d="M24.2 20.5v11.2c0 5.4 3.1 8.6 7.8 8.6s7.8-3.2 7.8-8.6V20.5" fill="none" stroke="#5a1f02" stroke-opacity=".35" stroke-width="5.2" stroke-linecap="round" transform="translate(0 1.2)"/>'
    +'<path d="M24.2 20.5v11.2c0 5.4 3.1 8.6 7.8 8.6s7.8-3.2 7.8-8.6V20.5" fill="none" stroke="#fff" stroke-width="5.2" stroke-linecap="round"/></svg>';
  /* Barras da Usinagem (caio 28/12): ao lado da U06, uma aba por material e em ordem de tamanho.
     Vêm do Protheus (e do relatório): descritivo "BARRA CHATA/REDONDA/SEXTAVADA/QUADRADA …" com o material escrito. */
  var IVBM=[['cu','Cobre'],['ix','Inox'],['lt','Latão'],['al','Alumínio'],['ac','Aço']],ivBm='cu';
  function ivBrMat(d){return /COBRE/.test(d)?'cu':/INOX|\bAI\b/.test(d)?'ix':/\bLT\b|LAT[AÃ]O/.test(d)?'lt':/\bAL\b|ALUM/.test(d)?'al':/\bAC\b|\bA[CÇ]O\b|SAE|FERRO|CARBONO|\b10\d\d\b/.test(d)?'ac':null}
  /* tamanho em polegadas: 1.1/8, 11/2 (= 1.1/2 escrito junto), 3/16, 2; milímetros viram polegada */
  function ivBrDim(t){var m;t=String(t||'');
    if((m=/^(\d+)\.(\d+)\/(\d+)$/.exec(t)))return +m[1]+m[2]/m[3];
    if((m=/^(\d+)\/(\d+)$/.exec(t))){var a=+m[1],b=+m[2];if(a>b&&m[1].length===2)return +m[1][0]+(+m[1][1])/b;return a/b}
    if((m=/^(\d+(?:[.,]\d+)?)MM$/.exec(t)))return parseFloat(m[1].replace(',','.'))/25.4;
    if((m=/^(\d+(?:[.,]\d+)?)$/.exec(t)))return parseFloat(m[1].replace(',','.'));return null}
  function ivBrSz(d){var s=d.replace(/^BARRA(MENTO)?\s+(DE\s+)?(CHATA|REDONDA|SEXTAVADA|QUADRADA)?\s*/,'').replace(/\b(COBRE|ESTANHADO|INOX|AI|AL|LT|AC|ACO|AÇO|LATAO|LATÃO|SAE|316L?|304)\b/g,' ').replace(/(\d)\s*X\s*(\d)/g,'$1 X $2').replace(/(\d)X(\d)/g,'$1 X $2'),tk=s.split(/\s+/).filter(Boolean),out=[];
    var i=0;while(i<tk.length&&ivBrDim(tk[i])==null)i++;
    var p=[tk[i]];if(tk[i+1]==='X'&&ivBrDim(tk[i+2])!=null)p.push(tk[i+2]);
    var mm=p.some(function(x){return /MM$/.test(x||'')});
    p.forEach(function(x){if(x==null)return;var v=mm&&!/MM$/.test(x)?ivBrDim(x+'MM'):ivBrDim(x);if(v!=null)out.push(v)});
    out.txt=p.filter(function(x){return x!=null}).map(function(x){x=x.replace(/^(\d)(\d)\/(\d+)$/,function(m,a,b,c){return +(a+b)>+c?a+'.'+b+'/'+c:m});return mm?x.replace(/MM$/,'')+(/MM$/.test(x)||p.length<2?' mm':''):x+'"'}).join(' × ');
    return out}
  var IVBR=null,ivBrL=0;
  function ivBrLoad(){if(ivBrL)return;ivBrL=1;fetch('barras.json',{cache:'no-cache'}).then(function(r){return r.ok?r.json():null}).then(function(j){if(j){IVBR=j;ivSx=null;invRender()}}).catch(function(){})}
  function ivBarras(){var seen={},L=[];
    function add(c,d){c=String(c||'').trim().toUpperCase();d=String(d||'').trim().toUpperCase();if(!c||seen[c])return;
      if(!/^BARRA(MENTO)?\s+(DE\s+)?COBRE\b|^BARRA\s+(CHATA|REDONDA|SEXTAVADA|QUADRADA)\b/.test(d)||/\bLEDS?\b|NYLON|CELERON|PAINEL|ITPACJ|TOMADA/.test(d))return;/* barra LED não entra (caio 28/12) */var k=ivBrMat(d);if(!k)return;seen[c]=1;
      var z=ivBrSz(d),f=/^BARRA\s+(?:DE\s+)?(\w+)/.exec(d);L.push({c:c,d:d,k:k,f:f?f[1]:'',a:z[0]==null?1e9:z[0],b:z[1]||0,sz:z.txt||''})}
    Object.keys(IVP).forEach(function(c){add(c,IVP[c][0])});
    /* caio 28/12: todas as barras do Protheus, mesmo sem saldo (lista em barras.json) */
    if(IVBR)Object.keys(IVBR).forEach(function(c){add(c,IVBR[c])});else ivBrLoad();
    if(state.px)Object.keys(state.px).forEach(function(c){add(c,state.px[c]&&state.px[c][0])});
    if(state.ct)Object.keys(state.ct).forEach(function(c){add(c,state.ct[c]&&state.ct[c][0])});
    L.sort(function(x,y){return x.a-y.a||x.b-y.b||(x.f<y.f?-1:x.f>y.f?1:0)||(x.c<y.c?-1:1)});return L}
  function ivBrHtml(H,BRS){var tabs=IVBM.map(function(m){var n=BRS.filter(function(b){return b.k===m[0]}).length;return [m[0],m[1],n]}).filter(function(m){return m[2]});
    if(!tabs.length)return '<section class="panel iv-usd"><p class="iv-cxe">'+esc(tl('Nenhuma barra no Protheus ainda. Elas aparecem quando a lista do Protheus carregar.'))+'</p></section>';
    if(!tabs.some(function(m){return m[0]===ivBm}))ivBm=tabs[0][0];
    var L=BRS.filter(function(b){return b.k===ivBm});
    var dn=L.filter(function(b){return ivZr(H,'BR|'+b.c)}).length,FN={CHATA:'Chata',REDONDA:'Redonda',SEXTAVADA:'Sextavada',QUADRADA:'Quadrada'};
    return '<section class="panel iv-brp" data-m="'+ivBm+'"><header class="iv-brh"><h3>'+esc(tl('Barras'))+'</h3><p class="iv-brc"><b>'+dn+'</b>/'+L.length+' '+esc(tl('contadas'))+'</p></header>'
      +'<div class="iv-brt" role="tablist" aria-label="'+esc(tl('Material'))+'">'+tabs.map(function(m){return '<button type="button" role="tab" data-ivbm="'+m[0]+'" data-m="'+m[0]+'" aria-selected="'+(m[0]===ivBm)+'"><i aria-hidden="true"></i>'+esc(tl(m[1]))+'<small>'+m[2]+'</small></button>'}).join('')+'</div>'
      +'<ol class="iv-brl">'+L.map(function(b,j){var r=ivZr(H,'BR|'+b.c),i=ivInfo(b.c),fm=FN[b.f]?tl(FN[b.f])+(/FURO/.test(b.d)?' '+tl('furada'):''):tl('Barra');
        return '<li style="--i:'+Math.min(j,14)+'"><button type="button" class="iv-br" data-ivbr="'+esc(b.c)+'" data-v="'+(r?'ct':'todo')+'"><span class="iv-brn" aria-label="'+esc(tl('Barra')+' '+(j+1))+'"><small>'+esc(tl('Barra'))+'</small><b>'+(j+1)+'</b></span>'
          +'<span class="iv-bri"><span class="iv-brs"><b>'+esc(b.sz||'—')+'</b><em>'+esc(fm)+'</em></span><span class="iv-brd">'+esc(core(i.d)||b.d)+'</span><span class="iv-brk"><code>'+esc(b.c)+'</code>'+(function(){var v=IVP[b.c];return v&&+v[2]>0?'<span class="iv-brq2">'+esc(ivF(+v[2])+' '+String(v[1]||'UN').toUpperCase())+'</span>':''})()+'</span></span>'
          +'<span class="iv-brq">'+(r?'<span class="iv-pr-ok">✓ '+(r.so?esc(tl('só código')):ivF(r.qt)+' '+esc(r.un||''))+'</span>':'<span class="iv-brgo" aria-hidden="true">›</span>')+'</span></button></li>'}).join('')+'</ol></section>'}
  /* Chapas (caio 29/12): ao lado das Barras, todas as chapas do Protheus (chapas.json + com saldo), por material e em ordem de espessura.
     Peças feitas de chapa (apoio, trava, reforço…) não entram. */
  var IVCM=[['ac','Aço'],['ix','Inox'],['al','Alumínio'],['lt','Latão'],['cu','Cobre'],['ny','Nylon'],['pc','Policarbonato'],['ar','Acrílico'],['ps','Poliestireno'],['ot','Outros']],ivCm='ac';
  function ivChMat(d){return /\bAI\b|INOX/.test(d)?'ix':/COBRE/.test(d)?'cu':/\bLT\b|LAT[AÃ]O/.test(d)?'lt':/\bAL\b|ALUM/.test(d)?'al':/NYLON/.test(d)?'ny':/POLIC/.test(d)?'pc':/ACRIL/.test(d)?'ar':/POLIEST/.test(d)?'ps':/CELERON|POLIPROP/.test(d)?'ot':/\bACG?\b|\bA[CÇ]O\b|CARBONO|GALV/.test(d)?'ac':null}
  function ivChNum(t){var m;t=String(t||'').replace(',','.');if((m=/^(\d+)\/(\d+)$/.exec(t)))return +m[1]/+m[2]*25.4;return parseFloat(t)}
  function ivChSz(d){var m,e=null,w='';
    var dm=/#?(\d+(?:[.,]\d+)?)\s*(?:MM)?\s*X\s*(\d+(?:[.,]\d+)?)\s*(?:MM)?\s*X\s*(\d+(?:[.,]\d+)?(?:\/\d+)?)/.exec(d);
    if(dm){var v=[dm[1],dm[2],dm[3]].map(ivChNum),i=v.indexOf(Math.min.apply(null,v));e=v[i];w=v.filter(function(x,j){return j!==i}).map(function(x){return String(+x.toFixed(1)).replace('.',',')}).join(' × ')}
    if((m=/\((\d+(?:[.,]\d+)?)\s*MM\)/.exec(d)))e=ivChNum(m[1]);
    else if(e==null&&(m=/ESPESSURA\s+(?:DE\s+)?(\d+(?:[.,]\d+)?(?:\/\d+)?)/.exec(d)))e=ivChNum(m[1]);
    else if(e==null&&(m=/(\d+(?:[.,]\d+)?)\s*MM/.exec(d)))e=ivChNum(m[1]);
    if(!w&&(m=/(\d{3,4})\s*(?:MM)?\s*X\s*(\d{3,4})/.exec(d)))w=m[1]+' × '+m[2];
    if(/BOBINA/.test(d)&&(m=/BOBINA\s+(\d+)MM[, ]+(\d+(?:\.\d+)?)MM/.exec(d))){w=tl('largura')+' '+m[1];e=+m[2]}
    else if(/BOBINA/.test(d)&&(m=/BOBINA\s+(\d{4})H14\s+(\d+(?:[.,]\d+)?)MM/.exec(d))){w=tl('largura')+' '+m[1];e=ivChNum(m[2])}
    var fr=/(?:^|[\s(])(\d+\/\d+)(?=[\s)]|MM|$)/.exec(d);
    return {e:e,w:w,fr:fr?fr[1]:''}}
  function ivChFin(d){var F=[['GALVALUME','Galvalume'],['GALV','Galvanizada'],['A FRIO|FINA FRIO','Fina a frio'],['QUENTE','Fina a quente'],['ANODIZ','Anodizada'],['STUCCO|MART','Martelada'],['XADREZ','Xadrez'],['BOBINA','Bobina'],['PRET','Preta'],['ALVEOLAR','Alveolar'],['COMPACTO','Compacta'],['CRISTAL','Cristal'],['LEITOSO','Leitosa'],['FOSCO','Fosca'],['MOLA','Mola'],['316','316'],['304','304'],['1045','SAE 1045'],['A36','ASTM A36'],['D6','AISI D6'],['1\\.200|H14','1200 H14'],['LIGA 260','Liga 260']];for(var i=0;i<F.length;i++)if(new RegExp(F[i][0]).test(d))return F[i][1];return ''}
  var IVCH=null,ivChL=0;
  function ivChLoad(){if(ivChL)return;ivChL=1;fetch('chapas.json',{cache:'no-cache'}).then(function(r){return r.ok?r.json():null}).then(function(j){if(j){IVCH=j;ivSx=null;invRender()}}).catch(function(){})}
  function ivChapas(){var seen={},L=[];
    function add(c,d){c=String(c||'').trim().toUpperCase();d=String(d||'').trim().toUpperCase();if(!c||seen[c]||!/^CHAPA\b/.test(d))return;
      if(/ESBARR|CAIXA|ESTRUT|TRAVA|REFOR|AC[OI]IO|APOIO|USO INTERNO|DIVIS|BOT[AÃ]O|FIXA|EQUIPOT|CAL.O|PROTE[CÇ]AO\s|FURO|BASE|VEDA|CONTATO/.test(d))return;var k=ivChMat(d);if(!k)return;seen[c]=1;
      var z=ivChSz(d);L.push({c:c,d:d,k:k,e:z.e==null?1e9:z.e,w:z.w,fr:z.fr,fn:ivChFin(d)})}
    Object.keys(IVP).forEach(function(c){add(c,IVP[c][0])});
    if(IVCH)Object.keys(IVCH).forEach(function(c){add(c,IVCH[c])});else ivChLoad();
    if(state.px)Object.keys(state.px).forEach(function(c){add(c,state.px[c]&&state.px[c][0])});
    L.sort(function(x,y){return x.e-y.e||(x.w<y.w?-1:x.w>y.w?1:0)||(x.c<y.c?-1:1)});return L}
  function ivChMm(e){return e>=1e9?'—':String(+e.toFixed(2)).replace('.',',')}
  /* chapa desenhada em perspectiva: a borda engrossa conforme a espessura */
  function ivChSvg(e){var t=e>=1e9?3:Math.max(2,Math.min(16,2+Math.log2(1+e)*3.2)),r=function(x){return +x.toFixed(1)};
    return '<svg viewBox="0 0 64 52" aria-hidden="true"><path d="M6 20L34 8L58 17L30 29Z" class="iv-cht"/><path d="M6 20L30 29L30 '+r(29+t)+'L6 '+r(20+t)+'Z" class="iv-chs"/><path d="M30 29L58 17L58 '+r(17+t)+'L30 '+r(29+t)+'Z" class="iv-chf"/><path d="M12 19L34 10" class="iv-chg"/></svg>'}
  function ivChHtml(H,CHS){var tabs=IVCM.map(function(m){var n=CHS.filter(function(b){return b.k===m[0]}).length;return [m[0],m[1],n]}).filter(function(m){return m[2]});
    if(!tabs.length)return '<section class="panel iv-usd"><p class="iv-cxe">'+esc(tl('Nenhuma chapa no Protheus ainda. Elas aparecem quando a lista do Protheus carregar.'))+'</p></section>';
    if(!tabs.some(function(m){return m[0]===ivCm}))ivCm=tabs[0][0];
    var L=CHS.filter(function(b){return b.k===ivCm}),dn=L.filter(function(b){return ivZr(H,'CH|'+b.c)}).length,cs=L.filter(function(b){var v=IVP[b.c];return v&&+v[2]>0}).length;
    return '<section class="panel iv-brp iv-chp" data-m="'+ivCm+'"><header class="iv-brh"><h3>'+esc(tl('Chapas'))+'</h3><p class="iv-brc"><b>'+dn+'</b>/'+L.length+' '+esc(tl('contadas'))+(cs?' · <b>'+cs+'</b> '+esc(tl('com saldo')):'')+'</p></header>'
      +'<div class="iv-brt" role="tablist" aria-label="'+esc(tl('Material'))+'">'+tabs.map(function(m){return '<button type="button" role="tab" data-ivcm="'+m[0]+'" data-m="'+m[0]+'" aria-selected="'+(m[0]===ivCm)+'"><i aria-hidden="true"></i>'+esc(tl(m[1]))+'<small>'+m[2]+'</small></button>'}).join('')+'</div>'
      +'<ol class="iv-brl">'+L.map(function(b,j){var r=ivZr(H,'CH|'+b.c),i=ivInfo(b.c),v=IVP[b.c];
        return '<li style="--i:'+Math.min(j,14)+'"><button type="button" class="iv-br iv-ch" data-ivch="'+esc(b.c)+'" data-v="'+(r?'ct':'todo')+'"><span class="iv-chn">'+ivChSvg(b.e)+'</span>'
          +'<span class="iv-bri"><span class="iv-brs"><b>'+ivChMm(b.e)+'<small> mm</small></b>'+(b.fr?'<span class="iv-chfr">'+esc(b.fr)+'"</span>':'')+(b.fn?'<em>'+esc(tl(b.fn))+'</em>':'')+'</span>'
          +(b.w?'<span class="iv-chw">'+esc(b.w)+' mm</span>':'')
          +'<span class="iv-brd">'+esc(core(i.d)||b.d)+'</span><span class="iv-brk"><code>'+esc(b.c)+'</code>'+(v&&+v[2]>0?'<span class="iv-brq2">'+esc(ivF(+v[2])+' '+String(v[1]||'KG').toUpperCase())+'</span>':'')+'</span></span>'
          +'<span class="iv-brq">'+(r?'<span class="iv-pr-ok">✓ '+(r.so?esc(tl('só código')):ivF(r.qt)+' '+esc(r.un||''))+'</span>':'<span class="iv-brgo" aria-hidden="true">›</span>')+'</span></button></li>'}).join('')+'</ol></section>'}
  function ivUgOpen(n){var g=ivLcS.us,key=g+'|G'+n,zr=ivZr(ivHist(),key),c=zr&&!zr.sc&&!zr.vz?zr.cod:'';ivOpen(c,'AV',null,null,zr&&zr.ea||g+'G'+('00'+n).slice(-3),key)}
  document.addEventListener('click',function(e){if(!vinv||vinv.hidden)return;var t=e.target;if(!vinv.contains(t))return;
    var cx=t.closest('[data-ivcx]');if(cx){var g=cx.dataset.ivcx;if(ivWide()&&ivLcS.cn===g){ivLcS.cn=null;invRender()}else ivCxOpen(g);return}
    var f=t.closest('[data-ivcf]');if(f){ivCnF=f.dataset.ivcf;invRender();return}
    var ad=t.closest('[data-ivadd]');if(ad){ivCxAdd(ad.dataset.ivadd);return}
    var cm=t.closest('[data-ivcm]');if(cm){ivCm=cm.dataset.ivcm;invRender();return}
    var ch=t.closest('[data-ivch]');if(ch){var cc=ch.dataset.ivch,cz=ivZr(ivHist(),'CH|'+cc);ivOpen(cc,'AV',null,null,cz&&cz.ea||'','CH|'+cc);return}
    var bm=t.closest('[data-ivbm]');if(bm){ivBm=bm.dataset.ivbm;invRender();return}
    var br=t.closest('[data-ivbr]');if(br){var bc=br.dataset.ivbr,go=function(){var bz=ivZr(ivHist(),'BR|'+bc);ivOpen(bc,'AV',null,null,bz&&bz.ea||'','BR|'+bc)};
      /* caio 28/12: primeiro a ficha (como na pesquisa), com o botão Contar; sem ficha no relatório, vai direto à contagem */
      sxIdx();if(sxM&&!sxM[bc]&&((IVP&&IVP[bc])||(IVBR&&IVBR[bc]))){var bp=(IVP&&IVP[bc])||[IVBR[bc],'',0],bb=mkBase(bc,bp[0],state.tr||{}),be={},bk;for(bk in bb)be[bk]=bb[bk];be.p=null;be.pos=[];be.a={};for(bk in bb.a)be.a[bk]=bb.a[bk];be.ad=((state.ad&&state.ad[bc])||[]).slice();be.sv=[bp[2],bp[1]];sxM[bc]=be}
      if(sxM&&sxM[bc]){fiCnt={c:bc,go:go};openFi(bc)}else go();return}
    var g2=t.closest('[data-ivlg]');if(g2){ivLcS[ivMode]=g2.dataset.ivlg;ivLcQ0='';invRender();return}
    var ug=t.closest('[data-ivug]');if(ug){ivUgOpen(+ug.dataset.ivug);return}
    var pa=t.closest('[data-ivpa]');if(pa){ivOpen('','AV',null,null,pa.dataset.ivpa,'AVN|'+Date.now().toString(36),ivTa0());return}
    var it=t.closest('[data-ivlc]');if(it)ivOpen(it.dataset.ivlc,'AV',null,null,it.dataset.ivlce)});
  document.addEventListener('input',function(e){var t=e.target;if(!vinv||!t.hasAttribute||!t.hasAttribute('data-ivlq')||!vinv.contains(t))return;ivLcQ0=t.value;var X=ivLcIdx()[ivMode],L=X[ivLcS[ivMode]]||[],bx=t.closest('.iv-cxd,.iv-usd');if(bx)bx.querySelector('.iv-cxl').innerHTML=ivLcRows(ivHist(),L,ivLcQ0)});
  document.addEventListener('submit',function(e){var f=e.target;if(!f.hasAttribute||!f.hasAttribute('data-ivcgo'))return;e.preventDefault();var v=f.querySelector('input').value.trim().toUpperCase().replace(/^C/,'');if(!v)return;var g='C'+(/^\d$/.test(v)?'0'+v:v);var gs=typeof IDS!=='undefined'?IDS:[];if(gs.indexOf(g)<0&&!ivLcIdx().cn[g]){toast(tl('Container {0} não existe.',g));return}ivCnF='all';ivCxOpen(g)});

  /* Data Matrix do produto: GS1 251<produto> (+ 37<qtd>), separador GS ou "~1". Etiqueta de endereço (A1;R02A1...) não é produto. */
  function ivParse(raw){var s=String(raw||'').trim();if(!s)return null;
    if(/;/.test(s)&&/R\d\dA[12]|EXTA/i.test(s))return {end:s};
    s=s.replace(/~1/g,'\x1d').replace(/^\]d2/,'');
    var m=/(?:^|\x1d)251([^\x1d]+)/.exec(s);if(m)return {c:m[1].trim().toUpperCase()};
    s=s.replace(/\x1d/g,'').toUpperCase();
    if(/^251/.test(s)){var IX=ivIndex();for(var j=s.length;j>3;j--){var c=s.slice(3,j);if(IX[c]||(state.inf&&state.inf[c])||(state.px&&state.px[c]))return {c:c}}return {c:s.slice(3).replace(/37\d+$/,'')}}
    return {c:s.replace(/\s+/g,'')}}
  function ivGo(raw,tried){
    var x=ivParse(raw);if(!x)return;if(x.end){toast('Isso é a etiqueta do endereço. Leia a etiqueta do produto.');return}
    var c=x.c,i=ivInfo(c);
    /* código fora da lista (saldo zero): pergunta ao Protheus uma vez */
    if(!IVP[c]&&!tried){ivRpc({p_codigos:[c]}).then(ivPut,function(){}).then(function(){ivIx=null;ivSx=null;ivGo(raw,1)});return}
    if(ivMode==='rua'){var d=ivD(ivSel),E=d?ivEnds(c,d.r):[];
      if(E.length){var e0=E.filter(function(e){return e.k.indexOf(d.e+'|')===0})[0]||E[0];ivOpen(c,e0.k,d.r);return}
      if(!i.ok)toast(tl('Código {0} não está no relatório: digite o peso unitário.',c));else toast(tl('{0} não está na R{1}. Abri como avulso.',c,d?d.r:''));ivOpen(c,'AV',d?d.r:null);return}
    if(!i.ok)toast(tl('Código {0} não está no relatório: digite o peso unitário.',c));
    ivOpen(c,'AV',null);
  }

  /* ---------- Janela da contagem ---------- */
  var ivW=null;
  /* Material em desuso (caio 23/12): conta normal, marca o registro (rec.ds), quadrado roxo e aviso na planilha */
  function ivDsB(on){return '<button type="button" class="iv-dsb" data-ivds aria-pressed="'+!!on+'">'+esc(tl(on?'Material em desuso ✓':'Material em desuso'))+'</button>'}
  function ivDsT(b,on){b.setAttribute('aria-pressed',String(on));b.textContent=tl(on?'Material em desuso ✓':'Material em desuso')}
  /* caio 23/12: com a contagem aberta, a tela de trás fica travada (no celular dava para rolar as duas e tudo pulava) */
  var ivLk=null;
  function ivLock(){if(ivLk)return;var y=window.scrollY||0,b=document.body,s=b.style;ivLk={y:y,s:[s.position,s.top,s.left,s.right,s.width,s.overflow]};
    s.position='fixed';s.top=-y+'px';s.left='0';s.right='0';s.width='100%';s.overflow='hidden';document.documentElement.classList.add('iv-lk');
    var mo=new MutationObserver(function(){if(document.querySelector('.iv-w,.iv-cxw'))return;mo.disconnect();var k=ivLk;ivLk=null;s.position=k.s[0];s.top=k.s[1];s.left=k.s[2];s.right=k.s[3];s.width=k.s[4];s.overflow=k.s[5];document.documentElement.classList.remove('iv-lk');window.scrollTo(0,k.y)});
    mo.observe(b,{childList:true})}
  function ivClose(){if(ivW){ivW.remove();ivW=null;document.removeEventListener('keydown',ivEsc)}}
  function ivEsc(e){if(e.key==='Escape')ivClose()}
  /* de = código que estava no galão quando a pessoa trocou (caio 29/12: o galão diz um produto, mas é outro) */
  function ivOpen(c,endK,r,cs,ea0,pk0,ta0,de){
    ivClose();var i=ivInfo(c),H=ivHist(),avul=endK==='AV',E=avul?[]:ivEnds(c,r);
    var hAV=H[c+'@AV'],eaP=ea0!=null?ea0:hAV&&hAV.length&&hAV[hAV.length-1].ea;
    var hL=(H[c+'@'+endK]||[]).slice(-1)[0];var st={ds:!!(hL&&hL.ds),c:c,end:endK,fa:null,ea:eaP||(avul&&r?'R'+r:''),m:'p',ta:ta0!=null?ta0:IV.ta!=null?IV.ta:'ba',pu:i.p,br:'',qt:'',arm:false,pm:false};
    var w=document.createElement('div');w.className='cf iv-w';ivW=w;
    function lbOf(k){if(k==='AV')return tl('Avulso');for(var j=0;j<E.length;j++)if(E[j].k===k)return E[j].lb;return k}
    function calc(){var t=taraDe(st.ta),pu=ivNum(st.pu),un=i.un,o={t:t,un:un,pu:pu,err:'',warn:'',qt:null,liq:null,br:null};
      if(un==='KG')pu=1000;
      if(st.m==='p'){var br=ivNum(st.br);if(br==null)return o;if(isNaN(br)||br<0){o.err=tl('Peso bruto inválido.');return o}
        o.br=br;o.liq=Math.round((br-t.kg)*1e6)/1e6;if(o.liq<0){o.err=tl('Peso menor que a tara de {0} ({1} kg). Confira o recipiente.',tl(t.n),ivF(t.kg));return o}
        if(!(pu>0)){o.err=tl('Falta o peso unitário.');return o}
        var raw=o.liq*1000/pu*IV_REND;o.raw=raw;o.qt=ivInt(un)?Math.floor(raw+1e-9):Math.floor(raw*1000+1e-6)/1000;
      }else{var q=ivNum(st.qt);if(q==null)return o;if(isNaN(q)||q<0){o.err=tl('Quantidade inválida.');return o}
        o.qt=ivInt(un)?Math.round(q):q;if(pu>0){o.liq=o.qt*pu/1000/IV_REND;o.br=o.liq+t.kg}}
      return o}
    /* Endereço completo: com mais de um na mesma rua, a pessoa escolhe (o Protheus precisa do endereço exato) */
    function faL(){return st.end==='AV'||st.end.indexOf('AD|')===0?[]:ivAdr(c,st.end)}
    function faIni(){var L=faL(),h=H[c+'@'+st.end],u=h&&h.length?h[h.length-1].fa:null;st.fa=L.length===1?L[0]:u&&L.indexOf(u)>=0?u:null}
    /* Etiqueta do endereço: o endereço completo escolhido primeiro; sem endereço cadastrado a pessoa digita na etiqueta */
    function etEnds(){if(st.end==='AV'){var e=String(st.ea||'').toUpperCase().replace(/\s+/g,'');return e?[e]:[]}
      if(st.end.indexOf('AD|')===0)return [st.end.slice(3)];
      var L=faL();if(L.length)return st.fa?[st.fa].concat(L.filter(function(x){return x!==st.fa})):L;
      return []}
    function hist(){var h=H[c+'@'+st.end]||[];if(st.end==='AV'){var e=String(st.ea||'').toUpperCase().replace(/\s+/g,'');h=h.filter(function(x){return (x.ea||'')===e})}return h}
    function totalOutros(){var q=0,n=0,N=0;if(st.end==='AV')return null;ivEnds(c,null).forEach(function(e){N++;if(e.k===st.end)return;var h=H[c+'@'+e.k];if(h){n++;q+=h[h.length-1].qt}});return {q:q,n:n,N:N}}
    function resHtml(o){var un=i.un,tara=taraDe(st.ta),out=totalOutros();
      var res='';
      if(o.err)res='<p class="iv-err" role="alert">'+esc(o.err)+'</p>';
      else if(o.qt!=null){
        var big=st.m==='p'?'<div class="iv-rq"><span>'+esc(tl('Quantidade'))+'</span><b>'+ivF(o.qt)+'</b><i>'+esc(ivUnN(un).toLowerCase())+'</i></div>'
          :(o.liq!=null?'<div class="iv-rq"><span>'+esc(tl('Peso necessário'))+'</span><b>'+ivF(o.liq,3)+'</b><i>kg</i></div><p class="iv-rs">'+esc(tara.kg?tl('Na balança com {0}: {1} kg',tl(tara.n).toLowerCase(),ivF(o.br,3)):tl('Peso líquido, sem recipiente'))+'</p>':'<p class="iv-rs">'+esc(tl('Digite o peso unitário para ver os kg.'))+'</p>');
        var cmp='';if(i.sd!=null){var tot=o.qt+(out?out.q:0),df=tot-i.sd,tol=ivTol(un,i.sd),pc=i.sd?df/i.sd*100:null,v=Math.abs(df)<=tol?'ok':'dv',parc=out&&out.n+1<out.N;
          cmp='<dl class="iv-cmp"><div><dt>'+esc(tl('Saldo no Protheus'))+'</dt><dd>'+ivF(i.sd)+' '+esc(un)+'</dd></div>'
            +'</dl>'}
        else cmp='<p class="iv-note">'+esc(tl('Sem saldo do Protheus para este código.'))+'</p>';
        res=big+cmp}
      else res='<dl class="iv-cmp"><div><dt>'+esc(tl('Saldo no Protheus'))+'</dt><dd>'+(i.sd==null?'—':ivF(i.sd)+' '+esc(un))+'</dd></div></dl>';
      return res}
    function okTxt(o,hh){if(o.qt==null&&c&&!o.err)return st.arm?tl('Confirmar só o código'):tl('Salvar só o código');return st.arm&&o.qt!=null?tl('Confirmar {0} {1}',ivF(o.qt),i.un):hh.length?tl('Salvar recontagem'):tl('Salvar contagem')}
    function paint(){
      var ob=w.querySelector('.cf-box'),sy=ob?ob.scrollTop:0;
      var o=calc(),hh=hist(),un=i.un,tara=taraDe(st.ta),out=totalOutros();
      var codes=cs&&cs.length>1?'<div class="iv-cs" role="group" aria-label="'+esc(tl('Código'))+'">'+cs.map(function(x){var cnt=!!H[x+'@'+endK];return '<button type="button" data-ivc="'+esc(x)+'" aria-pressed="'+(x===c)+'">'+esc(x)+(cnt?' <span aria-label="contado">✓</span>':'')+'</button>'}).join('')+'</div>':'';
      /* caio 23/12: aberto pelo galão da rua (cs), o galão já está escolhido: sem escolha de endereço */
      var ends=E.length>1&&!cs?'<div class="iv-f"><span class="iv-l">'+esc(tl('Endereço nesta rua'))+'</span><div class="iv-es" role="group">'+E.map(function(e){var cnt=!!H[c+'@'+e.k];return '<button type="button" data-ive="'+esc(e.k)+'" aria-pressed="'+(e.k===st.end)+'">'+esc(e.lb)+(cnt?' ✓':'')+'</button>'}).join('')+'</div></div>':'';
      var FL=faL(),fas=FL.length>1?'<div class="iv-f" id="iv-fa"><span class="iv-l">'+esc(tl('Endereço completo'))+' <b class="iv-req">'+esc(tl('escolha um'))+'</b></span><div class="iv-es" role="radiogroup">'+FL.map(function(a){return '<button type="button" role="radio" data-ivfa="'+esc(a)+'" aria-pressed="'+(a===st.fa)+'" aria-checked="'+(a===st.fa)+'">'+esc(a)+'</button>'}).join('')+'</div></div>':'';
      var taras='<div class="iv-f"><span class="iv-l">'+esc(tl('Recipiente (tara)'))+'</span><div class="iv-ta" role="radiogroup">'+TARAS.map(function(t){return '<button type="button" role="radio" data-ivt="'+t.id+'"'+(t.img?'':' class="iv-t0"')+' aria-checked="'+(t.id===st.ta)+'">'+(t.img?'<img src="recipientes/'+t.img+'.webp" alt="" width="40" height="40" decoding="async">':'')+'<span class="iv-tn">'+esc(tl(t.n))+'</span><span class="iv-tk">'+ivF(t.kg)+' kg</span></button>'}).join('')+'</div></div>';
      var puSrc=i.p&&!st.pm?tl('do descritivo'):st.pm?tl('digitado'):tl('sem peso no sistema');
      var puF=un==='KG'?'':'<label class="iv-f iv-pu"><span class="iv-l">'+esc(un==='UN'?tl('Peso unitário (g)'):tl('Peso de 1 {0} (g)',ivUnN(un).toLowerCase()))+'</span><input id="iv-pu" type="text" inputmode="decimal" value="'+esc(st.pu==null?'':typeof st.pu==='number'?ivF(st.pu):st.pu)+'" placeholder="'+esc(tl('ex.: 35'))+'"><em class="iv-src" data-x="'+(i.p&&!st.pm?'ok':'falta')+'">'+esc(puSrc)+'</em></label>';
      var main=st.m==='p'?'<label class="iv-f iv-big"><span class="iv-l">'+esc(tl('Peso bruto na balança (kg)'))+'</span><input id="iv-br" type="text" inputmode="decimal" value="'+esc(st.br)+'" placeholder="0,000"></label>'
        :'<label class="iv-f iv-big"><span class="iv-l">'+esc(tl('Quantidade contada ({0})',ivUnN(un).toLowerCase()))+'</span><input id="iv-qt" type="text" inputmode="decimal" value="'+esc(st.qt)+'" placeholder="0"></label>';
      var res=resHtml(o);
      var hs=hh.length?'<details class="iv-h"><summary>'+esc(tl(hh.length>1?'{0} contagens anteriores':'{0} contagem anterior',hh.length))+'</summary><ol>'+hh.map(function(x,j){return '<li><b>'+(j+1)+'ª</b> '+ivF(x.qt)+' '+esc(x.un||un)+' · '+ivWhen(x.t)+(x.m==='p'?' · '+esc(tl(taraDe(x.ta).n))+' '+ivF(x.br)+' kg':'')+'</li>'}).join('')+'</ol></details>':'';
      var cdA=pk0&&st.end==='AV',cdF=cdA||st.tcOn?'<label class="iv-f"><span class="iv-l">'+esc(tl(cdA?'Código ou descritivo (opcional)':'Código certo'))+'</span><input id="iv-cd" type="text" autocapitalize="characters" autocorrect="off" spellcheck="false" enterkeyhint="search" value="'+esc(cdA?c:'')+'" placeholder="'+esc(tl('Digite o código ou o descritivo'))+'"></label><div class="iv-csg" id="iv-cs" role="listbox" aria-label="'+esc(tl('Sugestões'))+'"></div>':'';
      var eaF=st.end==='AV'?'<label class="iv-f"><span class="iv-l">'+esc(tl('Endereço (opcional)'))+'</span><input id="iv-ea" type="text" autocapitalize="characters" spellcheck="false" value="'+esc(st.ea||'')+'" placeholder="'+esc(tl('ex.: R14A1C01EP01 ou R14A1G05'))+'"></label>':'';
      var who='';
      w.innerHTML='<div class="cf-box iv" role="dialog" aria-modal="true" aria-labelledby="iv-t">'
        +'<div class="iv-hd"><div class="iv-hx"><p class="iv-k">'+(st.end==='AV'?'':esc(lbOf(st.end)))+(function(){var a=ivAdr(c,st.end);return a.length===1&&st.end.indexOf('AD|')!==0?' · <span class="iv-ak">'+esc(a.join(' · '))+'</span>':''})()+(hh.length?' · <span class="iv-rc">'+esc(tl('{0}ª contagem',hh.length+1))+'</span>':'')+'</p><h3 class="iv-c" id="iv-t">'+esc(c||tl('Sem código'))+'</h3></div><div class="iv-hb">'+(c&&!cdA&&!st.tcOn?'<button type="button" class="iv-tc" data-ivtc>'+esc(tl('Trocar código'))+'</button>':'')+'<button type="button" class="iv-x" data-x aria-label="'+esc(tl('Fechar'))+'">✕</button></div></div>'
        +'<div class="iv-hs"><p class="iv-d">'+esc(core(i.d)||tl('Sem descritivo no relatório'))+'</p>'+(de?'<p class="iv-de">'+esc(tl('No lugar de {0}',de))+'</p>':'')+ivUnTag(un)+'</div>'
        +'<div class="et-bar" role="group" aria-label="'+esc(tl('Imprimir etiqueta'))+'"><button type="button" class="et-bt" data-ivet="p"'+(c?'':' disabled')+'>'+IPRN+'<span>'+esc(tl('Etiqueta do código'))+'</span></button><button type="button" class="et-bt" data-ivet="e">'+IPRN+'<span>'+esc(tl('Etiqueta do endereço'))+'</span></button></div>'
        +cdF+eaF+ivDsB(st.ds)+codes+ends+fas
        +'<div class="seg seg2 iv-md" role="group" aria-label="'+esc(tl('Como contar'))+'"><button type="button" data-ivmd="p" aria-pressed="'+(st.m==='p')+'">'+esc(tl('Pesar'))+'</button><button type="button" data-ivmd="q" aria-pressed="'+(st.m==='q')+'">'+esc(tl('Só quantidade'))+'</button></div>'
        +taras+'<div class="iv-in">'+puF+main+'</div>'
        +'<div class="iv-res" aria-live="polite">'+res+'</div>'+hs+who
        +(vzOk()?'<div class="iv-vzw"><button type="button" class="iv-vzb'+(st.vzArm?' iv-arm':'')+'" data-ivvz>'+esc(tl(st.vzArm?'Toque de novo para confirmar':'Marcar como vazio'))+'</button></div>':'')
        +'<div class="cf-a"><button class="btn-ghost" type="button" data-x>'+esc(tl('Cancelar'))+'</button><button class="btn'+(st.arm?' iv-arm':'')+'" type="button" id="iv-ok"'+((o.qt==null&&!c)||o.err?' disabled':'')+'>'+esc(okTxt(o,hh))+'</button></div></div>';
      var nb=w.querySelector('.cf-box');if(nb&&sy)nb.scrollTop=sy;
    }
    /* Enquanto digita: troca só o resultado e o botão (não perde o foco nem fecha o teclado) */
    function vzKey(){return pk0||st.end}
    function vzOk(){var k=vzKey();return !!k&&k!=='AV'}
    function inputOnly(){var o=calc(),r=w.querySelector('.iv-res'),b=$('iv-ok'),em=w.querySelector('.iv-pu em');if(r)r.innerHTML=resHtml(o);
      if(b){b.disabled=(o.qt==null&&!c)||!!o.err;b.textContent=okTxt(o,hist());b.classList.toggle('iv-arm',st.arm)}
      if(em&&st.pm){em.textContent=tl('digitado');em.dataset.x='ed'}}
    w.addEventListener('input',function(e){var t=e.target;if(t.id==='iv-br')st.br=t.value;else if(t.id==='iv-qt')st.qt=t.value;else if(t.id==='iv-pu'){st.pu=t.value;st.pm=true}else if(t.id==='iv-nm'){st.nm=t.value;return}else if(t.id==='iv-ea'){st.ea=t.value;return}else return;st.arm=false;inputOnly()});
    /* código digitado no galão sem código: reabre com descritivo/peso/saldo dele, mantendo endereço */
    function trocaCod(v){var x=ivParse(v);v=x&&x.c?x.c:'';if(!v||v===c||st.tc)return;st.tc=1;var ea=st.ea,pk=pk0,dx=de;
      /* caio 29/12: trocar código no galão da rua: o novo conta no endereço do galão e o código antigo fica 0 nele */
      if(st.end!=='AV'){ea=st.end.indexOf('AD|')===0?st.end.slice(3):st.fa||faL()[0]||st.end.replace(/^([^|]*)\|([A-Z]+)(\d+)(.*)$/,function(m,a,k,n,s){return a+k+('0'+n).slice(-2)+s});pk=st.end;dx=c}
      /* voltou para o código do galão: abre de novo no galão, sem troca */
      if(dx&&v===dx){if(ivW===w)ivOpen(v,pk,r,null,null,null,st.ta);return}
      var ab=function(){if(ivW===w)ivOpen(v,'AV',r,null,ea,pk,st.ta,dx)};
      /* caio 29/12: traz peso e saldo do Protheus antes de abrir (código sem saldo não vem na lista) */
      if(IVP[v])ab();else ivRpc({p_codigos:[v]}).then(function(a){if(a&&a.length){ivPut(a);ivIx=null;ivSx=null}},function(){}).then(ab)}
    /* caio 29/12: o campo Código também aceita descritivo; mostra os códigos parecidos (mesma busca das ruas 12–14 A1) */
    var csT=0;function csIs(v){var x=ivParse(v),k=x&&x.c?x.c:'';return k&&!/\s/.test(String(v).trim())&&(ivInfo(k).ok||/\d/.test(k))}
    function csRender(){var el=$('iv-cs'),inp=$('iv-cd');if(!el||!inp)return;var q=inp.value.trim();if(q.length<2||q===c){el.innerHTML='';return}
      var R=ivBusca(q,30);if(!R.length){var cq=ivNorm(q);if(/^[A-Z0-9.\-]{5,}$/.test(cq)&&/\d/.test(cq)&&!ivMiss[cq]){ivMiss[cq]=1;el.innerHTML='<p class="ivf-hint">'+esc(tl('Procurando no Protheus…'))+'</p>';ivRpc({p_codigos:[cq]}).then(function(a){if(a&&a.length){ivPut(a);ivSx=null}csRender()}).catch(csRender);return}
        el.innerHTML='<p class="ivf-hint">'+esc(tl('Nenhum código parecido. Pode salvar sem código.'))+'</p>';return}
      el.innerHTML=R.map(function(x){return '<button type="button" class="ivf-op" role="option" data-ivcs="'+esc(x.c)+'"><b>'+esc(x.c)+'</b><small>'+esc(core(x.d)||'')+'</small>'+(x.sd!=null?'<em>'+esc(tl('Protheus: {0} {1}',ivF(x.sd),x.un))+'</em>':'')+'</button>'}).join('')}
    w.addEventListener('input',function(e){if(e.target.id==='iv-cd'){clearTimeout(csT);csT=setTimeout(csRender,140)}});
    w.addEventListener('click',function(e){var o=e.target.closest&&e.target.closest('[data-ivcs]');if(o){e.stopPropagation();trocaCod(o.dataset.ivcs)}},true);
    w.addEventListener('change',function(e){if(e.target.id==='iv-cd'){var v=e.target.value,x=ivParse(v);/* só código completo conhecido; espera o toque na sugestão ganhar */
        if(x&&x.c&&ivInfo(x.c).ok)setTimeout(function(){trocaCod(v)},250)}});
    w.addEventListener('keydown',function(e){if(e.key==='Enter'&&e.target.id==='iv-cd'){e.preventDefault();var v=e.target.value,o=w.querySelector('[data-ivcs]');if(csIs(v))trocaCod(v);else if(o)trocaCod(o.dataset.ivcs);return}

      if(e.key==='Enter'&&e.target.tagName==='INPUT'){e.preventDefault();var b=$('iv-ok');if(b&&!b.disabled)b.click()}});
    w.addEventListener('click',function(e){
      if(e.target===w||e.target.closest('[data-x]')){ivClose();return}
      var b=e.target.closest('button');if(!b)return;
      if(b.hasAttribute('data-ivtc')){st.tcOn=true;paint();var cf=$('iv-cd');if(cf){cf.focus();cf.scrollIntoView({block:'nearest'})}return}
      if(b.dataset.ivet){if(b.disabled)return;if(b.dataset.ivet==='p')etOpen('p',c,i.d||null,i.p?i.p/1000:null,[]);else etOpen('e',c,null,null,etEnds());return}
      /* caio 23/12: trocar recipiente/modo não redesenha a janela (fotos piscavam e a tela pulava) */
      if(b.dataset.ivmd){if(st.m===b.dataset.ivmd)return;st.m=b.dataset.ivmd;st.arm=false;
        w.querySelectorAll('[data-ivmd]').forEach(function(x){x.setAttribute('aria-pressed',x.dataset.ivmd===st.m)});
        var bx=w.querySelector('.iv-big'),un=i.un;if(bx){var tmp=document.createElement('div');tmp.innerHTML=st.m==='p'?'<label class="iv-f iv-big"><span class="iv-l">'+esc(tl('Peso bruto na balança (kg)'))+'</span><input id="iv-br" type="text" inputmode="decimal" value="'+esc(st.br)+'" placeholder="0,000"></label>'
          :'<label class="iv-f iv-big"><span class="iv-l">'+esc(tl('Quantidade contada ({0})',ivUnN(un).toLowerCase()))+'</span><input id="iv-qt" type="text" inputmode="decimal" value="'+esc(st.qt)+'" placeholder="0"></label>';bx.replaceWith(tmp.firstChild)}
        inputOnly();var f=$(st.m==='p'?'iv-br':'iv-qt');if(f)f.focus({preventScroll:true});return}
      if(b.dataset.ivt!=null){st.ta=b.dataset.ivt;IV.ta=st.ta;st.arm=false;
        w.querySelectorAll('[data-ivt]').forEach(function(x){x.setAttribute('aria-checked',x.dataset.ivt===st.ta)});inputOnly();return}
      if(b.dataset.ive){st.end=b.dataset.ive;st.arm=false;faIni();paint();return}
      if(b.hasAttribute('data-ivds')){st.ds=!st.ds;ivDsT(b,st.ds);return}
      /* caio 30/12: marcar o galao como vazio; precisa de 2 toques (nao marca por esbarrao) */
      if(b.hasAttribute('data-ivvz')){if(!st.vzArm){st.vzArm=true;b.classList.add('iv-arm');b.textContent=tl('Toque de novo para confirmar');clearTimeout(st.vt);st.vt=setTimeout(function(){if(ivW===w&&st.vzArm){st.vzArm=false;var x=w.querySelector('[data-ivvz]');if(x){x.classList.remove('iv-arm');x.textContent=tl('Marcar como vazio')}}},4000);return}
        var pz=vzKey(),ci=c?i:null,rz={id:Date.now().toString(36)+Math.random().toString(36).slice(2,7),t:Date.now(),cod:c||'#VAZIO',end:pz,pk:pz,lb:pz.indexOf('AD|')===0?pz.slice(3):lbOf(pz),r:r||null,m:'q',ta:st.ta,tk:0,br:null,pu:null,pm:false,qt:0,sd:ci?ci.sd:null,un:ci?ci.un:'UN',vz:1};if(st.fa)rz.fa=st.fa;
        ivAdd(rz);ivClose();invRender();toast(tl('Marcado como vazio.'));return}
      if(b.dataset.ivfa){st.fa=b.dataset.ivfa;st.arm=false;paint();return}
      if(b.dataset.ivc){ivOpen(b.dataset.ivc,endK,r,cs);return}
      if(b.id==='iv-ok'){var o=calc();if((o.qt==null&&!c)||o.err)return;
        if(faL().length>1&&!st.fa){var fe=$('iv-fa');if(fe){fe.classList.add('iv-need');fe.scrollIntoView({block:'center',behavior:'smooth'})}toast(tl('Escolha o endereço completo.'));return}
        if(!st.arm){st.arm=true;inputOnly();clearTimeout(st.at);st.at=setTimeout(function(){if(ivW===w&&st.arm){st.arm=false;inputOnly()}},5000);return}
        var rec={id:Date.now().toString(36)+Math.random().toString(36).slice(2,7),t:Date.now(),cod:c,end:st.end,lb:lbOf(st.end),r:r||null,m:st.m,ta:st.ta,tk:o.t.kg,br:o.br,pu:i.un==='KG'?null:o.pu,pm:!!st.pm,qt:o.qt,sd:i.sd,un:i.un};if(st.end.indexOf('AD|')===0)rec.fa=st.end.slice(3);else if(st.fa)rec.fa=st.fa;if(pk0)rec.pk=pk0;if(st.ds)rec.ds=1;if(!c){rec.cod='#SEMCODIGO';rec.sc=1;rec.dt=tl('Sem código')}if(st.end==='AV'){var ea=String(st.ea||'').toUpperCase().replace(/\s+/g,'');if(ea){rec.ea=ea;var mr=/^R(\d\d)/.exec(ea);if(mr)rec.r=mr[1]}}
        if(o.qt==null){rec.so=1;rec.m='q'}/* caio 29/12: salvar só o código, sem quantidade */
        /* código trocado: guarda de qual era e zera o código antigo naquele galão (o galão fica contado) */
        if(de&&pk0){rec.de=de;var di=ivInfo(de);ivAdd({id:rec.id+'z',t:rec.t-1,cod:de,end:pk0,lb:pk0.indexOf('AD|')===0?pk0.slice(3):String(rec.ea||pk0),r:r||null,m:'q',ta:st.ta,tk:0,br:null,pu:null,pm:false,qt:0,sd:di.sd,un:di.un,tp:c})}
        ivAdd(rec);ivClose();invRender();
        toast(o.qt==null?tl('Código salvo: {0}.',c):tl('Contagem salva: {0} {1} {2}.',c,ivF(o.qt),i.un));
      }
    });
    document.addEventListener('keydown',ivEsc);
    /* Teclado do celular (caio 23/12): a janela acompanha a área visível e o campo focado fica no meio */
    var vv=window.visualViewport;
    var fr=0;function fit(){if(!vv||ivW!==w||fr)return;fr=requestAnimationFrame(function(){fr=0;if(ivW!==w)return;w.style.top=vv.offsetTop+'px';w.style.height=vv.height+'px';w.style.bottom='auto'})}
    /* tocar em recipiente/modo/desuso não tira o foco do campo: o teclado não fecha e reabre (era o "pulo") */
    w.addEventListener('pointerdown',function(e){if(e.target.closest('[data-ivt],[data-ivmd],[data-ivds],[data-ivfa],[data-ive]')&&document.activeElement&&document.activeElement.tagName==='INPUT')e.preventDefault()});
    if(vv){vv.addEventListener('resize',fit);vv.addEventListener('scroll',fit);var mo=new MutationObserver(function(){if(!w.isConnected){vv.removeEventListener('resize',fit);vv.removeEventListener('scroll',fit);mo.disconnect()}});mo.observe(document.body,{childList:true})}
    /* só rola se o campo estiver escondido (atrás do teclado); não puxa a tela à toa */
    var t0=Date.now();w.addEventListener('focusin',function(e){var t=e.target;if(t.tagName!=='INPUT'||Date.now()-t0<700)return;setTimeout(function(){if(!t.isConnected||document.activeElement!==t)return;var R=t.getBoundingClientRect(),H=vv?vv.height:innerHeight;if(R.top<8||R.bottom>H-8)t.scrollIntoView({block:'nearest',behavior:'smooth'})},320)});
    faIni();document.body.appendChild(w);ivLock();fit();paint();
    var f0=$(!c&&/^(CX|U\d\d|AVN)\|/.test(pk0||'')?'iv-cd':st.m==='p'?(i.p||i.un==='KG'?'iv-br':'iv-pu'):'iv-qt');if(f0)setTimeout(function(){f0.focus()},60);
  }

  /* ===== Etiquetas da Argox no Inventário (pedido do dono da empresa, 14/12/2026) =====
     Mesmo modelo da página /etiquetas/ (80x26 mm, PPLA). No PC com a Ponte das Etiquetas vai direto
     para a impressora; no celular vai pela fila do Supabase e a Ponte do PC da Argox imprime. */
  var ET_DST='stoq-etiqueta-destino',ET_SB='https://pygedyytlcplfweibenv.supabase.co/rest/v1/rpc/',ET_K='sb_publishable_Wo0BJpc1B3O8Feog9to3yQ_PcBZfNcQ',ET_PONTE='http://127.0.0.1:9123',ET_IMP='scanlog-etiquetas-impressora';
  var etP=null,etPonte=null,etW=null;
  var IPRN='<svg viewBox="0 0 16 16" aria-hidden="true"><path class="pr-in" d="M4.5 6V2.5h7V6" fill="none" stroke="currentColor" stroke-width="1.4" stroke-linejoin="round"/><path d="M4.5 11.5h-2v-5h11v5h-2" fill="none" stroke="currentColor" stroke-width="1.4" stroke-linejoin="round"/><circle class="pr-led" cx="11.3" cy="8.3" r=".7" fill="currentColor"/><path class="pr-out" d="M4.5 9.5h7v4h-7z" fill="none" stroke="currentColor" stroke-width="1.4" stroke-linejoin="round"/></svg>';
  function etLib(){if(window.StoqEtiqueta)return Promise.resolve(window.StoqEtiqueta);
    if(!etP)etP=new Promise(function(res,rej){var s=document.createElement('script');s.src=new URL('vendor/stoq-etiqueta.js',location.href).href;s.onload=function(){window.StoqEtiqueta?res(window.StoqEtiqueta):rej(0)};s.onerror=function(){etP=null;rej(0)};document.head.appendChild(s)});
    return etP}
  /* Ponte no próprio PC? (só PC; no celular não existe e o navegador perguntaria de rede local à toa) */
  function etMovel(){return /Android|iPhone|iPad|iPod|Mobile/i.test(navigator.userAgent)||!matchMedia('(pointer:fine)').matches}
  function etPonteSt(forcar){if(etPonte&&!forcar)return etPonte;
    if(etMovel())return Promise.resolve(null);
    etPonte=fetch(ET_PONTE+'/status',{cache:'no-store',signal:AbortSignal.timeout?AbortSignal.timeout(1500):undefined}).then(function(r){return r.json()}).then(function(j){var L=j.impressoras||[],sv=null;try{sv=localStorage.getItem(ET_IMP)}catch(e){}
      var imp=sv&&L.indexOf(sv)>=0?sv:L.filter(function(n){return /argox.*(os-?214|ppla)/i.test(n)})[0]||L.filter(function(n){return /argox/i.test(n)})[0]||j.fila||'';return {imp:imp,L:L}}).catch(function(){etPonte=null;return null});
    return etPonte}
  function etRpc(fn,body){return fetch(ET_SB+fn,{method:'POST',headers:{apikey:ET_K,Authorization:'Bearer '+ET_K,'Content-Type':'application/json'},body:JSON.stringify(body||{}),cache:'no-store'}).then(function(r){return r.json().then(function(j){if(!r.ok)throw new Error(j&&j.message||('HTTP '+r.status));return j})})}
  /* Impressora do almoxarifado (a Ponte do PC da Argox olha a fila a cada 3 s) */
  function etRemota(){return etRpc('etiqueta_ponte_status',{}).then(function(j){return j&&j.impressora&&j.segundos!=null?{imp:j.impressora,s:j.segundos}:null}).catch(function(){return null})}
  function etHa(s){return s<90?tl('agora há pouco'):s<5400?tl('há {0} min',Math.round(s/60)):s<172800?tl('há {0} h',Math.round(s/3600)):tl('há {0} dias',Math.round(s/86400))}
  /* Fila: confere a situação por até ~45 s e avisa só o resultado */
  function etSeguir(id,nome){var n=0;(function tick(){n++;etRpc('etiqueta_situacao',{p_id:id}).then(function(s){
      if(s==='impressa'){toast(tl('Etiqueta impressa: {0}.',nome));return}
      if(typeof s==='string'&&s.indexOf('erro')===0){toast(tl('A impressora recusou a etiqueta. Confira se tem papel e está ligada.'));return}
      if(n<15)setTimeout(tick,3000);else toast(tl('A etiqueta ainda não saiu. O PC da impressora está ligado?'))}).catch(function(){if(n<15)setTimeout(tick,3000)})})()}
  /* Impressão do próprio aparelho: página do tamanho da etiqueta, uma por cópia */
  function etSistema(png,n){var ps=[].concat(png),box=document.getElementById('et-print');if(box)box.remove();
    box=document.createElement('div');box.id='et-print';box.setAttribute('aria-hidden','true');
    box.innerHTML=ps.map(function(u){return new Array(n+1).join('<div class="et-pg"><img src="'+u+'" alt=""></div>')}).join('');
    var pg=document.createElement('style');pg.id='et-page';pg.textContent='@page{size:80mm 26mm!important;margin:0!important}';
    document.body.appendChild(box);document.body.appendChild(pg);document.documentElement.classList.add('et-printing');
    function fim(){document.documentElement.classList.remove('et-printing');pg.remove();box.remove();removeEventListener('afterprint',fim)}
    addEventListener('afterprint',fim);
    var img=box.querySelector('img');(img.complete?Promise.resolve():new Promise(function(r){img.onload=r})).then(function(){setTimeout(function(){window.print();setTimeout(function(){if(document.getElementById('et-print')&&!matchMedia('print').matches)fim()},60000)},50)})}
  function etClose(){if(etW){etW.remove();etW=null;document.removeEventListener('keydown',etEsc,true)}}
  function etEsc(e){if(e.key==='Escape'){e.stopPropagation();etClose()}}
  /* tipo 'p' = produto (código), 'e' = endereço; ends = endereços possíveis (o 1º já vem escolhido) */
  function etOpen(tipo,c,desc,pesoKg,ends,lote){etClose();
    /* loc = Ponte neste PC ({imp,L}) · rem = Ponte do almoxarifado ({imp,s}) · undefined = procurando */
    var dsv=null;try{dsv=localStorage.getItem(ET_DST)}catch(x){}
    var st={t:tipo,e:ends[0]||'',man:tipo==='e'&&!ends.length,n:1,busy:false,lib:null,libErr:false,loc:undefined,rem:undefined,cn:false,d:dsv==='dv'||dsv==='ax'?dsv:'ax',dx:!!dsv};
    var w=document.createElement('div');w.className='cf et-w';etW=w;
    function nome(){return st.t==='l'?lote.nome:st.t==='p'?c:st.e}
    function loteEt(x){if(x.t==='e')return st.lib.endereco(x.e);return x.t==='p'?st.lib.produto(x.c,x.d||null,x.p||null):st.lib.situacao(x.e,x.s)}
    function remOn(){return st.rem&&st.rem.s<30}
    /* Onde imprimir: Argox do almoxarifado (fila/Ponte) ou a impressora do próprio aparelho (Wi-Fi, Bluetooth, AirPrint...) */
    function argoxHtml(){var s,t,d;
      if(st.loc===undefined||(!st.loc&&st.rem===undefined)){s='bu';t=tl('Procurando a impressora…');d=''}
      else if(st.loc&&st.loc.imp){s='ok';t=st.loc.imp;d=tl('Neste computador')}
      else if(remOn()){s='ok';t=st.rem.imp;d=tl('Ligada no almoxarifado')}
      else if(st.rem){s='off';t=st.rem.imp;d=tl('Desligada · vista {0}',etHa(st.rem.s))}
      else{s='off';t=tl('Argox do almoxarifado');d=tl('Desligada: o PC da Argox não está conectado.')}
      var tr=st.loc&&st.loc.L&&st.loc.L.length>1?'<button type="button" class="et-cn" data-etc aria-expanded="'+st.cn+'">'+esc(st.cn?tl('Fechar'):tl('Trocar'))+'</button>':'';
      var h='<div class="et-imp" data-s="'+s+'"><span class="et-dot" aria-hidden="true"></span><div class="et-in"><b>'+esc(t)+'</b>'+(d?'<small>'+esc(d)+'</small>':'')+'</div>'+tr+'</div>';
      if(st.cn&&tr)h+='<div class="iv-es et-ls" role="radiogroup">'+st.loc.L.map(function(n){return '<button type="button" role="radio" data-eti="'+esc(n)+'" aria-checked="'+(n===st.loc.imp)+'" aria-pressed="'+(n===st.loc.imp)+'">'+esc(n)+'</button>'}).join('')+'</div>';
      return h}
    function impHtml(){var mv=etMovel();
      var seg='<div class="iv-f"><span class="iv-l">'+esc(tl('Imprimir em'))+'</span><div class="seg seg2 et-dst" role="group"><button type="button" data-etd="ax" aria-pressed="'+(st.d==='ax')+'">'+esc(tl('Argox do almoxarifado'))+'</button><button type="button" data-etd="dv" aria-pressed="'+(st.d==='dv')+'">'+esc(mv?tl('Impressora do celular'):tl('Outra impressora'))+'</button></div></div>';
      return seg+(st.d==='ax'?argoxHtml():'')}
    function paint(){
      var fe=document.activeElement&&document.activeElement.id==='et-ea';
      var chips=st.t==='e'&&ends.length>1?'<div class="iv-es et-es" role="radiogroup" aria-label="'+esc(tl('Endereço'))+'">'+ends.map(function(a){return '<button type="button" role="radio" data-ete="'+esc(a)+'" aria-checked="'+(a===st.e)+'" aria-pressed="'+(a===st.e)+'">'+esc(a)+'</button>'}).join('')+'</div>':'';
      var pvx=st.lib?'':st.libErr?'<span class="et-ld">'+esc(tl('Não consegui montar a prévia.'))+' <button type="button" class="et-ag" data-etr>'+esc(tl('Tentar de novo'))+'</button></span>':'<span class="et-ld">'+esc(tl('Montando a prévia…'))+'</span>';
      w.innerHTML='<div class="cf-box et" role="dialog" aria-modal="true" aria-labelledby="et-t">'
        +'<div class="iv-hd"><div class="iv-hx"><p class="iv-k">'+esc(tl(st.t==='l'?'Etiquetas':st.t==='p'?'Etiqueta do código':'Etiqueta do endereço'))+'</p><h3 class="iv-c" id="et-t">'+esc(nome()||'—')+'</h3></div><button type="button" class="iv-x" data-etx aria-label="'+esc(tl('Fechar'))+'">✕</button></div>'
        +chips
        +(st.man?'<p class="et-sem">'+esc(tl('Este produto ainda não tem endereço cadastrado. Digite onde ele está para imprimir a etiqueta.'))+'</p><label class="iv-f et-ea"><span class="iv-l">'+esc(tl('Endereço'))+'</span><input id="et-ea" type="text" autocapitalize="characters" spellcheck="false" autocomplete="off" value="'+esc(st.e)+'" placeholder="'+esc(tl('ex.: R14A1C01EP01'))+'"></label>':'')
        +'<div class="et-pv"><canvas id="et-cv" role="img" aria-label="'+esc(tl('Prévia da etiqueta'))+'"></canvas>'+pvx+'</div>'
        +(st.t==='l'?'<p class="et-sem">'+esc(tl('A prévia mostra a primeira. Saem na ordem da lista.'))+'</p>':'')
        +'<div class="et-rw"><span class="iv-l">'+esc(tl(st.t==='l'?'Cópias de cada':'Quantidade'))+'</span><div class="et-qt" role="group" aria-label="'+esc(tl('Quantidade'))+'"><button type="button" data-etn="-1" aria-label="'+esc(tl('Menos'))+'"'+(st.n<=1?' disabled':'')+'>−</button><output aria-live="polite">'+st.n+'</output><button type="button" data-etn="1" aria-label="'+esc(tl('Mais'))+'"'+(st.n>=30?' disabled':'')+'>+</button></div></div>'
        +impHtml()
        +'<div class="cf-a"><button class="btn-ghost" type="button" data-etx>'+esc(tl('Cancelar'))+'</button><button class="btn" type="button" id="et-ok"'+(!st.lib||!nome()||st.busy?' disabled':'')+'>'+IPRN.replace('<svg','<svg class="et-i"')+esc(st.busy?tl('Enviando…'):st.t==='l'?tl('Imprimir {0}',lote.its.length*st.n):st.n>1?tl('Imprimir {0}',st.n):tl('Imprimir'))+'</button></div></div>';
      if(fe){var f=w.querySelector('#et-ea');if(f){f.focus();f.setSelectionRange(f.value.length,f.value.length)}}
      draw()}
    function et(){if(st.t==='l')return loteEt(lote.its[0]);return st.t==='p'?st.lib.produto(c,desc,pesoKg):st.lib.endereco(st.e)}
    function draw(){var cv=w.querySelector('#et-cv');if(!cv)return;if(st.lib&&nome())st.lib.desenhar(cv,et());else{var x=cv.getContext('2d');if(x)x.clearRect(0,0,cv.width,cv.height)}}
    /* Endereço digitado: troca só o título, a prévia e o botão (o teclado continua aberto) */
    w.addEventListener('input',function(e){if(e.target.id!=='et-ea')return;st.e=String(e.target.value).toUpperCase().replace(/\s+/g,'');
      var t=w.querySelector('#et-t'),ok=w.querySelector('#et-ok');if(t)t.textContent=st.e||'—';if(ok)ok.disabled=!st.lib||!st.e||st.busy;draw()});
    if(st.man)setTimeout(function(){var f=w.querySelector('#et-ea');if(f)f.focus()},60);
    function carregar(){st.libErr=false;etLib().then(function(L){st.lib=L;if(etW===w)paint()}).catch(function(){st.libErr=true;if(etW===w)paint()})}
    function procurar(forcar){st.loc=undefined;st.rem=undefined;if(etW===w)paint();
      etPonteSt(forcar).then(function(r){st.loc=r&&r.imp?r:r&&r.L.length?r:false;if(etW===w)paint()});
      etRemota().then(function(r){st.rem=r||false;if(!st.dx&&!st.loc&&!remOn())st.d='dv';if(etW===w)paint()})}
    w.addEventListener('click',function(e){
      if(e.target===w||e.target.closest('[data-etx]')){etClose();return}
      var b=e.target.closest('button');if(!b||b.disabled)return;
      if(b.dataset.ete){st.e=b.dataset.ete;paint();return}
      if(b.dataset.etn){st.n=Math.max(1,Math.min(30,st.n+ +b.dataset.etn));paint();return}
      if(b.hasAttribute('data-etc')){st.cn=!st.cn;paint();return}
      if(b.dataset.etd){st.d=b.dataset.etd;st.dx=true;try{localStorage.setItem(ET_DST,st.d)}catch(x){}paint();return}
      if(b.hasAttribute('data-etr')){carregar();paint();return}
      if(b.dataset.eti){st.loc.imp=b.dataset.eti;try{localStorage.setItem(ET_IMP,st.loc.imp)}catch(x){}st.cn=false;paint();return}
      if(b.id==='et-ok'&&st.d==='dv'){etSistema(st.t==='l'?lote.its.map(function(x){return st.lib.imagem(loteEt(x))}):st.lib.imagem(et()),st.n);etClose();return}
      /* Lote: vai em partes, uma depois da outra */
      if(b.id==='et-ok'&&st.t==='l'){st.busy=true;paint();var LT=lote.its.map(loteEt),cps=st.n,li0=st.loc&&st.loc.imp,i0=0,nm0=lote.nome;
        (function lt(){if(i0>=LT.length){toast(tl('{0} etiquetas enviadas: {1}.',LT.length*cps,nm0));etClose();return}
          /* A fila aceita até 30 etiquetas e 60 mil caracteres por pedido */
          var q=Math.max(1,Math.floor(30/cps)),parte=LT.slice(i0,i0+q),cm=st.lib.lista(parte,cps);
          while(parte.length>1&&cm.length>58000){parte=parte.slice(0,Math.ceil(parte.length/2));cm=st.lib.lista(parte,cps)}
          var rot=nm0+' ('+(i0+1)+'-'+(i0+parte.length)+')';i0+=parte.length;
          function fl(){return etRpc('etiqueta_pedir',{p_rotulo:rot,p_comandos:cm})}
          var go=li0?fetch(ET_PONTE+'/imprimir?impressora='+encodeURIComponent(li0),{method:'POST',headers:{'Content-Type':'application/octet-stream'},body:new TextEncoder().encode(cm)}).then(function(r){if(!r.ok)throw 0}).catch(function(){li0=null;etPonte=null;return fl()}):fl();
          go.then(lt).catch(function(){st.busy=false;if(etW===w)paint();toast(tl('Não consegui mandar a etiqueta. Tente de novo.'))})})();return}
      if(b.id==='et-ok'){st.busy=true;paint();var cmd=st.lib.comandos(et(),st.n),nm=nome(),q=st.n,li=st.loc&&st.loc.imp;
        function fila(){return etRpc('etiqueta_pedir',{p_rotulo:nm,p_comandos:cmd}).then(function(id){toast(tl('Etiqueta na fila da impressora: {0}.',nm));etSeguir(id,nm)})}
        var vai=li?fetch(ET_PONTE+'/imprimir?impressora='+encodeURIComponent(li),{method:'POST',headers:{'Content-Type':'application/octet-stream'},body:new TextEncoder().encode(cmd)}).then(function(r){return r.json().then(function(j){if(!r.ok||!j.ok)throw new Error(j.erro||'');toast(tl(q>1?'{0} etiquetas enviadas: {1}.':'Etiqueta enviada: {1}.',q,nm))})})
          /* Ponte fechada no meio do caminho: manda pela fila */
          .catch(function(){etPonte=null;return fila()}):fila();
        vai.then(function(){etClose()}).catch(function(){st.busy=false;if(etW===w)paint();toast(tl('Não consegui mandar a etiqueta. Tente de novo.'))});
      }
    });
    document.addEventListener('keydown',etEsc,true);
    document.body.appendChild(w);paint();carregar();procurar(false);
  }


  /* Galão vazio ou sem código: a pessoa escreve o código que achou e conta como avulso daquele endereço */
  /* caio 23/12: abre direto a pesagem; código e endereço ficam em cima, opcionais */
  function ivAsk(d,k,n){var key=d.e+'|'+k+n,pk=ivHist()._pk[key],ult=pk?Object.keys(pk).pop():'',pos='R'+d.r+d.a+k+p2(n);
    if(ult&&ult.charAt(0)==='#')ult='';var ea0=(ult&&!d.z?addrs(ult,d)[0]:null)||pos;ivOpen(ult,'AV',d.r,null,ea0,key);return;
    var w=document.createElement('div');w.className='cf';
    w.innerHTML='<form class="cf-box iv-nmf" role="dialog" aria-modal="true" autocomplete="off"><p class="cf-t">'+esc(tl('Código do {0}',k+p2(n)))+'</p><p class="cf-d">'+esc(tl('Escreva o código do material que está neste galão.'))+'</p><input type="text" class="iv-nmi" autocapitalize="characters" spellcheck="false" value="'+esc(ult)+'" placeholder="'+esc(tl('Digite ou leia o código'))+'">'+(ivHasCam?'<button class="btn-ghost-s iv-cam" type="button" data-cam>'+CAM+'<span>'+esc(tl('Ler Data Matrix com a câmera'))+'</span></button>':'')+'<div class="cf-a"><button class="btn-ghost" type="button" data-x>'+esc(tl('Cancelar'))+'</button><button class="btn" type="submit">'+esc(tl('Continuar'))+'</button></div></form>';
    document.body.appendChild(w);var inp=w.querySelector('input');setTimeout(function(){inp.focus()},60);
    w.addEventListener('click',function(e){if(e.target.closest('[data-cam]')){ivCam(function(t){inp.value=t;w.querySelector('form').requestSubmit()});return}if(e.target===w||e.target.closest('[data-x]'))w.remove()});
    w.querySelector('form').addEventListener('submit',function(e){e.preventDefault();var x=ivParse(inp.value);if(!x||x.end){inp.focus();inp.classList.add('iv-bad');return}
      w.remove();var ea=(d.z?null:addrs(x.c,d)[0])||pos;ivOpen(x.c,'AV',d.r,null,ea,key)})}

  /* ---------- Contagem rápida das ruas novas (R12–R14 A1, caio 21/12) ----------
     Caixa preta ou galão com a quantidade já anotada: a pessoa digita o que está escrito na caixa
     (ex.: "M5x25"), toca no código sugerido, digita as peças (soma "1299+722") e vai direto para a próxima. */
  var ivSx=null,ivFw=null,ivMiss={};
  function ivNorm(s){return String(s||'').toUpperCase().normalize('NFD').replace(/[\u0300-\u036f]/g,'').replace(/,/g,'.').replace(/\s+/g,'')}
  /* Medidas iguais para a busca: "M4 10MM", "4x10", "4 10" → "4X10" */
  /* q = texto digitado: "4 20" também vira 4X20 (no descritivo não, senão "INOX 304 M12 35" virava 304X12) */
  function ivDim(s,q){s=String(s||'').toUpperCase().replace(/([A-Z]{2})M(\d)/g,'$1 M$2').replace(/(\d+(?:[.,]\d+)?)\s*MM\s*X?\s*(\d+(?:[.,]\d+)?)\s*MM\b/g,'$1X$2').replace(/(\d+[.,]\d+)\s+(\d+)\s*MM\b/g,'$1X$2').replace(/(\d)\s*MM\b/g,'$1').replace(/\bM\s?(\d+(?:[.,]\d+)?)(?:\s*X?\s*(\d+(?:[.,]\d+)?)(?![\d.,]*\s*X))?/g,function(m,a,b){return 'M'+a+(b?'X'+b:'')}).replace(/(\d+(?:[.,]\d+)?)\s*X\s*(\d+(?:[.,]\d+)?)/g,'$1X$2');
    return q?s.replace(/(^|[^\d.,XM])(\d+(?:[.,]\d+)?)\s+(\d+(?:[.,]\d+)?)(?![\d.,]*X)/g,'$1$2X$3'):s}
  /* Abreviações do Protheus → palavra inteira, para o leigo achar ("PARAF CAB SEX" acha "parafuso sextavado") */
  var IVSIN={PARAF:'PARAFUSO',SEX:'SEXTAVADO',SEXT:'SEXTAVADO',ESC:'ESCAREADA',ATARR:'ATARRAXANTE',ARR:'ARRUELA',AI:'INOX',CIL:'CILINDRICA',AC:'ACO',FEND:'FENDA',PH:'PHILLIPS',GALV:'GALVANIZADO',ZINC:'ZINCADO',SERR:'SERRILHADA',PRESS:'PRESSAO',ROSC:'ROSCA',BICROM:'BICROMATIZADO'};
  function ivHay(s){var w=ivDim(s).split(/\s+/).map(ivNorm).filter(Boolean);w.slice().forEach(function(x){var y=IVSIN[x.replace(/[.(),\/]+$/,'')];if(y)w.push(y)});return w.join(' ')}
  /* Código de fixador sem descritivo (ITPFALLM410AI4 = parafuso allen M4 x 10 inox 304) */
  var FXT={ALL:'ALLEN',PH:'PHILLIPS',FE:'FENDA',SE:'SEXTAVADO',MT:'CABECA DE MARTELO'},FXC={PA:'CAB PAN',CI:'CAB CILINDRICA',ES:'CAB ESCAREADA',RE:'CAB REDONDA',SC:'SEM CABECA',A:'CAB ABAULADA',B:'AUTO BROCANTE'},FXM={AI4:'INOX 304',I4:'INOX 304',AI6:'INOX 316',BC:'BICROMATIZADO',AC:'ACO',ACG:'GALVANIZADO',B:'ACO'};
  function ivFix(c){var m=/^ITPF(ALL|PH|FE|SE|MT)(M?)(\d{3,5})([A-Z0-9]*)$/.exec(String(c||''));if(!m)return '';
    var dg=m[3],dia,len,suf=m[4],out=['PARAFUSO',FXT[m[1]]];
    if(m[2]){var two=dg.length>=4&&/^(0\d|1[0246]|20|24)/.test(dg);dia='M'+(+dg.slice(0,two?2:1));len=dg.slice(two?2:1)}
    else{dia=dg[0]+','+dg[1];len=dg.slice(2);if(len.length===2&&len[1]==='5'&&+len[0]>=6)len=len[0]+','+len[1];out.push('AUTO ATARRAXANTE')}
    out.push(dia+' X '+(+len.replace(',','.')+'').replace('.',',')+'MM');
    var rp=/RP/.test(suf);suf=suf.replace('RP','');if(!m[2]&&suf[0]==='A'&&suf.length>2)suf=suf.slice(1);
    var hd=['PA','CI','ES','RE','SC','A','B'].filter(function(h){return suf.indexOf(h)===0&&FXM[suf.slice(h.length)]})[0]||(suf==='AE'||/^AE/.test(suf)?'ES':'');
    if(/^AE/.test(suf)){hd='ES';suf=suf.slice(2)}else if(hd)suf=suf.slice(hd.length);
    if(hd)out.push(FXC[hd]);if(rp)out.push('ROSCA PARCIAL');if(FXM[suf])out.push(FXM[suf]);
    return out.join(' ')}
  function ivSxList(){if(ivSx&&ivSx.ix===ivIndex())return ivSx.L;var seen={},L=[];
    [ivIndex(),IVP,state.px||{},state.ct||{},state.inf||{},IVBR||{}].forEach(function(o){Object.keys(o).forEach(function(c){if(seen[c]||!c||c===SC)return;seen[c]=1;var i=ivInfo(c);L.push({c:c,d:i.d,n:ivNorm(c)+' '+ivHay(i.d+' '+ivFix(c)),f:ivNorm(String(i.d).split(/\s+/)[0]),sd:i.sd,un:i.un})})});
    ivSx={ix:ivIndex(),L:L};return L}
  /* Cada pedaço digitado tem que aparecer no código/descritivo, sem número colado antes ("5X25" não acha "15X25") */
  function ivHas(n,t){var i=-1,e=/\d$/.test(t);while((i=n.indexOf(t,i+1))>=0){if((!/\d/.test(t[0])||i===0||!/\d/.test(n[i-1]))&&(!e||!/^\.?\d/.test(n.slice(i+t.length))))return true}return false}
  function ivBusca(q,lim){var T=ivDim(q,1).split(/\s+/).map(ivNorm).filter(Boolean);if(!T.length)return [];
    var c0=ivNorm(q),t0=T[0],st=function(x){return x.f&&(x.f.indexOf(t0)===0||IVSIN[x.f.replace(/[.(),\/]+$/,'')]===t0)?1:0},mb=function(x){return T.some(function(t){return /^\d/.test(t)&&ivHas(x.n,'M'+t)})?1:0};
    return ivSxList().filter(function(x){return T.every(function(t){return ivHas(x.n,t)})}).sort(function(a,b){return (b.c===c0)-(a.c===c0)||st(b)-st(a)||mb(b)-mb(a)||(b.sd!=null)-(a.sd!=null)||a.d.length-b.d.length}).slice(0,lim||8)}
  /* "1.299 + 722 + 10.048" → 12069 (ponto de milhar) */
  function ivSoma(s){var p=String(s||'').split('+'),t=0,ok=false;for(var j=0;j<p.length;j++){var x=p[j].trim();if(!x)continue;x=x.replace(/\.(?=\d{3}(?!\d))/g,'');var v=ivNum(x);if(v==null||isNaN(v)||v<0)return NaN;t+=v;ok=true}return ok?t:null}
  function ivFast(d,n0){
    ivClose();var N=IVZ[d.e],w=document.createElement('div');w.className='cf iv-w ivf';ivFw=w;
    var st={},tq=null;
    function key(){return d.e+'|G'+st.n}
    function load(n){st={n:n,t:'',c:null,q:'',e:''};var r=ivZr(ivHist(),d.e+'|G'+n);if(r&&!r.vz){st.c=r.sc?null:r.cod;st.t=r.sc?r.dt||'':'';st.q=r.qt!=null?String(r.qt):'';st.e=r.fa||'';st.ds=!!r.ds}if(!st.e)st.e='R'+d.r+d.a+'G'+p2(n);st.old=r}
    function pos(){return gEnd(d.r,d.a,st.n)}
    function endE(){return String(st.e||'').toUpperCase().replace(/\s+/g,'')}
    function fit(){var v=window.visualViewport;if(!v)return;w.style.top=v.offsetTop+'px';w.style.height=v.height+'px';w.style.bottom='auto'}
    function sugHtml(){if(st.c){var i=ivInfo(st.c);return '<div class="ivf-sel"><div><b>'+esc(st.c)+'</b><small>'+esc(core(i.d)||tl('Sem descritivo'))+'</small></div><button type="button" class="btn-ghost-s" data-ivf-tr>'+esc(tl('Trocar'))+'</button></div>'}
      var R=ivBusca(st.t);if(!st.t.trim())return '<p class="ivf-hint">'+esc(tl('Digite a medida ou parte do descritivo. Ex.: M5x25'))+'</p>';
      /* caio 23/12: código sem saldo/galão não vem na lista; pergunta ao Protheus na hora */
      if(!R.length){var cq=ivNorm(st.t);if(/^[A-Z0-9.\-]{5,}$/.test(cq)&&/\d/.test(cq)&&!ivMiss[cq]){ivMiss[cq]=1;ivRpc({p_codigos:[cq]}).then(function(a){if(a&&a.length){ivPut(a);ivSx=null}if(ivNorm(st.t)===cq)sug()}).catch(function(){if(ivNorm(st.t)===cq)sug()});return '<p class="ivf-hint">'+esc(tl('Procurando no Protheus…'))+'</p>'}}
      if(!R.length)return '<p class="ivf-hint">'+esc(tl('Nenhum código encontrado. Pode salvar assim: fica como "código a identificar".'))+'</p>';
      return R.map(function(x){return '<button type="button" class="ivf-op" data-ivf-c="'+esc(x.c)+'"><b>'+esc(x.c)+'</b><small>'+esc(core(x.d)||'')+'</small>'+(x.sd!=null?'<em>'+esc(tl('Protheus: {0} {1}',ivF(x.sd),x.un))+'</em>':'')+'</button>'}).join('')}
    function qInfo(){var v=ivSoma(st.q);if(v==null)return '';if(isNaN(v))return '<span class="iv-err">'+esc(tl('Quantidade inválida'))+'</span>';return /\+/.test(st.q)?esc(tl('Total: {0}',ivF(v))):''}
    function paint(foco){
      var un=st.c?ivInfo(st.c).un:'UN';
      w.innerHTML='<form class="cf-box ivf-b" role="dialog" aria-modal="true" aria-labelledby="ivf-g" autocomplete="off" novalidate>'
        +'<div class="ivf-hd"><div><p class="iv-k">R'+esc(d.r)+' · '+esc(andar(d))+' · '+esc(tl('{0} de {1}',st.n,N))+'</p><h3 class="iv-c" id="ivf-g">G'+p2(st.n)+(st.old?' <span class="ivf-ok">'+esc(tl(st.old.vz?'vazio':'já contado'))+'</span>':'')+'</h3></div><button type="button" class="iv-x" data-x aria-label="'+esc(tl('Fechar'))+'">✕</button></div>'
        +'<label class="iv-f"><span class="iv-l">'+esc(tl('O que está escrito na caixa'))+'</span><span class="ivf-r"><input id="ivf-t" type="text" autocapitalize="characters" autocorrect="off" spellcheck="false" enterkeyhint="next" value="'+esc(st.c||st.t)+'" placeholder="'+esc(tl('Ex.: M5x25 ou o código'))+'">'+(ivHasCam?'<button type="button" class="btn-ghost-s ivf-cam" data-ivf-cam aria-label="'+esc(tl('Ler Data Matrix com a câmera'))+'">'+CAM+'</button>':'')+'</span></label>'
        +ivDsB(st.ds)+'<div class="ivf-s" id="ivf-s">'+sugHtml()+'</div>'
        +'<label class="iv-f"><span class="iv-l">'+esc(tl('Quantidade ({0})',un))+' <i class="ivf-tot" id="ivf-tot">'+qInfo()+'</i></span><span class="ivf-r"><input id="ivf-q" type="text" inputmode="decimal" enterkeyhint="done" value="'+esc(st.q)+'" placeholder="0"><button type="button" class="btn-ghost-s ivf-plus" data-ivf-plus aria-label="'+esc(tl('Somar outro saco'))+'">+</button></span></label>'
        +'<label class="iv-f"><span class="iv-l">'+esc(tl('Endereço (opcional)'))+'</span><span class="ivf-r"><input id="ivf-e" class="ivf-e" type="text" autocapitalize="characters" autocorrect="off" spellcheck="false" enterkeyhint="done" value="'+esc(st.e)+'" placeholder="'+esc(tl('ex.: R14A1C01EP01'))+'"></span></label>'
        +'<div class="iv-f"><span class="iv-l">'+esc(tl('Imprimir etiqueta'))+'</span><div class="et-bar ivf-et" role="group"><button type="button" class="et-bt" data-ivf-et="p"'+(st.c?'':' disabled')+'>'+IPRN+'<span>'+esc(tl('Do código'))+'</span></button><button type="button" class="et-bt" data-ivf-et="e">'+IPRN+'<span>'+esc(tl('Do endereço'))+'</span></button></div></div>'
        +'<div class="ivf-a"><button type="button" class="btn-ghost" data-ivf-vz>'+esc(tl('Vazio'))+'</button><button type="submit" class="btn">'+esc(tl(st.n<N?'Salvar e próximo':'Salvar'))+'</button></div>'
        +'<div class="ivf-nav"><button type="button" class="btn-link" data-ivf-go="-1"'+(st.n<=1?' disabled':'')+'>← '+esc(tl('Anterior'))+'</button><button type="button" class="btn-link" data-ivf-go="1"'+(st.n>=N?' disabled':'')+'>'+esc(tl('Pular'))+' →</button></div>'
        +'</form>';
      var f=$(foco||((st.c||st.t)?'ivf-q':'ivf-t'));if(f){f.focus();try{var L=f.value.length;f.setSelectionRange(L,L)}catch(e){}}}
    function sug(){var s=$('ivf-s');if(s)s.innerHTML=sugHtml()}
    function go(n){if(n<1||n>N)return;load(n);paint()}
    function salvar(vz){
      var qt=vz?0:ivSoma(st.q),txt=String(st.t||'').trim();
      if(!vz){if(!st.c&&!txt){toast(tl('Digite o que está escrito na caixa.'));$('ivf-t').focus();return}
        if(qt==null||isNaN(qt)){toast(tl('Digite a quantidade.'));$('ivf-q').focus();return}}
      var i=st.c?ivInfo(st.c):null,k=key();
      var rec={id:ivId(),t:Date.now(),end:k,pk:k,lb:'R'+d.r+' '+d.a+' G'+p2(st.n),r:d.r,m:'q',qt:qt,un:i?i.un:'UN',ea:endE()||pos()};if(endE())rec.fa=endE();
      if(vz){rec.cod='#VAZIO';rec.vz=1}else if(st.c){rec.cod=st.c;rec.sd=i.sd}else{rec.cod='#'+ivNorm(txt).slice(0,60);rec.sc=1;rec.dt=txt.slice(0,120)}
      if(st.ds&&!vz)rec.ds=1;
      ivAdd(rec);
      if(st.n<N){load(st.n+1);paint('ivf-t')}else fim()}
    function fim(){ivFw=null;w.remove();removeEventListener('resize',fit);if(window.visualViewport){visualViewport.removeEventListener('resize',fit);visualViewport.removeEventListener('scroll',fit)}document.removeEventListener('keydown',esc0);invRender()}
    function esc0(e){if(e.key==='Escape')fim()}
    w.addEventListener('input',function(e){var t=e.target;
      if(t.id==='ivf-t'){st.t=t.value;if(st.c&&t.value!==st.c)st.c=null;clearTimeout(tq);tq=setTimeout(sug,110)}
      else if(t.id==='ivf-q'){st.q=t.value;var x=$('ivf-tot');if(x)x.innerHTML=qInfo()}
      else if(t.id==='ivf-e')st.e=t.value;
      var bp=w.querySelector('[data-ivf-et="p"]');if(bp)bp.disabled=!st.c});
    w.addEventListener('keydown',function(e){if(e.key==='Enter'&&e.target.id==='ivf-t'){e.preventDefault();var R=!st.c&&ivBusca(st.t);if(R&&R.length===1){st.c=R[0].c;sug()}$('ivf-q').focus()}});
    w.addEventListener('submit',function(e){e.preventDefault();salvar(false)});
    /* pointerdown + preventDefault: tocar nos botões não tira o foco do campo (o teclado não fecha e a tela não pula) */
    w.addEventListener('pointerdown',function(e){var b=e.target.closest('[data-ivds],[data-ivf-c],[data-ivf-plus],[data-ivf-tr]');if(b)e.preventDefault()});
    w.addEventListener('click',function(e){if(e.target===w||e.target.closest('[data-x]')){fim();return}
      var b=e.target.closest('button');if(!b||b.disabled)return;
      if(b.dataset.ivfC){st.c=b.dataset.ivfC;st.t='';var ti=$('ivf-t');if(ti)ti.value=st.c;sug();var qi=$('ivf-q');if(qi)qi.focus();paintUn();var bp=w.querySelector('[data-ivf-et="p"]');if(bp)bp.disabled=false;return}
      if(b.hasAttribute('data-ivds')){st.ds=!st.ds;ivDsT(b,st.ds);return}
      if(b.hasAttribute('data-ivf-tr')){st.c=null;st.t='';paint('ivf-t');return}
      if(b.hasAttribute('data-ivf-plus')){var q=$('ivf-q');st.q=(st.q.trim()?st.q.replace(/\s*\+\s*$/,'')+' + ':'');q.value=st.q;q.focus();try{q.setSelectionRange(q.value.length,q.value.length)}catch(x){}return}
      if(b.hasAttribute('data-ivf-vz')){salvar(true);return}
      /* Etiqueta abre por cima da contagem; ao fechar, volta para o mesmo galão */
      if(b.dataset.ivfEt==='p'&&st.c){var ii=ivInfo(st.c);etOpen('p',st.c,ii.d||null,ii.p?ii.p/1000:null,[]);return}
      if(b.dataset.ivfEt==='e'){etOpen('e',null,null,null,[endE()||pos()]);return}
      if(b.dataset.ivfGo){go(st.n+ +b.dataset.ivfGo);return}
      if(b.hasAttribute('data-ivf-cam')){ivCam(function(t){var x=ivParse(t);if(!x||x.end)return;var c=x.c;if(ivInfo(c).ok){st.c=c;st.t=''}else{st.c=null;st.t=c}paint('ivf-q')});return}});
    function paintUn(){var l=w.querySelector('#ivf-q');if(!l)return;var sp=l.closest('.iv-f').querySelector('.iv-l');if(sp)sp.firstChild.nodeValue=tl('Quantidade ({0})',st.c?ivInfo(st.c).un:'UN')+' '}
    document.addEventListener('keydown',esc0);addEventListener('resize',fit);if(window.visualViewport){visualViewport.addEventListener('resize',fit);visualViewport.addEventListener('scroll',fit)}
    document.body.appendChild(w);ivLock();fit();load(n0);paint();
  }

  /* ---------- Câmera (ZXing, só no clique; mesmo leitor da calculadora Bombcal) ---------- */
  var zxP=null;
  function ivZx(){if(window.ZXingBrowser)return Promise.resolve(window.ZXingBrowser);
    if(!zxP)zxP=new Promise(function(res,rej){var s=document.createElement('script');s.src=new URL('vendor/zxing-browser.min.js',location.href).href;s.onload=function(){window.ZXingBrowser?res(window.ZXingBrowser):rej(0)};s.onerror=function(){zxP=null;rej(0)};document.head.appendChild(s)});
    return zxP}
  function ivCam(cb){
    var w=document.createElement('div');w.className='cf iv-camw';
    w.innerHTML='<div class="cf-box iv-cb" role="dialog" aria-modal="true" aria-label="'+esc(tl('Ler Data Matrix'))+'"><div class="iv-hd"><div><p class="iv-k">'+esc(tl('Câmera'))+'</p><h3 class="iv-c">'+esc(tl('Aponte para o Data Matrix do produto'))+'</h3></div><button type="button" class="iv-x" data-x aria-label="'+esc(tl('Fechar'))+'">✕</button></div><div class="iv-vid"><video muted playsinline></video><i aria-hidden="true"></i></div><p class="iv-note" id="iv-cmsg">'+esc(tl('Abrindo a câmera…'))+'</p></div>';
    document.body.appendChild(w);var v=w.querySelector('video'),ctl=null,done=false;
    function stop(){try{ctl&&ctl.stop()}catch(e){}var s=v.srcObject;if(s&&s.getTracks)s.getTracks().forEach(function(t){t.stop()});v.srcObject=null}
    function fim(){done=true;stop();w.remove()}
    w.addEventListener('click',function(e){if(e.target===w||e.target.closest('[data-x]'))fim()});
    ivZx().then(function(ZX){if(done)return;var hints=new Map();hints.set(ZX.DecodeHintType&&ZX.DecodeHintType.POSSIBLE_FORMATS!=null?ZX.DecodeHintType.POSSIBLE_FORMATS:2,[ZX.BarcodeFormat.DATA_MATRIX,ZX.BarcodeFormat.QR_CODE]);
      var rd=new ZX.BrowserMultiFormatReader(hints,{delayBetweenScanAttempts:160,delayBetweenScanSuccess:500});
      return rd.decodeFromConstraints({audio:false,video:{facingMode:{ideal:'environment'},width:{ideal:1280},height:{ideal:720}}},v,function(r){if(r&&!done){var t=r.getText();fim();(cb||ivGo)(t)}}).then(function(c){ctl=c;if(done){stop();return}var m=$('iv-cmsg');if(m)m.textContent=tl('Segure o código dentro do quadro.')})
    }).catch(function(e){var m=$('iv-cmsg');if(m)m.textContent=tl(e&&e.name==='NotAllowedError'?'Permissão da câmera negada. Libere nas configurações do navegador.':'Não consegui abrir a câmera. Use o leitor ou digite o código.')});
  }

  /* ---------- Planilhas ---------- */
  function ivXlsx(nome,titulo,sub,linhas){
    return loadXJ().then(function(EX){
      var C={ink:'FF14181B',mut:'FF5A6267',line:'FFD9DDD7',band:'FFF6F7F4',acc:'FFE0560F',ok:['FFDCF3E4','FF15803D'],dv:['FFFDE2E1','FFB91C1C'],cf:['FFE5E7EB','FF14181B'],ct:['FFEFF6F1','FF1D7A4A'],todo:['FFEFF1F2','FF4B5358']};
      var wb=new EX.Workbook();wb.creator='Stoq · Inventário';wb.created=new Date();
      var ws=wb.addWorksheet(nome,{views:[{state:'frozen',ySplit:4,showGridLines:false}],pageSetup:{orientation:'landscape',paperSize:9,fitToPage:true,fitToWidth:1,fitToHeight:0,margins:{left:.3,right:.3,top:.4,bottom:.5,header:.2,footer:.2}}});
      ws.headerFooter.oddFooter='&L&8'+nome+'&R&8'+tl('Página &P de &N');
      var H=['Endereço','Endereço completo','Código','Descritivo','Un','Peso unit. (kg)','Recipiente','Peso bruto (kg)','Contado','Saldo Protheus','Diferença','Dif. %','Situação','Data','Contagens','Em desuso'];
      ws.columns=[14,30,22,44,6,12,15,12,11,12,11,9,18,16,10,12].map(function(w){return {width:w}});
      var L=H.length;ws.mergeCells(1,1,1,L);var t=ws.getCell('A1');t.value=titulo;t.font={name:'Calibri',size:22,bold:true,color:{argb:C.ink}};ws.getRow(1).height=36;
      ws.mergeCells(2,1,2,L);var s=ws.getCell('A2');s.value=sub;s.font={name:'Calibri',size:11,color:{argb:C.mut}};ws.getRow(2).height=20;
      ws.getRow(3).height=5;for(var j=1;j<=L;j++)ws.getCell(3,j).border={top:{style:'thick',color:{argb:C.acc}}};
      var hr=ws.getRow(4);hr.values=H.map(function(x){return tl(x)});hr.height=28;
      hr.eachCell(function(cl,j){cl.font={name:'Calibri',size:11,bold:true,color:{argb:'FFFFFFFF'}};cl.fill={type:'pattern',pattern:'solid',fgColor:{argb:C.ink}};cl.alignment={vertical:'middle',horizontal:j>=6&&j<=12&&j!==7?'right':'left',wrapText:true}});
      linhas.forEach(function(l,n){var r=ws.addRow([l.e,l.fa,l.c,l.ds?'xxxxxMATERIAL EM DESUSO '+(l.d||''):l.d,l.un,l.pu,l.ta,l.br,l.qt,l.sd,l.df,l.pc,tl(l.sl),l.t?new Date(l.t-new Date(l.t).getTimezoneOffset()*60000):null,l.n||null,l.ds?tl('Sim'):'']);r.height=18;
        r.eachCell({includeEmpty:true},function(cl,j){cl.font={name:'Calibri',size:11,color:{argb:C.ink}};cl.alignment={vertical:'middle',horizontal:j>=6&&j<=12&&j!==7?'right':j===15?'center':'left'};
          if(n%2)cl.fill={type:'pattern',pattern:'solid',fgColor:{argb:C.band}};cl.border={bottom:{style:'hair',color:{argb:C.line}}}});
        r.getCell(6).numFmt='0.000##';r.getCell(8).numFmt='0.000';r.getCell(9).numFmt='#,##0.###';r.getCell(10).numFmt='#,##0.###';r.getCell(11).numFmt='+#,##0.###;-#,##0.###;0';r.getCell(12).numFmt='+0.0%;-0.0%;0%';r.getCell(14).numFmt='dd/mm/yyyy hh:mm';
        r.getCell(2).font={name:'Consolas',size:10,color:{argb:C.ink}};r.getCell(3).font={name:'Consolas',size:10.5,bold:true,color:{argb:C.ink}};
        var k=C[l.k]||C.todo,sc=r.getCell(13);sc.fill={type:'pattern',pattern:'solid',fgColor:{argb:k[0]}};sc.font={name:'Calibri',size:11,bold:true,color:{argb:k[1]}};
        if(l.ds){r.getCell(4).font=r.getCell(16).font={name:'Calibri',size:11,bold:true,color:{argb:C.dv[1]}}}
        if(l.k==='dv'||l.k==='cf')r.getCell(11).font={name:'Calibri',size:11,bold:true,color:{argb:C.dv[1]}}});
      ws.autoFilter={from:{row:4,column:1},to:{row:4,column:L}};
      return wb.xlsx.writeBuffer();
    }).then(function(buf){baixar(nome.replace(/[^\w\-. ]+/g,'')+'.xlsx',new Blob([buf],{type:'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'}))});
  }
  var IVSL={todo:'Não contado',ct:'Contado',ok:'Confere',dv:'Divergente',cf:'Divergência confirmada'};
  function ivLinha(c,eLb,x,n,H,code){var i=ivInfo(c),k=x?(code?code.s:'ct'):'todo',o={e:eLb,fa:x&&x.fa?x.fa:x&&x.ea?x.ea:ivAdr(c,x?x.end:null).join(', '),c:c,d:core(i.d||''),un:i.un,pu:i.p?i.p/1000:null,sd:i.sd,k:k,sl:IVSL[k]};
    if(x){o.pu=x.pu?x.pu/1000:o.pu;o.ta=x.m==='p'?tl(taraDe(x.ta).n):'';o.br=x.m==='p'?x.br:null;o.qt=x.qt;o.q=x.q;o.t=x.t;o.n=n;o.ds=!!x.ds;
      var tot=code?code.q:x.qt,df=i.sd==null?null:tot-i.sd;if(code&&code.dn<code.N)df=null;
      if(df!=null){o.df=df;o.pc=i.sd?df/i.sd:null}}
    return o}
  function ivExpRua(){
    var d=ivD(ivSel);if(!d)return;var R=ivLinhasRua(d.r,d.ld?null:ivSel),r=d.r,linhas=R.linhas,cont=R.cont,dv=R.dv,an=d.ld?'':' '+d.a;
    var dt=new Date(),hoje=p2(dt.getDate())+'/'+p2(dt.getMonth()+1)+'/'+dt.getFullYear();
    ivXlsx('Inventario R'+r+an+' '+hoje.replace(/\//g,'-'),tl('Inventário · Rua {0}',r)+an,tl('{0} linhas · {1} contadas · {2} com diferença · gerado em {3}',linhas.length,cont,dv,hoje),linhas).catch(function(e){toast((e&&e.user)||'Não consegui gerar a planilha.')});
  }
  /* caio 30/12: só = id do andar (ex. R02A2): a planilha traz só aquele andar; A1 e A2 são materiais diferentes */
  function ivLinhasRua(r,so){
    var H=ivHist(),linhas=[],cont=0,dv=0,cache={},pa=so?'R'+r+ivD(so).a:'R'+r;
    function code(c){return cache[c]||(cache[c]=ivCode(c,H))}
    ivIds().filter(function(id){return ivD(id).r===r&&(!so||id===so)}).forEach(function(id){var x=ivD(id);
      if(x.z){nums(x,'G').forEach(function(n){var z=ivZr(H,x.e+'|G'+n),e='R'+x.r+' '+x.a+' G'+p2(n);
        if(!z){linhas.push({e:e,fa:gEnd(x.r,x.a,n),c:'',d:'',k:'todo',sl:IVSL.todo});return}cont++;
        var i=z.sc||z.vz?null:ivInfo(z.cod),o={e:e,fa:z.fa||gEnd(x.r,x.a,n),c:z.sc||z.vz?'':z.cod,d:z.vz?tl('Vazio'):z.sc?tl('A identificar: {0}',z.dt):core(i.d||''),un:z.un,qt:z.qt,sd:i?i.sd:null,t:z.t,k:'ct',sl:IVSL.ct,ds:!!z.ds};
        if(i&&i.sd!=null){o.df=z.qt-i.sd;o.pc=i.sd?o.df/i.sd:null}linhas.push(o)});return}kinds(x).forEach(function(k){nums(x,k).forEach(function(n){
      ivCodes(x,k,n).forEach(function(c){var h=H[c+'@'+x.e+'|'+k+n],l=h&&h[h.length-1],cd=l?code(c):null;if(l){cont++;if(cd.s==='dv'||cd.s==='cf')dv++}
        var o=ivLinha(c,'R'+x.r+' '+x.a+' '+k+p2(n),l,h&&h.length,H,cd);o.fa=l&&l.fa?l.fa:k==='G'&&x.a==='A2'&&/^(09|1[0-6])$/.test(String(x.r))?gEnd(x.r,x.a,n):addrs(c,x).join(', ');linhas.push(o)})})})});
    /* Prateleiras desta rua contadas (endereço do Painel) */
    Object.keys(H).forEach(function(key){var p=key.split('@'),e=p[1]||'';if(e.indexOf('AD|'+pa)!==0)return;var h=H[key],l=h[h.length-1];cont++;linhas.push(ivLinha(p[0],e.slice(3),l,h.length,H,code(p[0])))});
    /* Avulsos lidos nesta rua (endereço digitado começa com R{rua}) */
    var la={},na={};ivAtivos().forEach(function(x){if(x.end==='AV'&&x.ea&&(x.ea.indexOf(pa)===0||(so&&x.ea==='R'+r))){var g=ivAvG(x);la[g]=x;na[g]=(na[g]||0)+1}});
    Object.keys(la).sort().forEach(function(g){var x=la[g];cont++;linhas.push(ivLinha(x.cod,tl('Avulso'),x,na[g],H,null))});
    return {linhas:linhas,cont:cont,dv:dv};
  }
  function ivExpAv(){
    var H=ivHist(),last={},n={};ivAtivos().forEach(function(x){if(x.end==='AV'){var g=ivAvG(x);last[g]=x;n[g]=(n[g]||0)+1}});
    var cs=Object.keys(last).sort();if(!cs.length)return;var dv=0;
    var linhas=cs.map(function(g){var x=last[g],c=x.cod,i=ivInfo(c),o=ivLinha(c,tl('Avulso'),x,n[g],H,null);if(i.sd!=null){var tol=ivTol(i.un,i.sd);o.k=Math.abs(x.qt-i.sd)<=tol?'ok':'dv';o.sl=IVSL[o.k];if(o.k==='dv')dv++}return o});
    var dt=new Date(),hoje=p2(dt.getDate())+'/'+p2(dt.getMonth()+1)+'/'+dt.getFullYear();
    ivXlsx('Inventario avulso '+hoje.replace(/\//g,'-'),tl('Inventário avulso'),tl('{0} códigos · {1} com diferença · gerado em {2}',cs.length,dv,hoje),linhas).catch(function(e){toast((e&&e.user)||'Não consegui gerar a planilha.')});
  }

  /* ===== Aba Etiquetas do Inventário (caio 23/12): galões de uma rua (do/até, com código, sem código, vazio) ou lista de códigos ===== */
  /* Lista digitada: um campo + Incluir (aceita colar vários de uma vez), grade com remover */
  function ieLst(){return IE.t==='e'?IE.ends:IE.cods}
  function ieAdd(v){var L=ieLst(),n=0;String(v||'').toUpperCase().split(/[\s,;]+/).forEach(function(c){if(c&&L.indexOf(c)<0){L.push(c);n++}});return n}
  var IE={t:'p',m:'ru',ends:[],id:null,k:null,de:1,ate:0,inc:{c:1,s:1,v:1},cods:[]};
  function ieNum(n){return typeof n==='number'?n:parseInt(n,10)||0}
  function ieRua(){var L=ivIds();if(!IE.id||!ivD(IE.id))IE.id=ivSel&&ivD(ivSel)?ivSel:L[0];var d=ivD(IE.id),ks=ivKs(d);if(ks.indexOf(IE.k)<0)IE.k=ks[0];return d}
  function ieMax(d){var L=nums(d,IE.k);return L.length?ieNum(L[L.length-1]):0}
  function iePrd(c,pos){var i=ivInfo(c);return {t:'p',c:c,d:i.d||'',p:i.p?i.p/1000:null,pos:pos,nd:!i.d}}
  function ieItens(all){var out=[],inc=all?{c:1,s:1,v:1}:IE.inc;
    var E=IE.t==='e';
    if(IE.m==='cd')return ieLst().map(function(c){return E?{t:'e',e:c,pos:''}:iePrd(c,'')});
    var d=ieRua(),H=d.z?ivHist():null,de=Math.min(IE.de,IE.ate),ate=Math.max(IE.de,IE.ate);
    nums(d,IE.k).forEach(function(n){var v=ieNum(n);if(v<de||v>ate)return;var pos='R'+d.r+d.a+IE.k+p2(n),it=((gal(d,IE.k,n)||{}).i)||[],cs=ivCodes(d,IE.k,n),sc={t:'s',e:pos,s:SC,pos:pos,k:'s'};
      /* R12–R14 A1 (sem código no sistema): vale o código da última contagem */
      if(d.z){var zr=ivZr(H,d.e+'|'+IE.k+n);if(zr&&zr.cod&&zr.cod!==SC)cs=[zr.cod];else{if(inc.s)out.push(sc);return}}
      if(cs.length){if(inc.c)cs.forEach(function(c){var x=iePrd(c,pos);x.k='c';out.push(x)});return}
      if(it.some(function(x){return x.c===SC})){if(inc.s)out.push(sc)}else if(inc.v)out.push({t:'s',e:pos,s:'VAZIO',pos:pos,k:'v'})});
    /* Galões além do último cadastrado (caio 23/12): saem como VAZIO, sem precisar criar no sistema */
    if(inc.v)for(var g=Math.max(de,ieMax(d)+1);g<=Math.min(ate,ieMax(d)+2000);g++){var pz='R'+d.r+d.a+IE.k+p2(g);out.push({t:'s',e:pz,s:'VAZIO',pos:pz,k:'v'})}
    /* Etiqueta de endereço: uma por galão, com o endereço dele (o filtro escolhe quais galões) */
    if(E){var sn={};out=out.filter(function(x){if(sn[x.pos])return false;sn[x.pos]=1;return true}).map(function(x){return {t:'e',e:x.pos,pos:x.pos,k:x.k}})}
    return out}
  function ivEtRender(){var w=$('iv-et'),E=IE.t==='e',tp='<div class="seg seg2 ie-tp" role="tablist" aria-label="'+esc(tl('Tipo de etiqueta'))+'"><button type="button" role="tab" data-iet="p" aria-selected="'+!E+'" aria-pressed="'+!E+'">'+TL('Etiqueta de código')+'</button><button type="button" role="tab" data-iet="e" aria-selected="'+E+'" aria-pressed="'+E+'">'+TL('Etiqueta de endereço')+'</button></div>'
      ,fm='<section class="panel ie-f"><div class="seg seg2 ie-m" role="group" aria-label="'+esc(tl('De onde'))+'"><button type="button" data-iem="ru" aria-pressed="'+(IE.m==='ru')+'">'+TL('Galões da rua')+'</button><button type="button" data-iem="cd" aria-pressed="'+(IE.m==='cd')+'">'+TL(E?'Lista de endereços':'Lista de códigos')+'</button></div>';
    if(IE.m==='ru'){if(!ids().length){w.innerHTML=tp+'<div class="ie">'+fm+'<p class="empty">'+TL('Carregando as ruas…')+'</p></section></div>';return}
      var d=ieRua(),mx=ieMax(d),ks=ivKs(d),ruas={};if(!IE.ate)IE.ate=mx;if(IE.de<1)IE.de=1;
      ivIds().forEach(function(id){var x=ivD(id);(ruas[x.r]||(ruas[x.r]=[])).push(id)});
      var ands=ruas[d.r];
      fm+='<div class="iv-f"><span class="iv-l">'+TL('Rua')+'</span><div class="ie-ch" role="group">'+Object.keys(ruas).sort(function(a,b){return a-b}).map(function(r){return '<button type="button" data-ier="'+r+'" aria-pressed="'+(d.r===r)+'">'+r+'</button>'}).join('')+'</div></div>'
        +((ands.length>1||ks.length>1)?'<div class="ie-2">'+(ands.length>1?'<div class="iv-f"><span class="iv-l">'+TL('Andar')+'</span><div class="seg seg2" role="group">'+ands.map(function(id){return '<button type="button" data-iea="'+id+'" aria-pressed="'+(id===IE.id)+'">'+esc(andar(ivD(id)))+'</button>'}).join('')+'</div></div>':'')
          +(ks.length>1?'<div class="iv-f"><span class="iv-l">'+TL('Tipo')+'</span><div class="seg seg2" role="group">'+ks.map(function(k){return '<button type="button" data-iek="'+k+'" aria-pressed="'+(k===IE.k)+'">'+cap(kn(k,1))+'</button>'}).join('')+'</div></div>':'')+'</div>':'')
        +'<div class="iv-f"><div class="ie-lh"><span class="iv-l">'+TL('Galões')+'</span><button type="button" class="ie-all" data-ieall'+(IE.de===1&&IE.ate===mx?' hidden':'')+'>'+esc(tl('Rua inteira (1 a {0})',mx))+'</button></div><div class="ie-rg"><input id="ie-de" type="number" inputmode="numeric" min="1" value="'+IE.de+'" aria-label="'+esc(tl('Do galão'))+'"><span aria-hidden="true">até</span><input id="ie-ate" type="number" inputmode="numeric" min="1" max="9999" value="'+IE.ate+'" aria-label="'+esc(tl('Até o galão'))+'"></div></div>'
        +'<div class="iv-f"><span class="iv-l">'+TL('Imprimir os galões')+'</span><div class="ie-inc" id="ie-inc" role="group"></div></div>'}
    else fm+='<div class="iv-f"><label class="iv-l" for="ie-c">'+TL(E?'Endereço':'Código do produto')+'</label><form class="ie-add" id="ie-add" autocomplete="off"><input id="ie-c" type="text" autocapitalize="characters" spellcheck="false" enterkeyhint="done" placeholder="'+esc(tl(E?'ex.: R14A1C01EP01':'ex.: ITPC148N0114CV'))+'"><button class="btn" type="submit">'+TL('Incluir')+'</button></form><p class="ie-hint">'+esc(tl('Enter inclui na lista. Dá para colar vários de uma vez.'))+'</p></div>';
    w.innerHTML=tp+'<div class="ie">'+fm+'</section><section class="panel ie-r" id="ie-s" aria-live="polite"></section></div>';ieSum()}
  function ieSum(){var s=$('ie-s');if(!s)return;var L=ieItens(),inc=$('ie-inc'),all=document.querySelector('[data-ieall]');
    if(all)all.hidden=Math.min(IE.de,IE.ate)===1&&Math.max(IE.de,IE.ate)===ieMax(ivD(IE.id));
    if(inc){var n={c:0,s:0,v:0};ieItens(1).forEach(function(x){n[x.k]++});
      inc.innerHTML=[['c','Com código'],['s','Sem código'],['v','Vazio']].map(function(o){return '<button type="button" class="ie-t" data-iei="'+o[0]+'" data-k="'+o[0]+'" aria-pressed="'+!!IE.inc[o[0]]+'"'+(n[o[0]]?'':' disabled')+'><span class="ie-ck" aria-hidden="true"></span>'+TL(o[1])+'<small>'+n[o[0]]+'</small></button>'}).join('')}
    s.innerHTML='<div class="ie-hd"><p>'+esc(tl('Etiquetas a imprimir'))+' <b>'+L.length+'</b></p><button class="btn ie-go" type="button" id="ie-go"'+(L.length?'':' disabled')+'>'+IPRN+'<span>'+esc(tl('Imprimir'))+'</span></button></div>'
      +(L.length?(function(){var E=IE.t==='e',P=IE.m==='ru',sit=function(k){return k?'<i data-s="'+k+'">'+esc(k==='v'?'Vazio':k==='s'?'Sem código':'Com código')+'</i>':''};
        return '<div class="ie-tw"><table class="ie-tb"><thead><tr><th class="n">#</th>'+(P||E?'<th>'+esc(tl('Endereço'))+'</th>':'')+(E?'':'<th>'+esc(tl('Código'))+'</th><th class="ds">'+esc(tl('Descrição'))+'</th>')+(P?'<th>'+esc(tl('Situação'))+'</th>':'<th class="x"><button type="button" class="ie-clr" data-ieclr>'+esc(tl('Limpar'))+'</button></th>')+'</tr></thead><tbody>'
        +L.map(function(x,i){return '<tr><td class="n">'+(i+1)+'</td>'+(P||E?'<td class="m">'+esc(x.t==='e'?x.e:x.pos)+'</td>':'')+(E?'':'<td class="m b">'+(x.t==='p'?esc(x.c):'—')+'</td><td class="ds">'+(x.t==='p'?esc(x.nd?tl('sem descritivo'):core(x.d)):'')+'</td>')+(P?'<td>'+sit(x.k)+'</td>':'<td class="x"><button type="button" class="ie-del" data-iedel="'+i+'" aria-label="'+esc(tl('Remover'))+'">✕</button></td>')+'</tr>'}).join('')+'</tbody></table></div>'})():'<p class="ie-0">'+esc(tl(IE.m==='cd'?(IE.t==='e'?'Nenhum endereço incluído.':'Nenhum código incluído.'):'Nenhum galão nesse intervalo.'))+'</p>')}
  function ieGo(){var L=ieItens();if(!L.length)return;var d=IE.m==='ru'?ivD(IE.id):null;
    etOpen('l',null,null,null,[],{nome:d?'R'+d.r+d.a+' '+IE.k+p2(Math.min(IE.de,IE.ate))+'–'+IE.k+p2(Math.max(IE.de,IE.ate)):tl(IE.t==='e'?'{0} endereços':'{0} códigos',L.length),its:L})}

  if(vinv){
    vinv.addEventListener('input',function(e){var t=e.target;if(t.id==='ie-c'){if(/[\s,;]/.test(t.value.trim())&&ieAdd(t.value)){t.value='';ieSum()}}else if(t.id==='ie-de'||t.id==='ie-ate'){var v=parseInt(t.value,10);if(v>0){IE[t.id==='ie-de'?'de':'ate']=v;ieSum()}}});
    vinv.addEventListener('submit',function(e){if(e.target.id!=='ie-add')return;e.preventDefault();var f=$('ie-c');ieAdd(f.value);f.value='';f.focus();ieSum()});
    vinv.addEventListener('change',function(e){if(e.target.id==='ie-r'){IE.id=e.target.value;IE.de=1;IE.ate=0;ivEtRender()}});
    vinv.addEventListener('click',function(e){
      var b=e.target.closest('button');if(!b)return;
      if(b.dataset.iedel){ieLst().splice(+b.dataset.iedel,1);ieSum();return}
      if(b.hasAttribute('data-ieclr')){ieLst().length=0;ieSum();var f=$('ie-c');if(f)f.focus();return}
      if(b.dataset.iet){IE.t=b.dataset.iet;ivEtRender();return}
      if(b.dataset.iem){IE.m=b.dataset.iem;ivEtRender();return}
      if(b.dataset.ier){var a0=ivD(IE.id),want='R'+b.dataset.ier+(a0?a0.a:'A1');IE.id=ivD(want)?want:ivIds().filter(function(id){return ivD(id).r===b.dataset.ier})[0];IE.de=1;IE.ate=0;ivEtRender();return}
      if(b.dataset.iea){IE.id=b.dataset.iea;IE.de=1;IE.ate=0;ivEtRender();return}
      if(b.dataset.iek){IE.k=b.dataset.iek;IE.de=1;IE.ate=0;ivEtRender();return}
      if(b.hasAttribute('data-ieall')){IE.de=1;IE.ate=0;ivEtRender();return}
      if(b.dataset.iei){var k=b.dataset.iei;IE.inc[k]=IE.inc[k]?0:1;ieSum();return}
      if(b.id==='ie-go'){ieGo();return}
      if(b.dataset.ivarea){if(b.dataset.ivarea!==ivArea){ivAreaSet(b.dataset.ivarea,ivSub==='av'?'inv':null)}return}
      if(b.dataset.ivsub){if(b.dataset.ivsub!==ivSub)ivAreaSet(null,b.dataset.ivsub);if(b.dataset.ivsub==='av')ivAvNew();return}
      if(b.hasAttribute('data-ivnew')){ivAvNew();return}
      if(b.dataset.ivr){var cur=ivD(ivSel),want='R'+b.dataset.ivr+(cur?cur.a:'A1');ivSel=ivD(want)?want:ivIds().filter(function(id){return ivD(id).r===b.dataset.ivr})[0];ivF0='all';invRender();return}
      if(b.dataset.iva){ivSel=b.dataset.iva;invRender();return}
      if(b.dataset.ivk){ivK=b.dataset.ivk;ivF0='all';invRender();return}
      if(b.dataset.ivf){ivF0=b.dataset.ivf===ivF0?'all':b.dataset.ivf;invRender();return}
      if(b.dataset.ivp){var p=b.dataset.ivp.split('|'),d=ivD(ivSel),n=/^\d+$/.test(p[1])?+p[1]:p[1];if(d.z){ivFast(d,n);return}var cs=ivCodes(d,p[0],n);if(!cs.length){ivAsk(d,p[0],n);return}
        var H=ivHist(),key=d.e+'|'+p[0]+n,c0=cs.filter(function(c){return !H[c+'@'+key]})[0]||cs[0];
          /* galão com o código trocado (caio 29/12): reabre no código certo */
          var zl=H[c0+'@'+key],zx=zl&&zl[zl.length-1],zn=zx&&zx.tp&&H._pk[key]&&H._pk[key][zx.tp];if(zn&&cs.length===1){ivOpen(zx.tp,'AV',d.r,null,zn.ea||'',key,zn.ta,c0);return}
          ivOpen(c0,key,d.r,cs);return}
      if(b.dataset.ivo){ivOpen(b.dataset.ivo,'AV',null,null,b.dataset.ivoe||'');return}
      if(b.dataset.ivrm){var g=b.dataset.ivrm,c=g.split('|')[0];if(b.classList.contains('armed')){IV.del=IV.del||[];var dl=[];ivAtivos().forEach(function(x){if(x.end==='AV'&&ivAvG(x)===g){IV.del.push(x.id);dl.push(x.id)}});if(dl.length)(IV.pend=IV.pend||[]).push({id:ivId(),t:Date.now(),del:dl});ivSave();ivSync();invRender();toast(tl('{0} removido dos avulsos.',c));return}
        b.classList.add('armed');b.textContent=tl('Confirmar remoção');setTimeout(function(){if(b.isConnected){b.classList.remove('armed');b.textContent=tl('Remover')}},4000);return}
      if(b.id==='iv-cam'){ivCam();return}
      if(b.id==='iv-xr'){ivExpRua();return}
      if(b.id==='iv-xa'){ivExpAv();return}
          });
  }

  ruRender();
  setTab(tab);
})();

/* Rodapé legal: autoria, Termos, Privacidade (texto em public/legal do ScanLog) */
(function(){
  var C="<section id=\"termos\">\n<h2>Termos de Uso e Licen\u00e7a<\/h2>\n<p class=\"lg-v\">Vers\u00e3o 1.0 \u00b7 vigente desde 30/11/2026<\/p>\n<h3>1. Partes e objeto<\/h3>\n<p>Estes Termos regem o uso dos sistemas <b>ScanLog<\/b>, <b>Painel de Materiais<\/b> e <b>Stoq<\/b> (antes chamado Relat\u00f3rio) (em conjunto, o \u201cSistema\u201d), desenvolvidos e mantidos por <b>LCA Solutions<\/b>, nome de trabalho de <b>Caio Lucas Abreu Ven\u00e9o da Rocha<\/b>, pessoa f\u00edsica, autor do Sistema (\u201cTitular\u201d; contato: caio.lucas100@gmail.com) e disponibilizados \u00e0 empresa que contratou o desenvolvimento (\u201cCliente\u201d) e \u00e0s pessoas autorizadas por ela (\u201cUsu\u00e1rios\u201d). Ao acessar ou usar o Sistema, o Usu\u00e1rio declara que leu e concorda com estes Termos.<\/p>\n<h3>2. Autoria e propriedade intelectual<\/h3>\n<p>O Sistema, incluindo c\u00f3digo-fonte e c\u00f3digo-objeto, arquitetura, banco de dados (estrutura), telas, textos, \u00edcones, marcas, nomes \u201cScanLog\u201d e \u201cLCA Solutions\u201d, documenta\u00e7\u00e3o e vers\u00f5es futuras, \u00e9 obra intelectual de autoria e titularidade exclusiva da LCA Solutions, protegida pela Lei n\u00ba 9.609/1998 (Lei do Software), pela Lei n\u00ba 9.610/1998 (Direitos Autorais) e pela Lei n\u00ba 9.279/1996 (Propriedade Industrial). A prote\u00e7\u00e3o independe de registro (art. 2\u00ba, \u00a73\u00ba, Lei 9.609/1998). O hist\u00f3rico de vers\u00f5es do c\u00f3digo e os registros de publica\u00e7\u00e3o servem como prova de autoria e data.<\/p>\n<p>Nenhum direito de propriedade \u00e9 transferido ao Cliente ou aos Usu\u00e1rios. Cess\u00e3o de direitos s\u00f3 ocorre por instrumento escrito, espec\u00edfico e assinado pela LCA Solutions, com o respectivo pagamento.<\/p>\n<h3>3. Licen\u00e7a de uso<\/h3>\n<p>A LCA Solutions concede ao Cliente uma licen\u00e7a de uso <b>n\u00e3o exclusiva, intransfer\u00edvel, n\u00e3o sublicenci\u00e1vel e revog\u00e1vel<\/b>, limitada \u00e0s suas opera\u00e7\u00f5es internas, e <b>condicionada ao pagamento integral e em dia<\/b> dos valores combinados entre as partes. \u00c9 proibido, sem autoriza\u00e7\u00e3o escrita: copiar, reproduzir, modificar, adaptar, traduzir, descompilar ou fazer engenharia reversa; extrair o c\u00f3digo para criar sistema semelhante; ceder, vender, alugar ou disponibilizar o Sistema a terceiros; remover ou ocultar avisos de autoria e de direitos autorais. A viola\u00e7\u00e3o sujeita o infrator \u00e0s san\u00e7\u00f5es civis e penais da lei, inclusive as do art. 12 da Lei 9.609/1998.<\/p>\n<h3>4. Pagamento e inadimpl\u00eancia<\/h3>\n<p>A licen\u00e7a existe enquanto houver pagamento. Em caso de falta de pagamento, a LCA Solutions poder\u00e1, ap\u00f3s aviso pr\u00e9vio ao Cliente, suspender o acesso, atualiza\u00e7\u00f5es e suporte at\u00e9 a regulariza\u00e7\u00e3o, e cobrar os valores devidos com corre\u00e7\u00e3o monet\u00e1ria, juros de mora de 1% ao m\u00eas e multa nos termos da lei (C\u00f3digo Civil, arts. 389, 395 e 406). Mesmo com o acesso suspenso, os dados do Cliente continuam dele e podem ser entregues a ele mediante solicita\u00e7\u00e3o, conforme o item 6.<\/p>\n<h3>5. Responsabilidades<\/h3>\n<p>O Sistema \u00e9 uma ferramenta de apoio. Confer\u00eancia f\u00edsica, decis\u00f5es operacionais e a veracidade dos dados digitados ou importados (inclusive do ERP) s\u00e3o de responsabilidade do Cliente e dos Usu\u00e1rios. O Sistema depende de servi\u00e7os de terceiros (hospedagem, banco de dados em nuvem, navegador e aparelho do usu\u00e1rio) e pode ficar indispon\u00edvel por motivos alheios \u00e0 LCA Solutions. Na m\u00e1xima extens\u00e3o permitida em lei, a responsabilidade da LCA Solutions limita-se a danos diretos comprovados e ao valor efetivamente pago pelo Cliente nos 12 meses anteriores ao fato. Cada Usu\u00e1rio \u00e9 respons\u00e1vel por sua senha e pelo uso feito com sua conta.<\/p>\n<h3>6. Dados do Cliente<\/h3>\n<p>Os dados operacionais inseridos pelo Cliente (estoque, endere\u00e7os, c\u00f3digos, fotos de produtos, marca\u00e7\u00f5es) pertencem ao Cliente. A LCA Solutions os trata apenas para prestar o servi\u00e7o, conforme a Pol\u00edtica de Privacidade abaixo. O fato de os dados pertencerem ao Cliente n\u00e3o transfere a ele nenhum direito sobre o Sistema.<\/p>\n<h3>7. Altera\u00e7\u00f5es, preval\u00eancia e foro<\/h3>\n<p>Estes Termos podem ser atualizados; a vers\u00e3o vigente fica sempre nesta p\u00e1gina. Havendo contrato, proposta ou acordo escrito entre as partes, ele prevalece no que for espec\u00edfico e estes Termos valem no restante. Vers\u00f5es traduzidas s\u00e3o informativas: prevalece o texto em portugu\u00eas. Aplica-se a lei brasileira. Fica eleito o foro da comarca do domic\u00edlio da LCA Solutions para resolver qualquer controv\u00e9rsia, com ren\u00fancia a qualquer outro, salvo disposi\u00e7\u00e3o legal em contr\u00e1rio.<\/p>\n<\/section>\n<section id=\"privacidade\">\n<h2>Pol\u00edtica de Privacidade<\/h2>\n<p class=\"lg-v\">Em conformidade com a Lei n\u00ba 13.709/2018 (LGPD) \u00b7 vers\u00e3o 1.0 \u00b7 30/11/2026<\/p>\n<h3>1. Pap\u00e9is<\/h3>\n<p>O Cliente \u00e9 o <b>controlador<\/b> dos dados pessoais de seus colaboradores tratados no Sistema; a LCA Solutions atua como <b>operadora<\/b>, tratando-os somente segundo as instru\u00e7\u00f5es do Cliente e para fazer o Sistema funcionar (LGPD, art. 5\u00ba, VI e VII, e art. 39).<\/p>\n<h3>2. Dados tratados<\/h3>\n<ul>\n<li>Identifica\u00e7\u00e3o de Usu\u00e1rios: nome, e-mail de acesso e fun\u00e7\u00e3o (almoxarifado, estrutura, administrador).<\/li>\n<li>Registros de uso: autoria e data de marca\u00e7\u00f5es, cadastros, mensagens e notifica\u00e7\u00f5es dentro do Sistema.<\/li>\n<li>Fotos de produtos tiradas no app (n\u00e3o se destinam a pessoas; evite fotografar rostos ou documentos).<\/li>\n<li>Dados guardados no pr\u00f3prio aparelho (armazenamento local do navegador) para funcionar sem internet; n\u00e3o s\u00e3o enviados a ningu\u00e9m salvo quando o pr\u00f3prio Usu\u00e1rio exporta ou sincroniza.<\/li>\n<\/ul>\n<p>N\u00e3o usamos cookies de publicidade, rastreamento ou venda de dados.<\/p>\n<h3>3. Finalidade e base legal<\/h3>\n<p>Controle de estoque, identifica\u00e7\u00e3o de materiais, confer\u00eancias e comunica\u00e7\u00e3o interna do Cliente; base legal: execu\u00e7\u00e3o de contrato e leg\u00edtimo interesse do Cliente (LGPD, art. 7\u00ba, V e IX).<\/p>\n<h3>4. Compartilhamento e onde ficam os dados<\/h3>\n<p>Os dados ficam em provedores de infraestrutura usados para operar o Sistema (banco de dados e autentica\u00e7\u00e3o em nuvem, hospedagem do site e da p\u00e1gina do Relat\u00f3rio), que podem armazen\u00e1-los fora do Brasil com garantias contratuais (LGPD, art. 33). N\u00e3o h\u00e1 venda nem cess\u00e3o de dados a terceiros.<\/p>\n<h3>5. Reten\u00e7\u00e3o<\/h3>\n<p>Fotos de produtos s\u00e3o reduzidas ap\u00f3s a confirma\u00e7\u00e3o e apagadas em cerca de 5 meses. Os demais dados s\u00e3o mantidos enquanto durar a rela\u00e7\u00e3o com o Cliente e, depois, pelo prazo necess\u00e1rio a obriga\u00e7\u00f5es legais e \u00e0 defesa em processos, sendo ent\u00e3o exclu\u00eddos ou devolvidos ao Cliente.<\/p>\n<h3>6. Seguran\u00e7a<\/h3>\n<p>Acesso por conta e senha, permiss\u00f5es por fun\u00e7\u00e3o, conex\u00e3o criptografada (HTTPS) e regras de acesso no banco de dados. Incidentes relevantes ser\u00e3o comunicados ao Cliente.<\/p>\n<h3>7. Direitos do titular<\/h3>\n<p>O titular pode pedir confirma\u00e7\u00e3o, acesso, corre\u00e7\u00e3o, anonimiza\u00e7\u00e3o, portabilidade ou exclus\u00e3o de seus dados (LGPD, art. 18), por meio do Cliente (controlador) ou diretamente \u00e0 LCA Solutions pelo e-mail caio.lucas100@gmail.com, que encaminhar\u00e1 o pedido ao Cliente.<\/p>\n<\/section>\n<section id=\"cookies\">\n<h2>Cookies e Armazenamento Local<\/h2>\n<p class=\"lg-v\">Vers\u00e3o 1.0 \u00b7 30/11/2026<\/p>\n<p>O Sistema n\u00e3o usa cookies de publicidade nem de rastreamento. Usa apenas armazenamento t\u00e9cnico necess\u00e1rio ao funcionamento: armazenamento local do navegador (IndexedDB e localStorage) para guardar levantamentos, prefer\u00eancias e a \u00faltima tela aberta, inclusive sem internet; sess\u00e3o de login do servi\u00e7o de autentica\u00e7\u00e3o; e o cache do aplicativo instalado (service worker) para abrir offline. Esses dados ficam no aparelho do Usu\u00e1rio, e o Sistema pede ao navegador que n\u00e3o os apague automaticamente. Apag\u00e1-los manualmente pelas configura\u00e7\u00f5es do navegador pode causar perda de levantamentos n\u00e3o exportados. Base legal: execu\u00e7\u00e3o do servi\u00e7o solicitado (LGPD, art. 7\u00ba, V).<\/p>\n<\/section>\n<section id=\"aviso\">\n<h2>Aviso de Direitos Autorais<\/h2>\n<p>\u00a9 2026 LCA Solutions. Todos os direitos reservados. Autor: Caio Lucas Abreu Ven\u00e9o da Rocha. ScanLog e LCA Solutions s\u00e3o sinais de identifica\u00e7\u00e3o de titularidade da LCA Solutions. Reprodu\u00e7\u00e3o, c\u00f3pia ou uso n\u00e3o autorizado, total ou parcial, \u00e9 proibido e sujeito \u00e0s penas da Lei 9.609/1998 e da Lei 9.610/1998.<\/p>\n<\/section>\n";
  var f=document.createElement('footer');f.className='lgf';
  f.innerHTML='<span>© 2026 LCA Solutions</span><nav><button type="button" data-l="termos">Termos de uso</button><button type="button" data-l="privacidade">Privacidade</button><button type="button" data-l="cookies">Cookies</button><button type="button" data-l="aviso">Direitos autorais</button></nav>';
  var d=document.createElement('dialog');d.className='lgd';
  d.innerHTML='<div class="lgd-h"><b>LCA Solutions · Documentos legais</b><button type="button">Fechar</button></div><div class="lgd-b">'+C+'</div>';
  d.querySelector('.lgd-h button').onclick=function(){d.close()};
  d.addEventListener('click',function(e){if(e.target===d)d.close()});
  f.addEventListener('click',function(e){var b=e.target.closest('[data-l]');if(!b)return;if(d.showModal)d.showModal();else d.setAttribute('open','');var t=d.querySelector('#'+b.dataset.l);if(t)t.scrollIntoView();});
  var a=document.getElementById('app');a.parentNode.insertBefore(f,a.nextSibling);document.body.appendChild(d);
})();
