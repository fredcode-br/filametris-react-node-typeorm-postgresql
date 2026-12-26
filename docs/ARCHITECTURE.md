# Arquitetura — Filametris

## Visão geral

Monorepo **pnpm workspaces** com duas aplicações e dois pacotes compartilhados:

```
filametris/
├── apps/
│   ├── api/            # API REST: Express 5 + TypeORM 1 + PostgreSQL
│   └── web/            # SPA: React 19 + Vite 8 + Tailwind 4 + componentes no padrão shadcn/ui
├── packages/
│   ├── calc-engine/    # Motor de cálculo puro (decimal.js), usado pela API e pela web
│   └── shared/         # Contratos: schemas Zod, enums e tipos (validação de formulário e da API)
├── docs/               # Esta documentação
├── docker-compose.yml  # PostgreSQL, Mailpit, API e web
└── .github/workflows/  # CI: lint, formatação, typecheck, testes e build
```

A web calcula na hora (feedback instantâneo) com o **mesmo** `@filametris/calc-engine`; a API roda o mesmo código, recalcula e só então persiste. As regras de negócio de custo e preço existem em um único lugar.

## Back-end (`apps/api`)

Monólito modular, um módulo por domínio em `src/modules/<domínio>`:

| Arquivo        | Papel                                                                                                      |
| -------------- | ---------------------------------------------------------------------------------------------------------- |
| `*.entity.ts`  | Entidades TypeORM (tabelas)                                                                                |
| `*.service.ts` | Regras de negócio, transações e chamadas ao motor de cálculo                                               |
| `*.routes.ts`  | Endpoints: rota Express + validação Zod + documentação OpenAPI declaradas juntas (`lib/http.ts → route()`) |

Fluxo de uma requisição:

1. `middlewares/authenticate.ts` lê o `Authorization: Bearer <jwt>` e preenche `req.auth` (usuário, organização, papel e fuso).
2. `route()` exige autenticação (padrão), valida `body`, `query` e `params` com os schemas de `@filametris/shared` e cria um `RequestContext`.
3. O service usa `ctx.repo(Entidade)`, um **`TenantRepository`** que sempre filtra e grava `organization_id`. Registro de outra organização se comporta como inexistente (404).
4. Erros viram `{ error: { code, message, details } }` com mensagens em pt-BR (`middlewares/error-handler.ts`), incluindo erros do motor (`CALC_*`) e violações do banco (409/422).

Outros pontos:

- **Transações**: `ctx.transaction(fn)` (reutiliza a transação corrente quando já existe).
- **Auditoria**: `audit()` grava criações, alterações, mudanças de status e exclusões de despesas, recorrências e projetos em `audit_logs`, na mesma transação.
- **Valores derivados** (R$/g, comprimento do rolo, depreciação/h, custo de insumo e de embalagem) não são gravados nos cadastros: `modules/costing` os calcula pelo motor a cada leitura. Só ficam congelados nos cálculos e versões de projeto.
- **Arquivos**: driver local (padrão: uma pasta do computador montada no Docker, `FILES_DIR`) ou S3 compatível (`STORAGE_DRIVER`). As chaves seguem pastas legíveis por empresa, produto (Imagens, Projetos) e despesa, mantidas por `modules/files/file-folders.ts`. Upload com limite por finalidade, chave separada por organização, download por URL assinada de curta duração.
- **E-mail**: nodemailer via SMTP (Mailpit em dev); `MAIL_TRANSPORT=json` nos testes.
- **Documentação da API**: Swagger UI em `/api/docs`, OpenAPI 3.1 em `/api/docs.json`, gerados dos mesmos schemas Zod.
- **Segurança HTTP**: helmet, CORS restrito (`CORS_ORIGINS`), rate limit nas rotas de autenticação, limite de corpo de 1 MB, `trust proxy`.
- **Logs**: pino com `x-request-id`; cabeçalhos sensíveis são ocultados.

## Motor de cálculo (`packages/calc-engine`)

Funções puras em TypeScript com `decimal.js` (40 dígitos significativos, arredondamento só na saída). Sem dependência de banco, HTTP ou React.

| Arquivo                                   | Conteúdo                                                                                                 |
| ----------------------------------------- | -------------------------------------------------------------------------------------------------------- |
| `filament.ts`                             | Preço por kg e por grama, comprimento do rolo, preço médio ponderado, preço de referência                |
| `printer.ts`                              | W ↔ kWh/h, depreciação, manutenção, energia e custo operacional por hora                                 |
| `supply.ts` / `packaging.ts` / `units.ts` | Custo unitário, média ponderada com conversão de unidades, custo de embalagem                            |
| `project.ts`                              | Custo do lote: impressão, falhas, mão de obra, insumos, embalagens, outros custos                        |
| `pricing.ts`                              | Precedência de parâmetros, preço sugerido, simulação, preço mínimo, arredondamento, comparação de perfis |
| `evaluation.ts`                           | `evaluateProject(draft, referenceData)`: junta tudo; usado pela web e pela API                           |

`ENGINE_VERSION` é gravado em cada cálculo salvo. Detalhes das fórmulas: [CALCULATIONS.md](CALCULATIONS.md).

## Front-end (`apps/web`)

SPA com páginas em `src/pages/<módulo>` e lógica compartilhada de projetos em `src/features/projects`:

- **React Router 8** (rotas protegidas, páginas carregadas sob demanda), **TanStack Query** (cache; após cada alteração invalida as listas afetadas, por exemplo custos de projetos quando muda o preço de um filamento), **React Hook Form + zodResolver** com os schemas de `@filametris/shared` (aceitam vírgula decimal).
- Componentes de UI no padrão **shadcn/ui** (Radix + Tailwind + `class-variance-authority`) em `src/components/ui`, escritos no repositório.
- Layout com menu lateral recolhível (gaveta no celular), cabeçalho, tema claro/escuro, listas com busca, filtros e paginação no servidor (filtros na URL), diálogo de confirmação, skeletons e toasts.
- Cálculo em tempo real no editor de projetos e na calculadora: `GET /projects/reference-data` + `evaluateProject` do motor, o mesmo que a API usa ao salvar.
- Cliente HTTP (`src/lib/api.ts`) com token de acesso **em memória**, renovação automática pelo cookie httpOnly (uma única renovação simultânea) e nova tentativa após 401.
- Gráficos com Recharts (paleta categórica validada para daltonismo, legenda e visão em tabela em cada gráfico); ícones Lucide; formatação com `Intl` em pt-BR.
- Em produção, `apps/web/Dockerfile` gera os arquivos estáticos e os serve com nginx, que encaminha `/api` para a API (mesma origem, sem CORS). Para hospedagem em um único contêiner, o `Dockerfile` da raiz faz a própria API servir esses arquivos (`WEB_DIST_DIR`, `lib/web-app.ts`); veja [DEPLOY.md](DEPLOY.md).

## Decisões técnicas registradas

| Tema         | Escolha                                                                                                                               | Motivo                                                       |
| ------------ | ------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------ |
| Aritmética   | decimal.js no motor; `numeric` no PostgreSQL; decimais trafegam como string                                                           | Sem erro de ponto flutuante em nenhuma ponta                 |
| Contratos    | Zod 4 em `packages/shared`                                                                                                            | Uma fonte para formulário, API e Swagger                     |
| Autenticação | argon2id; JWT de 15 min em memória; refresh opaco (SHA-256 no banco) em cookie httpOnly `SameSite=Lax`, rotação com detecção de reuso | Revogação de sessões e nada de token longo em `localStorage` |
| Isolamento   | `organization_id` do token + `TenantRepository` + FKs para `organizations`                                                            | Não vaza nem revela dados de outras empresas                 |
| Banco        | TypeORM 1.1, migrations geradas e revisadas, `synchronize` desligado, nomes `snake_case`                                              | Esquema versionado                                           |
| Módulos      | ESM (`NodeNext`) em todo o monorepo; pacotes expõem `src` pela condição `source` em dev e `dist` em produção                          | Sem build intermediário durante o desenvolvimento            |
| Decorators   | `experimentalDecorators` sem `emitDecoratorMetadata`; todo tipo de coluna é explícito                                                 | Funciona igual com `tsx`/esbuild (dev) e `tsc` (build)       |
| TypeScript   | 6.0                                                                                                                                   | Última versão suportada pelo typescript-eslint               |
| Datas        | `date` para datas de negócio, `timestamptz` para eventos; "hoje" no fuso da organização                                               | Vencimentos corretos no Brasil                               |
| Listagens    | Paginação, filtros e ordenação no servidor, colunas de ordenação em lista branca                                                      | Escala e segurança                                           |
| Testes       | Vitest no motor, nos contratos e no front-end (jsdom); integração da API com PostgreSQL real e supertest                              | Prioriza regras de negócio e isolamento                      |

## Convenções

- Código em inglês, textos de interface e mensagens de erro em pt-BR.
- Rotas REST em `/api/v1`, recursos no plural, ações como `POST /<recurso>/:id/<ação>` (`archive`, `restore`, `duplicate`, `finalize`...).
- Toda listagem responde `{ data, meta: { page, pageSize, total, totalPages } }`.
