# Filametris

**Gestão inteligente para impressão 3D.** Aplicação web para pequenos negócios de impressão 3D controlarem despesas, filamentos, impressoras, insumos, embalagens, produtos e projetos, e calcularem custo e preço de venda com precisão.

> Estado atual: back-end, motor de cálculo e contratos prontos e testados. O front-end (`apps/web`) e os dados demonstrativos estão em desenvolvimento. Veja [Funcionalidades](#funcionalidades).

## Tecnologias

| Camada         | Tecnologias                                                                                                                                       |
| -------------- | ------------------------------------------------------------------------------------------------------------------------------------------------- |
| Front-end      | React 19, TypeScript, Vite, Tailwind CSS 4, componentes no padrão shadcn/ui, React Router, TanStack Query, React Hook Form, Zod, Recharts, Lucide |
| Back-end       | Node.js 22, Express 5, TypeORM 1, PostgreSQL 16, Zod, OpenAPI/Swagger, Argon2, Pino                                                               |
| Compartilhado  | `@filametris/calc-engine` (cálculos em decimal.js) e `@filametris/shared` (schemas Zod)                                                           |
| Infraestrutura | pnpm workspaces, Docker Compose, MinIO (S3), Mailpit, GitHub Actions                                                                              |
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
  web/                 front-end React (em desenvolvimento)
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
docker compose up -d postgres minio minio-setup mailpit
pnpm db:migrate                   # cria o esquema
pnpm dev:api                      # API em http://localhost:3333
```

- Swagger: http://localhost:3333/api/docs (JSON em `/api/docs.json`)
- Saúde: http://localhost:3333/health
- E-mails de desenvolvimento (recuperação de senha): http://localhost:8025
- Console do MinIO: http://localhost:9001 (filametris / filametris-secret)

Para subir tudo em contêineres, incluindo a API com migrations automáticas:

```bash
docker compose up -d --build
```

Sem MinIO, use `STORAGE_DRIVER=local` para gravar arquivos em `STORAGE_LOCAL_DIR`.

## Configuração

Todas as variáveis estão documentadas em [`.env.example`](.env.example) e são validadas na inicialização (`apps/api/src/config/env.ts`). Em produção, defina um `JWT_ACCESS_SECRET` longo e aleatório, `COOKIE_SECURE=true` e `CORS_ORIGINS` com o domínio do front-end.

## Scripts

| Comando                                     | O que faz                                                  |
| ------------------------------------------- | ---------------------------------------------------------- |
| `pnpm dev:api`                              | API em modo watch                                          |
| `pnpm build`                                | Compila todos os pacotes                                   |
| `pnpm typecheck`                            | Verificação de tipos em todo o monorepo                    |
| `pnpm lint` / `pnpm format:check`           | ESLint e Prettier                                          |
| `pnpm test`                                 | Todos os testes (a API precisa de PostgreSQL, veja abaixo) |
| `pnpm db:migrate`                           | Executa migrations pendentes                               |
| `pnpm --filter @filametris/api db:generate` | Gera migration a partir das entidades                      |
| `pnpm --filter @filametris/api db:revert`   | Desfaz a última migration                                  |

## Testes

```bash
pnpm --filter @filametris/calc-engine test   # 46 testes do motor de cálculo
pnpm --filter @filametris/shared test        # 9 testes de contratos
TEST_DATABASE_URL=postgres://filametris:filametris@localhost:5432/filametris_test \
  pnpm --filter @filametris/api test         # 26 testes de integração
```

Os testes da API recriam o esquema no banco indicado em `TEST_DATABASE_URL` (padrão: `filametris_test` no PostgreSQL local). Crie o banco antes: `createdb -U filametris filametris_test`.

## Funcionalidades

| Módulo                                                                           | API                    | Telas              |
| -------------------------------------------------------------------------------- | ---------------------- | ------------------ |
| Autenticação (cadastro, login, logout, recuperação e alteração de senha, perfil) | Pronto                 | Em desenvolvimento |
| Multiempresa com isolamento total                                                | Pronto                 | —                  |
| Despesas, categorias, recorrência, comprovantes, CSV                             | Pronto                 | Em desenvolvimento |
| Filamentos e compras (preço médio ponderado)                                     | Pronto                 | Em desenvolvimento |
| Impressoras (energia, depreciação, manutenção)                                   | Pronto                 | Em desenvolvimento |
| Insumos, unidades e embalagens                                                   | Pronto                 | Em desenvolvimento |
| Produtos, kits, imagens e arquivos de impressão                                  | Pronto                 | Em desenvolvimento |
| Parâmetros e perfis de venda                                                     | Pronto                 | Em desenvolvimento |
| Projetos, precificação, simulação e versões                                      | Pronto                 | Em desenvolvimento |
| Calculadora rápida                                                               | Motor e prévia prontos | Em desenvolvimento |
| Dashboard                                                                        | Pronto                 | Em desenvolvimento |
| Dados demonstrativos                                                             | Pendente               | —                  |

Detalhes em [docs/REQUIREMENTS.md](docs/REQUIREMENTS.md) e próximas versões em [docs/ROADMAP.md](docs/ROADMAP.md).

## Documentação

- [Requisitos](docs/REQUIREMENTS.md)
- [Arquitetura](docs/ARCHITECTURE.md)
- [Banco de dados](docs/DATABASE.md)
- [Regras de negócio](docs/BUSINESS_RULES.md)
- [Cálculos](docs/CALCULATIONS.md)
- [API](docs/API.md)
- [Roadmap](docs/ROADMAP.md)
- [Changelog](CHANGELOG.md)
