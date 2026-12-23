# Stoq (antigo Relatório Almoxarifado)

**Desde 21/12/2026 o Stoq é uma aba do ScanLog** (`/ScanLog/relatorio/`), sem depender do
Artifact do Claude. O código vem deste diretório (o build gera `relatorio/pagina.html` com o
estado vazio) e os dados vêm do Supabase (`relatorio_espelho`). Quem só olha lê com a chave
pública; o dono edita com a conta de **Administrador** do ScanLog (mesma sessão do app, papel
`admin`, migração `0019`). O dono também aplica o Protheus sozinho ao abrir (`apiSync`).
Módulo de gravação: `relatorio/nuvem/` → `public/relatorio/vendor/stoq-nuvem.js`
(`npm run build:stoq-nuvem`). Tradução automática dos descritivos só existe no Artifact.

## Histórico: Artifact

Código-fonte da página publicada como Artifact do Claude
(link usado na empresa: `claude.ai/artifact/JwzBD193RLXEucT44kCGFH`) e copiada
para o site espelho (`public/relatorio/`).

- `src/pagina.html` — esqueleto da página, com as marcas `/*APP-CSS*/`, `/*ESTADO*/` e `/*APP-JS*/`.
- `src/app.css`, `src/app.js` — estilo e código (JS de navegador, sem build).
- `montar.mjs` — junta o código com um estado (dados) e gera a página.
- `separar.mjs` — o inverso: tira o código de uma página publicada para `src/`.
- `exemplo-estado.json` — dados de teste (fictícios). Os dados reais **não** ficam no repositório.
- `testes/` — teste automático (Playwright): abas, pesquisa, ficha, idiomas, galão.

## Fluxo para mudar o Relatório

1. Baixar a página publicada (Artifact → ler) para `pagina-ao-vivo.html`.
2. Se o código publicado mudou fora do repositório: `node relatorio/separar.mjs pagina-ao-vivo.html`.
3. Editar `src/app.css` / `src/app.js`.
4. `npm run test:relatorio` (monta com o exemplo e testa).
5. `node relatorio/montar.mjs pagina-ao-vivo.html saida.html` (mantém o estado real, comprimido `z1:`).
6. Publicar `saida.html` no **mesmo** link do Artifact. Manter: rodapé legal, capability `mcp` + `espSync` (espelho), estado `z1:`.

O site espelho troca sozinho Google Fonts / jsDelivr / cdnjs pelos arquivos de
`public/relatorio/fontes` e `public/relatorio/vendor` (bloqueados na China).
