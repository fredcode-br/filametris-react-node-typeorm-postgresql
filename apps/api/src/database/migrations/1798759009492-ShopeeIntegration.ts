import type { MigrationInterface, QueryRunner } from 'typeorm';

export class ShopeeIntegration1798759009492 implements MigrationInterface {
  name = 'ShopeeIntegration1798759009492';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `CREATE TABLE "shopee_connections" ("id" uuid NOT NULL DEFAULT gen_random_uuid(), "created_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "updated_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "organization_id" uuid NOT NULL, "shop_id" character varying(30) NOT NULL, "partner_id" character varying(30) NOT NULL, "shop_name" character varying(120) NOT NULL, "access_token_enc" text, "refresh_token_enc" text, "token_expires_at" TIMESTAMP WITH TIME ZONE, "authorization_expires_at" TIMESTAMP WITH TIME ZONE, "status" character varying(20) NOT NULL DEFAULT 'active', "sync_enabled" boolean NOT NULL DEFAULT true, "orders_cursor" TIMESTAMP WITH TIME ZONE NOT NULL, "last_sync_at" TIMESTAMP WITH TIME ZONE, "last_error" character varying(500), CONSTRAINT "chk_shopee_connection_status" CHECK ("status" IN ('active','reauth_required','disconnected')), CONSTRAINT "PK_11bed87bd72c71b0d78b02d058d" PRIMARY KEY ("id"))`,
    );
    await queryRunner.query(
      `CREATE UNIQUE INDEX "uq_shopee_connections_shop" ON "shopee_connections"  ("shop_id") `,
    );
    await queryRunner.query(
      `CREATE UNIQUE INDEX "uq_shopee_connections_org" ON "shopee_connections"  ("organization_id") `,
    );
    await queryRunner.query(
      `CREATE TABLE "shopee_listings" ("id" uuid NOT NULL DEFAULT gen_random_uuid(), "created_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "updated_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "organization_id" uuid NOT NULL, "item_id" character varying(30) NOT NULL, "variation_id" character varying(30) NOT NULL DEFAULT '', "title" character varying(255) NOT NULL, "variation_name" character varying(255), "sku" character varying(120), "permalink" character varying(2000), "status" character varying(30) NOT NULL, "is_full" boolean NOT NULL DEFAULT false, "remote_quantity" integer NOT NULL DEFAULT '0', "product_id" uuid, "linked_at" TIMESTAMP WITH TIME ZONE, "push_pending" boolean NOT NULL DEFAULT false, "last_pushed_at" TIMESTAMP WITH TIME ZONE, "attempts" integer NOT NULL DEFAULT '0', "next_attempt_at" TIMESTAMP WITH TIME ZONE, "last_error" character varying(500), CONSTRAINT "PK_ea8ad6c3907edc79899be66fded" PRIMARY KEY ("id"))`,
    );
    await queryRunner.query(
      `CREATE INDEX "IDX_38277f43f7857e3b81ddbbf014" ON "shopee_listings"  ("product_id") `,
    );
    await queryRunner.query(
      `CREATE UNIQUE INDEX "uq_shopee_listings_item" ON "shopee_listings"  ("organization_id", "item_id", "variation_id") `,
    );
    await queryRunner.query(
      `CREATE TABLE "shopee_order_items" ("id" uuid NOT NULL DEFAULT gen_random_uuid(), "created_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "updated_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "organization_id" uuid NOT NULL, "order_sn" character varying(30) NOT NULL, "item_id" character varying(30) NOT NULL, "variation_id" character varying(30) NOT NULL DEFAULT '', "product_id" uuid, "quantity" integer NOT NULL, "status" character varying(10) NOT NULL, CONSTRAINT "chk_shopee_order_item_status" CHECK ("status" IN ('applied','reverted','kept','ignored')), CONSTRAINT "PK_bac1a38c7176d065d5b186b3c98" PRIMARY KEY ("id"))`,
    );
    await queryRunner.query(
      `CREATE UNIQUE INDEX "uq_shopee_order_items" ON "shopee_order_items"  ("organization_id", "order_sn", "item_id", "variation_id") `,
    );
    await queryRunner.query(
      `ALTER TABLE "stock_movements" DROP CONSTRAINT "chk_stock_movement_type"`,
    );
    await queryRunner.query(
      `ALTER TABLE "stock_movements" ADD CONSTRAINT "chk_stock_movement_type" CHECK ("type" IN ('initial','in','out','adjustment','print','print_reversal','ml_import','ml_sale','ml_cancel','shopee_import','shopee_sale','shopee_cancel'))`,
    );
    await queryRunner.query(
      `ALTER TABLE "stock_movements" ADD "shopee_order_sn" character varying(30)`,
    );
    await queryRunner.query(
      `ALTER TABLE "shopee_connections" ADD CONSTRAINT "FK_37c70156597382a0d83957d2d5a" FOREIGN KEY ("organization_id") REFERENCES "organizations"("id") ON DELETE RESTRICT ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE "shopee_listings" ADD CONSTRAINT "FK_127f07233cadcbd62494faf8aa9" FOREIGN KEY ("organization_id") REFERENCES "organizations"("id") ON DELETE RESTRICT ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE "shopee_listings" ADD CONSTRAINT "FK_38277f43f7857e3b81ddbbf0141" FOREIGN KEY ("product_id") REFERENCES "products"("id") ON DELETE SET NULL ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE "shopee_order_items" ADD CONSTRAINT "FK_20834b419ab10242b0a5d7bfc26" FOREIGN KEY ("organization_id") REFERENCES "organizations"("id") ON DELETE RESTRICT ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE "shopee_order_items" ADD CONSTRAINT "FK_914abc05c108db6a0fe717e489f" FOREIGN KEY ("product_id") REFERENCES "products"("id") ON DELETE SET NULL ON UPDATE NO ACTION`,
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `ALTER TABLE "shopee_order_items" DROP CONSTRAINT "FK_914abc05c108db6a0fe717e489f"`,
    );
    await queryRunner.query(
      `ALTER TABLE "shopee_order_items" DROP CONSTRAINT "FK_20834b419ab10242b0a5d7bfc26"`,
    );
    await queryRunner.query(
      `ALTER TABLE "shopee_listings" DROP CONSTRAINT "FK_38277f43f7857e3b81ddbbf0141"`,
    );
    await queryRunner.query(
      `ALTER TABLE "shopee_listings" DROP CONSTRAINT "FK_127f07233cadcbd62494faf8aa9"`,
    );
    await queryRunner.query(
      `ALTER TABLE "shopee_connections" DROP CONSTRAINT "FK_37c70156597382a0d83957d2d5a"`,
    );
    // Keeps the history: movements of Shopee become the equivalent manual ones.
    await queryRunner.query(
      `UPDATE "stock_movements" SET "type" = CASE "type" WHEN 'shopee_sale' THEN 'out' WHEN 'shopee_cancel' THEN 'in' ELSE 'adjustment' END WHERE "type" LIKE 'shopee_%'`,
    );
    await queryRunner.query(
      `ALTER TABLE "stock_movements" DROP CONSTRAINT "chk_stock_movement_type"`,
    );
    await queryRunner.query(
      `ALTER TABLE "stock_movements" ADD CONSTRAINT "chk_stock_movement_type" CHECK ("type" IN ('initial','in','out','adjustment','print','print_reversal','ml_import','ml_sale','ml_cancel'))`,
    );
    await queryRunner.query(`ALTER TABLE "stock_movements" DROP COLUMN "shopee_order_sn"`);
    await queryRunner.query(`DROP INDEX "public"."uq_shopee_order_items"`);
    await queryRunner.query(`DROP TABLE "shopee_order_items"`);
    await queryRunner.query(`DROP INDEX "public"."uq_shopee_listings_item"`);
    await queryRunner.query(`DROP INDEX "public"."IDX_38277f43f7857e3b81ddbbf014"`);
    await queryRunner.query(`DROP TABLE "shopee_listings"`);
    await queryRunner.query(`DROP INDEX "public"."uq_shopee_connections_org"`);
    await queryRunner.query(`DROP INDEX "public"."uq_shopee_connections_shop"`);
    await queryRunner.query(`DROP TABLE "shopee_connections"`);
  }
}
