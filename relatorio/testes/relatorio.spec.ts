import { test, expect } from '@playwright/test';
import path from 'node:path';
import { pathToFileURL } from 'node:url';

// Página montada antes pelo script (npm run test:relatorio).
const pagina = pathToFileURL(path.resolve('dist-relatorio/pagina.html')).href;

test.beforeEach(async ({ page }) => {
  // Sem internet para CDNs no teste: o 3D e as fontes podem falhar sem quebrar a página.
  const erros: string[] = [];
  page.on('pageerror', (e) => erros.push(e.message));
  await page.goto(pagina, { waitUntil: 'domcontentloaded' });
  await expect(page.locator('.tabs button')).toHaveCount(3);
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

test('Relatório normal: quadrado pequeno, legenda visível', async ({ page }) => {
  await page.locator('.tabs button').nth(1).click();
  await expect(page.locator('.ru-key')).toBeVisible();
  await expect(page.locator('.gl.gx')).toHaveCount(0);
  await expect(page.locator('#ru-map')).toHaveCount(0);
});

test('espelho: só o Inventário, galões com código e cores de vazio/sem código', async ({ page }) => {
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
  if (await vz.count()) await expect(vz.first()).toHaveAttribute('data-g', /^(no|sc|todo)$/);
});

test('espelho: aba Inventário conta pelo peso e mostra saldo e diferença', async ({ page }) => {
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
  await expect(page.locator('#iv-grid [data-ivp="G|1"]')).toHaveAttribute('data-v', 'ct');
  // a contagem fica no aparelho: some do localStorage e volta do IndexedDB
  await page.waitForTimeout(300);
  await page.evaluate(() => localStorage.removeItem('stoq-inventario-v1'));
  await page.reload({ waitUntil: 'domcontentloaded' });
  await expect(page.locator('#iv-grid [data-ivp="G|1"]')).toHaveAttribute('data-v', 'ct');
  // só quantidade: mostra os kg
  await page.locator('#iv-grid [data-ivp="G|2"]').click();
  await page.locator('[data-ivmd="q"]').click();
  await page.locator('#iv-pu').fill('10');
  await page.locator('#iv-qt').fill('50');
  await expect(page.locator('.iv-rq b')).toHaveText('0,526'); // 50 × 10 g ÷ 0,95
  await page.locator('.iv-x').click();
  // avulso por Data Matrix
  await page.locator('[data-ivm="av"]').click();
  await page.locator('#iv-q').fill('~1251TESTPAR001~13712');
  await page.locator('#iv-q').press('Enter');
  await expect(page.locator('#iv-t')).toHaveText('TESTPAR001');
});

test('Relatório normal não tem aba Inventário', async ({ page }) => {
  await expect(page.locator('.tabs [data-tab="inv"]')).toHaveCount(0);
});
