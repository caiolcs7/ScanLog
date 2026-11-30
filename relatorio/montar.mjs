// Monta a página do Relatório (Artifact) a partir do código em relatorio/src
// e de um estado (dados). O estado NÃO fica no repositório (dados da empresa):
// vem da página publicada ou de um .json.
//
//   node relatorio/montar.mjs <pagina-publicada.html | estado.json> <saida.html>
//   node relatorio/montar.mjs --exemplo <saida.html>   (estado de teste)
//
// Estado em .json é gravado comprimido (z1:<bytes>:<base64 deflate>), igual à
// página faz ao salvar; da página publicada, o texto do estado é copiado como está.
import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';
import { fileURLToPath } from 'node:url';

const aqui = path.dirname(fileURLToPath(import.meta.url));
const ler = (f) => fs.readFileSync(path.join(aqui, 'src', f), 'utf8');

export function z1(estado) {
  const raw = Buffer.from(JSON.stringify(estado), 'utf8');
  const z = zlib.deflateRawSync(raw, { level: 9 });
  return `z1:${raw.length}:${z.toString('base64')}`;
}

export function estadoDaPagina(html) {
  const a = '<script type="application/json" id="state">';
  const i = html.indexOf(a);
  if (i < 0) throw new Error('estado não encontrado na página');
  return html.slice(i + a.length, html.indexOf('</script>', i));
}

export function montar(textoEstado) {
  const pagina = ler('pagina.html');
  const partes = {
    '/*APP-CSS*/': ler('app.css'),
    '/*APP-JS*/': ler('app.js'),
    '/*ESTADO*/': textoEstado,
  };
  let out = pagina;
  for (const [marca, v] of Object.entries(partes)) {
    if (out.split(marca).length !== 2)
      throw new Error(`marca ${marca} faltando`);
    out = out.replace(marca, () => v);
  }
  return out;
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const [, , entrada, saida] = process.argv;
  if (!entrada || !saida) {
    console.error(
      'uso: node relatorio/montar.mjs <pagina.html | estado.json | --exemplo> <saida.html>',
    );
    process.exit(1);
  }
  const texto =
    entrada === '--exemplo'
      ? z1(
          JSON.parse(
            fs.readFileSync(path.join(aqui, 'exemplo-estado.json'), 'utf8'),
          ),
        )
      : entrada.endsWith('.json')
        ? z1(JSON.parse(fs.readFileSync(entrada, 'utf8')))
        : estadoDaPagina(fs.readFileSync(entrada, 'utf8'));
  fs.mkdirSync(path.dirname(path.resolve(saida)), { recursive: true });
  fs.writeFileSync(saida, montar(texto));
  console.log(`${saida}: ${fs.statSync(saida).size} bytes`);
}
