# API — Filametris

- Base: `/api/v1`. Documentação interativa: **`/api/docs`** (Swagger UI); OpenAPI 3.1: `/api/docs.json`.
- Autenticação: `Authorization: Bearer <accessToken>` (15 min). O refresh token fica no cookie httpOnly `fm_rt` (caminho `/api/v1/auth`) e é trocado em `POST /auth/refresh`.
- Decimais trafegam como **string** (`"12.50"`); entradas também aceitam vírgula (`"12,50"`).
- Listagens: `?page=1&pageSize=20&sort=<campo>&order=asc|desc&search=<texto>&archived=true|false` → `{ data, meta: { page, pageSize, total, totalPages } }`.
- Erros: `{ "error": { "code": "VALIDATION_ERROR", "message": "…", "details": [{ "path": "amount", "message": "…" }] } }`.

| Código HTTP | Quando                                                                                             |
| ----------- | -------------------------------------------------------------------------------------------------- |
| 401         | Sem sessão ou token expirado                                                                       |
| 403         | Papel sem permissão (ex.: alterar configurações exige owner/admin)                                 |
| 404         | Registro inexistente **ou de outra organização**                                                   |
| 409         | Duplicidade, registro em uso, mudança de estado inválida (ex.: editar projeto finalizado)          |
| 413         | Arquivo acima do limite                                                                            |
| 422         | Validação de campos (`VALIDATION_ERROR`), regra de negócio (`BUSINESS_RULE`) ou cálculo (`CALC_*`) |
| 429         | Muitas tentativas de login/recuperação                                                             |

## Endpoints

| Grupo         | Endpoints                                                                                                                                                                                                                                                                                                                                                                                                       |
| ------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Autenticação  | `POST /auth/register`, `/auth/login`, `/auth/refresh`, `/auth/logout`, `/auth/forgot-password`, `/auth/reset-password`, `/auth/change-password`; `GET/PATCH /auth/me`                                                                                                                                                                                                                                           |
| Configurações | `GET/PUT /settings`; `GET/POST /pricing-profiles`; `PUT/DELETE /pricing-profiles/:id`                                                                                                                                                                                                                                                                                                                           |
| Unidades      | `GET/POST /units`; `PUT /units/:id`; `POST /units/:id/archive\|restore`                                                                                                                                                                                                                                                                                                                                         |
| Arquivos      | `POST /files?purpose=receipt\|product_image\|product_file` (multipart `file`); `GET /files/:id/url`; `GET /files/:id/raw?token=`                                                                                                                                                                                                                                                                                |
| Despesas      | `GET/POST /expenses`; `GET /expenses/export.csv`; `GET/PUT/DELETE /expenses/:id`; `POST /expenses/:id/pay\|cancel\|reopen`; `GET/POST /expense-categories`; `PUT /expense-categories/:id`; `POST …/archive\|restore`; `GET/POST /expense-recurrences`; `PUT/DELETE /expense-recurrences/:id`                                                                                                                    |
| Filamentos    | `GET/POST /filament-materials`; `PUT …/:id`; `POST …/archive\|restore`; `GET/POST /filaments`; `GET/PUT/DELETE /filaments/:id`; `POST /filaments/:id/duplicate\|archive\|restore`; `POST /filaments/:id/purchases`; `POST /filaments/:id/purchases/:purchaseId/cancel`                                                                                                                                          |
| Impressoras   | `GET/POST /printers`; `GET/PUT/DELETE /printers/:id`; `POST /printers/:id/duplicate\|archive\|restore`                                                                                                                                                                                                                                                                                                          |
| Insumos       | `GET/POST /supply-categories`; `PUT …/:id`; `POST …/archive\|restore`; `GET/POST /supplies`; `GET/PUT/DELETE /supplies/:id`; `POST /supplies/:id/duplicate\|archive\|restore`; `POST /supplies/:id/purchases`; `POST /supplies/:id/purchases/:purchaseId/cancel`                                                                                                                                                |
| Embalagens    | `GET/POST /packagings`; `GET/PUT/DELETE /packagings/:id`; `POST /packagings/:id/duplicate\|archive\|restore`                                                                                                                                                                                                                                                                                                    |
| Produtos      | `GET/POST /product-categories`; `PUT …/:id`; `POST …/archive\|restore`; `GET/POST /product-colors`; `PUT …/:id`; `POST …/archive\|restore`; `GET/POST /products`; `GET/PUT/DELETE /products/:id`; `POST /products/:id/duplicate\|archive\|restore`; `PUT /products/:id/images`; `POST /products/:id/files`; `PUT/DELETE /products/:id/files/:fileId`; `GET /products/:id/projects`; `GET /products/:id/history` |
| Projetos      | `GET/POST /projects`; `GET /projects/reference-data`; `POST /projects/preview`; `GET/PUT/DELETE /projects/:id`; `POST /projects/:id/{finalize, recalculate, reopen, cancel, duplicate, simulate}`; `GET /projects/:id/versions`; `GET /projects/:id/versions/:n`                                                                                                                                                |
| Estoque       | `GET/POST /products/:id/stock-movements`                                                                                                                                                                                                                                                                                                                                                                        |
| Impressões    | `GET/POST /print-jobs`; `GET/PUT/DELETE /print-jobs/:id`; `POST/DELETE /print-jobs/:id/stock` (lançar, estornar)                                                                                                                                                                                                                                                                                                |
| Shopee        | As mesmas rotas do Mercado Livre, em `/integrations/shopee`                                                                                                                                                                                                                                                                                                                                                     |
| Mercado Livre | `GET/DELETE /integrations/mercado-livre`; `POST …/connect`; `GET …/callback`; `POST …/notifications`; `PUT …/settings`; `POST …/sync`; `GET …/listings`; `POST …/listings/refresh`; `POST …/listings/link-by-sku`; `PUT/DELETE …/listings/:id/product`                                                                                                                                                          |
| Dashboard     | `GET /dashboard?from=AAAA-MM-DD&to=AAAA-MM-DD`                                                                                                                                                                                                                                                                                                                                                                  |

`POST /auth/change-password` mantém a sessão atual e encerra as sessões dos outros dispositivos.

## Exemplo

```bash
curl -X POST http://localhost:3333/api/v1/auth/login \
  -H 'content-type: application/json' \
  -d '{"email":"demo@filametris.app","password":"Demo1234"}'

curl http://localhost:3333/api/v1/filaments?search=pla \
  -H "Authorization: Bearer $TOKEN"
```

Resposta de `POST /projects` e `PUT /projects/:id`:

```json
{
  "project": {
    "id": "…",
    "status": "calculated",
    "lastCalculation": { "results": { "cost": {}, "pricing": [] } }
  },
  "calculationError": null
}
```

`calculationError` traz `{ code, message, field }` quando os dados ainda não permitem calcular (o projeto fica como Rascunho).
