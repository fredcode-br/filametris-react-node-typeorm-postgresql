# Banco de dados — Filametris

PostgreSQL 16, TypeORM 1.1, migrations em `apps/api/src/database/migrations` (registradas em `index.ts`). `synchronize` fica sempre desligado.

## Convenções

- Chave primária UUID (`gen_random_uuid()`), `created_at` e `updated_at` em `timestamptz`.
- Nomes em `snake_case` (`SnakeNamingStrategy`).
- Toda tabela de negócio tem `organization_id NOT NULL` com FK para `organizations` (`ON DELETE RESTRICT`) e índices compostos começando por ela.
- Cadastros usam `archived_at`; despesas usam `deleted_at` (exclusão lógica). Unicidades (SKU, nomes de categoria, materiais, unidades) valem só entre registros não arquivados (índices parciais).
- Dinheiro digitado: `numeric(14,2)`. Custos unitários e taxas por hora: `numeric(18,6)`. Percentuais: `numeric(7,4)`. Quantidades: `numeric(14,4)`. Valores numéricos chegam à aplicação como string.
- Datas de negócio em `date`; eventos em `timestamptz`.
- `CHECK` para status, escopos, quantidades, valores e percentuais.

## Comandos

```bash
pnpm db:migrate                    # executa migrations pendentes
pnpm --filter @filametris/api db:revert
pnpm --filter @filametris/api db:generate NomeDaMudanca   # gera SQL a partir das entidades; registre a classe em migrations/index.ts
pnpm db:seed                       # dados demonstrativos (fictícios)
```

## Entidades (43)

### Identidade, acesso e auditoria

| Tabela                  | Campos principais                                                                           | Observações                                                        |
| ----------------------- | ------------------------------------------------------------------------------------------- | ------------------------------------------------------------------ |
| `users`                 | name, email, password_hash, email_verified_at, timezone, last_login_at                      | E-mail único sem diferenciar maiúsculas (`lower(email)`); argon2id |
| `organizations`         | name, slug, currency, timezone, plan                                                        | Criada no cadastro; `plan` prepara assinaturas                     |
| `organization_members`  | organization_id, user_id, role (owner, admin, member)                                       | Único por (organização, usuário)                                   |
| `auth_sessions`         | user_id, organization_id, refresh_token_hash, family_id, expires_at, revoked_at, rotated_at | Rotação de refresh token com detecção de reuso                     |
| `password_reset_tokens` | user_id, token_hash, expires_at, used_at                                                    | Uso único, validade configurável (60 min)                          |
| `audit_logs`            | organization_id, user_id, entity_type, entity_id, action, changes (jsonb), ip               | Somente inserção                                                   |

### Configurações, unidades e arquivos

| Tabela             | Campos principais                                                                                                                                                                              | Observações                                           |
| ------------------ | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------- |
| `pricing_settings` | energy_cost_per_kwh, labor_cost_per_hour, failure_rate_pct, base_margin_pct, sales_tax_pct, additional_cost_per_unit, rounding_mode, default_direct_profile_id, default_marketplace_profile_id | Uma linha por organização                             |
| `pricing_profiles` | name, kind, fee_pct, fixed_fee, fixed_fee_scope, tax_pct, margin_pct, seller_shipping_cost, shipping_scope, other_fixed_costs, other_fixed_costs_scope, notes, is_active                       | `tax_pct`/`margin_pct` nulos herdam das configurações |
| `units`            | organization_id (nulo = sistema), code, name, dimension, factor_to_base, archived_at                                                                                                           | 7 unidades do sistema criadas pela migration          |
| `stored_files`     | storage_key, original_name, mime_type, size_bytes, checksum, purpose, uploaded_by                                                                                                              | Comprovantes, imagens e arquivos 3D                   |

### Despesas

| Tabela                | Campos principais                                                                                                                                                           | Observações                                                   |
| --------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------- |
| `expense_categories`  | name, parent_id, is_system, archived_at                                                                                                                                     | `parent_id` preenchido = subcategoria                         |
| `expenses`            | description, category_id, subcategory_id, supplier_name, amount, expense_date, due_date, paid_at, status, payment_method, notes, receipt_file_id, recurrence_id, deleted_at | "Vencido" é derivado; único por (recurrence_id, expense_date) |
| `expense_recurrences` | description, category_id, subcategory_id, supplier_name, amount, payment_method, frequency, interval, start_date, end_date, generated_until, is_active                      | Gera ocorrências até 90 dias à frente                         |

### Filamentos e impressoras

| Tabela               | Campos principais                                                                                                                                                                                                        | Observações                                          |
| -------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ---------------------------------------------------- |
| `filament_materials` | name, default_density, is_system, archived_at                                                                                                                                                                            | 9 materiais iniciais com densidade                   |
| `filaments`          | name, manufacturer, brand, material_id, color_name, color_hex, diameter_mm, spool_price, net_weight_kg, density, nozzle/bed temps, manual_length_m, manual_price_per_kg, supplier_name, purchase_url, notes, archived_at | Preço/kg, preço/g, comprimento e média são derivados |
| `filament_purchases` | filament_id, purchased_on, spool_count, total_net_weight_kg, total_amount, shipping_amount, supplier_name, notes, cancelled_at                                                                                           | Base do preço médio e do futuro estoque              |
| `printers`           | name, manufacturer, model, serial_number, technology, acquisition_value, reference_value, residual_value, lifespan_hours, lifetime_maintenance_cost, power_kwh_per_hour, acquired_on, notes, status                      | Custos por hora são derivados                        |

### Insumos e embalagens

| Tabela              | Campos principais                                                                                             | Observações                         |
| ------------------- | ------------------------------------------------------------------------------------------------------------- | ----------------------------------- |
| `supply_categories` | name, archived_at                                                                                             | 5 categorias iniciais               |
| `supplies`          | name, description, category_id, unit_id, manual_unit_cost, supplier_name, purchase_url, notes, archived_at    | Custo = manual ou média das compras |
| `supply_purchases`  | supply_id, purchased_on, quantity, unit_id, total_amount, shipping_amount, supplier_name, notes, cancelled_at | Unidade compatível com a do insumo  |
| `packagings`        | name, description, length_cm, width_cm, height_cm, weight_g, notes, archived_at                               | Custo derivado dos itens            |
| `packaging_items`   | packaging_id, supply_id, quantity, unit_id, position                                                          | Único por (embalagem, insumo)       |

### Produtos

| Tabela               | Campos principais                                                                                                                                                                                                                     | Observações                                                                                                                    |
| -------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------ |
| `product_categories` | name, parent_id, code, sku_sequence, archived_at                                                                                                                                                                                      | Categoria e subcategoria; `code` (3 letras, único na empresa) só nas principais; `sku_sequence` é o último número de SKU usado |
| `product_colors`     | name, code, hex_color, archived_at                                                                                                                                                                                                    | Cores de produto; `code` (3 letras, único na empresa) é o fim do SKU                                                           |
| `retired_skus`       | sku, product_id (sem FK), product_name, reason (deleted, replaced)                                                                                                                                                                    | SKUs que não podem mais ser usados: de produtos excluídos ou substituídos. Único por empresa                                   |
| `products`           | name, sku, sku_number, description, category_id, subcategory_id, color_id, main_image_file_id, is_kit, pieces_per_unit, model_url, model_author, license_type, commercial_use, license_notes, listing_url, notes, status, archived_at | SKU único por organização                                                                                                      |
| `product_images`     | product_id, file_id, position                                                                                                                                                                                                         | Imagens adicionais                                                                                                             |
| `product_components` | product_id, name, quantity, component_product_id, notes, position                                                                                                                                                                     | Composição de kits                                                                                                             |
| `product_files`      | product_id, name, version, description, format, kind, file_id, external_url                                                                                                                                                           | Exige arquivo ou link                                                                                                          |
| `project_files`      | project_id, name, description, format, file_id, external_url                                                                                                                                                                          | Arquivos de impressão do projeto (envio ou link)                                                                               |

### Projetos

| Tabela                     | Campos principais                                                                                                                                                                                                                                            | Observações                                                                   |
| -------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ----------------------------------------------------------------------------- |
| `projects`                 | name, product_id, commercial_units, physical_pieces, units_per_order, project_date, status, notes, primary_profile_id, failure_rate_pct, labor_cost_per_hour, energy_cost_per_kwh, margin_pct, current_version_id, last_calculation_id, origin, finalized_at | Overrides nulos herdam das configurações                                      |
| `project_prints`           | project_id, printer_id, filament_id, grams_per_cycle, minutes_per_cycle, cycles, *_override, position                                                                                                                                                        | Valores por ciclo                                                             |
| `project_labor`            | project_id, kind, description, minutes, scope                                                                                                                                                                                                                | Independente do tempo de máquina                                              |
| `project_supplies`         | project_id, supply_id, quantity, unit_id, scope                                                                                                                                                                                                              |                                                                               |
| `project_packagings`       | project_id, packaging_id, quantity, scope                                                                                                                                                                                                                    |                                                                               |
| `project_additional_costs` | project_id, description, unit_amount, quantity, scope                                                                                                                                                                                                        |                                                                               |
| `project_calculations`     | project_id, engine_version, inputs (jsonb), results (jsonb), total_cost, unit_cost, piece_cost, primary_profile_id, primary_price, primary_profit, filament_grams, print_minutes, calculated_by                                                              | Gravado a cada cálculo no servidor; colunas resumo para dashboard e histórico |
| `project_versions`         | project_id, version_number, snapshot (jsonb), calculation_id, reason, created_by                                                                                                                                                                             | Imutável; único por (projeto, número)                                         |

### Estoque, impressões, Mercado Livre e Shopee

`products` tem `stock_quantity` (só `stock.service` altera, com SQL atômico) e `min_stock`.

| Tabela               | Campos principais                                                                                                                                           | Observações                                                          |
| -------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------- |
| `stock_movements`    | product_id, type, quantity, balance_after, notes, print_job_id, ml_order_id, shopee_order_sn, created_by                                                    | Somente inserção                                                     |
| `print_jobs`         | project_id, printer_id, status, produced_pieces, started_at, finished_at, notes, stock_posted_at, stock_units, stock_product_id                             | Impressões reais (`project_prints` são as etapas planejadas)         |
| `ml_connections`     | ml_user_id, nickname, access_token_enc, refresh_token_enc, token_expires_at, status, sync_enabled, orders_cursor, last_sync_at, last_error                  | Uma por organização; conta única entre organizações; tokens cifrados |
| `ml_listings`        | item_id, variation_id, title, sku, status, is_full, ml_quantity, product_id, linked_at, push_pending, last_pushed_at, attempts, next_attempt_at, last_error | Único por (organização, anúncio, variação); `push_pending` é a fila  |
| `ml_order_items`     | order_id, item_id, variation_id, product_id, quantity, status (applied, reverted, kept, ignored)                                                            | Único por item do pedido: um aviso repetido não desconta duas vezes  |
| `shopee_connections` | shop_id, partner_id, shop_name, authorization_expires_at e os demais campos de `ml_connections`                                                             | Uma por organização; loja única entre organizações; tokens cifrados  |
| `shopee_listings`    | os campos de `ml_listings`, com remote_quantity no lugar de ml_quantity                                                                                     | Único por (organização, anúncio, variação)                           |
| `shopee_order_items` | order_sn, item_id, variation_id, product_id, quantity, status                                                                                               | Único por item do pedido; quantity diminui em cancelamento parcial   |

## Relacionamentos e exclusão

| Origem                       | Relação                    | Destino                                     | Ao excluir o destino                            |
| ---------------------------- | -------------------------- | ------------------------------------------- | ----------------------------------------------- |
| Organization                 | 1:N                        | todas as tabelas de negócio                 | Bloqueado                                       |
| User                         | N:N via OrganizationMember | Organization                                | Cascata só nos vínculos                         |
| User                         | 1:N                        | AuthSession, PasswordResetToken             | Cascata                                         |
| PricingSettings              | N:1 (2 FKs)                | PricingProfile                              | Bloqueado enquanto for padrão                   |
| ExpenseCategory              | 1:N (auto)                 | subcategorias, Expense, ExpenseRecurrence   | Bloqueado; arquivar                             |
| Filament / Supply            | 1:N                        | compras                                     | Bloqueado; compras são canceladas, não apagadas |
| Supply                       | 1:N                        | PackagingItem, ProjectSupply                | Bloqueado; arquivar                             |
| Packaging                    | 1:N                        | PackagingItem                               | Cascata                                         |
| Product                      | 1:N                        | ProductImage, ProductFile, ProductComponent | Cascata                                         |
| Product                      | 1:N                        | Project                                     | Bloqueado; arquivar                             |
| Printer, Filament, Packaging | 1:N                        | linhas de projeto                           | Bloqueado; arquivar                             |
| Project                      | 1:N                        | linhas de projeto                           | Cascata                                         |
| Project                      | 1:N                        | ProjectCalculation, ProjectVersion          | Bloqueado (histórico)                           |

O histórico de custos e preços sugeridos de um produto vem de `project_calculations` filtrado pelos projetos do produto.

## Preparação para versões futuras

- Estoque: `filament_purchases` e `supply_purchases` já registram quantidades e datas por organização.
- Vários usuários e permissões: `organization_members.role`.
- Assinaturas: `organizations.plan`.
- Segunda barreira de isolamento: Row Level Security pode usar a mesma coluna `organization_id` (ver ROADMAP).
