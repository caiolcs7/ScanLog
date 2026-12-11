import { useEffect, useRef } from 'react';
import { ALTURA, FONTES, LARGURA, type Etiqueta } from './etiqueta';

/**
 * Prévia da etiqueta como a Argox imprime: mesmas caixas e posições; as
 * letras imitam a fonte interna (mono estreita, caixa alta).
 */
export function Previa({ etiqueta, rotulo }: { etiqueta: Etiqueta | null; rotulo: string }) {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const cv = ref.current;
    if (!cv) return;
    const dpr = Math.min(3, window.devicePixelRatio || 1),
      larg = cv.clientWidth || 640,
      s = (larg * dpr) / LARGURA;
    cv.width = Math.round(LARGURA * s);
    cv.height = Math.round(ALTURA * s);
    const g = cv.getContext('2d');
    if (!g) return;
    g.fillStyle = '#fff';
    g.fillRect(0, 0, cv.width, cv.height);
    if (!etiqueta) return;
    g.fillStyle = '#111';
    for (const x of etiqueta.elementos) {
      if (x.k === 'caixa') {
        g.fillRect(x.c * s, (ALTURA - x.r - x.h) * s, x.w * s, x.h * s);
        continue;
      }
      const f = FONTES[x.f],
        h = f.h * 1.25 * s,
        w = f.w * 1.25 * s;
      g.save();
      g.font = `560 ${h * 1.32}px 'Geist Mono Variable', monospace`;
      g.textBaseline = 'alphabetic';
      const natural = g.measureText('M').width || 1;
      g.translate(x.c * s, (ALTURA - x.r) * s);
      g.scale((w * 0.86) / natural, 1);
      [...x.t].forEach((ch, i) => g.fillText(ch, (i * w) / ((w * 0.86) / natural), 0));
      g.restore();
    }
  }, [etiqueta]);
  return <canvas ref={ref} className="previa" role="img" aria-label={rotulo} />;
}
