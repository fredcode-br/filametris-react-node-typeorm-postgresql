# Filametris

**Gestão inteligente para impressão 3D.** Aplicação web para pequenos negócios de impressão 3D controlarem despesas, filamentos, impressoras, insumos, embalagens, produtos e projetos, e calcularem custo e preço de venda com precisão.

> Estado atual: primeira versão completa (API, front-end, motor de cálculo e dados demonstrativos), testada. Veja [Funcionalidades](#funcionalidades) e o [Roadmap](docs/ROADMAP.md).

## Tecnologias

| Camada         | Tecnologias                                                                                                                                       |
| -------------- | ------------------------------------------------------------------------------------------------------------------------------------------------- |
| Front-end      | React 19, TypeScript, Vite, Tailwind CSS 4, componentes no padrão shadcn/ui, React Router, TanStack Query, React Hook Form, Zod, Recharts, Lucide |
| Back-end       | Node.js 22, Express 5, TypeORM 1, PostgreSQL 16, Zod, OpenAPI/Swagger, Argon2, Pino                                                               |
| Compartilhado  | `@filametris/calc-engine` (cálculos em decimal.js) e `@filametris/shared` (schemas Zod)                                                           |
| Infraestrutura | pnpm workspaces, Docker Compose, Mailpit, armazenamento local ou S3, GitHub Actions                                                               |
| Qualidade      | TypeScript estrito, ESLint, Prettier, Vitest                                                                                                      |

## Estrutura

```
apps/
  api/                 API REST (Express + TypeORM)
    src/config/        variáveis de ambiente validadas
    src/database/      entidades base, data source, migrations, seeds
    src/lib/           contexto da requisição, repositório por empresa, erros, OpenAPI
    src/middlewares/   autenticação e tratamento de erros
    src/modules/       um diretório por módulo (entidades, serviço, rotas)
    test/              testes de integração
  web/                 front-end React (páginas, componentes, layouts, cliente da API)
packages/
  calc-engine/         motor de cálculo puro, usado pela API e pelo front-end
  shared/              contratos Zod (validação e tipos) compartilhados
docs/                  requisitos, arquitetura, banco, regras, cálculos, API, roadmap
```

## Requisitos

- Node.js 22.12 ou superior e pnpm 10 (`corepack enable`)
- Docker e Docker Compose (ou um PostgreSQL 16 local)

## Instalação e execução

```bash
cp .env.example .env              # ajuste JWT_ACCESS_SECRET
corepack enable
pnpm install
docker compose up -d postgres mailpit   # PostgreSQL em localhost:5433
pnpm db:migrate                   # cria o esquema
pnpm db:seed                      # opcional: conta demonstrativa
pnpm dev                          # API em :3333 e front-end em http://localhost:5173
```

Conta demonstrativa (dados fictícios, criada por `pnpm db:seed`): **demo@filametris.app** / **Demo1234**.

- Swagger: http://localhost:3333/api/docs (JSON em `/api/docs.json`)
- Saúde: http://localhost:3333/health
- E-mails de desenvolvimento (recuperação de senha): http://localhost:8025

Para subir tudo em contêineres, incluindo a API com migrations automáticas e o front-end servido pelo nginx:

```bash
docker compose up -d --build
docker compose exec api node dist/database/seeds/demo.js   # opcional: conta demonstrativa
```

Front-end em http://localhost:8080 (o nginx encaminha `/api` para a API).

Os arquivos enviados ficam numa pasta do computador, organizada para ser aberta no Explorador de Arquivos:

```
<Empresa>/
  Produtos/
    INF0001COL - Suporte notebook/
      arquivobase.stl          arquivos base (STL, OBJ, STEP)
      Imagens/Imagem1.png
      Projetos/projeto1.3mf    projetos de impressão (3MF, G-code), inclusive os dos projetos
  Projetos/Teste de suporte/   arquivos de um projeto sem produto
  Despesas/2026-12/2026-12-10 Conta de luz.pdf
  Lixeira/                     arquivos que nenhum cadastro usa mais (nunca são apagados)
.cache/miniaturas/             miniaturas das imagens (refeitas sozinhas se apagadas)
```

No Docker, a pasta é `FILES_DIR` no `.env` (padrão `./arquivos`; pode ser absoluta, como `D:\Filametris\Arquivos`). Sem Docker, é `STORAGE_LOCAL_DIR`. Renomear o produto ou mudar o SKU renomeia a pasta. Ao iniciar, a API organiza arquivos enviados antes desse formato. No Linux, crie a pasta antes e dê permissão ao usuário 1000 (`sudo chown 1000 arquivos`). Em produção, `STORAGE_DRIVER=s3` usa qualquer serviço compatível com S3 (AWS S3, Cloudflare R2, Backblaze B2...), com a mesma organização das chaves.

Se a porta 5433 também estiver ocupada, defina outra em `POSTGRES_PORT` no `.env` e ajuste `DATABASE_URL`.

## Atalho na área de trabalho (Windows)

```powershell
powershell -ExecutionPolicy Bypass -File scripts\criar-atalho.ps1
```

Cria o atalho **Filametris** na área de trabalho. Ao clicar, ele abre o Docker Desktop se estiver fechado, inicia os containers e abre http://localhost:8080 no navegador quando o sistema estiver pronto. Se já estiver rodando, abre na hora. Erros aparecem numa janela, com detalhes em `scripts\iniciar.log`.

## Backup (Windows)

Os scripts em `scripts/` fazem backup do banco do Docker Compose em uma pasta (que pode ser sincronizada pelo Google Drive ou OneDrive):

```powershell
# backup agora (mantém os 30 mais novos)
powershell -ExecutionPolicy Bypass -File scripts\backup.ps1 -BackupDir "D:\Filametris\Arquivos\Empresa\Backups"
# agenda um backup diário (12:30; se o PC estiver desligado, roda assim que ligar)
powershell -ExecutionPolicy Bypass -File scripts\install-backup-task.ps1 -BackupDir "D:\Filametris\Arquivos\Empresa\Backups"
# restaura um backup (guarda antes uma cópia dos dados atuais)
powershell -ExecutionPolicy Bypass -File scripts\restore.ps1 -DumpFile "D:\...\filametris-2026-12-23_123000.dump"
```

Os arquivos enviados (imagens, STL, comprovantes) já ficam na pasta `FILES_DIR`; copie ou sincronize essa pasta também. Cada execução é registrada em `backup.log`, na pasta dos backups.

## Configuração

Todas as variáveis estão documentadas em [`.env.example`](.env.example) e são validadas na inicialização (`apps/api/src/config/env.ts`). Em produção, defina um `JWT_ACCESS_SECRET` longo e aleatório, `COOKIE_SECURE=true` e `CORS_ORIGINS` com o domínio do front-end.

## Scripts

| Comando                                     | O que faz                                                  |
| ------------------------------------------- | ---------------------------------------------------------- |
| `pnpm dev`                                  | API e front-end em modo watch                              |
| `pnpm dev:api` / `pnpm dev:web`             | Só a API / só o front-end (Vite, proxy de `/api`)          |
| `pnpm build`                                | Compila todos os pacotes                                   |
| `pnpm typecheck`                            | Verificação de tipos em todo o monorepo                    |
| `pnpm lint` / `pnpm format:check`           | ESLint e Prettier                                          |
| `pnpm test`                                 | Todos os testes (a API precisa de PostgreSQL, veja abaixo) |
| `pnpm db:migrate`                           | Executa migrations pendentes                               |
| `pnpm db:seed`                              | Cria a conta demonstrativa (ignora se já existir)          |
| `pnpm --filter @filametris/api db:generate` | Gera migration a partir das entidades                      |
| `pnpm --filter @filametris/api db:revert`   | Desfaz a última migration                                  |

## Testes

```bash
pnpm --filter @filametris/calc-engine test   # 46 testes do motor de cálculo
pnpm --filter @filametris/shared test        # 9 testes de contratos
TEST_DATABASE_URL=postgres://filametris:filametris@localhost:5433/filametris_test \
  pnpm --filter @filametris/api test         # 27 testes de integração
pnpm --filter @filametris/web test           # 9 testes do front-end (formatação, calculadora, cliente, telas de acesso)
```

Os testes da API recriam o esquema no banco indicado em `TEST_DATABASE_URL` (padrão: `filametris_test` no PostgreSQL local). Crie o banco antes: `createdb -U filametris filametris_test`.

## Funcionalidades

| Módulo                                                                           | API    | Telas  |
| -------------------------------------------------------------------------------- | ------ | ------ |
| Autenticação (cadastro, login, logout, recuperação e alteração de senha, perfil) | Pronto | Pronto |
| Multiempresa com isolamento total                                                | Pronto | —      |
| Despesas, categorias, recorrência, comprovantes, CSV                             | Pronto | Pronto |
| Filamentos e compras (preço médio ponderado)                                     | Pronto | Pronto |
| Impressoras (energia, depreciação, manutenção)                                   | Pronto | Pronto |
| Insumos, unidades e embalagens                                                   | Pronto | Pronto |
| Estoque de produtos, impressões e sincronização com o Mercado Livre              | Pronto | Pronto |
| Produtos, kits, imagens e arquivos de impressão                                  | Pronto | Pronto |
| Parâmetros e perfis de venda                                                     | Pronto | Pronto |
| Projetos, precificação, simulação e versões                                      | Pronto | Pronto |
| Calculadora rápida                                                               | Pronto | Pronto |
| Dashboard                                                                        | Pronto | Pronto |
| Dados demonstrativos                                                             | Pronto | —      |

Detalhes em [docs/REQUIREMENTS.md](docs/REQUIREMENTS.md) e próximas versões em [docs/ROADMAP.md](docs/ROADMAP.md).

## Documentação

- [Requisitos](docs/REQUIREMENTS.md)
- [Arquitetura](docs/ARCHITECTURE.md)
- [Banco de dados](docs/DATABASE.md)
- [Regras de negócio](docs/BUSINESS_RULES.md)
- [Cálculos](docs/CALCULATIONS.md)
- [API](docs/API.md)
- [Publicação no Railway](docs/DEPLOY.md)
- [Roadmap](docs/ROADMAP.md)
- [Changelog](CHANGELOG.md)
