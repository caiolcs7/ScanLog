import { describe, expect, it } from 'vitest';
// @ts-expect-error módulo .mjs sem tipos
import { posicoes } from '../scripts/protheus/regras.mjs';

describe('posicoes (galão no descritivo do Protheus)', () => {
  it('galão com letra é posição própria no 2º andar', () => {
    expect(posicoes('VEDACAO *ESTOQUE: R03G92S / R04G25A')).toEqual([
      { rua: 3, andar: 'A2', letra: 'G', n: 92 },
      { rua: 4, andar: 'A2', letra: 'G', n: 25, sub: 'A' },
    ]);
  });
  it('S continua sendo 2º andar e faixas seguem iguais', () => {
    expect(posicoes('*ESTOQUE R07G13S A G15S').map((p: { n: number }) => p.n)).toEqual([13, 14, 15]);
    expect(posicoes('*ESTOQUE R06G71')).toEqual([{ rua: 6, andar: 'A1', letra: 'G', n: 71 }]);
  });
  it('peso depois do endereço não vira galão', () => {
    expect(posicoes('ORING *ESTOQUE R09G73S PESO: 0,001 KG')).toEqual([
      { rua: 9, andar: 'A2', letra: 'G', n: 73 },
    ]);
    expect(posicoes('X *ESTOQUE: R11G79S *ESTOQUE: R11G79S PESO: 0,126 KG')).toEqual([
      { rua: 11, andar: 'A2', letra: 'G', n: 79 },
    ]);
    expect(posicoes('X *Estoque R10G15 PESO 45 G').map((p: { n: number }) => p.n)).toEqual([15]);
  });
});
