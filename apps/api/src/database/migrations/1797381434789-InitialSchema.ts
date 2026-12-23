import type { MigrationInterface, QueryRunner } from 'typeorm';

export class InitialSchema1797381434789 implements MigrationInterface {
  name = 'InitialSchema1797381434789';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `CREATE TABLE "organizations" ("id" uuid NOT NULL DEFAULT gen_random_uuid(), "created_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "updated_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "name" character varying(120) NOT NULL, "slug" character varying(140) NOT NULL, "currency" character varying(3) NOT NULL DEFAULT 'BRL', "timezone" character varying(64) NOT NULL DEFAULT 'America/Sao_Paulo', "plan" character varying(30) NOT NULL DEFAULT 'free', CONSTRAINT "PK_6b031fcd0863e3f6b44230163f9" PRIMARY KEY ("id"))`,
    );
    await queryRunner.query(
      `CREATE UNIQUE INDEX "IDX_963693341bd612aa01ddf3a4b6" ON "organizations"  ("slug") `,
    );
    await queryRunner.query(
      `CREATE TABLE "audit_logs" ("id" uuid NOT NULL DEFAULT gen_random_uuid(), "organization_id" uuid NOT NULL, "user_id" uuid, "entity_type" character varying(60) NOT NULL, "entity_id" uuid NOT NULL, "action" character varying(20) NOT NULL, "changes" jsonb, "ip" character varying(64), "created_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), CONSTRAINT "PK_1bb179d048bbc581caa3b013439" PRIMARY KEY ("id"))`,
    );
    await queryRunner.query(
      `CREATE INDEX "IDX_71fef71b47bf988fa899406acb" ON "audit_logs"  ("organization_id", "created_at") `,
    );
    await queryRunner.query(
      `CREATE INDEX "IDX_719c9b36ae020c5f841070ebca" ON "audit_logs"  ("organization_id", "entity_type", "entity_id") `,
    );
    await queryRunner.query(
      `CREATE TABLE "users" ("id" uuid NOT NULL DEFAULT gen_random_uuid(), "created_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "updated_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "name" character varying(120) NOT NULL, "email" character varying(254) NOT NULL, "password_hash" character varying(255) NOT NULL, "email_verified_at" TIMESTAMP WITH TIME ZONE, "timezone" character varying(64) NOT NULL DEFAULT 'America/Sao_Paulo', "last_login_at" TIMESTAMP WITH TIME ZONE, CONSTRAINT "PK_a3ffb1c0c8416b9fc6f907b7433" PRIMARY KEY ("id"))`,
    );
    await queryRunner.query(
      `CREATE TABLE "auth_sessions" ("id" uuid NOT NULL DEFAULT gen_random_uuid(), "user_id" uuid NOT NULL, "organization_id" uuid NOT NULL, "refresh_token_hash" character varying(64) NOT NULL, "family_id" uuid NOT NULL, "expires_at" TIMESTAMP WITH TIME ZONE NOT NULL, "revoked_at" TIMESTAMP WITH TIME ZONE, "rotated_at" TIMESTAMP WITH TIME ZONE, "user_agent" character varying(300), "ip" character varying(64), "created_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), CONSTRAINT "PK_641507381f32580e8479efc36cd" PRIMARY KEY ("id"))`,
    );
    await queryRunner.query(
      `CREATE INDEX "IDX_50ccaa6440288a06f0ba693ccc" ON "auth_sessions"  ("user_id") `,
    );
    await queryRunner.query(
      `CREATE UNIQUE INDEX "IDX_8ae45196f82be4540770b41ac5" ON "auth_sessions"  ("refresh_token_hash") `,
    );
    await queryRunner.query(
      `CREATE INDEX "IDX_c9278e30a7d85fc2977283c4d2" ON "auth_sessions"  ("family_id") `,
    );
    await queryRunner.query(
      `CREATE TABLE "password_reset_tokens" ("id" uuid NOT NULL DEFAULT gen_random_uuid(), "user_id" uuid NOT NULL, "token_hash" character varying(64) NOT NULL, "expires_at" TIMESTAMP WITH TIME ZONE NOT NULL, "used_at" TIMESTAMP WITH TIME ZONE, "created_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), CONSTRAINT "PK_d16bebd73e844c48bca50ff8d3d" PRIMARY KEY ("id"))`,
    );
    await queryRunner.query(
      `CREATE INDEX "IDX_52ac39dd8a28730c63aeb428c9" ON "password_reset_tokens"  ("user_id") `,
    );
    await queryRunner.query(
      `CREATE UNIQUE INDEX "IDX_91185d86d5d7557b19abbb2868" ON "password_reset_tokens"  ("token_hash") `,
    );
    await queryRunner.query(
      `CREATE TABLE "expense_categories" ("id" uuid NOT NULL DEFAULT gen_random_uuid(), "created_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "updated_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "organization_id" uuid NOT NULL, "name" character varying(80) NOT NULL, "parent_id" uuid, "is_system" boolean NOT NULL DEFAULT false, "archived_at" TIMESTAMP WITH TIME ZONE, CONSTRAINT "PK_d0ef31e189d9523461215b62775" PRIMARY KEY ("id"))`,
    );
    await queryRunner.query(
      `CREATE UNIQUE INDEX "uq_expense_categories_name" ON "expense_categories"  ("organization_id", "parent_id", "name") WHERE "archived_at" IS NULL`,
    );
    await queryRunner.query(
      `CREATE TABLE "expense_recurrences" ("id" uuid NOT NULL DEFAULT gen_random_uuid(), "created_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "updated_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "organization_id" uuid NOT NULL, "description" character varying(200) NOT NULL, "category_id" uuid NOT NULL, "subcategory_id" uuid, "supplier_name" character varying(120), "amount" numeric(14,2) NOT NULL, "payment_method" character varying(20), "notes" text, "frequency" character varying(10) NOT NULL, "interval" integer NOT NULL DEFAULT '1', "start_date" date NOT NULL, "end_date" date, "generated_until" date, "is_active" boolean NOT NULL DEFAULT true, CONSTRAINT "chk_recurrence_amount" CHECK ("amount" > 0), CONSTRAINT "chk_recurrence_interval" CHECK ("interval" >= 1), CONSTRAINT "chk_recurrence_frequency" CHECK ("frequency" IN ('weekly','monthly','yearly')), CONSTRAINT "PK_2ba2897a5da6185943afa542174" PRIMARY KEY ("id"))`,
    );
    await queryRunner.query(
      `CREATE INDEX "IDX_f044600e605a3291d87942fd1d" ON "expense_recurrences"  ("organization_id", "is_active") `,
    );
    await queryRunner.query(
      `CREATE TABLE "stored_files" ("id" uuid NOT NULL DEFAULT gen_random_uuid(), "organization_id" uuid NOT NULL, "storage_key" character varying(300) NOT NULL, "original_name" character varying(255) NOT NULL, "mime_type" character varying(120) NOT NULL, "size_bytes" bigint NOT NULL, "checksum" character varying(64) NOT NULL, "purpose" character varying(20) NOT NULL, "uploaded_by" uuid, "created_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), CONSTRAINT "chk_file_purpose" CHECK ("purpose" IN ('receipt','product_image','product_file')), CONSTRAINT "PK_5d5be862bf53851c1794b4adf4e" PRIMARY KEY ("id"))`,
    );
    await queryRunner.query(
      `CREATE UNIQUE INDEX "IDX_d876a11b7afb1d51658687cd30" ON "stored_files"  ("storage_key") `,
    );
    await queryRunner.query(
      `CREATE INDEX "IDX_6a8492699be885a1e3e01aa96b" ON "stored_files"  ("organization_id", "created_at") `,
    );
    await queryRunner.query(
      `CREATE TABLE "expenses" ("id" uuid NOT NULL DEFAULT gen_random_uuid(), "created_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "updated_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "organization_id" uuid NOT NULL, "description" character varying(200) NOT NULL, "category_id" uuid NOT NULL, "subcategory_id" uuid, "supplier_name" character varying(120), "amount" numeric(14,2) NOT NULL, "expense_date" date NOT NULL, "due_date" date, "paid_at" date, "status" character varying(12) NOT NULL DEFAULT 'pending', "payment_method" character varying(20), "notes" text, "receipt_file_id" uuid, "recurrence_id" uuid, "deleted_at" TIMESTAMP WITH TIME ZONE, CONSTRAINT "chk_expense_paid" CHECK ("status" <> 'paid' OR "paid_at" IS NOT NULL), CONSTRAINT "chk_expense_amount" CHECK ("amount" > 0), CONSTRAINT "chk_expense_status" CHECK ("status" IN ('pending','paid','cancelled')), CONSTRAINT "PK_94c3ceb17e3140abc9282c20610" PRIMARY KEY ("id"))`,
    );
    await queryRunner.query(
      `CREATE UNIQUE INDEX "uq_expenses_recurrence_date" ON "expenses"  ("recurrence_id", "expense_date") WHERE "recurrence_id" IS NOT NULL AND "deleted_at" IS NULL`,
    );
    await queryRunner.query(
      `CREATE INDEX "IDX_a73149880e8e2457a159d5ce91" ON "expenses"  ("organization_id", "status") `,
    );
    await queryRunner.query(
      `CREATE INDEX "IDX_da6eefcb349cb8221c7711bb78" ON "expenses"  ("organization_id", "due_date") `,
    );
    await queryRunner.query(
      `CREATE INDEX "IDX_dc72bde8fa9fe3b87ee4c4e5e4" ON "expenses"  ("organization_id", "expense_date") `,
    );
    await queryRunner.query(
      `CREATE TABLE "filament_materials" ("id" uuid NOT NULL DEFAULT gen_random_uuid(), "created_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "updated_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "organization_id" uuid NOT NULL, "name" character varying(40) NOT NULL, "default_density" numeric(8,4), "is_system" boolean NOT NULL DEFAULT false, "archived_at" TIMESTAMP WITH TIME ZONE, CONSTRAINT "PK_57134790c3e859ad016ee3ec550" PRIMARY KEY ("id"))`,
    );
    await queryRunner.query(
      `CREATE UNIQUE INDEX "uq_filament_materials_name" ON "filament_materials"  ("organization_id", "name") WHERE "archived_at" IS NULL`,
    );
    await queryRunner.query(
      `CREATE TABLE "filaments" ("id" uuid NOT NULL DEFAULT gen_random_uuid(), "created_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "updated_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "organization_id" uuid NOT NULL, "name" character varying(120) NOT NULL, "manufacturer" character varying(80), "brand" character varying(80), "material_id" uuid NOT NULL, "color_name" character varying(60), "color_hex" character varying(7), "diameter_mm" numeric(6,3) NOT NULL, "spool_price" numeric(14,2) NOT NULL, "net_weight_kg" numeric(10,4) NOT NULL, "density" numeric(8,4), "nozzle_temp_min" numeric(5,1), "nozzle_temp_max" numeric(5,1), "bed_temp_min" numeric(5,1), "bed_temp_max" numeric(5,1), "manual_length_m" numeric(10,2), "manual_price_per_kg" numeric(18,6), "supplier_name" character varying(120), "purchase_url" character varying(2000), "notes" text, "archived_at" TIMESTAMP WITH TIME ZONE, CONSTRAINT "chk_filament_manual" CHECK (("manual_length_m" IS NULL OR "manual_length_m" > 0) AND ("manual_price_per_kg" IS NULL OR "manual_price_per_kg" >= 0)), CONSTRAINT "chk_filament_density" CHECK ("density" IS NULL OR "density" > 0), CONSTRAINT "chk_filament_positive" CHECK ("diameter_mm" > 0 AND "net_weight_kg" > 0 AND "spool_price" >= 0), CONSTRAINT "PK_e296767288157534f60be0a722e" PRIMARY KEY ("id"))`,
    );
    await queryRunner.query(
      `CREATE INDEX "IDX_e96ad054b712fdc70e7908762c" ON "filaments"  ("organization_id", "material_id") `,
    );
    await queryRunner.query(
      `CREATE INDEX "IDX_8902376029053c1cf253d33d64" ON "filaments"  ("organization_id", "name") `,
    );
    await queryRunner.query(
      `CREATE TABLE "filament_purchases" ("id" uuid NOT NULL DEFAULT gen_random_uuid(), "created_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "updated_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "organization_id" uuid NOT NULL, "filament_id" uuid NOT NULL, "purchased_on" date NOT NULL, "spool_count" integer NOT NULL DEFAULT '1', "total_net_weight_kg" numeric(12,4) NOT NULL, "total_amount" numeric(14,2) NOT NULL, "shipping_amount" numeric(14,2) NOT NULL DEFAULT '0', "supplier_name" character varying(120), "notes" text, "cancelled_at" TIMESTAMP WITH TIME ZONE, CONSTRAINT "chk_filament_purchase" CHECK ("spool_count" > 0 AND "total_net_weight_kg" > 0 AND "total_amount" >= 0 AND "shipping_amount" >= 0), CONSTRAINT "PK_c9c6f7b5c2bf032c08ed9f791d6" PRIMARY KEY ("id"))`,
    );
    await queryRunner.query(
      `CREATE INDEX "IDX_c0789d927d839f19e5a151fe4f" ON "filament_purchases"  ("organization_id", "filament_id", "purchased_on") `,
    );
    await queryRunner.query(
      `CREATE TABLE "organization_members" ("id" uuid NOT NULL DEFAULT gen_random_uuid(), "created_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "updated_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "organization_id" uuid NOT NULL, "user_id" uuid NOT NULL, "role" character varying(20) NOT NULL DEFAULT 'owner', CONSTRAINT "chk_member_role" CHECK ("role" IN ('owner', 'admin', 'member')), CONSTRAINT "PK_c2b39d5d072886a4d9c8105eb9a" PRIMARY KEY ("id"))`,
    );
    await queryRunner.query(
      `CREATE INDEX "IDX_89bde91f78d36ca41e9515d91c" ON "organization_members"  ("user_id") `,
    );
    await queryRunner.query(
      `CREATE UNIQUE INDEX "IDX_f4812f00736e35131a65d6032d" ON "organization_members"  ("organization_id", "user_id") `,
    );
    await queryRunner.query(
      `CREATE TABLE "units" ("id" uuid NOT NULL DEFAULT gen_random_uuid(), "organization_id" uuid, "code" character varying(16) NOT NULL, "name" character varying(60) NOT NULL, "dimension" character varying(10) NOT NULL, "factor_to_base" numeric(20,10) NOT NULL DEFAULT '1', "archived_at" TIMESTAMP WITH TIME ZONE, "created_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), CONSTRAINT "chk_unit_factor" CHECK ("factor_to_base" > 0), CONSTRAINT "chk_unit_dimension" CHECK ("dimension" IN ('count','mass','length','volume','custom')), CONSTRAINT "PK_5a8f2f064919b587d93936cb223" PRIMARY KEY ("id"))`,
    );
    await queryRunner.query(
      `CREATE UNIQUE INDEX "uq_units_org_code" ON "units"  ("organization_id", "code") WHERE "organization_id" IS NOT NULL AND "archived_at" IS NULL`,
    );
    await queryRunner.query(
      `CREATE UNIQUE INDEX "uq_units_system_code" ON "units"  ("code") WHERE "organization_id" IS NULL`,
    );
    await queryRunner.query(
      `CREATE TABLE "supply_categories" ("id" uuid NOT NULL DEFAULT gen_random_uuid(), "created_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "updated_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "organization_id" uuid NOT NULL, "name" character varying(80) NOT NULL, "archived_at" TIMESTAMP WITH TIME ZONE, CONSTRAINT "PK_bb547d0471e63ebcf5d39d52df1" PRIMARY KEY ("id"))`,
    );
    await queryRunner.query(
      `CREATE UNIQUE INDEX "uq_supply_categories_name" ON "supply_categories"  ("organization_id", "name") WHERE "archived_at" IS NULL`,
    );
    await queryRunner.query(
      `CREATE TABLE "supply_purchases" ("id" uuid NOT NULL DEFAULT gen_random_uuid(), "created_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "updated_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "organization_id" uuid NOT NULL, "supply_id" uuid NOT NULL, "purchased_on" date NOT NULL, "quantity" numeric(14,4) NOT NULL, "unit_id" uuid NOT NULL, "total_amount" numeric(14,2) NOT NULL, "shipping_amount" numeric(14,2) NOT NULL DEFAULT '0', "supplier_name" character varying(120), "notes" text, "cancelled_at" TIMESTAMP WITH TIME ZONE, CONSTRAINT "chk_supply_purchase" CHECK ("quantity" > 0 AND "total_amount" >= 0 AND "shipping_amount" >= 0), CONSTRAINT "PK_2d9115ae62ca780c51c7114fc54" PRIMARY KEY ("id"))`,
    );
    await queryRunner.query(
      `CREATE INDEX "IDX_27ac8e59ddbb3e874e42023dc9" ON "supply_purchases"  ("organization_id", "supply_id", "purchased_on") `,
    );
    await queryRunner.query(
      `CREATE TABLE "supplies" ("id" uuid NOT NULL DEFAULT gen_random_uuid(), "created_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "updated_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "organization_id" uuid NOT NULL, "name" character varying(120) NOT NULL, "description" text, "category_id" uuid, "unit_id" uuid NOT NULL, "manual_unit_cost" numeric(18,6), "supplier_name" character varying(120), "purchase_url" character varying(2000), "notes" text, "archived_at" TIMESTAMP WITH TIME ZONE, CONSTRAINT "chk_supply_manual_cost" CHECK ("manual_unit_cost" IS NULL OR "manual_unit_cost" >= 0), CONSTRAINT "PK_49c0dc272c9fcf2723bdfd48be1" PRIMARY KEY ("id"))`,
    );
    await queryRunner.query(
      `CREATE INDEX "IDX_235f3472b25379be6638567534" ON "supplies"  ("organization_id", "name") `,
    );
    await queryRunner.query(
      `CREATE TABLE "packagings" ("id" uuid NOT NULL DEFAULT gen_random_uuid(), "created_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "updated_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "organization_id" uuid NOT NULL, "name" character varying(120) NOT NULL, "description" text, "length_cm" numeric(10,2), "width_cm" numeric(10,2), "height_cm" numeric(10,2), "weight_g" numeric(10,2), "notes" text, "archived_at" TIMESTAMP WITH TIME ZONE, CONSTRAINT "PK_31762e836460dcae7db53c3ae28" PRIMARY KEY ("id"))`,
    );
    await queryRunner.query(
      `CREATE INDEX "IDX_7b212f697d4f4769b4217e8f18" ON "packagings"  ("organization_id", "name") `,
    );
    await queryRunner.query(
      `CREATE TABLE "packaging_items" ("id" uuid NOT NULL DEFAULT gen_random_uuid(), "created_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "updated_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "organization_id" uuid NOT NULL, "packaging_id" uuid NOT NULL, "supply_id" uuid NOT NULL, "quantity" numeric(14,4) NOT NULL, "unit_id" uuid NOT NULL, "position" integer NOT NULL DEFAULT '0', CONSTRAINT "chk_packaging_item_qty" CHECK ("quantity" > 0), CONSTRAINT "PK_e39fe06928e76a0df3240182b1e" PRIMARY KEY ("id"))`,
    );
    await queryRunner.query(
      `CREATE INDEX "IDX_dba5867379a76afa5b00919438" ON "packaging_items"  ("supply_id") `,
    );
    await queryRunner.query(
      `CREATE UNIQUE INDEX "IDX_4bab1bad164736e209040b28fa" ON "packaging_items"  ("packaging_id", "supply_id") `,
    );
    await queryRunner.query(
      `CREATE TABLE "printers" ("id" uuid NOT NULL DEFAULT gen_random_uuid(), "created_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "updated_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "organization_id" uuid NOT NULL, "name" character varying(120) NOT NULL, "manufacturer" character varying(80), "model" character varying(80), "serial_number" character varying(80), "technology" character varying(10) NOT NULL DEFAULT 'fdm', "acquisition_value" numeric(14,2) NOT NULL, "reference_value" numeric(14,2), "residual_value" numeric(14,2) NOT NULL DEFAULT '0', "lifespan_hours" numeric(12,2) NOT NULL, "lifetime_maintenance_cost" numeric(14,2) NOT NULL DEFAULT '0', "power_kwh_per_hour" numeric(12,6) NOT NULL, "acquired_on" date, "notes" text, "status" character varying(12) NOT NULL DEFAULT 'active', CONSTRAINT "chk_printer_residual" CHECK ("residual_value" <= COALESCE("reference_value", "acquisition_value")), CONSTRAINT "chk_printer_lifespan" CHECK ("lifespan_hours" > 0), CONSTRAINT "chk_printer_values" CHECK ("acquisition_value" >= 0 AND ("reference_value" IS NULL OR "reference_value" >= 0) AND "residual_value" >= 0 AND "lifetime_maintenance_cost" >= 0 AND "power_kwh_per_hour" >= 0), CONSTRAINT "chk_printer_status" CHECK ("status" IN ('active','maintenance','inactive','archived')), CONSTRAINT "PK_036bb976f205339f632e2eb0642" PRIMARY KEY ("id"))`,
    );
    await queryRunner.query(
      `CREATE INDEX "IDX_e7d878f8171c8c7a73b51fea31" ON "printers"  ("organization_id", "status") `,
    );
    await queryRunner.query(
      `CREATE INDEX "IDX_86027085f3aff76f5e7c773877" ON "printers"  ("organization_id", "name") `,
    );
    await queryRunner.query(
      `CREATE TABLE "product_categories" ("id" uuid NOT NULL DEFAULT gen_random_uuid(), "created_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "updated_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "organization_id" uuid NOT NULL, "name" character varying(80) NOT NULL, "parent_id" uuid, "archived_at" TIMESTAMP WITH TIME ZONE, CONSTRAINT "PK_7069dac60d88408eca56fdc9e0c" PRIMARY KEY ("id"))`,
    );
    await queryRunner.query(
      `CREATE UNIQUE INDEX "uq_product_categories_name" ON "product_categories"  ("organization_id", "parent_id", "name") WHERE "archived_at" IS NULL`,
    );
    await queryRunner.query(
      `CREATE TABLE "product_files" ("id" uuid NOT NULL DEFAULT gen_random_uuid(), "created_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "updated_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "organization_id" uuid NOT NULL, "product_id" uuid NOT NULL, "name" character varying(120) NOT NULL, "version" character varying(40), "description" text, "format" character varying(10) NOT NULL, "file_id" uuid, "external_url" character varying(2000), CONSTRAINT "chk_product_file_source" CHECK ("file_id" IS NOT NULL OR "external_url" IS NOT NULL), CONSTRAINT "chk_product_file_format" CHECK ("format" IN ('stl','3mf','obj','gcode','step','stp')), CONSTRAINT "PK_d741e1a2d0cde49c1f897048626" PRIMARY KEY ("id"))`,
    );
    await queryRunner.query(
      `CREATE INDEX "IDX_d8a99936d05e5cc4688b828059" ON "product_files"  ("product_id") `,
    );
    await queryRunner.query(
      `CREATE TABLE "product_images" ("id" uuid NOT NULL DEFAULT gen_random_uuid(), "created_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "updated_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "organization_id" uuid NOT NULL, "product_id" uuid NOT NULL, "file_id" uuid NOT NULL, "position" integer NOT NULL DEFAULT '0', CONSTRAINT "PK_1974264ea7265989af8392f63a1" PRIMARY KEY ("id"))`,
    );
    await queryRunner.query(
      `CREATE UNIQUE INDEX "IDX_99861557524c7a43dff536b50c" ON "product_images"  ("product_id", "file_id") `,
    );
    await queryRunner.query(
      `CREATE TABLE "products" ("id" uuid NOT NULL DEFAULT gen_random_uuid(), "created_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "updated_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "organization_id" uuid NOT NULL, "name" character varying(120) NOT NULL, "sku" character varying(60), "description" text, "category_id" uuid, "subcategory_id" uuid, "main_image_file_id" uuid, "is_kit" boolean NOT NULL DEFAULT false, "pieces_per_unit" integer NOT NULL DEFAULT '1', "model_url" character varying(2000), "model_author" character varying(120), "license_type" character varying(80), "commercial_use" character varying(10) NOT NULL DEFAULT 'unknown', "license_notes" text, "listing_url" character varying(2000), "notes" text, "status" character varying(10) NOT NULL DEFAULT 'active', "archived_at" TIMESTAMP WITH TIME ZONE, CONSTRAINT "chk_product_commercial_use" CHECK ("commercial_use" IN ('yes','no','unknown')), CONSTRAINT "chk_product_status" CHECK ("status" IN ('active','inactive')), CONSTRAINT "chk_product_pieces" CHECK ("pieces_per_unit" >= 1), CONSTRAINT "PK_0806c755e0aca124e67c0cf6d7d" PRIMARY KEY ("id"))`,
    );
    await queryRunner.query(
      `CREATE UNIQUE INDEX "uq_products_sku" ON "products"  ("organization_id", "sku") WHERE "sku" IS NOT NULL AND "archived_at" IS NULL`,
    );
    await queryRunner.query(
      `CREATE INDEX "IDX_526fdb64c9f94fcfe1c0a8b799" ON "products"  ("organization_id", "name") `,
    );
    await queryRunner.query(
      `CREATE TABLE "product_components" ("id" uuid NOT NULL DEFAULT gen_random_uuid(), "created_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "updated_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "organization_id" uuid NOT NULL, "product_id" uuid NOT NULL, "name" character varying(120) NOT NULL, "quantity" numeric(14,4) NOT NULL, "component_product_id" uuid, "notes" text, "position" integer NOT NULL DEFAULT '0', CONSTRAINT "chk_component_qty" CHECK ("quantity" > 0), CONSTRAINT "PK_8680455b8f9490a81556c3a222f" PRIMARY KEY ("id"))`,
    );
    await queryRunner.query(
      `CREATE INDEX "IDX_2e43ae802e7c0880379611f28e" ON "product_components"  ("product_id") `,
    );
    await queryRunner.query(
      `CREATE TABLE "pricing_profiles" ("id" uuid NOT NULL DEFAULT gen_random_uuid(), "created_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "updated_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "organization_id" uuid NOT NULL, "name" character varying(80) NOT NULL, "kind" character varying(20) NOT NULL, "fee_pct" numeric(7,4) NOT NULL DEFAULT '0', "fixed_fee" numeric(14,2) NOT NULL DEFAULT '0', "fixed_fee_scope" character varying(10) NOT NULL DEFAULT 'unit', "tax_pct" numeric(7,4), "margin_pct" numeric(7,4), "seller_shipping_cost" numeric(14,2) NOT NULL DEFAULT '0', "shipping_scope" character varying(10) NOT NULL DEFAULT 'unit', "other_fixed_costs" numeric(14,2) NOT NULL DEFAULT '0', "other_fixed_costs_scope" character varying(10) NOT NULL DEFAULT 'unit', "notes" text, "is_active" boolean NOT NULL DEFAULT true, CONSTRAINT "chk_profile_amounts" CHECK ("fixed_fee" >= 0 AND "seller_shipping_cost" >= 0 AND "other_fixed_costs" >= 0), CONSTRAINT "chk_profile_pcts" CHECK ("fee_pct" >= 0 AND "fee_pct" < 100 AND ("tax_pct" IS NULL OR ("tax_pct" >= 0 AND "tax_pct" < 100)) AND ("margin_pct" IS NULL OR ("margin_pct" >= 0 AND "margin_pct" < 100))), CONSTRAINT "chk_profile_scopes" CHECK ("fixed_fee_scope" IN ('unit','order') AND "shipping_scope" IN ('unit','order') AND "other_fixed_costs_scope" IN ('unit','order')), CONSTRAINT "chk_profile_kind" CHECK ("kind" IN ('direct', 'marketplace')), CONSTRAINT "PK_547d1737261278a81c9100526c7" PRIMARY KEY ("id"))`,
    );
    await queryRunner.query(
      `CREATE UNIQUE INDEX "uq_pricing_profiles_name" ON "pricing_profiles"  ("organization_id", "name") `,
    );
    await queryRunner.query(
      `CREATE TABLE "project_prints" ("id" uuid NOT NULL DEFAULT gen_random_uuid(), "created_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "updated_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "organization_id" uuid NOT NULL, "project_id" uuid NOT NULL, "printer_id" uuid, "filament_id" uuid, "grams_per_cycle" numeric(14,4) NOT NULL, "minutes_per_cycle" numeric(12,2) NOT NULL, "cycles" integer NOT NULL DEFAULT '1', "price_per_gram_override" numeric(18,6), "power_kwh_per_hour_override" numeric(18,6), "depreciation_per_hour_override" numeric(18,6), "maintenance_per_hour_override" numeric(18,6), "position" integer NOT NULL DEFAULT '0', CONSTRAINT "chk_project_print" CHECK ("grams_per_cycle" >= 0 AND "minutes_per_cycle" >= 0 AND "cycles" >= 1), CONSTRAINT "PK_17b2356ef7c479a246b00356d31" PRIMARY KEY ("id"))`,
    );
    await queryRunner.query(
      `CREATE INDEX "IDX_9a5818c0ca7da0f3289ddd740e" ON "project_prints"  ("printer_id") `,
    );
    await queryRunner.query(
      `CREATE INDEX "IDX_fd5d0e8768b9eb81f2e21703a4" ON "project_prints"  ("filament_id") `,
    );
    await queryRunner.query(
      `CREATE INDEX "IDX_f28bb2aa24522a30d172453e88" ON "project_prints"  ("project_id") `,
    );
    await queryRunner.query(
      `CREATE TABLE "project_labor" ("id" uuid NOT NULL DEFAULT gen_random_uuid(), "created_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "updated_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "organization_id" uuid NOT NULL, "project_id" uuid NOT NULL, "kind" character varying(12) NOT NULL, "description" character varying(200), "minutes" numeric(12,2) NOT NULL, "scope" character varying(6) NOT NULL, "position" integer NOT NULL DEFAULT '0', CONSTRAINT "chk_project_labor" CHECK ("minutes" >= 0 AND "scope" IN ('batch','unit','piece') AND "kind" IN ('setup','removal','finishing','assembly','packing','other')), CONSTRAINT "PK_7e295b7e4822f78656022bcaf5d" PRIMARY KEY ("id"))`,
    );
    await queryRunner.query(
      `CREATE INDEX "IDX_374e5d43d3d533baa6cb3612dc" ON "project_labor"  ("project_id") `,
    );
    await queryRunner.query(
      `CREATE TABLE "project_supplies" ("id" uuid NOT NULL DEFAULT gen_random_uuid(), "created_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "updated_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "organization_id" uuid NOT NULL, "project_id" uuid NOT NULL, "supply_id" uuid NOT NULL, "quantity" numeric(14,4) NOT NULL, "unit_id" uuid NOT NULL, "scope" character varying(6) NOT NULL, "position" integer NOT NULL DEFAULT '0', CONSTRAINT "chk_project_supply" CHECK ("quantity" > 0 AND "scope" IN ('batch','unit','piece')), CONSTRAINT "PK_9457fe0ac682f689a0849de99f7" PRIMARY KEY ("id"))`,
    );
    await queryRunner.query(
      `CREATE INDEX "IDX_5a83d3afff96e7fa57e0551625" ON "project_supplies"  ("supply_id") `,
    );
    await queryRunner.query(
      `CREATE INDEX "IDX_6903ed3da572e0de34293ded79" ON "project_supplies"  ("project_id") `,
    );
    await queryRunner.query(
      `CREATE TABLE "project_packagings" ("id" uuid NOT NULL DEFAULT gen_random_uuid(), "created_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "updated_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "organization_id" uuid NOT NULL, "project_id" uuid NOT NULL, "packaging_id" uuid NOT NULL, "quantity" numeric(14,4) NOT NULL, "scope" character varying(6) NOT NULL, "position" integer NOT NULL DEFAULT '0', CONSTRAINT "chk_project_packaging" CHECK ("quantity" > 0 AND "scope" IN ('batch','unit')), CONSTRAINT "PK_a7ecaaa0ebbb8e04c6433794cb7" PRIMARY KEY ("id"))`,
    );
    await queryRunner.query(
      `CREATE INDEX "IDX_17118b35a524f4c274cb24f58d" ON "project_packagings"  ("packaging_id") `,
    );
    await queryRunner.query(
      `CREATE INDEX "IDX_f0ecbad6734327b898f66b05dc" ON "project_packagings"  ("project_id") `,
    );
    await queryRunner.query(
      `CREATE TABLE "project_additional_costs" ("id" uuid NOT NULL DEFAULT gen_random_uuid(), "created_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "updated_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "organization_id" uuid NOT NULL, "project_id" uuid NOT NULL, "description" character varying(200) NOT NULL, "unit_amount" numeric(14,2) NOT NULL, "quantity" numeric(14,4) NOT NULL, "scope" character varying(6) NOT NULL, "position" integer NOT NULL DEFAULT '0', CONSTRAINT "chk_project_additional" CHECK ("unit_amount" >= 0 AND "quantity" > 0 AND "scope" IN ('batch','unit','piece')), CONSTRAINT "PK_b8f7fbd45544cfad130fc72daf0" PRIMARY KEY ("id"))`,
    );
    await queryRunner.query(
      `CREATE INDEX "IDX_7a86e8717093369d44378362d8" ON "project_additional_costs"  ("project_id") `,
    );
    await queryRunner.query(
      `CREATE TABLE "projects" ("id" uuid NOT NULL DEFAULT gen_random_uuid(), "created_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "updated_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "organization_id" uuid NOT NULL, "name" character varying(160) NOT NULL, "product_id" uuid, "commercial_units" integer NOT NULL, "physical_pieces" integer NOT NULL, "units_per_order" integer NOT NULL DEFAULT '1', "project_date" date NOT NULL, "status" character varying(12) NOT NULL DEFAULT 'draft', "notes" text, "primary_profile_id" uuid, "failure_rate_pct" numeric(7,4), "labor_cost_per_hour" numeric(18,6), "energy_cost_per_kwh" numeric(18,6), "margin_pct" numeric(7,4), "current_version_id" uuid, "last_calculation_id" uuid, "origin" character varying(20) NOT NULL DEFAULT 'manual', "finalized_at" TIMESTAMP WITH TIME ZONE, CONSTRAINT "chk_project_overrides" CHECK (("failure_rate_pct" IS NULL OR ("failure_rate_pct" >= 0 AND "failure_rate_pct" <= 99)) AND ("margin_pct" IS NULL OR ("margin_pct" >= 0 AND "margin_pct" < 100)) AND ("labor_cost_per_hour" IS NULL OR "labor_cost_per_hour" >= 0) AND ("energy_cost_per_kwh" IS NULL OR "energy_cost_per_kwh" >= 0)), CONSTRAINT "chk_project_quantities" CHECK ("commercial_units" >= 1 AND "physical_pieces" >= 1 AND "units_per_order" >= 1), CONSTRAINT "chk_project_origin" CHECK ("origin" IN ('manual','quick_calculator')), CONSTRAINT "chk_project_status" CHECK ("status" IN ('draft','calculated','finalized','cancelled')), CONSTRAINT "PK_6271df0a7aed1d6c0691ce6ac50" PRIMARY KEY ("id"))`,
    );
    await queryRunner.query(
      `CREATE INDEX "IDX_376fbdfe8ba91546b661735d06" ON "projects"  ("organization_id", "product_id") `,
    );
    await queryRunner.query(
      `CREATE INDEX "IDX_50fca735e9865bbfcb2aacbc05" ON "projects"  ("organization_id", "project_date") `,
    );
    await queryRunner.query(
      `CREATE INDEX "IDX_872e923b87368b91706f8f120c" ON "projects"  ("organization_id", "status") `,
    );
    await queryRunner.query(
      `CREATE TABLE "project_calculations" ("id" uuid NOT NULL DEFAULT gen_random_uuid(), "organization_id" uuid NOT NULL, "project_id" uuid NOT NULL, "engine_version" character varying(20) NOT NULL, "inputs" jsonb NOT NULL, "results" jsonb NOT NULL, "total_cost" numeric(14,2) NOT NULL, "unit_cost" numeric(18,6) NOT NULL, "piece_cost" numeric(18,6) NOT NULL, "primary_price" numeric(14,2), "primary_profit" numeric(14,2), "primary_profile_id" uuid, "filament_grams" numeric(14,4) NOT NULL, "print_minutes" numeric(14,2) NOT NULL, "calculated_by" uuid, "created_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), CONSTRAINT "PK_f2cb5fa8e6baaa73f575dcf5633" PRIMARY KEY ("id"))`,
    );
    await queryRunner.query(
      `CREATE INDEX "IDX_29e2efe8f0b9c6d1c4103db08b" ON "project_calculations"  ("organization_id", "project_id", "created_at") `,
    );
    await queryRunner.query(
      `CREATE TABLE "project_versions" ("id" uuid NOT NULL DEFAULT gen_random_uuid(), "organization_id" uuid NOT NULL, "project_id" uuid NOT NULL, "version_number" integer NOT NULL, "snapshot" jsonb NOT NULL, "calculation_id" uuid NOT NULL, "reason" character varying(12) NOT NULL, "created_by" uuid, "created_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), CONSTRAINT "chk_version_reason" CHECK ("reason" IN ('finalize','recalculate')), CONSTRAINT "PK_0933adf663634f5c8c335e7b5e4" PRIMARY KEY ("id"))`,
    );
    await queryRunner.query(
      `CREATE UNIQUE INDEX "IDX_d9f833d0c89093cc1e69df509b" ON "project_versions"  ("project_id", "version_number") `,
    );
    await queryRunner.query(
      `CREATE TABLE "pricing_settings" ("id" uuid NOT NULL DEFAULT gen_random_uuid(), "created_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "updated_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "organization_id" uuid NOT NULL, "currency" character varying(3) NOT NULL DEFAULT 'BRL', "energy_cost_per_kwh" numeric(18,6) NOT NULL DEFAULT '0', "labor_cost_per_hour" numeric(18,6) NOT NULL DEFAULT '0', "failure_rate_pct" numeric(7,4) NOT NULL DEFAULT '0', "base_margin_pct" numeric(7,4) NOT NULL DEFAULT '0', "sales_tax_pct" numeric(7,4) NOT NULL DEFAULT '0', "additional_cost_per_unit" numeric(14,2) NOT NULL DEFAULT '0', "rounding_mode" character varying(20) NOT NULL DEFAULT 'none', "default_direct_profile_id" uuid, "default_marketplace_profile_id" uuid, CONSTRAINT "chk_settings_rounding" CHECK ("rounding_mode" IN ('none','up_0_10','up_0_50','up_1_00','ending_90')), CONSTRAINT "chk_settings_amounts" CHECK ("energy_cost_per_kwh" >= 0 AND "labor_cost_per_hour" >= 0 AND "additional_cost_per_unit" >= 0), CONSTRAINT "chk_settings_pcts" CHECK ("failure_rate_pct" >= 0 AND "failure_rate_pct" <= 99 AND "base_margin_pct" >= 0 AND "base_margin_pct" < 100 AND "sales_tax_pct" >= 0 AND "sales_tax_pct" < 100), CONSTRAINT "PK_622d1dfc3ddcd144464036020fb" PRIMARY KEY ("id"))`,
    );
    await queryRunner.query(
      `CREATE UNIQUE INDEX "uq_pricing_settings_org" ON "pricing_settings"  ("organization_id") `,
    );
    await queryRunner.query(
      `ALTER TABLE "audit_logs" ADD CONSTRAINT "FK_145f35b204c731ba7fc1a0be0e7" FOREIGN KEY ("organization_id") REFERENCES "organizations"("id") ON DELETE RESTRICT ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE "auth_sessions" ADD CONSTRAINT "FK_50ccaa6440288a06f0ba693ccc6" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE "auth_sessions" ADD CONSTRAINT "FK_e673041b9723dc97e7cf88d4052" FOREIGN KEY ("organization_id") REFERENCES "organizations"("id") ON DELETE RESTRICT ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE "password_reset_tokens" ADD CONSTRAINT "FK_52ac39dd8a28730c63aeb428c9c" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE "expense_categories" ADD CONSTRAINT "FK_a713916d96f313cb62dd563df19" FOREIGN KEY ("organization_id") REFERENCES "organizations"("id") ON DELETE RESTRICT ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE "expense_categories" ADD CONSTRAINT "FK_86d2e87a21071db164760dd01c4" FOREIGN KEY ("parent_id") REFERENCES "expense_categories"("id") ON DELETE RESTRICT ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE "expense_recurrences" ADD CONSTRAINT "FK_e9b4d4d6dbecd49231fa41b0517" FOREIGN KEY ("organization_id") REFERENCES "organizations"("id") ON DELETE RESTRICT ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE "expense_recurrences" ADD CONSTRAINT "FK_e1f3e80d3131ad02a2bcfd1e8ea" FOREIGN KEY ("category_id") REFERENCES "expense_categories"("id") ON DELETE RESTRICT ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE "expense_recurrences" ADD CONSTRAINT "FK_58d08360241ae80e55a9b0638a0" FOREIGN KEY ("subcategory_id") REFERENCES "expense_categories"("id") ON DELETE RESTRICT ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE "stored_files" ADD CONSTRAINT "FK_00504c02b6bcd5d67236425c7f0" FOREIGN KEY ("organization_id") REFERENCES "organizations"("id") ON DELETE RESTRICT ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE "expenses" ADD CONSTRAINT "FK_47784468bc789a4e58fa64b4b3e" FOREIGN KEY ("organization_id") REFERENCES "organizations"("id") ON DELETE RESTRICT ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE "expenses" ADD CONSTRAINT "FK_5d1f4be708e0dfe2afa1a3c376c" FOREIGN KEY ("category_id") REFERENCES "expense_categories"("id") ON DELETE RESTRICT ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE "expenses" ADD CONSTRAINT "FK_a32c97c0fc6cc50b8dec03a78d1" FOREIGN KEY ("subcategory_id") REFERENCES "expense_categories"("id") ON DELETE RESTRICT ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE "expenses" ADD CONSTRAINT "FK_efb403a9ef58d003cd7f34c88f2" FOREIGN KEY ("receipt_file_id") REFERENCES "stored_files"("id") ON DELETE RESTRICT ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE "expenses" ADD CONSTRAINT "FK_f4a545e2b93374df89e0dabbac8" FOREIGN KEY ("recurrence_id") REFERENCES "expense_recurrences"("id") ON DELETE RESTRICT ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE "filament_materials" ADD CONSTRAINT "FK_36b9988667205fbd707987862f6" FOREIGN KEY ("organization_id") REFERENCES "organizations"("id") ON DELETE RESTRICT ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE "filaments" ADD CONSTRAINT "FK_9a90c1b8bc0ae001e4beb7814b7" FOREIGN KEY ("organization_id") REFERENCES "organizations"("id") ON DELETE RESTRICT ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE "filaments" ADD CONSTRAINT "FK_6376c19ce7e505a56cb46dfe12d" FOREIGN KEY ("material_id") REFERENCES "filament_materials"("id") ON DELETE RESTRICT ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE "filament_purchases" ADD CONSTRAINT "FK_65efeb9addef2db5dea76018036" FOREIGN KEY ("organization_id") REFERENCES "organizations"("id") ON DELETE RESTRICT ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE "filament_purchases" ADD CONSTRAINT "FK_b864a4d9cbe614223db9f1e7f03" FOREIGN KEY ("filament_id") REFERENCES "filaments"("id") ON DELETE RESTRICT ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE "organization_members" ADD CONSTRAINT "FK_7062a4fbd9bab22ffd918e5d3d9" FOREIGN KEY ("organization_id") REFERENCES "organizations"("id") ON DELETE CASCADE ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE "organization_members" ADD CONSTRAINT "FK_89bde91f78d36ca41e9515d91c6" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE "supply_categories" ADD CONSTRAINT "FK_a3cedda78f5abe044b505f41d1a" FOREIGN KEY ("organization_id") REFERENCES "organizations"("id") ON DELETE RESTRICT ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE "supply_purchases" ADD CONSTRAINT "FK_2103b927f95d475c4a44214ef99" FOREIGN KEY ("organization_id") REFERENCES "organizations"("id") ON DELETE RESTRICT ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE "supply_purchases" ADD CONSTRAINT "FK_adfc3f4904f9fa2423e6a2d933c" FOREIGN KEY ("supply_id") REFERENCES "supplies"("id") ON DELETE RESTRICT ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE "supply_purchases" ADD CONSTRAINT "FK_e48d9ed6a897abadd752a488c47" FOREIGN KEY ("unit_id") REFERENCES "units"("id") ON DELETE RESTRICT ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE "supplies" ADD CONSTRAINT "FK_5bc02d95509468ba6a76a6c459a" FOREIGN KEY ("organization_id") REFERENCES "organizations"("id") ON DELETE RESTRICT ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE "supplies" ADD CONSTRAINT "FK_59589e06003348b05247ee482a4" FOREIGN KEY ("category_id") REFERENCES "supply_categories"("id") ON DELETE RESTRICT ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE "supplies" ADD CONSTRAINT "FK_82f1497d9c15e303db4bacb9852" FOREIGN KEY ("unit_id") REFERENCES "units"("id") ON DELETE RESTRICT ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE "packagings" ADD CONSTRAINT "FK_d61c38ba94b0efeeb6d6656d159" FOREIGN KEY ("organization_id") REFERENCES "organizations"("id") ON DELETE RESTRICT ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE "packaging_items" ADD CONSTRAINT "FK_dc7efb7130a8410e34cb89d678d" FOREIGN KEY ("organization_id") REFERENCES "organizations"("id") ON DELETE RESTRICT ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE "packaging_items" ADD CONSTRAINT "FK_c80390a11a06e886ed4cd808fd9" FOREIGN KEY ("packaging_id") REFERENCES "packagings"("id") ON DELETE CASCADE ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE "packaging_items" ADD CONSTRAINT "FK_dba5867379a76afa5b00919438b" FOREIGN KEY ("supply_id") REFERENCES "supplies"("id") ON DELETE RESTRICT ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE "packaging_items" ADD CONSTRAINT "FK_1787333217937c38f0a95dd87fa" FOREIGN KEY ("unit_id") REFERENCES "units"("id") ON DELETE RESTRICT ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE "printers" ADD CONSTRAINT "FK_d823f7f13b6211786d06ce676f6" FOREIGN KEY ("organization_id") REFERENCES "organizations"("id") ON DELETE RESTRICT ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE "product_categories" ADD CONSTRAINT "FK_df45b9f312bc8839d5d3d018d6a" FOREIGN KEY ("organization_id") REFERENCES "organizations"("id") ON DELETE RESTRICT ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE "product_categories" ADD CONSTRAINT "FK_5f151d414daab0290f65b517ed4" FOREIGN KEY ("parent_id") REFERENCES "product_categories"("id") ON DELETE RESTRICT ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE "product_files" ADD CONSTRAINT "FK_29b03ed471def20ba626138f900" FOREIGN KEY ("organization_id") REFERENCES "organizations"("id") ON DELETE RESTRICT ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE "product_files" ADD CONSTRAINT "FK_d8a99936d05e5cc4688b828059d" FOREIGN KEY ("product_id") REFERENCES "products"("id") ON DELETE CASCADE ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE "product_files" ADD CONSTRAINT "FK_59de9a6d2f3839532b438fffc9b" FOREIGN KEY ("file_id") REFERENCES "stored_files"("id") ON DELETE RESTRICT ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE "product_images" ADD CONSTRAINT "FK_e1808d8728b89e2dc26365e8a5f" FOREIGN KEY ("organization_id") REFERENCES "organizations"("id") ON DELETE RESTRICT ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE "product_images" ADD CONSTRAINT "FK_4f166bb8c2bfcef2498d97b4068" FOREIGN KEY ("product_id") REFERENCES "products"("id") ON DELETE CASCADE ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE "product_images" ADD CONSTRAINT "FK_d6ca02cfa964211c9d256f3b9d2" FOREIGN KEY ("file_id") REFERENCES "stored_files"("id") ON DELETE RESTRICT ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE "products" ADD CONSTRAINT "FK_2d404aa7aa4a0404eafd1840915" FOREIGN KEY ("organization_id") REFERENCES "organizations"("id") ON DELETE RESTRICT ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE "products" ADD CONSTRAINT "FK_9a5f6868c96e0069e699f33e124" FOREIGN KEY ("category_id") REFERENCES "product_categories"("id") ON DELETE RESTRICT ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE "products" ADD CONSTRAINT "FK_c9de3a8edea9269ca774c919b9a" FOREIGN KEY ("subcategory_id") REFERENCES "product_categories"("id") ON DELETE RESTRICT ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE "products" ADD CONSTRAINT "FK_26a06eb3e2f64958b77b708e50d" FOREIGN KEY ("main_image_file_id") REFERENCES "stored_files"("id") ON DELETE SET NULL ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE "product_components" ADD CONSTRAINT "FK_c9c8751bff9f7c6c6a76a76ae23" FOREIGN KEY ("organization_id") REFERENCES "organizations"("id") ON DELETE RESTRICT ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE "product_components" ADD CONSTRAINT "FK_2e43ae802e7c0880379611f28e4" FOREIGN KEY ("product_id") REFERENCES "products"("id") ON DELETE CASCADE ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE "product_components" ADD CONSTRAINT "FK_f0f3ba8e25f391c7cb5af810655" FOREIGN KEY ("component_product_id") REFERENCES "products"("id") ON DELETE SET NULL ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE "pricing_profiles" ADD CONSTRAINT "FK_6cf14bb7297f28b06fd996b405b" FOREIGN KEY ("organization_id") REFERENCES "organizations"("id") ON DELETE RESTRICT ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE "project_prints" ADD CONSTRAINT "FK_3eae8b79e9afd854221b292f76e" FOREIGN KEY ("organization_id") REFERENCES "organizations"("id") ON DELETE RESTRICT ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE "project_prints" ADD CONSTRAINT "FK_f28bb2aa24522a30d172453e88f" FOREIGN KEY ("project_id") REFERENCES "projects"("id") ON DELETE CASCADE ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE "project_prints" ADD CONSTRAINT "FK_9a5818c0ca7da0f3289ddd740e0" FOREIGN KEY ("printer_id") REFERENCES "printers"("id") ON DELETE RESTRICT ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE "project_prints" ADD CONSTRAINT "FK_fd5d0e8768b9eb81f2e21703a44" FOREIGN KEY ("filament_id") REFERENCES "filaments"("id") ON DELETE RESTRICT ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE "project_labor" ADD CONSTRAINT "FK_63acb7d8af3e60842413340cd8b" FOREIGN KEY ("organization_id") REFERENCES "organizations"("id") ON DELETE RESTRICT ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE "project_labor" ADD CONSTRAINT "FK_374e5d43d3d533baa6cb3612dcd" FOREIGN KEY ("project_id") REFERENCES "projects"("id") ON DELETE CASCADE ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE "project_supplies" ADD CONSTRAINT "FK_5ae345ac783ff24de27456e224a" FOREIGN KEY ("organization_id") REFERENCES "organizations"("id") ON DELETE RESTRICT ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE "project_supplies" ADD CONSTRAINT "FK_6903ed3da572e0de34293ded790" FOREIGN KEY ("project_id") REFERENCES "projects"("id") ON DELETE CASCADE ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE "project_supplies" ADD CONSTRAINT "FK_5a83d3afff96e7fa57e05516252" FOREIGN KEY ("supply_id") REFERENCES "supplies"("id") ON DELETE RESTRICT ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE "project_supplies" ADD CONSTRAINT "FK_a1c4da12c0a828e364d3dd6e931" FOREIGN KEY ("unit_id") REFERENCES "units"("id") ON DELETE RESTRICT ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE "project_packagings" ADD CONSTRAINT "FK_dc0092c957cfe90fb88fad88369" FOREIGN KEY ("organization_id") REFERENCES "organizations"("id") ON DELETE RESTRICT ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE "project_packagings" ADD CONSTRAINT "FK_f0ecbad6734327b898f66b05dce" FOREIGN KEY ("project_id") REFERENCES "projects"("id") ON DELETE CASCADE ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE "project_packagings" ADD CONSTRAINT "FK_17118b35a524f4c274cb24f58d8" FOREIGN KEY ("packaging_id") REFERENCES "packagings"("id") ON DELETE RESTRICT ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE "project_additional_costs" ADD CONSTRAINT "FK_84399806cdacd5a0302c6d84c09" FOREIGN KEY ("organization_id") REFERENCES "organizations"("id") ON DELETE RESTRICT ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE "project_additional_costs" ADD CONSTRAINT "FK_7a86e8717093369d44378362d85" FOREIGN KEY ("project_id") REFERENCES "projects"("id") ON DELETE CASCADE ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE "projects" ADD CONSTRAINT "FK_585c8ce06628c70b70100bfb842" FOREIGN KEY ("organization_id") REFERENCES "organizations"("id") ON DELETE RESTRICT ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE "projects" ADD CONSTRAINT "FK_f631eab5601a62180ec3f3203ba" FOREIGN KEY ("product_id") REFERENCES "products"("id") ON DELETE RESTRICT ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE "projects" ADD CONSTRAINT "FK_b6131f4affa19c0539f6d3d3f90" FOREIGN KEY ("primary_profile_id") REFERENCES "pricing_profiles"("id") ON DELETE RESTRICT ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE "project_calculations" ADD CONSTRAINT "FK_675c384b09f434542be2caa4465" FOREIGN KEY ("organization_id") REFERENCES "organizations"("id") ON DELETE RESTRICT ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE "project_calculations" ADD CONSTRAINT "FK_261e63310e43f88765d3237e82d" FOREIGN KEY ("project_id") REFERENCES "projects"("id") ON DELETE RESTRICT ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE "project_versions" ADD CONSTRAINT "FK_28616067fd50eb4330e5ae09165" FOREIGN KEY ("organization_id") REFERENCES "organizations"("id") ON DELETE RESTRICT ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE "project_versions" ADD CONSTRAINT "FK_f1deab56bfe3bd92fe174118519" FOREIGN KEY ("project_id") REFERENCES "projects"("id") ON DELETE RESTRICT ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE "project_versions" ADD CONSTRAINT "FK_a6367da9877b35264704e2b7c4c" FOREIGN KEY ("calculation_id") REFERENCES "project_calculations"("id") ON DELETE RESTRICT ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE "pricing_settings" ADD CONSTRAINT "FK_9e082ba6122f3885f7d6ca53e30" FOREIGN KEY ("organization_id") REFERENCES "organizations"("id") ON DELETE RESTRICT ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE "pricing_settings" ADD CONSTRAINT "FK_9a05cb79dbaf1c9768207f4c468" FOREIGN KEY ("default_direct_profile_id") REFERENCES "pricing_profiles"("id") ON DELETE RESTRICT ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE "pricing_settings" ADD CONSTRAINT "FK_b09f3aeaf525f91ca53810191d9" FOREIGN KEY ("default_marketplace_profile_id") REFERENCES "pricing_profiles"("id") ON DELETE RESTRICT ON UPDATE NO ACTION`,
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `ALTER TABLE "pricing_settings" DROP CONSTRAINT "FK_b09f3aeaf525f91ca53810191d9"`,
    );
    await queryRunner.query(
      `ALTER TABLE "pricing_settings" DROP CONSTRAINT "FK_9a05cb79dbaf1c9768207f4c468"`,
    );
    await queryRunner.query(
      `ALTER TABLE "pricing_settings" DROP CONSTRAINT "FK_9e082ba6122f3885f7d6ca53e30"`,
    );
    await queryRunner.query(
      `ALTER TABLE "project_versions" DROP CONSTRAINT "FK_a6367da9877b35264704e2b7c4c"`,
    );
    await queryRunner.query(
      `ALTER TABLE "project_versions" DROP CONSTRAINT "FK_f1deab56bfe3bd92fe174118519"`,
    );
    await queryRunner.query(
      `ALTER TABLE "project_versions" DROP CONSTRAINT "FK_28616067fd50eb4330e5ae09165"`,
    );
    await queryRunner.query(
      `ALTER TABLE "project_calculations" DROP CONSTRAINT "FK_261e63310e43f88765d3237e82d"`,
    );
    await queryRunner.query(
      `ALTER TABLE "project_calculations" DROP CONSTRAINT "FK_675c384b09f434542be2caa4465"`,
    );
    await queryRunner.query(
      `ALTER TABLE "projects" DROP CONSTRAINT "FK_b6131f4affa19c0539f6d3d3f90"`,
    );
    await queryRunner.query(
      `ALTER TABLE "projects" DROP CONSTRAINT "FK_f631eab5601a62180ec3f3203ba"`,
    );
    await queryRunner.query(
      `ALTER TABLE "projects" DROP CONSTRAINT "FK_585c8ce06628c70b70100bfb842"`,
    );
    await queryRunner.query(
      `ALTER TABLE "project_additional_costs" DROP CONSTRAINT "FK_7a86e8717093369d44378362d85"`,
    );
    await queryRunner.query(
      `ALTER TABLE "project_additional_costs" DROP CONSTRAINT "FK_84399806cdacd5a0302c6d84c09"`,
    );
    await queryRunner.query(
      `ALTER TABLE "project_packagings" DROP CONSTRAINT "FK_17118b35a524f4c274cb24f58d8"`,
    );
    await queryRunner.query(
      `ALTER TABLE "project_packagings" DROP CONSTRAINT "FK_f0ecbad6734327b898f66b05dce"`,
    );
    await queryRunner.query(
      `ALTER TABLE "project_packagings" DROP CONSTRAINT "FK_dc0092c957cfe90fb88fad88369"`,
    );
    await queryRunner.query(
      `ALTER TABLE "project_supplies" DROP CONSTRAINT "FK_a1c4da12c0a828e364d3dd6e931"`,
    );
    await queryRunner.query(
      `ALTER TABLE "project_supplies" DROP CONSTRAINT "FK_5a83d3afff96e7fa57e05516252"`,
    );
    await queryRunner.query(
      `ALTER TABLE "project_supplies" DROP CONSTRAINT "FK_6903ed3da572e0de34293ded790"`,
    );
    await queryRunner.query(
      `ALTER TABLE "project_supplies" DROP CONSTRAINT "FK_5ae345ac783ff24de27456e224a"`,
    );
    await queryRunner.query(
      `ALTER TABLE "project_labor" DROP CONSTRAINT "FK_374e5d43d3d533baa6cb3612dcd"`,
    );
    await queryRunner.query(
      `ALTER TABLE "project_labor" DROP CONSTRAINT "FK_63acb7d8af3e60842413340cd8b"`,
    );
    await queryRunner.query(
      `ALTER TABLE "project_prints" DROP CONSTRAINT "FK_fd5d0e8768b9eb81f2e21703a44"`,
    );
    await queryRunner.query(
      `ALTER TABLE "project_prints" DROP CONSTRAINT "FK_9a5818c0ca7da0f3289ddd740e0"`,
    );
    await queryRunner.query(
      `ALTER TABLE "project_prints" DROP CONSTRAINT "FK_f28bb2aa24522a30d172453e88f"`,
    );
    await queryRunner.query(
      `ALTER TABLE "project_prints" DROP CONSTRAINT "FK_3eae8b79e9afd854221b292f76e"`,
    );
    await queryRunner.query(
      `ALTER TABLE "pricing_profiles" DROP CONSTRAINT "FK_6cf14bb7297f28b06fd996b405b"`,
    );
    await queryRunner.query(
      `ALTER TABLE "product_components" DROP CONSTRAINT "FK_f0f3ba8e25f391c7cb5af810655"`,
    );
    await queryRunner.query(
      `ALTER TABLE "product_components" DROP CONSTRAINT "FK_2e43ae802e7c0880379611f28e4"`,
    );
    await queryRunner.query(
      `ALTER TABLE "product_components" DROP CONSTRAINT "FK_c9c8751bff9f7c6c6a76a76ae23"`,
    );
    await queryRunner.query(
      `ALTER TABLE "products" DROP CONSTRAINT "FK_26a06eb3e2f64958b77b708e50d"`,
    );
    await queryRunner.query(
      `ALTER TABLE "products" DROP CONSTRAINT "FK_c9de3a8edea9269ca774c919b9a"`,
    );
    await queryRunner.query(
      `ALTER TABLE "products" DROP CONSTRAINT "FK_9a5f6868c96e0069e699f33e124"`,
    );
    await queryRunner.query(
      `ALTER TABLE "products" DROP CONSTRAINT "FK_2d404aa7aa4a0404eafd1840915"`,
    );
    await queryRunner.query(
      `ALTER TABLE "product_images" DROP CONSTRAINT "FK_d6ca02cfa964211c9d256f3b9d2"`,
    );
    await queryRunner.query(
      `ALTER TABLE "product_images" DROP CONSTRAINT "FK_4f166bb8c2bfcef2498d97b4068"`,
    );
    await queryRunner.query(
      `ALTER TABLE "product_images" DROP CONSTRAINT "FK_e1808d8728b89e2dc26365e8a5f"`,
    );
    await queryRunner.query(
      `ALTER TABLE "product_files" DROP CONSTRAINT "FK_59de9a6d2f3839532b438fffc9b"`,
    );
    await queryRunner.query(
      `ALTER TABLE "product_files" DROP CONSTRAINT "FK_d8a99936d05e5cc4688b828059d"`,
    );
    await queryRunner.query(
      `ALTER TABLE "product_files" DROP CONSTRAINT "FK_29b03ed471def20ba626138f900"`,
    );
    await queryRunner.query(
      `ALTER TABLE "product_categories" DROP CONSTRAINT "FK_5f151d414daab0290f65b517ed4"`,
    );
    await queryRunner.query(
      `ALTER TABLE "product_categories" DROP CONSTRAINT "FK_df45b9f312bc8839d5d3d018d6a"`,
    );
    await queryRunner.query(
      `ALTER TABLE "printers" DROP CONSTRAINT "FK_d823f7f13b6211786d06ce676f6"`,
    );
    await queryRunner.query(
      `ALTER TABLE "packaging_items" DROP CONSTRAINT "FK_1787333217937c38f0a95dd87fa"`,
    );
    await queryRunner.query(
      `ALTER TABLE "packaging_items" DROP CONSTRAINT "FK_dba5867379a76afa5b00919438b"`,
    );
    await queryRunner.query(
      `ALTER TABLE "packaging_items" DROP CONSTRAINT "FK_c80390a11a06e886ed4cd808fd9"`,
    );
    await queryRunner.query(
      `ALTER TABLE "packaging_items" DROP CONSTRAINT "FK_dc7efb7130a8410e34cb89d678d"`,
    );
    await queryRunner.query(
      `ALTER TABLE "packagings" DROP CONSTRAINT "FK_d61c38ba94b0efeeb6d6656d159"`,
    );
    await queryRunner.query(
      `ALTER TABLE "supplies" DROP CONSTRAINT "FK_82f1497d9c15e303db4bacb9852"`,
    );
    await queryRunner.query(
      `ALTER TABLE "supplies" DROP CONSTRAINT "FK_59589e06003348b05247ee482a4"`,
    );
    await queryRunner.query(
      `ALTER TABLE "supplies" DROP CONSTRAINT "FK_5bc02d95509468ba6a76a6c459a"`,
    );
    await queryRunner.query(
      `ALTER TABLE "supply_purchases" DROP CONSTRAINT "FK_e48d9ed6a897abadd752a488c47"`,
    );
    await queryRunner.query(
      `ALTER TABLE "supply_purchases" DROP CONSTRAINT "FK_adfc3f4904f9fa2423e6a2d933c"`,
    );
    await queryRunner.query(
      `ALTER TABLE "supply_purchases" DROP CONSTRAINT "FK_2103b927f95d475c4a44214ef99"`,
    );
    await queryRunner.query(
      `ALTER TABLE "supply_categories" DROP CONSTRAINT "FK_a3cedda78f5abe044b505f41d1a"`,
    );
    await queryRunner.query(
      `ALTER TABLE "organization_members" DROP CONSTRAINT "FK_89bde91f78d36ca41e9515d91c6"`,
    );
    await queryRunner.query(
      `ALTER TABLE "organization_members" DROP CONSTRAINT "FK_7062a4fbd9bab22ffd918e5d3d9"`,
    );
    await queryRunner.query(
      `ALTER TABLE "filament_purchases" DROP CONSTRAINT "FK_b864a4d9cbe614223db9f1e7f03"`,
    );
    await queryRunner.query(
      `ALTER TABLE "filament_purchases" DROP CONSTRAINT "FK_65efeb9addef2db5dea76018036"`,
    );
    await queryRunner.query(
      `ALTER TABLE "filaments" DROP CONSTRAINT "FK_6376c19ce7e505a56cb46dfe12d"`,
    );
    await queryRunner.query(
      `ALTER TABLE "filaments" DROP CONSTRAINT "FK_9a90c1b8bc0ae001e4beb7814b7"`,
    );
    await queryRunner.query(
      `ALTER TABLE "filament_materials" DROP CONSTRAINT "FK_36b9988667205fbd707987862f6"`,
    );
    await queryRunner.query(
      `ALTER TABLE "expenses" DROP CONSTRAINT "FK_f4a545e2b93374df89e0dabbac8"`,
    );
    await queryRunner.query(
      `ALTER TABLE "expenses" DROP CONSTRAINT "FK_efb403a9ef58d003cd7f34c88f2"`,
    );
    await queryRunner.query(
      `ALTER TABLE "expenses" DROP CONSTRAINT "FK_a32c97c0fc6cc50b8dec03a78d1"`,
    );
    await queryRunner.query(
      `ALTER TABLE "expenses" DROP CONSTRAINT "FK_5d1f4be708e0dfe2afa1a3c376c"`,
    );
    await queryRunner.query(
      `ALTER TABLE "expenses" DROP CONSTRAINT "FK_47784468bc789a4e58fa64b4b3e"`,
    );
    await queryRunner.query(
      `ALTER TABLE "stored_files" DROP CONSTRAINT "FK_00504c02b6bcd5d67236425c7f0"`,
    );
    await queryRunner.query(
      `ALTER TABLE "expense_recurrences" DROP CONSTRAINT "FK_58d08360241ae80e55a9b0638a0"`,
    );
    await queryRunner.query(
      `ALTER TABLE "expense_recurrences" DROP CONSTRAINT "FK_e1f3e80d3131ad02a2bcfd1e8ea"`,
    );
    await queryRunner.query(
      `ALTER TABLE "expense_recurrences" DROP CONSTRAINT "FK_e9b4d4d6dbecd49231fa41b0517"`,
    );
    await queryRunner.query(
      `ALTER TABLE "expense_categories" DROP CONSTRAINT "FK_86d2e87a21071db164760dd01c4"`,
    );
    await queryRunner.query(
      `ALTER TABLE "expense_categories" DROP CONSTRAINT "FK_a713916d96f313cb62dd563df19"`,
    );
    await queryRunner.query(
      `ALTER TABLE "password_reset_tokens" DROP CONSTRAINT "FK_52ac39dd8a28730c63aeb428c9c"`,
    );
    await queryRunner.query(
      `ALTER TABLE "auth_sessions" DROP CONSTRAINT "FK_e673041b9723dc97e7cf88d4052"`,
    );
    await queryRunner.query(
      `ALTER TABLE "auth_sessions" DROP CONSTRAINT "FK_50ccaa6440288a06f0ba693ccc6"`,
    );
    await queryRunner.query(
      `ALTER TABLE "audit_logs" DROP CONSTRAINT "FK_145f35b204c731ba7fc1a0be0e7"`,
    );
    await queryRunner.query(`DROP INDEX "public"."uq_pricing_settings_org"`);
    await queryRunner.query(`DROP TABLE "pricing_settings"`);
    await queryRunner.query(`DROP INDEX "public"."IDX_d9f833d0c89093cc1e69df509b"`);
    await queryRunner.query(`DROP TABLE "project_versions"`);
    await queryRunner.query(`DROP INDEX "public"."IDX_29e2efe8f0b9c6d1c4103db08b"`);
    await queryRunner.query(`DROP TABLE "project_calculations"`);
    await queryRunner.query(`DROP INDEX "public"."IDX_872e923b87368b91706f8f120c"`);
    await queryRunner.query(`DROP INDEX "public"."IDX_50fca735e9865bbfcb2aacbc05"`);
    await queryRunner.query(`DROP INDEX "public"."IDX_376fbdfe8ba91546b661735d06"`);
    await queryRunner.query(`DROP TABLE "projects"`);
    await queryRunner.query(`DROP INDEX "public"."IDX_7a86e8717093369d44378362d8"`);
    await queryRunner.query(`DROP TABLE "project_additional_costs"`);
    await queryRunner.query(`DROP INDEX "public"."IDX_f0ecbad6734327b898f66b05dc"`);
    await queryRunner.query(`DROP INDEX "public"."IDX_17118b35a524f4c274cb24f58d"`);
    await queryRunner.query(`DROP TABLE "project_packagings"`);
    await queryRunner.query(`DROP INDEX "public"."IDX_6903ed3da572e0de34293ded79"`);
    await queryRunner.query(`DROP INDEX "public"."IDX_5a83d3afff96e7fa57e0551625"`);
    await queryRunner.query(`DROP TABLE "project_supplies"`);
    await queryRunner.query(`DROP INDEX "public"."IDX_374e5d43d3d533baa6cb3612dc"`);
    await queryRunner.query(`DROP TABLE "project_labor"`);
    await queryRunner.query(`DROP INDEX "public"."IDX_f28bb2aa24522a30d172453e88"`);
    await queryRunner.query(`DROP INDEX "public"."IDX_fd5d0e8768b9eb81f2e21703a4"`);
    await queryRunner.query(`DROP INDEX "public"."IDX_9a5818c0ca7da0f3289ddd740e"`);
    await queryRunner.query(`DROP TABLE "project_prints"`);
    await queryRunner.query(`DROP INDEX "public"."uq_pricing_profiles_name"`);
    await queryRunner.query(`DROP TABLE "pricing_profiles"`);
    await queryRunner.query(`DROP INDEX "public"."IDX_2e43ae802e7c0880379611f28e"`);
    await queryRunner.query(`DROP TABLE "product_components"`);
    await queryRunner.query(`DROP INDEX "public"."IDX_526fdb64c9f94fcfe1c0a8b799"`);
    await queryRunner.query(`DROP INDEX "public"."uq_products_sku"`);
    await queryRunner.query(`DROP TABLE "products"`);
    await queryRunner.query(`DROP INDEX "public"."IDX_99861557524c7a43dff536b50c"`);
    await queryRunner.query(`DROP TABLE "product_images"`);
    await queryRunner.query(`DROP INDEX "public"."IDX_d8a99936d05e5cc4688b828059"`);
    await queryRunner.query(`DROP TABLE "product_files"`);
    await queryRunner.query(`DROP INDEX "public"."uq_product_categories_name"`);
    await queryRunner.query(`DROP TABLE "product_categories"`);
    await queryRunner.query(`DROP INDEX "public"."IDX_86027085f3aff76f5e7c773877"`);
    await queryRunner.query(`DROP INDEX "public"."IDX_e7d878f8171c8c7a73b51fea31"`);
    await queryRunner.query(`DROP TABLE "printers"`);
    await queryRunner.query(`DROP INDEX "public"."IDX_4bab1bad164736e209040b28fa"`);
    await queryRunner.query(`DROP INDEX "public"."IDX_dba5867379a76afa5b00919438"`);
    await queryRunner.query(`DROP TABLE "packaging_items"`);
    await queryRunner.query(`DROP INDEX "public"."IDX_7b212f697d4f4769b4217e8f18"`);
    await queryRunner.query(`DROP TABLE "packagings"`);
    await queryRunner.query(`DROP INDEX "public"."IDX_235f3472b25379be6638567534"`);
    await queryRunner.query(`DROP TABLE "supplies"`);
    await queryRunner.query(`DROP INDEX "public"."IDX_27ac8e59ddbb3e874e42023dc9"`);
    await queryRunner.query(`DROP TABLE "supply_purchases"`);
    await queryRunner.query(`DROP INDEX "public"."uq_supply_categories_name"`);
    await queryRunner.query(`DROP TABLE "supply_categories"`);
    await queryRunner.query(`DROP INDEX "public"."uq_units_system_code"`);
    await queryRunner.query(`DROP INDEX "public"."uq_units_org_code"`);
    await queryRunner.query(`DROP TABLE "units"`);
    await queryRunner.query(`DROP INDEX "public"."IDX_f4812f00736e35131a65d6032d"`);
    await queryRunner.query(`DROP INDEX "public"."IDX_89bde91f78d36ca41e9515d91c"`);
    await queryRunner.query(`DROP TABLE "organization_members"`);
    await queryRunner.query(`DROP INDEX "public"."IDX_c0789d927d839f19e5a151fe4f"`);
    await queryRunner.query(`DROP TABLE "filament_purchases"`);
    await queryRunner.query(`DROP INDEX "public"."IDX_8902376029053c1cf253d33d64"`);
    await queryRunner.query(`DROP INDEX "public"."IDX_e96ad054b712fdc70e7908762c"`);
    await queryRunner.query(`DROP TABLE "filaments"`);
    await queryRunner.query(`DROP INDEX "public"."uq_filament_materials_name"`);
    await queryRunner.query(`DROP TABLE "filament_materials"`);
    await queryRunner.query(`DROP INDEX "public"."IDX_dc72bde8fa9fe3b87ee4c4e5e4"`);
    await queryRunner.query(`DROP INDEX "public"."IDX_da6eefcb349cb8221c7711bb78"`);
    await queryRunner.query(`DROP INDEX "public"."IDX_a73149880e8e2457a159d5ce91"`);
    await queryRunner.query(`DROP INDEX "public"."uq_expenses_recurrence_date"`);
    await queryRunner.query(`DROP TABLE "expenses"`);
    await queryRunner.query(`DROP INDEX "public"."IDX_6a8492699be885a1e3e01aa96b"`);
    await queryRunner.query(`DROP INDEX "public"."IDX_d876a11b7afb1d51658687cd30"`);
    await queryRunner.query(`DROP TABLE "stored_files"`);
    await queryRunner.query(`DROP INDEX "public"."IDX_f044600e605a3291d87942fd1d"`);
    await queryRunner.query(`DROP TABLE "expense_recurrences"`);
    await queryRunner.query(`DROP INDEX "public"."uq_expense_categories_name"`);
    await queryRunner.query(`DROP TABLE "expense_categories"`);
    await queryRunner.query(`DROP INDEX "public"."IDX_91185d86d5d7557b19abbb2868"`);
    await queryRunner.query(`DROP INDEX "public"."IDX_52ac39dd8a28730c63aeb428c9"`);
    await queryRunner.query(`DROP TABLE "password_reset_tokens"`);
    await queryRunner.query(`DROP INDEX "public"."IDX_c9278e30a7d85fc2977283c4d2"`);
    await queryRunner.query(`DROP INDEX "public"."IDX_8ae45196f82be4540770b41ac5"`);
    await queryRunner.query(`DROP INDEX "public"."IDX_50ccaa6440288a06f0ba693ccc"`);
    await queryRunner.query(`DROP TABLE "auth_sessions"`);
    await queryRunner.query(`DROP TABLE "users"`);
    await queryRunner.query(`DROP INDEX "public"."IDX_719c9b36ae020c5f841070ebca"`);
    await queryRunner.query(`DROP INDEX "public"."IDX_71fef71b47bf988fa899406acb"`);
    await queryRunner.query(`DROP TABLE "audit_logs"`);
    await queryRunner.query(`DROP INDEX "public"."IDX_963693341bd612aa01ddf3a4b6"`);
    await queryRunner.query(`DROP TABLE "organizations"`);
  }
}
