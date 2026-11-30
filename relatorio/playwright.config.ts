import { defineConfig } from '@playwright/test';
// Teste rápido do Relatório (Artifact): abre a página montada com o estado de
// exemplo direto do disco, sem servidor. Rodar: npm run test:relatorio
export default defineConfig({
  testDir: './testes',
  workers: 1,
  timeout: 60000,
  reporter: [['list']],
  use: { headless: true, viewport: { width: 390, height: 844 } },
});
