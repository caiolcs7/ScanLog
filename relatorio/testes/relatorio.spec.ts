import { test, expect } from '@playwright/test';
import path from 'node:path';
import { pathToFileURL } from 'node:url';

// Página montada antes pelo script (npm run test:relatorio).
const pagina = pathToFileURL(path.resolve('dist-relatorio/pagina.html')).href;

test.beforeEach(async ({ page }) => {
  // Sem internet para CDNs no teste: o 3D e as fontes podem falhar sem quebrar a página.
  // Nunca tocar o banco de verdade: sem isto a contagem de teste é gravada no inventário.
  await page.route(/\.supabase\.co\//, (r) => r.abort());
  const erros: string[] = [];
  page.on('pageerror', (e) => erros.push(e.message));
  await page.goto(pagina, { waitUntil: 'domcontentloaded' });
  await expect(page.locator('.tabs button')).toHaveCount(4);
  (page as unknown as { erros: string[] }).erros = erros;
});

test.afterEach(async ({ page }) => {
  expect((page as unknown as { erros: string[] }).erros).toEqual([]);
});

test('título da aba e rodapé legal', async ({ page }) => {
  await expect(page).toHaveTitle('Stoq');
  await expect(page.locator('body')).toContainText('LCA Solutions');
});

test('abas abrem sem erro', async ({ page }) => {
  for (const i of [1, 2, 0]) {
    await page.locator('.tabs button').nth(i).click();
    await expect(page.locator('.tabs button').nth(i)).toHaveAttribute(
      'aria-selected',
      'true',
    );
  }
});

test('pesquisa acha item de galão, de container e produto sem galão', async ({
  page,
}) => {
  await page.locator('.tabs button').nth(1).click();
  const q = page.locator('#sx-q');
  await q.fill('parafuso');
  await expect(page.locator('.sr').first()).toContainText('TESTPAR001');
  await q.fill('TESTCAB001');
  await expect(page.locator('.sr').first()).toContainText('TESTCAB001');
  await q.fill('TESTDIS001');
  const card = page.locator('.sr').first();
  await expect(card).toContainText('R16A2C02EP01');
  await card.click();
  await expect(page.locator('#fi-b')).toContainText('Onde encontrar');
  await expect(page.locator('#fi-b')).toContainText('R16A2C02EP01');
  await page.keyboard.press('Escape');
  await q.fill('TESTETQ001');
  await expect(page.locator('.sr').first()).toContainText(
    'Endereço não informado',
  );
});

test('troca de idioma e volta', async ({ page }) => {
  await page.locator('.flag').nth(2).click();
  await expect(page.locator('html')).toHaveAttribute('lang', 'zh-CN');
  await page.locator('.flag').nth(0).click();
  await expect(page.locator('html')).toHaveAttribute('lang', 'pt-BR');
});

test('galão abre a folha com o item', async ({ page }) => {
  await page.locator('.tabs button').nth(1).click();
  await page.locator('.gl').first().click();
  await expect(page.locator('.gs:not([hidden])')).toContainText('TESTPAR001');
});

test('galão com letra aparece depois do número e abre', async ({ page }) => {
  await page.locator('.tabs button').nth(1).click();
  const nomes = await page.locator('.gl').allTextContents();
  const i = nomes.findIndex((t) => t.includes('G02A'));
  expect(i).toBeGreaterThan(-1);
  expect(nomes[i - 1]).toContain('G02');
  await page.locator('.gl', { hasText: 'G02A' }).click();
  await expect(page.locator('.gs:not([hidden])')).toContainText('TESTVED001');
});

test('Relatório normal: quadrado pequeno, legenda visível', async ({
  page,
}) => {
  await page.locator('.tabs button').nth(1).click();
  await expect(page.locator('.ru-key')).toBeVisible();
  await expect(page.locator('.gl.gx')).toHaveCount(0);
  await expect(page.locator('#ru-map')).toHaveCount(0);
});

test('espelho: só o Inventário, galões com código e cores de vazio/sem código', async ({
  page,
}) => {
  await page.addInitScript(() => {
    (window as unknown as { ESPELHO: number }).ESPELHO = 1;
  });
  await page.reload({ waitUntil: 'domcontentloaded' });
  await expect(page.locator('.tabs')).toBeHidden();
  await expect(page.locator('#v-inv')).toBeVisible();
  await expect(page.locator('#ru-map')).toBeHidden();
  const g = page.locator('#iv-grid .ivt').first();
  await expect(g.locator('.gx-n')).toHaveText(/^G0?1$/);
  await expect(g.locator('.gx-t').first()).toContainText('TESTPAR001');
  // galão sem material: abre para contar e leva a cor do Relatório (data-g)
  const vz = page.locator('#iv-grid .ivt[data-v="vz"]');
  if (await vz.count())
    await expect(vz.first()).toHaveAttribute('data-g', /^(no|sc|todo)$/);
});

test('espelho: R12–R14 A1 no Inventário vêm todos vermelhos e sem código', async ({
  page,
}) => {
  await page.addInitScript(() => {
    (window as unknown as { ESPELHO: number }).ESPELHO = 1;
  });
  await page.reload({ waitUntil: 'domcontentloaded' });
  for (const [r, n] of [
    ['12', 584],
    ['13', 544],
    ['14', 584],
  ] as const) {
    await page.locator(`#iv-chips [data-ivr="${r}"]`).click();
    const a1 = page.locator('#iv-and [data-iva="R' + r + 'A1"]');
    if (await a1.count()) await a1.click();
    await expect(page.locator('#iv-grid .ivt')).toHaveCount(n);
    await expect(page.locator('#iv-grid .ivt[data-v="todo"]')).toHaveCount(
      r === '12' ? n - 1 : r === '13' ? 293 : n,
    ); // R12A1 G294 e R13A1 G294–G544 = "Sem galão" (verde)
    await expect(page.locator('#iv-grid .iv-ad')).toHaveCount(0);
  }
});

test('espelho: aba Inventário conta pelo peso e mostra saldo e diferença', async ({
  page,
}) => {
  await page.addInitScript(() => {
    (window as unknown as { ESPELHO: number }).ESPELHO = 1;
  });
  await page.reload({ waitUntil: 'domcontentloaded' });
  // espelho: só o Inventário, sem abas
  await expect(page.locator('.tabs')).toBeHidden();
  await expect(page.locator('#v-inv')).toBeVisible();
  await page.locator('#iv-grid [data-ivp="G|1"]').click();
  // TESTPAR001: PESO 0,005 KG no descritivo, saldo 120 UN
  await expect(page.locator('#iv-pu')).toHaveValue('5');
  await page.locator('[data-ivt="ga"]').click(); // galão azul, 1 kg
  await page.locator('#iv-br').fill('1,632'); // (1,632 − 1) kg ÷ 5 g × 0,95 = 120,08 → 120
  await expect(page.locator('.iv-rq b')).toHaveText('120');
  await expect(page.locator('.iv-cmp')).toContainText('120 UN');
  await page.locator('#iv-ok').click();
  await expect(page.locator('#iv-ok')).toContainText('Confirmar 120');
  await page.locator('#iv-ok').click();
  await expect(page.locator('#iv-grid [data-ivp="G|1"]')).toHaveAttribute(
    'data-v',
    'ct',
  );
  // a contagem fica no aparelho: some do localStorage e volta do IndexedDB
  await page.waitForTimeout(300);
  await page.evaluate(() => localStorage.removeItem('stoq-inventario-v1'));
  await page.reload({ waitUntil: 'domcontentloaded' });
  await expect(page.locator('#iv-grid [data-ivp="G|1"]')).toHaveAttribute(
    'data-v',
    'ct',
  );
  // só quantidade: mostra os kg
  await page.locator('#iv-grid [data-ivp="G|2"]').click();
  await page.locator('[data-ivmd="q"]').click();
  await page.locator('#iv-pu').fill('10');
  await page.locator('#iv-qt').fill('50');
  await expect(page.locator('.iv-rq b')).toHaveText('0,526'); // 50 × 10 g ÷ 0,95
  await page.locator('.iv-x').click();
  // pesquisa igual à aba Ruas: tocar no item abre a contagem
  await page.locator('#sx-q').fill('testpar');
  await expect(page.locator('#sx-res .sr').first()).toBeVisible();
  await expect(page.locator('#iv-rua')).toBeHidden();
  await page.locator('#sx-res .sr').first().click();
  // caio (28/12): resultado da pesquisa abre a ficha, não a contagem
  await expect(page.locator('#fi-c')).toContainText('TESTPAR');
  await page.locator('#fi-x').click();
  await page.locator('#sx-x').click();
  await expect(page.locator('#iv-rua')).toBeVisible();
  // avulso por Data Matrix
  await page.locator('[data-ivsub="av"]').click();
  // Avulso abre a pesagem/contagem: código e endereço opcionais
  await expect(page.locator('#iv-cd')).toBeVisible();
  await page.locator('#iv-cd').fill('TESTPAR001');
  await page.locator('#iv-cd').press('Enter');
  await page.locator('[data-ivmd="q"]').click();
  await page.locator('#iv-qt').fill('101');
  await page.locator('#iv-ok').click();
  await page.locator('#iv-ok').click();
  await expect(page.locator('#iv-avl')).toContainText('TESTPAR001');
  await page.locator('[data-ivnew]').click();
  await expect(page.locator('#iv-cd')).toBeVisible();
  await page.locator('.iv-w .iv-x').click();
  await page.locator('#sx-q').fill('~1251TESTPAR001~13712');
  await page.locator('#sx-q').press('Enter');
  await expect(page.locator('#iv-t')).toHaveText('TESTPAR001');
});

test('espelho: trocar o código do galão na contagem (caio 29/12)', async ({
  page,
}) => {
  await page.addInitScript(() => {
    (window as unknown as { ESPELHO: number }).ESPELHO = 1;
  });
  await page.reload({ waitUntil: 'domcontentloaded' });
  await page.locator('#iv-grid [data-ivp="G|1"]').click();
  await expect(page.locator('#iv-t')).toHaveText('TESTPAR001');
  await expect(page.locator('#iv-cd')).toHaveCount(0);
  await page.locator('[data-ivtc]').click();
  await expect(page.locator('#iv-cd')).toBeFocused();
  await page.locator('#iv-cd').fill('TESTCAB001');
  await page.locator('#iv-cd').press('Enter');
  await expect(page.locator('#iv-t')).toHaveText('TESTCAB001');
  await expect(page.locator('.iv-de')).toContainText('TESTPAR001');
  await page.locator('[data-ivmd="q"]').click();
  await page.locator('#iv-qt').fill('7');
  await page.locator('#iv-ok').click();
  await page.locator('#iv-ok').click();
  await expect(page.locator('#iv-grid [data-ivp="G|1"]')).not.toHaveAttribute(
    'data-v',
    'todo',
  );
  // galão trocado reabre no código certo
  await page.locator('#iv-grid [data-ivp="G|1"]').click();
  await expect(page.locator('#iv-t')).toHaveText('TESTCAB001');
  await expect(page.locator('.iv-de')).toContainText('TESTPAR001');
});

test('Relatório normal não tem aba Inventário', async ({ page }) => {
  await expect(page.locator('.tabs [data-tab="inv"]')).toHaveCount(0);
});

test('espelho: etiqueta do código e do endereço na contagem (fila do celular)', async ({
  page,
}) => {
  const lib = path.resolve('public/relatorio/vendor/stoq-etiqueta.js');
  await page.route(/vendor\/stoq-etiqueta\.js$/, (r) =>
    r.fulfill({ path: lib, contentType: 'text/javascript' }),
  );
  await page.route(/127\.0\.0\.1:9123/, (r) => r.abort()); // sem ponte neste PC
  const pedidos: { p_rotulo: string; p_comandos: string }[] = [];
  await page.route(/rest\/v1\/rpc\/etiqueta_ponte_status/, (r) =>
    r.fulfill({ json: { impressora: '', segundos: null } }),
  );
  await page.route(/rest\/v1\/rpc\/etiqueta_(pedir|situacao)/, (r) => {
    if (r.request().url().endsWith('pedir')) {
      pedidos.push(r.request().postDataJSON());
      return r.fulfill({ json: 7 });
    }
    return r.fulfill({ json: 'impressa' });
  });
  await page.addInitScript(() => {
    (window as unknown as { ESPELHO: number }).ESPELHO = 1;
    (window as unknown as { impressoes: number }).impressoes = 0;
    window.print = () => {
      (window as unknown as { impressoes: number }).impressoes++;
    };
  });
  await page.reload({ waitUntil: 'domcontentloaded' });
  await page.locator('#iv-grid [data-ivp="G|1"]').click();
  await page.locator('[data-ivet="p"]').click();
  await expect(page.locator('.et #et-t')).toHaveText('TESTPAR001');
  // Argox desligada: começa na impressora do aparelho (impressão do sistema, 80x26)
  await expect(page.locator('[data-etd="dv"]')).toHaveAttribute(
    'aria-pressed',
    'true',
  );
  await expect(page.locator('#et-ok')).toBeEnabled();
  await page.locator('#et-ok').click();
  await expect
    .poll(() =>
      page.evaluate(
        () => (window as unknown as { impressoes: number }).impressoes,
      ),
    )
    .toBe(1);
  await page.locator('[data-ivet="p"]').click();
  await page.locator('[data-etd="ax"]').click();
  await expect(page.locator('.et-imp')).toContainText('Argox do almoxarifado');
  await page.locator('[data-etn="1"]').click();
  await expect(page.locator('#et-ok')).toContainText('Imprimir 2');
  await page.locator('#et-ok').click();
  await expect(page.locator('.et-w')).toHaveCount(0);
  expect(pedidos).toHaveLength(1);
  expect(pedidos[0].p_rotulo).toBe('TESTPAR001');
  expect(pedidos[0].p_comandos).toContain('TESTPAR001');
  expect(pedidos[0].p_comandos).toContain('\rQ0002\r');
  // a janela da contagem continua aberta embaixo
  await expect(page.locator('#iv-t')).toHaveText('TESTPAR001');
  await page.locator('[data-ivet="e"]').click();
  await expect(page.locator('.et #et-t')).not.toHaveText('—');
  await page.keyboard.press('Escape');
  await expect(page.locator('.et-w')).toHaveCount(0);
  await expect(page.locator('#iv-t')).toHaveText('TESTPAR001');
});

test('espelho: aba Etiquetas do Inventário monta intervalo, vazio e lista de códigos', async ({
  page,
}) => {
  await page.addInitScript(() => {
    (window as unknown as { ESPELHO: number }).ESPELHO = 1;
  });
  await page.reload({ waitUntil: 'domcontentloaded' });
  await page.locator('[data-ivsub="et"]').click();
  await expect(page.locator('#iv-scan')).toBeHidden();
  await expect(page.locator('#ie-s .ie-hd b')).not.toHaveText('0');
  await page.locator('#ie-de').fill('1');
  await page.locator('#ie-ate').fill('1');
  await expect(page.locator('#ie-s .ie-tb tbody tr')).toHaveCount(1);
  await page.locator('[data-iem="cd"]').click();
  await page.locator('#ie-c').fill('TESTPAR001');
  await page.locator('#ie-c').press('Enter');
  await page.locator('#ie-c').fill('XYZ');
  await page.locator('#ie-c').press('Enter');
  await expect(page.locator('#ie-s .ie-hd b')).toHaveText('2');
  await page.locator('#ie-go').click();
  await expect(page.locator('.et-w #et-t')).toHaveText(/2/);
});

test('espelho: Etiquetas de endereço saem uma por galão', async ({ page }) => {
  await page.addInitScript(() => {
    (window as unknown as { ESPELHO: number }).ESPELHO = 1;
  });
  await page.reload({ waitUntil: 'domcontentloaded' });
  await page.locator('[data-ivsub="et"]').click();
  await page.locator('[data-iet="e"]').click();
  await page.locator('#ie-de').fill('1');
  await page.locator('#ie-ate').fill('2');
  await expect(page.locator('#ie-s .ie-tb tbody tr').first()).toContainText(
    'R01A1G01',
  );
  await page.locator('[data-iem="cd"]').click();
  await page.locator('#ie-c').fill('R14A1C01EP01 R14A1C01EP02');
  await expect(page.locator('#ie-s .ie-hd b')).toHaveText('2');
});

test('espelho: lote grande de etiquetas vai para a fila em partes aceitas', async ({
  page,
}) => {
  const pedidos: { n: number; len: number }[] = [];
  await page.route('**/vendor/stoq-etiqueta.js', (r) =>
    r.fulfill({
      path: 'public/relatorio/vendor/stoq-etiqueta.js',
      contentType: 'text/javascript',
    }),
  );
  await page.route(/rest\/v1\/rpc\/etiqueta_/, async (r) => {
    const u = r.request().url();
    if (u.includes('pedir')) {
      const c = JSON.parse(r.request().postData() || '{}').p_comandos as string;
      const n = [...c.matchAll(/\rQ(\d{4})\r/g)].reduce(
        (a, m) => a + Number(m[1]),
        0,
      );
      pedidos.push({ n, len: c.length });
      return r.fulfill({ json: pedidos.length });
    }
    if (u.includes('status'))
      return r.fulfill({ json: { impressora: 'Argox', segundos: 1 } });
    return r.fulfill({ json: 'impressa' });
  });
  await page.addInitScript(() => {
    (window as unknown as { ESPELHO: number }).ESPELHO = 1;
  });
  await page.reload({ waitUntil: 'domcontentloaded' });
  await page.locator('[data-ivsub="et"]').click();
  await page.locator('[data-ier="12"]').click();
  await page.locator('#ie-de').fill('550');
  await page.locator('#ie-ate').fill('590');
  const total = Number(await page.locator('#ie-s .ie-hd b').innerText());
  await page.locator('#ie-go').click();
  await page.locator('[data-etd="ax"]').click();
  await expect(page.locator('#et-ok')).toBeEnabled({ timeout: 15000 });
  await page.locator('#et-ok').click();
  await expect
    .poll(() => pedidos.reduce((a, p) => a + p.n, 0), { timeout: 15000 })
    .toBe(total);
  for (const p of pedidos) {
    expect(p.n).toBeLessThanOrEqual(30);
    expect(p.len).toBeLessThanOrEqual(60000);
  }
});

test('espelho: Etiquetas aceitam galões além do último (saem VAZIO)', async ({
  page,
}) => {
  await page.addInitScript(() => {
    (window as unknown as { ESPELHO: number }).ESPELHO = 1;
  });
  await page.reload({ waitUntil: 'domcontentloaded' });
  await page.locator('[data-ivsub="et"]').click();
  await page.locator('[data-ier="12"]').click();
  await page.locator('#ie-de').fill('583');
  await page.locator('#ie-ate').fill('590');
  await expect(page.locator('#ie-s .ie-hd b')).toHaveText('8');
  await expect(page.locator('#ie-s .ie-tb tbody tr').last()).toContainText(
    'R12A1G590',
  );
  await expect(page.locator('#ie-s .ie-tb tbody tr').last()).toContainText(
    'Vazio',
  );
});

test('espelho: voltar do celular fecha a janela e não sai do Inventário', async ({
  page,
}) => {
  await page.addInitScript(() => {
    (window as unknown as { ESPELHO: number }).ESPELHO = 1;
  });
  await page.reload({ waitUntil: 'domcontentloaded' });
  const url = page.url();
  await page.locator('#iv-grid [data-ivp="G|1"]').click();
  await expect(page.locator('.iv-w')).toBeVisible();
  await page.goBack();
  await expect(page.locator('.iv-w')).toHaveCount(0);
  expect(page.url()).toBe(url);
  await page.goBack();
  await expect(page.locator('.iv-volta')).toBeVisible();
  await expect(page.locator('#v-inv')).toBeVisible();
});

test('aba MACLED mostra ruas LD, endereços e produtos', async ({ page }) => {
  await page.locator('.tabs [data-tab="ml"]').click();
  await expect(page.locator('#ml-chips .ml-chip')).toHaveCount(3);
  await expect(page.locator('#ml-title')).toHaveText('LD1 · MACLED');
  await expect(page.locator('#ml-list .ml-ad')).toHaveText(['LD1A0C01EP02']);
  await expect(page.locator('#ml-list')).toContainText('TESTML002');
  await expect(page.locator('#ml-list')).toContainText('¥ 0,12');
  // caio 29/12: botão para o galpão em 3D
  await expect(page.locator('#ml-lane a.ml-3d')).toHaveAttribute('href', 'macled-3d/');
  await page.locator('[data-ml="LD4"]').click();
  await expect(page.locator('#ml-list .ml-ad')).toHaveText(['LD4A0ARMEP04']);
  await page.locator('#ml-q').fill('nada-assim');
  await expect(page.locator('#ml-empty')).toBeVisible();
});

test('espelho: ruas LD da MACLED no Inventário com endereço completo no lugar do galão', async ({
  page,
}) => {
  await page.addInitScript(() => {
    (window as unknown as { ESPELHO: number }).ESPELHO = 1;
  });
  await page.reload({ waitUntil: 'domcontentloaded' });
  // caio 28/12: as ruas LD ficam na área MACLED
  await page.locator('[data-ivarea="ml"]').click();
  await expect(page.locator('.ru-sw a.ml-go')).toHaveAttribute('href', 'macled-3d/');
  await expect(page.locator('.sc-ia a.ia-go')).toHaveCount(0);
  await page.locator('[data-ivr="LD1"]').click();
  await expect(page.locator('#iv-title')).toContainText('LD1 · MACLED');
  const t = page.locator('#iv-grid .ivt').first();
  await expect(t.locator('.gx-n')).toHaveText('LD1A0C01EP02');
  await expect(t).toContainText('TESTML001');
  await expect(page.locator('#iv-grid .ivt').nth(1).locator('.gx-n')).toHaveText('LD1A0C01EP02');
  await expect(page.locator('#iv-grid .ivt').nth(1)).toContainText('TESTML002');
  await expect(page.locator('[data-ivr="LD4"]')).toHaveCount(1);
  await t.click();
  await expect(page.locator('body')).toContainText('LD1A0C01EP02');
});

test('espelho: Inventário tem Usinagem e Containers; container mostra produtos, quantidade e unidade', async ({
  page,
}) => {
  await page.addInitScript(() => {
    (window as unknown as { ESPELHO: number }).ESPELHO = 1;
  });
  await page.reload({ waitUntil: 'domcontentloaded' });
  await page.locator('[data-ivarea="cn"]').click();
  await expect(page.locator('#iv-lc .iv-cx')).not.toHaveCount(0);
  // palco mostra o render da área, não o rack
  await expect(page.locator('#stage')).toHaveAttribute('data-ia', 'cn');
  await page.locator('.iv-cx[data-ivcx="C30"]').click();
  const it = page.locator('.iv-cxd [data-ivlc="TESTCAB001"]');
  await expect(it).toContainText('180');
  await expect(it).toContainText('metro');
  await it.click();
  await expect(page.locator('#iv-t')).toHaveText('TESTCAB001');
  await expect(page.locator('.iv-un')).toContainText('Metro');
  await expect(page.locator('#iv-ea')).toHaveValue('EXTA2C300P00');
  await page.locator('.iv-w .iv-x').click();
  // produto que não está no sistema: entra no container, já "Sem recipiente"
  await page.locator('.iv-cxd [data-ivadd="C30"]').click();
  await expect(page.locator('#iv-cd')).toBeVisible();
  await expect(page.locator('#iv-ea')).toHaveValue('EXTA2C300P00');
  await expect(page.locator('.iv-w .iv-t0')).toHaveAttribute('aria-checked', 'true');
  await page.locator('#iv-cd').fill('NOVOCX01');
  await page.locator('#iv-cd').press('Enter');
  await page.locator('[data-ivmd="q"]').click();
  await page.locator('#iv-qt').fill('7');
  await page.locator('#iv-ok').click();
  await page.locator('#iv-ok').click();
  await expect(page.locator('.iv-cxd [data-ivlc="NOVOCX01"]')).toContainText('contado');
  await page.locator('.iv-cxw [data-x]').click();
  await page.locator('[data-ivarea="us"]').click();
  await page.locator('[data-ivlg="U02"]').click();
  await expect(page.locator('#iv-lcp [data-ivlc="TESTUSI001"]')).toBeVisible();
  // galões da Usinagem: 126 na U02, tocar abre a contagem com o endereço do galão
  await expect(page.locator('#iv-ugg [data-ivug]')).toHaveCount(126);
  await page.locator('#iv-ugg [data-ivug="5"]').click();
  await expect(page.locator('#iv-cd')).toBeVisible();
  await expect(page.locator('#iv-ea')).toHaveValue('U02G005');
  await page.locator('.iv-w .iv-x').click();
  // sair e voltar da Usinagem mantém um só canvas das engrenagens
  await page.locator('[data-ivarea="cn"]').click();
  await page.locator('[data-ivarea="us"]').click();
  await expect(page.locator('#stage .sc-ia canvas')).toHaveCount(1);
  // MACLED só mostra as ruas LD
  await page.locator('[data-ivarea="ml"]').click();
  await expect(page.locator('#iv-chips [data-ivr]').first()).toContainText('LD');
});

test('espelho: Barras da Usinagem por material, em ordem de tamanho', async ({ page }) => {
  const barras = [
    { codigo: 'TBR002', descricao: 'BARRA CHATA COBRE 1 X 1/8 X 1000MM PARA CIRCUITO DE 161A', unidade: 'MT', saldo_estoque: 3 },
    { codigo: 'TBR001', descricao: 'BARRA CHATA COBRE 1/2 X 1/4 X 1000MM', unidade: 'MT', saldo_estoque: 5 },
    { codigo: 'TBR003', descricao: 'BARRA REDONDA INOX 316L 11/2 (MP)', unidade: 'KG', saldo_estoque: 9 },
    { codigo: 'TBR004', descricao: 'BARRA REDONDA INOX 316L 5/8 (MP)', unidade: 'KG', saldo_estoque: 9 },
    { codigo: 'TBR005', descricao: 'BARRAMENTO DE FASE TIPO PINO', unidade: 'UN', saldo_estoque: 1 },
  ];
  await page.route(/protheus_consulta/, (r) => {
    const d = JSON.parse(r.request().postData() || '{}');
    return r.fulfill({ contentType: 'application/json', body: JSON.stringify(d.p_depois || d.p_codigos ? [] : barras) });
  });
  await page.addInitScript(() => {
    (window as unknown as { ESPELHO: number }).ESPELHO = 1;
  });
  await page.reload({ waitUntil: 'domcontentloaded' });
  await page.locator('[data-ivarea="us"]').click();
  await page.locator('[data-ivlg="BR"]').click();
  await expect(page.locator('[data-ivbm]')).toHaveCount(2);
  await expect(page.locator('.iv-br')).toHaveCount(2);
  await expect(page.locator('.iv-br').nth(0)).toHaveAttribute('data-ivbr', 'TBR001');
  await expect(page.locator('.iv-br').nth(1)).toContainText('Barra2');
  await page.locator('[data-ivbm="ix"]').click();
  await expect(page.locator('.iv-br').nth(0)).toHaveAttribute('data-ivbr', 'TBR004');
  await page.locator('.iv-br').nth(1).click();
  await expect(page.locator('#fi-c')).toHaveText('TBR003');
  await page.locator('#fi-ct').click();
  await expect(page.locator('#iv-t')).toHaveText('TBR003');
  await page.locator('.iv-w .iv-x').click();
});

test('espelho: Chapas ao lado das Barras, por material e espessura', async ({ page }) => {
  const fs = await import('node:fs');
  const chapas = fs.readFileSync(new URL('../../public/relatorio/chapas.json', import.meta.url), 'utf8');
  const saldo = [
    { codigo: 'MPCH0008AI6', descricao: 'CHAPA INOX 316 2B ESPESSURA 0,8MM', unidade: 'KG', saldo_estoque: 93353.64 },
    { codigo: 'MPCH0030AI6', descricao: 'CHAPA INOX 316 2B ESPESSURA 3,00MM', unidade: 'KG', saldo_estoque: 1266.81 },
    { codigo: 'MPCH0020ACG', descricao: 'CHAPA AC ESPESSURA 2,0MM GALVANIZADO GSG14', unidade: 'KG', saldo_estoque: 1369.6 },
    { codigo: 'MPCH0047ACQ', descricao: 'CHAPA AC SAE 1045 ESPESSURA 3/16 (4,75MM)', unidade: 'KG', saldo_estoque: 5 },
  ];
  await page.route(/protheus_consulta/, (r) => {
    const d = JSON.parse(r.request().postData() || '{}');
    return r.fulfill({ contentType: 'application/json', body: JSON.stringify(d.p_depois || d.p_codigos ? [] : saldo) });
  });
  await page.addInitScript((txt) => {
    (window as unknown as { ESPELHO: number }).ESPELHO = 1;
    const f = window.fetch.bind(window);
    window.fetch = (u: RequestInfo | URL, o?: RequestInit) =>
      String(u).includes('chapas.json') ? Promise.resolve(new Response(txt)) : f(u, o);
  }, chapas);
  await page.reload({ waitUntil: 'domcontentloaded' });
  await page.locator('[data-ivarea="us"]').click();
  await page.locator('[data-ivlg="CH"]').click();
  await expect(page.locator('[data-ivcm="ac"]')).toBeVisible();
  await expect(page.locator('.iv-ch').first()).toHaveAttribute('data-ivch', 'MPCH0003ACG');
  await expect(page.locator('[data-ivch="ITSUP0072"]')).toHaveCount(0);
  const out = process.env.PREVIA_CHAPAS;
  if (out) {
    for (const [nome, w, h] of [['celular', 390, 844], ['pc', 1366, 900]] as const) {
      await page.setViewportSize({ width: w, height: h });
      for (const m of ['ac', 'ix', 'pc']) {
        await page.locator(`[data-ivcm="${m}"]`).click();
        await page.evaluate(() => document.querySelector('.iv-ups')!.scrollIntoView());
        await page.mouse.wheel(0, nome === 'pc' ? 120 : 260);
        await page.waitForTimeout(400);
        await page.screenshot({ path: `${out}/${nome}-${m}.png` });
      }
    }
    await page.locator('[data-ivcm="ac"]').click();
  }
  await page.locator('[data-ivcm="ix"]').click();
  await page.locator('[data-ivch="MPCH0008AI6"]').click();
  await expect(page.locator('#iv-t')).toHaveText('MPCH0008AI6');
});

test('espelho: R12 A2 mostra paletes na grade e botão Adicionar produto', async ({
  page,
}) => {
  // página abre como arquivo: fetch de paletes.json não passa pelo route, então troca o fetch
  await page.addInitScript(() => {
    const f = window.fetch.bind(window);
    window.fetch = (u: RequestInfo | URL, o?: RequestInit) =>
      String(u).includes('paletes.json')
        ? Promise.resolve(
            new Response(
              JSON.stringify({
                R12A2C02EP03: [['TESTPAL001', 7000, 'TRAVA DA TOMADA TESTE', 'UN']],
              }),
            ),
          )
        : f(u, o);
  });
  await page.addInitScript(() => {
    (window as unknown as { ESPELHO: number }).ESPELHO = 1;
  });
  await page.reload({ waitUntil: 'domcontentloaded' });
  await page.locator('[data-ivarea="ru"]').click();
  await page.locator('#iv-chips [data-ivr="12"]').click();
  await page.locator('#iv-and [data-iva="R12A2"]').click();
  // R09 a R16 A2: endereço do galão no padrão R12A20000000G001
  await expect(page.locator('#iv-grid [data-ivp="G|1"] .iv-ge')).toHaveText('R12A20000000G001');
  await page.locator('#iv-grid [data-ivp="G|1"]').click();
  await expect(page.locator('.iv-w')).toContainText('R12A20000000G001');
  await page.locator('.iv-w .iv-x').click();
  // paletes entram na grade dos galões, com o endereço no lugar do número
  const it = page.locator('#iv-grid [data-ivlc="TESTPAL001"]');
  await expect(it).toContainText('R12A2C02EP03');
  await expect(it).toContainText('7.000');
  // um botão só: abre a calculadora com a rua no endereço
  await page.locator('#iv-pl [data-ivpa]').click();
  await expect(page.locator('#iv-ea')).toHaveValue('R12A2');
});

test('espelho: pesquisa do Inventário mostra contados em verde, endereço e botões de imprimir (caio 29/12)', async ({
  page,
}) => {
  await page.addInitScript(() => {
    (window as unknown as { ESPELHO: number }).ESPELHO = 1;
  });
  await page.reload({ waitUntil: 'domcontentloaded' });
  await page.locator('#iv-grid [data-ivp="G|1"]').click();
  await page.locator('[data-ivmd="q"]').click();
  await page.locator('#iv-qt').fill('7');
  await page.locator('#iv-ok').click();
  await page.locator('#iv-ok').click();
  const q = page.locator('#sx-q');
  await q.fill('TESTPAR001');
  const card = page.locator('.sr').first();
  await expect(card).toHaveClass(/sr-ok/);
  await expect(card.locator('.sr-ct')).toContainText('7');
  await expect(page.locator('[data-sxpr="1"]')).toBeEnabled();
  await expect(page.locator('[data-sxpr="0"]')).toBeDisabled();
  await card.click();
  await expect(page.locator('#fi-b')).toContainText('Contado no inventário');
  await expect(page.locator('#fi-b .fi-ct2')).toContainText('G001');
  await page.keyboard.press('Escape');
  await q.fill('R01A1');
  await expect(page.locator('.sr').filter({ hasText: 'TESTPAR001' })).toHaveCount(1);
  await page.screenshot({ path: 'dist-relatorio/sx-inv.png' });
});
