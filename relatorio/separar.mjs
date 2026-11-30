// Faz o caminho inverso de montar.mjs: pega uma página do Relatório (por
// exemplo a publicada, baixada do Artifact) e grava o código em relatorio/src.
// O estado (dados) é descartado.
//
//   node relatorio/separar.mjs <pagina.html>
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const aqui = path.dirname(fileURLToPath(import.meta.url));
const [, , entrada] = process.argv;
if (!entrada) {
  console.error('uso: node relatorio/separar.mjs <pagina.html>');
  process.exit(1);
}
const h = fs.readFileSync(entrada, 'utf8');

function corta(abre, fecha, marca, s) {
  const i = s.indexOf(abre);
  if (i < 0) throw new Error(`não achei ${abre}`);
  const j = s.indexOf(fecha, i + abre.length);
  return {
    dentro: s.slice(i + abre.length, j),
    resto: s.slice(0, i + abre.length) + marca + s.slice(j),
  };
}

let r = corta('<style id="app-css">', '</style>', '/*APP-CSS*/', h);
const css = r.dentro;
r = corta(
  '<script type="application/json" id="state">',
  '</script>',
  '/*ESTADO*/',
  r.resto,
);
r = corta('<script id="app-js">', '</script>', '/*APP-JS*/', r.resto);
const js = r.dentro;

fs.writeFileSync(path.join(aqui, 'src', 'pagina.html'), r.resto);
fs.writeFileSync(path.join(aqui, 'src', 'app.css'), css);
fs.writeFileSync(path.join(aqui, 'src', 'app.js'), js);
console.log(
  `src: pagina.html ${r.resto.length}, app.css ${css.length}, app.js ${js.length}`,
);
