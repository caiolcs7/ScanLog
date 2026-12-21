import { beforeAll, describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { prepareZXingModule, readBarcodes } from 'zxing-wasm/reader';
import { parseScan } from '../src/core/parser';
import { defaultSettings } from '../src/core/models';
import {
  ALTURA,
  FONTES,
  LARGURA,
  descritivoLimpo,
  etiquetaEndereco,
  etiquetaProduto,
  partesEndereco,
  pesoTexto,
  ppla,
  type Etiqueta,
} from '../src/etiquetas/etiqueta';

beforeAll(async () => {
  await prepareZXingModule({
    overrides: {
      wasmBinary: readFileSync(
        'node_modules/zxing-wasm/dist/reader/zxing_reader.wasm',
      ),
    },
    fireImmediately: true,
  });
});
/** Imprime as caixas como a Argox (8 pontos/mm) e lê o Data Matrix. */
async function ler(e: Etiqueta) {
  const w = (LARGURA * 8) / 10,
    h = (ALTURA * 8) / 10,
    px = new Uint8ClampedArray(w * h * 4).fill(255);
  for (const x of e.elementos) {
    if (x.k !== 'caixa') continue;
    const y0 = Math.round(((ALTURA - x.r - x.h) * 8) / 10),
      y1 = Math.round(((ALTURA - x.r) * 8) / 10),
      x0 = Math.round((x.c * 8) / 10),
      x1 = Math.round(((x.c + x.w) * 8) / 10);
    for (let y = y0; y < y1; y++)
      for (let xx = x0; xx < x1; xx++) px.fill(0, (y * w + xx) * 4, (y * w + xx) * 4 + 3);
  }
  const r = await readBarcodes(
    { data: px, width: w, height: h, colorSpace: 'srgb' } as ImageData,
    { formats: ['DataMatrix'] },
  );
  return r.map((x) => x.text);
}

describe('etiqueta 80x26', () => {
  it('produto: GS1 251 + 37 que o ScanLog lê', async () => {
    const e = etiquetaProduto({
      codigo: 'ITC131CJ0125CZ',
      descricao:
        '001 CJ CX EXE 131 MOD 125 DIM 160X160X90MM CZ FAB (PE) - PESO: 1,2 KG *ESTOQUE: EXTA1C350P00',
    });
    const [t] = await ler(e);
    expect(parseScan(t, defaultSettings.rules)).toMatchObject({
      valid: true,
      type: 'product',
      normalized: 'ITC131CJ0125CZ',
    });
    const cmd = ppla(e, 3);
    expect(cmd).toContain('151100001520245ITC131CJ0125CZ');
    expect(cmd).toContain('1311000001803651,2 KG');
    expect(cmd).toContain('Q0003');
  });
  it('galão curto: Data Matrix com 16 caracteres, texto como antes', () => {
    const e = etiquetaEndereco('R14A1G01');
    expect(e.dados).toBe('A1;R14A10000000G001');
    expect(e.elementos).toContainEqual(
      expect.objectContaining({ k: 'texto', t: 'R14A1G01' }),
    );
    expect(etiquetaEndereco('R04A2G25A').dados).toBe('A1;R04A2000000G025A');
  });
  it('endereço: A1;R..A..C..P.. que o ScanLog lê', async () => {
    const e = etiquetaEndereco('R16A2C06EP01');
    const [t] = await ler(e);
    expect(t).toBe('A1;R16A2C06EP01');
    expect(parseScan(t, defaultSettings.rules)).toMatchObject({
      valid: true,
      type: 'address',
      normalized: 'R16A2C06EP01',
    });
  });
  it('nada passa da altura útil nem da largura', () => {
    for (const e of [
      etiquetaEndereco('R07A1CASDG06'),
      etiquetaEndereco('EXTA1C510P00'),
      etiquetaProduto({ codigo: 'ITTO04116DIV0047', descricao: 'X'.repeat(200) }),
    ])
      for (const x of e.elementos) {
        const top = x.k === 'caixa' ? x.r + x.h : x.r + FONTES[x.f].h * 1.25;
        expect(top).toBeLessThanOrEqual(ALTURA - 10);
        expect(x.r).toBeGreaterThanOrEqual(10);
      }
  });
  it('partes do endereço', () => {
    expect(partesEndereco('R07A1CASDG06')?.map((p) => p.valor)).toEqual([
      'R07',
      'A1',
      'CAS',
      'D',
      'G06',
    ]);
    expect(partesEndereco('EXTA1C510P00')?.[0].valor).toBe('C51');
  });
  it('peso e descritivo', () => {
    expect(pesoTexto('X PESO: 1,2 KG', null)).toBe('1,2 KG');
    expect(pesoTexto('SEM', 0.35)).toBe('350 G');
    expect(pesoTexto('SEM', null)).toBeNull();
    expect(descritivoLimpo('CAIXA - PESO: 1,2 KG *ESTOQUE: R02G10')).toBe('CAIXA');
  });
});
