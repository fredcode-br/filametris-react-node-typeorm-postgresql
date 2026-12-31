# Changelog

Formato baseado em [Keep a Changelog](https://keepachangelog.com/pt-BR/1.1.0/). Versões seguem [SemVer](https://semver.org/lang/pt-BR/).

## [Não lançado]

### Alterado

- O sistema passa a se chamar **Extrumio** (antes, Filametris): telas, logo, documentação, API e pacotes (`@extrumio/*`). O banco de dados, o projeto do Docker Compose, os arquivos de backup e a tarefa agendada do Windows mantêm o nome antigo, para continuar usando os dados que já existem.

### Adicionado

- Monorepo pnpm com `apps/api`, `apps/web`, `packages/calc-engine` e `packages/shared`; TypeScript estrito, ESLint, Prettier, Vitest e CI no GitHub Actions.
- Docker Compose com PostgreSQL 16 (porta 5433 no host), Mailpit (e-mails), a API e a web.
- `@extrumio/calc-engine`: motor de cálculo puro em aritmética decimal (filamento, impressora, insumos, embalagens, projeto com taxa de falha, precificação com perfis de venda, arredondamento, preço mínimo e simulação). 46 testes.
- `@extrumio/shared`: contratos Zod compartilhados entre API e web, com aceitação de vírgula decimal. 9 testes.
- API REST `/api/v1` (Express 5 + TypeORM 1 + PostgreSQL) com documentação Swagger em `/api/docs`:
  - autenticação com Argon2id, token de acesso de 15 minutos e refresh em cookie httpOnly com rotação e detecção de reutilização; recuperação e alteração de senha; perfil;
  - multiempresa por `organization_id` com repositório que sempre filtra pela organização;
  - despesas (categorias, recorrência, vencidas, comprovante, totais, CSV), filamentos (compras e preço médio ponderado), impressoras, insumos, embalagens, produtos (kits, imagens, arquivos), parâmetros e perfis de venda, unidades;
  - projetos com quatro partes, cálculo pelo mesmo motor do front-end, finalização com versão imutável, reabertura, duplicação, simulação e prévia;
  - dashboard com indicadores, séries para gráficos e listas;
  - auditoria das alterações.
- Migrations iniciais (esquema e dados de sistema).
- 26 testes de integração da API contra PostgreSQL real (autenticação, isolamento entre empresas, cadastros, projetos).
- Documentação em `docs/`.
- Front-end `apps/web` (React 19, Vite 8, Tailwind 4, componentes no padrão shadcn/ui, TanStack Query, React Hook Form + Zod) com todas as telas: acesso, dashboard com 5 gráficos (com visão em tabela), projetos com cálculo em tempo real, calculadora rápida (salvar como projeto), produtos, filamentos, impressoras, insumos, embalagens, despesas, configurações e perfil. Tema claro e escuro, menu recolhível, layout responsivo. 9 testes.
- Dados demonstrativos (`pnpm db:seed`): conta demo@extrumio.app com empresa identificada como fictícia.
- Imagem Docker do front-end (nginx) no Docker Compose, em http://localhost:8080.

- Página do produto: **Imprimir etiqueta** gera a etiqueta térmica de 50 × 20 mm com nome e SKU, com prévia, quebra de linha ajustável e quantidade.
- Estoque de produtos com quantidade atual e mínima, aviso de estoque baixo e histórico de movimentações.
- Seção Impressões: cada impressão de um projeto com status, peças que resultaram e lançamento no estoque (com estorno).
- Integração com o Mercado Livre em Configurações › Integrações: vendas descontam do estoque, e mudanças de estoque atualizam os anúncios vinculados. Migração `StockPrintsMercadoLivre`.
- Integração com a Shopee em Configurações › Integrações, com as mesmas funções da integração com o Mercado Livre. Um produto pode estar nas duas lojas: a venda em uma atualiza a outra. Novas variáveis `SHOPEE_PARTNER_ID` e `SHOPEE_PARTNER_KEY`, migração `ShopeeIntegration`.
- Telas adaptadas a celular e tablet: tabelas viram fichas quando falta largura (`<Table stack>` e `label` nas células), filtros, formulários e janelas ajustados à tela, alvos de toque maiores, menu lateral com foco e bloqueio de rolagem, e barra fixa com custo e preço no editor de projeto e na calculadora.
- SKU automático de produtos no formato `INF0001COL` (código da categoria + número sequencial na categoria + código da cor). As categorias de produto têm código de 3 letras único, e há um cadastro de cores (16 cores iniciais). O produto passa a ter cor. Migração `ProductSku` cria as cores e os códigos das categorias que já existiam.
- Arquivos organizados em pastas no computador: `<Empresa>/Produtos/<SKU - Nome>/` com o arquivo base na raiz e as subpastas `Imagens` e `Projetos`; comprovantes em `<Empresa>/Despesas/<AAAA-MM>/`; removidos em `Lixeira`. No Docker, a pasta é `FILES_DIR`. Arquivos de impressão ganham o tipo base ou projeto (migração `ProductFileKind`). A API organiza os arquivos antigos ao iniciar.
- SKUs já digitados no formato `CCC0000CCC` são aproveitados (código da categoria, número e cor), sem mudar o SKU.
- SKU obrigatório e sem repetição: categoria e cor são obrigatórias no produto e o SKU é sempre gerado. SKUs de produtos excluídos ou substituídos ficam reservados (`retired_skus`), e a unicidade inclui produtos arquivados (migração `ProductSkuUnique`). A lista de produtos avisa e filtra os que ainda estão sem SKU.
- Configurações › Categorias e cores: seções e subcategorias podem ser recolhidas e expandidas (a escolha fica salva no navegador).
- Arquivos de impressão nos projetos (STL, 3MF, OBJ, G-code, STEP, por envio de vários de uma vez ou por link), guardados na pasta `Projetos` do produto (migração `ProjectFiles`).
- Imagens de produto mais rápidas: miniaturas WebP geradas pela API, links que o navegador mantém em cache durante o dia e uma única requisição para as imagens de uma lista.
- Atalho na área de trabalho do Windows (`scripts/criar-atalho.ps1` e `scripts/iniciar.ps1`): inicia o Docker e o Extrumio e abre o navegador.
- Scripts de backup para Windows (`scripts/backup.ps1`, `restore.ps1` e `install-backup-task.ps1`): backup diário do banco em uma pasta, mantendo os 30 mais novos.
- Publicação em um único contêiner (`Dockerfile` da raiz): a API também serve o front-end (`WEB_DIST_DIR`). Guia para o Railway em `docs/DEPLOY.md`. Novas variáveis `ALLOW_REGISTRATION` (fecha o cadastro público) e `CLIENT_IP_HEADER`.

### Corrigido

- Busca de anúncios do Mercado Livre: o endereço `/items?ids=` foi desativado (erro 410) e deu lugar a `/items/bulk`. Um anúncio que falha só na leitura não é mais tratado como encerrado.
- Atalho e backup: o Docker Desktop é encontrado onde estiver instalado (registro do Windows, pasta do comando `docker`, Arquivos de Programas ou menu Iniciar), em vez de só em `C:\Program Files`.
- Nomes de arquivos com acentos eram gravados quebrados ("TrÃªs"); os nomes já gravados são corrigidos pela migração `AdoptExistingSkus`.

### Alterado

- O MinIO saiu do Docker Compose: as imagens `minio/minio` e `minio/mc` deixaram de ser publicadas. O padrão agora é `STORAGE_DRIVER=local`; o driver S3 continua disponível para serviços compatíveis.
- Alterar a senha encerra as sessões dos outros dispositivos; a sessão atual continua ativa.
