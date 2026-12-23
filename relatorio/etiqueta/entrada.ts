/**
 * Etiquetas da Argox (80x26 mm, PPLA) para o Inventário do espelho (Stoq).
 * Usa o mesmo gerador da página /etiquetas/ (src/etiquetas/etiqueta.ts), então
 * as duas imprimem a mesma etiqueta. Vira public/relatorio/vendor/stoq-etiqueta.js
 * (npm run build:etiqueta-espelho), carregado só quando alguém abre a impressão.
 */
import {
  ALTURA,
  FONTES,
  LARGURA,
  etiquetaEndereco,
  etiquetaProduto,
  etiquetaSituacao,
  trabalho,
  type Etiqueta,
} from '../../src/etiquetas/etiqueta';

export function produto(
  codigo: string,
  descricao: string | null,
  pesoKg: number | null = null,
) {
  return etiquetaProduto({ codigo, descricao, peso_liquido: pesoKg });
}
export const endereco = (e: string) => etiquetaEndereco(e);
export const situacao = (e: string, s: string) => etiquetaSituacao(e, s);
/** Várias etiquetas num trabalho só, na ordem da lista. */
export function lista(es: Etiqueta[], copias: number) {
  return trabalho(es.map((etiqueta) => ({ etiqueta, copias })));
}
export function comandos(e: Etiqueta, copias: number) {
  return trabalho([{ etiqueta: e, copias }]);
}

/** Prévia: mesmas caixas e posições da impressora (igual a Previa.tsx). */
export function desenhar(cv: HTMLCanvasElement, e: Etiqueta, pixels?: number) {
  const dpr = Math.min(3, window.devicePixelRatio || 1),
    larg = cv.clientWidth || 320,
    s = (pixels ?? larg * dpr) / LARGURA;
  cv.width = Math.round(LARGURA * s);
  cv.height = Math.round(ALTURA * s);
  const g = cv.getContext('2d');
  if (!g) return;
  g.fillStyle = '#fff';
  g.fillRect(0, 0, cv.width, cv.height);
  g.fillStyle = '#111';
  for (const x of e.elementos) {
    if (x.k === 'caixa') {
      g.fillRect(x.c * s, (ALTURA - x.r - x.h) * s, x.w * s, x.h * s);
      continue;
    }
    const f = FONTES[x.f],
      h = f.h * 1.25 * s,
      w = f.w * 1.25 * s;
    g.save();
    g.font = `560 ${h * 1.32}px 'Geist Mono', ui-monospace, monospace`;
    g.textBaseline = 'alphabetic';
    const natural = g.measureText('M').width || 1,
      k = (w * 0.86) / natural;
    g.translate(x.c * s, (ALTURA - x.r) * s);
    g.scale(k, 1);
    [...x.t].forEach((ch, i) => g.fillText(ch, (i * w) / k, 0));
    g.restore();
  }
}

/** Imagem PNG da etiqueta para a impressão do aparelho (12 px por mm). */
export function imagem(e: Etiqueta) {
  const cv = document.createElement('canvas');
  desenhar(cv, e, 960);
  return cv.toDataURL('image/png');
}
