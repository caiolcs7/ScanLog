/**
 * Planilha com vários códigos: acha a coluna do código (cabeçalho com "cód",
 * "produto", "endereço"...) e, se houver, a da quantidade ("qtd", "quant").
 * Sem cabeçalho: coluna A = código, B = quantidade. Aceita .xlsx e .csv.
 */
export type Linha = { codigo: string; qtd: number };

const ehCodigo = (h: string) => /c[oó]d|produto|item|endere|local/i.test(h);
const ehQtd = (h: string) => /qtd|quant|etiq|c[oó]pias/i.test(h);

function deTabela(linhas: string[][]): Linha[] {
  let iCod = -1,
    iQtd = -1,
    inicio = 0;
  for (let r = 0; r < Math.min(10, linhas.length) && iCod < 0; r++) {
    linhas[r].forEach((h, i) => {
      if (iCod < 0 && ehCodigo(h)) iCod = i;
      else if (iQtd < 0 && ehQtd(h)) iQtd = i;
    });
    if (iCod >= 0) inicio = r + 1;
  }
  if (iCod < 0) {
    iCod = 0;
    iQtd = 1;
  }
  const soma = new Map<string, number>();
  for (const l of linhas.slice(inicio)) {
    const codigo = (l[iCod] ?? '').trim().toUpperCase().replace(/\s+/g, '');
    if (!codigo || codigo.length > 40) continue;
    const n = Math.round(Number(String(l[iQtd] ?? '').replace(',', '.')));
    const qtd = iQtd >= 0 && n > 0 ? Math.min(n, 999) : 1;
    soma.set(codigo, (soma.get(codigo) ?? 0) + qtd);
  }
  return [...soma].map(([codigo, qtd]) => ({ codigo, qtd }));
}

export async function lerPlanilha(arquivo: File): Promise<Linha[]> {
  if (/\.(csv|txt)$/i.test(arquivo.name)) {
    const t = await arquivo.text();
    const sep = t.includes(';') ? ';' : ',';
    return deTabela(t.split(/\r?\n/).map((l) => l.split(sep).map((c) => c.replace(/^"|"$/g, ''))));
  }
  const { default: ExcelJS } = await import('exceljs');
  const wb = new ExcelJS.Workbook();
  await wb.xlsx.load(await arquivo.arrayBuffer());
  const ws = wb.worksheets[0];
  const linhas: string[][] = [];
  ws?.eachRow({ includeEmpty: false }, (row) => {
    const l: string[] = [];
    row.eachCell({ includeEmpty: true }, (cell, col) => {
      const v = cell.value;
      l[col - 1] =
        v == null
          ? ''
          : typeof v === 'object' && 'text' in v
            ? String(v.text)
            : typeof v === 'object' && 'result' in v
              ? String(v.result ?? '')
              : String(v);
    });
    linhas.push(Array.from(l, (x) => x ?? ''));
  });
  return deTabela(linhas);
}
