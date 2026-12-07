# Sincronizador Protheus → Supabase

O Protheus só existe na rede da empresa (endereço do tipo
`http://SERVIDOR:PORTA/rest/MODULO/consultar/produto`). Este script roda num PC
de lá, seg a sex às 0h30, e copia os produtos **desbloqueados** para
`public.protheus_produtos` (migração `supabase/migrations/0007_protheus.sql`).
As páginas leem só do Supabase.

- Instalar: copiar `instalar.bat`, `instalar.ps1`, `sync.ps1` e
  `0007_protheus.sql` para uma pasta no PC e abrir `instalar.bat`. Ele pede
  usuário/senha **e o endereço do Protheus**, agenda a tarefa "ScanLog Sync
  Protheus", copia o SQL para colar no SQL Editor e roda um teste de 3 páginas.
- Segredos e o endereço do Protheus ficam em `%LOCALAPPDATA%\ScanLogSync`
  (usuário/senha criptografados pelo Windows/DPAPI; endereço em
  `protheus-url.txt`). O banco guarda só o sha256 do token. Nada disso — nem o
  endereço interno — vai para o repositório, que é público.
- Log: `%LOCALAPPDATA%\ScanLogSync\sync.log`.
- Atualizar o `sync.ps1` num PC já instalado: `atualizar.bat` (não pede senha).

Comportamento da API (testado em 29/10/2026): Basic auth; filtros `Produto` e
`Bloqueado` ignorados; cada chamada leva ~45 s; páginas de 500+ podem voltar
`204` com corpo (o `Invoke-RestMethod` recusa, por isso `curl.exe`). O script
usa páginas de 100, 8 consultas ao mesmo tempo (o servidor aguenta; 8 páginas
levam o tempo de uma) e, se uma falha, tenta de 10 em 10 e depois de 1 em 1,
pulando só o item com defeito. Só apaga códigos que sumiram quando a leitura foi
completa e gravou pelo menos 80% do que já havia.

Os `.ps1` são só ASCII de propósito: o PowerShell 5.1 lê arquivo sem BOM como ANSI.

**Leitura rapida (terca a sexta):** a segunda-feira le tudo e anota em
`%LOCALAPPDATA%\ScanLogSync\bloqueadas-100.json` (um arquivo por tamanho de pagina) as paginas que vieram 100% de
bloqueados. De terca a sexta essas paginas nao sao baixadas (menos tempo no
Protheus). A leitura rapida nunca apaga codigos (`completo=false` no Supabase);
quem apaga e a completa de segunda. Para forcar leitura completa, apague o
`bloqueadas.json`.

**Ajustes sem reinstalar** (arquivos de texto só com o número, em
`%LOCALAPPDATA%\ScanLogSync`): `juntas.txt` = consultas ao mesmo tempo (1 a 64);
`tamanho.txt` = itens por página (múltiplo de 10, até 1000). Apagar o arquivo
volta ao padrão (16/8 consultas, páginas de 100).

**Prioridade IT e MP:** a cada leitura o sincronizador anota o prefixo do primeiro
codigo de cada pagina (`prefixos-100.json`). Nas leituras seguintes ele le
primeiro as paginas de IT e MP (as que o Relatorio usa) e so depois o resto.
