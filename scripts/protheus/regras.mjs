// Regras do /painelruas em código: lê o "*ESTOQUE ..." e o "PESO ..." do
// descritivo do Protheus. Usado pela atualização diária do Relatório e do Painel.

// Posições do fim do descritivo: "*ESTOQUE R05G49S/G50S / R06G71", faixas
// "G13S A G18S", número solto "G9/10" (mesma letra). S = 2º andar (A2).
// Devolve [{rua: 5, andar: 'A2', letra: 'G', n: 49}, ...].
export function posicoes(d) {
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
export const LIMITE_A1 = { '4G': 81, '4C': 77, '5G': 66 };

function lastEstoque(d) {
  const i = d.toUpperCase().lastIndexOf('ESTOQUE');
  return i < 0 ? '' : d.slice(Math.max(0, i - 1));
}

export const chave = (p) =>
  `R${String(p.rua).padStart(2, '0')}${p.andar}|${p.letra}${p.n}${p.sub || ''}`;

// Peso em gramas do texto "PESO: 1,149KG" / "PESO 59 G". Sem unidade = kg.
// Devolve null quando não há peso legível (0, vários diferentes, "PESO: KG",
// grama com vírgula).
export function pesoG(d) {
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
