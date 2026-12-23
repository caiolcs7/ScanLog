/**
 * Etiqueta 80x26 mm da Argox OS-214 plus (PPLA). Tudo em décimos de milímetro,
 * com a origem no canto de BAIXO à esquerda, como a impressora conta.
 *
 * Layout e comandos testados na Argox em 10/12/2026:
 * - o Data Matrix vai desenhado em blocos pretos (o código 2D da própria
 *   impressora saía com frestas entre os módulos);
 * - nada passa de ~24 mm de altura, senão a impressora usa duas etiquetas.
 */
import { datamatrix, gs1datamatrix } from 'bwip-js/browser';
import { pesoG } from '../painel/protheus';

export type Fonte = 1 | 2 | 3 | 4 | 5;
export type Elemento =
  | { k: 'caixa'; r: number; c: number; w: number; h: number }
  | { k: 'texto'; r: number; c: number; f: Fonte; t: string };
export type Etiqueta = { elementos: Elemento[]; dados: string };

export const LARGURA = 800;
export const ALTURA = 260;
/** Largura e altura de cada caractere das fontes internas, em pontos (8/mm). */
export const FONTES: Record<Fonte, { w: number; h: number }> = {
  1: { w: 10, h: 13 },
  2: { w: 12, h: 18 },
  3: { w: 15, h: 27 },
  4: { w: 17, h: 36 },
  5: { w: 20, h: 52 },
};
/** Largura do texto em décimos de mm. */
export const larguraTexto = (t: string, f: Fonte) =>
  t.length * FONTES[f].w * 1.25;

const X0 = 245; // início da coluna de texto (24,5 mm)
const XW = 525; // largura útil da coluna de texto
const linha = (r: number, c = X0, w = XW, h = 3): Elemento => ({
  k: 'caixa',
  r,
  c,
  w,
  h,
});
const texto = (r: number, c: number, f: Fonte, t: string): Elemento => ({
  k: 'texto',
  r,
  c,
  f,
  t,
});
/** Só ASCII maiúsculo: as fontes internas não têm acento. */
export const ascii = (t: string) =>
  t
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/[^\x20-\x7e]/g, ' ')
    .toUpperCase();

/**
 * Matriz de módulos do Data Matrix (1 = preto). O bwip-js do navegador só
 * desenha: os contornos que ele manda viram células pela regra par-ímpar.
 */
export function modulos(dados: string, gs1: boolean) {
  let w = 0,
    h = 0;
  const polys: [number, number][][] = [];
  const desenho = {
    setopts() {},
    scale: () => [1, 1],
    measure: () => ({ width: 0, ascent: 0, descent: 0 }),
    init(a: number, b: number) {
      w = a;
      h = b;
    },
    line() {},
    polygon(p: [number, number][]) {
      polys.push(p);
    },
    hexagon() {},
    ellipse() {},
    fill() {},
    text() {},
    end() {},
  };
  const opts = {
    bcid: gs1 ? 'gs1datamatrix' : 'datamatrix',
    text: dados,
    dontlint: true,
  };
  (gs1 ? gs1datamatrix : datamatrix)(
    opts,
    desenho as unknown as Parameters<typeof datamatrix>[1],
  );
  const g: number[][] = [];
  for (let y = 0; y < h; y++) {
    const linha: number[] = [];
    for (let x = 0; x < w; x++) {
      const px = x + 0.5,
        py = y + 0.5;
      let dentro = false;
      for (const p of polys)
        for (let i = 0, j = p.length - 1; i < p.length; j = i++) {
          const [xi, yi] = p[i],
            [xj, yj] = p[j];
          if (
            yi > py !== yj > py &&
            px < ((xj - xi) * (py - yi)) / (yj - yi) + xi
          )
            dentro = !dentro;
        }
      linha.push(dentro ? 1 : 0);
    }
    g.push(linha);
  }
  return g;
}
/** Módulos como colunas pretas (blocos sólidos), centrados na altura. */
function matriz(dados: string, gs1: boolean): Elemento[] {
  const g = modulos(dados, gs1),
    n = g.length,
    mod = Math.min(10, Math.floor(200 / n)),
    topo = 130 + Math.round((n * mod) / 2),
    out: Elemento[] = [];
  for (let c = 0; c < g[0].length; c++) {
    let r = 0;
    while (r < n) {
      if (g[r][c]) {
        const s = r;
        while (r < n && g[r][c]) r++;
        out.push({
          k: 'caixa',
          r: topo - r * mod,
          c: 20 + c * mod,
          w: mod,
          h: (r - s) * mod,
        });
      } else r++;
    }
  }
  return out;
}

const divisoria: Elemento = { k: 'caixa', r: 15, c: 225, w: 3, h: 215 };

/** Descritivo sem "PESO: ... KG" e sem "*ESTOQUE ..." (vão em outro lugar). */
export function descritivoLimpo(d: string | null) {
  return (d ?? '')
    .split(/\*\s*ESTOQUE/i)[0]
    .replace(/[-\s]*\bPESO\b\s*(?:IA\b)?\s*:?\s*[\d.,]+\s*(KGS?|G)?\b/gi, ' ')
    .replace(/\s+/g, ' ')
    .replace(/[\s,.;:-]+$/, '')
    .trim();
}
function quebrar(t: string, max: number, linhas: number) {
  const out: string[] = [];
  let atual = '';
  for (const p of t.split(' ')) {
    const prox = atual ? `${atual} ${p}` : p;
    if (prox.length <= max) atual = prox;
    else {
      if (atual) out.push(atual);
      atual = p.slice(0, max);
    }
  }
  if (atual) out.push(atual);
  if (out.length > linhas) {
    out.length = linhas;
    out[linhas - 1] = out[linhas - 1].slice(0, max - 3).trimEnd() + '...';
  }
  return out;
}
/** "1,2 KG", "350 G": do descritivo; senão do Peso Líquido do Protheus. */
export function pesoTexto(
  descricao: string | null,
  pesoLiquido: number | null,
): string | null {
  const g = pesoG(descricao) ?? (pesoLiquido ? pesoLiquido * 1000 : null);
  if (!g) return null;
  return g >= 1000
    ? `${(g / 1000).toLocaleString('pt-BR', { maximumFractionDigits: 3 })} KG`
    : `${Math.round(g)} G`;
}

export type Produto = {
  codigo: string;
  descricao: string | null;
  peso_liquido?: number | null;
};
export function etiquetaProduto(p: Produto): Etiqueta {
  const cod = ascii(p.codigo.trim());
  const dados = `(251)${cod}(37)1`;
  const limpo = ascii(descritivoLimpo(p.descricao));
  const peso = pesoTexto(p.descricao, p.peso_liquido ?? null);
  const el: Elemento[] = [...matriz(dados, true), divisoria];
  // O descritivo sai sempre inteiro: a letra diminui só o necessário.
  // Sem negrito por dupla passada: na Argox isso borrava o texto.
  const l2 = quebrar(limpo, 34, 99);
  if (l2.length <= 2) {
    const fc: Fonte = larguraTexto(cod, 5) <= XW ? 5 : 4;
    el.push(texto(222, X0, 1, 'CODIGO'), texto(152, X0, fc, cod), linha(140));
    l2.forEach((l, i) => el.push(texto(105 - 32 * i, X0, 2, l)));
  } else {
    // Descritivo longo: código menor no topo e o texto ganha a altura toda.
    el.push(texto(206, X0, 3, cod), linha(200));
    if (l2.length <= 6) {
      const passo = l2.length <= 5 ? 25 : 22;
      l2.forEach((l, i) => el.push(texto(176 - passo * i, X0, 2, l)));
    } else
      quebrar(limpo, 41, 7).forEach((l, i) =>
        el.push(texto(180 - 18 * i, X0, 1, l)),
      );
  }
  el.push(linha(62));
  if (peso) el.push(texto(24, X0, 1, 'PESO LIQ.'), texto(18, 365, 3, peso));
  return { elementos: el, dados };
}

/** Partes de um endereço do almoxarifado. */
export type Partes = { rotulo: string; valor: string }[];
export function partesEndereco(e: string): Partes | null {
  const c = e.toUpperCase();
  let m = /^EXT(A\d)C(\d\d)(\d)P(\d\d)$/.exec(c);
  if (m)
    return [
      { rotulo: 'CONTAINER', valor: `C${m[2]}` },
      { rotulo: 'ANDAR', valor: m[1] },
    ];
  // Galão sem endereço completo no Relatório (ex.: R01A1G01, R03A2G93S).
  m = /^R(\d+)(A\d)(G\d+[A-Z]?)$/.exec(c);
  if (m)
    return [
      { rotulo: 'RUA', valor: `R${m[1]}` },
      { rotulo: 'ANDAR', valor: m[2] },
      { rotulo: 'GALAO', valor: m[3] },
    ];
  m = /^R(\d+)(A\d)(.+?)([DE])(P\w+|G\d+)$/.exec(c);
  if (!m) return null;
  const col = /^\d+$/.test(m[3]) ? `C${m[3]}` : m[3];
  return [
    { rotulo: 'RUA', valor: `R${m[1]}` },
    { rotulo: 'ANDAR', valor: m[2] },
    { rotulo: 'COLUNA', valor: col },
    { rotulo: 'LADO', valor: m[4] },
    { rotulo: m[5].startsWith('G') ? 'GALAO' : 'PRAT.', valor: m[5] },
  ];
}
/**
 * Endereço como vai no Data Matrix. Galão curto ganha zeros até os 16
 * caracteres do endereço completo (R14A1C01DP01G001): R14A1G01 vira
 * R14A10000000G001. O texto impresso não muda.
 */
export function enderecoDataMatrix(end: string) {
  const m = /^(R\d\dA\d)G(\d+)([A-Z]?)$/.exec(end);
  if (!m) return end;
  const galao = `G${m[2].padStart(3, '0')}${m[3]}`;
  return m[1] + galao.padStart(16 - m[1].length, '0');
}
export function etiquetaEndereco(endereco: string): Etiqueta {
  const end = ascii(endereco.trim());
  const dados = `A1;${enderecoDataMatrix(end)}`;
  const partes = partesEndereco(end) ?? [{ rotulo: 'ENDERECO', valor: end }];
  const el: Elemento[] = [...matriz(dados, false), divisoria];
  // Células do topo: largura do maior entre rótulo e valor, espaço igual.
  let f: Fonte = 5;
  const largura = (fv: Fonte) =>
    partes.map((p) =>
      Math.max(larguraTexto(p.valor, fv), larguraTexto(p.rotulo, 1)),
    );
  let ws = largura(f);
  const soma = (a: number[]) => a.reduce((x, y) => x + y, 0);
  if (soma(ws) + 30 * (partes.length - 1) > XW) ws = largura((f = 4));
  const gap =
    partes.length > 1 ? Math.min(60, (XW - soma(ws)) / (partes.length - 1)) : 0;
  let c = X0;
  partes.forEach((p, i) => {
    el.push(texto(222, Math.round(c), 1, p.rotulo));
    el.push(texto(150, Math.round(c), f, p.valor));
    c += ws[i] + gap;
  });
  el.push(linha(118), texto(92, X0, 1, 'ENDERECO'), texto(20, X0, 5, end));
  // Galão (R12A1G295): modelo novo aprovado em 22/12, com o Data Matrix à
  // direita, o texto começando na borda esquerda e o endereço pequeno embaixo
  // do número do galão.
  if (/^R\d+A\dG\d+[A-Z]?$/.test(end)) {
    const L = el.map((x) =>
      x.k === 'caixa' && x.c < 225
        ? { ...x, c: x.c + 600 }
        : x.k === 'caixa' && x.c === 225
          ? { ...x, c: 595 }
          : { ...x, c: x.c - 185 },
    );
    const g = partes.find((p) => p.rotulo === 'GALAO');
    const cg = L.find((x) => x.k === 'texto' && x.t === g?.valor && x.r === 150);
    if (cg) L.push(texto(128, cg.c, 1, end));
    return { elementos: L, dados };
  }
  return { elementos: el, dados };
}

/**
 * Galão sem produto (VAZIO, SEM CODIGO): mesmo topo e Data Matrix da etiqueta
 * de endereço, e a situação em letra grande no lugar do endereço.
 */
export function etiquetaSituacao(endereco: string, situacao: string): Etiqueta {
  const e = etiquetaEndereco(endereco);
  const i = e.elementos.findIndex((x) => x.k === 'texto' && x.t === 'ENDERECO');
  const sit = ascii(situacao.trim().toUpperCase());
  e.elementos.splice(i, 2, texto(92, X0, 1, 'SITUACAO'), texto(20, X0, larguraTexto(sit, 5) <= XW ? 5 : 4, sit));
  return e;
}

/** Comandos PPLA de uma etiqueta (quantidade de cópias em Q). */
export function ppla(e: Etiqueta, copias: number): string {
  const n4 = (n: number) => String(Math.round(n)).padStart(4, '0');
  const n3 = (n: number) => String(Math.round(n)).padStart(3, '0');
  const linhas = ['\x02L', 'D11', 'H18', 'PC', 'm'];
  for (const x of e.elementos)
    linhas.push(
      x.k === 'caixa'
        ? `1X11000${n4(x.r)}${n4(x.c)}L${n3(x.w)}${n3(x.h)}`
        : `1${x.f}11000${n4(x.r)}${n4(x.c)}${x.t}`,
    );
  linhas.push(`Q${n4(Math.max(1, Math.min(9999, copias)))}`, 'E');
  return linhas.join('\r') + '\r';
}
/** Trabalho inteiro: sensor de intervalo (gap) e uma etiqueta após a outra. */
export function trabalho(itens: { etiqueta: Etiqueta; copias: number }[]) {
  return '\x02e\r' + itens.map((i) => ppla(i.etiqueta, i.copias)).join('');
}
