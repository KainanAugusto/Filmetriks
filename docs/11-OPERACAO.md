# 11 — Operação em produção

O aplicativo está disponível em `https://kainan.site/portfolio/filmetriks/`, na EC2 existente. Nginx termina o HTTPS; a web escuta apenas em `127.0.0.1:3040` e a API em `127.0.0.1:3041`. O prefixo `/portfolio/filmetriks/api/` é encaminhado à API própria. O navegador nunca recebe a credencial do TMDB.

## Build e publicação

Execute `bash deploy/deploy.sh TAG` na estação de trabalho com Docker iniciado. As imagens `linux/amd64` são construídas localmente, enviadas por SSH e carregadas no servidor. Não faça builds na EC2 compartilhada de 2 GB. O runtime da web usa o output standalone do Next; a API leva somente dependências de produção.

O prefixo é definido no build por `NEXT_PUBLIC_BASE_PATH`; a URL do cliente por `NEXT_PUBLIC_API_URL`. `SITE_URL` define as URLs canônicas e o sitemap. `API_URL=http://api:3001` é resolvida somente dentro da rede Docker. O Compose de desenvolvimento mantém URLs locais.

O matcher do `proxy.ts` inclui explicitamente `/`: com `basePath`, o padrão genérico exige uma barra após o prefixo e não cobre sozinho `/portfolio/filmetriks`. Sem essa entrada, o Next remove a barra final e a home responde 404 antes da negociação de idioma. `bash deploy/check-public.sh` verifica a entrada exata usada pelo portfólio, com e sem barra, em inglês e português; o deploy executa essa conferência após publicar.

## Credenciais e configuração

`/srv/apps/filmetriks/.env.credentials` contém somente `TMDB_ACCESS_TOKEN` e/ou `TMDB_API_KEY`, com modo 600. Deve ser provisionado via SSH antes do primeiro deploy e nunca ir para Git ou contexto Docker. `/srv/apps/filmetriks/.env.host` contém as duas referências de imagem publicadas; a versão anterior fica em `.env.previous`.

Os dois serviços usam usuário sem privilégios, filesystem somente leitura, limites de memória de 192 MB, heap de 128 MB, logs rotativos e reinício automático. A API limita as chamadas ao TMDB a 10/s e concorrência 5. O Nginx limita visitantes da API a 5 requisições/s com rajada 15; requisições acima disso recebem 429. Não há banco nem migração.

Na EC2 compartilhada, `TMDB_WARMUP_ENABLED=false` impede o aquecimento das análises em lote. `TMDB_REFERENCE_WARMUP_ENABLED=true` prepara apenas a referência (~110 chamadas), em segundo plano após abrir HTTP e diariamente às 08:30 UTC; isso reduz a espera do primeiro visitante após restart. `CACHE_MAX_ENTRIES=500` limita o cache da API. Os healthchecks usam o `wget` do Alpine a cada 60 s, sem abrir outro processo Node: API em `/health/live`, web no arquivo estático `/portfolio/filmetriks/health.txt`. A web pode subir antes de existir referência, e uma indisponibilidade externa recebe o estado de erro próprio da aplicação.

## Validação e rollback

Antes do deploy: `pnpm lint`, `pnpm typecheck`, `pnpm test`, `pnpm build`, revisão dos arquivos staged e verificação de segredos. Depois: healthchecks locais HTTP 200; home, filme, score, pessoa, seleção, comparação, analytics e mapa em PT/EN; busca, troca de região, trailer, tema, teclado e largura mobile. Após uma leitura real que calcula score, o diagnóstico `/health` deve informar TMDB `up` e referência preenchida; no boot pode informar `unknown` e referência `null` sem impedir a inicialização.

O instalador aguarda os healthchecks antes de atualizar Nginx e restaura as referências anteriores de imagem quando uma atualização falha. `nginx -t` precede qualquer reload. Antes de alterar Nginx, os quatro arquivos envolvidos são guardados em `config-backups/TAG.SUFIXO`: rotas do portfólio, limite global da API e os dois snippets do Filmetriks. Cada tentativa cria um diretório próprio, preservando backups anteriores.

Se a instalação, a validação ou o reload falhar, os quatro arquivos são restaurados; arquivos que não existiam antes são removidos. Havendo uma release anterior, suas imagens também são restauradas. O Nginx anterior é validado e recarregado; uma falha nessa recuperação é reportada no terminal. O symlink `current` só muda depois de todos esses passos terem sucesso. Para rollback manual, restaure `.env.previous` em `.env.host` e execute o Compose da release anterior com os dois env-files; recupere os quatro arquivos a partir do backup correspondente antes de validar e recarregar Nginx.

O estado de negócio é reconstruído do TMDB; não há dado de usuário a preservar. O backup privado existente do servidor deve incluir `/srv/apps/filmetriks/.env.credentials`, `.env.host`, releases e snippets Nginx. Credenciais não devem aparecer em relatórios ou logs.
