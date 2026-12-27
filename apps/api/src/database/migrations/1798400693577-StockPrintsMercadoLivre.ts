import type { MigrationInterface, QueryRunner } from 'typeorm';

export class StockPrintsMercadoLivre1798400693577 implements MigrationInterface {
  name = 'StockPrintsMercadoLivre1798400693577';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `CREATE TABLE "ml_connections" ("id" uuid NOT NULL DEFAULT gen_random_uuid(), "created_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "updated_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "organization_id" uuid NOT NULL, "ml_user_id" character varying(30) NOT NULL, "nickname" character varying(120) NOT NULL, "access_token_enc" text, "refresh_token_enc" text, "token_expires_at" TIMESTAMP WITH TIME ZONE, "status" character varying(20) NOT NULL DEFAULT 'active', "sync_enabled" boolean NOT NULL DEFAULT true, "orders_cursor" TIMESTAMP WITH TIME ZONE NOT NULL, "last_sync_at" TIMESTAMP WITH TIME ZONE, "last_error" character varying(500), CONSTRAINT "chk_ml_connection_status" CHECK ("status" IN ('active','reauth_required','disconnected')), CONSTRAINT "PK_324eef4ec72b4812ba428f7df32" PRIMARY KEY ("id"))`,
    );
    await queryRunner.query(
      `CREATE UNIQUE INDEX "uq_ml_connections_user" ON "ml_connections"  ("ml_user_id") `,
    );
    await queryRunner.query(
      `CREATE UNIQUE INDEX "uq_ml_connections_org" ON "ml_connections"  ("organization_id") `,
    );
    await queryRunner.query(
      `CREATE TABLE "ml_listings" ("id" uuid NOT NULL DEFAULT gen_random_uuid(), "created_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "updated_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "organization_id" uuid NOT NULL, "item_id" character varying(30) NOT NULL, "variation_id" character varying(30) NOT NULL DEFAULT '', "title" character varying(255) NOT NULL, "variation_name" character varying(255), "sku" character varying(120), "permalink" character varying(2000), "status" character varying(30) NOT NULL, "is_full" boolean NOT NULL DEFAULT false, "ml_quantity" integer NOT NULL DEFAULT '0', "product_id" uuid, "linked_at" TIMESTAMP WITH TIME ZONE, "push_pending" boolean NOT NULL DEFAULT false, "last_pushed_at" TIMESTAMP WITH TIME ZONE, "attempts" integer NOT NULL DEFAULT '0', "next_attempt_at" TIMESTAMP WITH TIME ZONE, "last_error" character varying(500), CONSTRAINT "PK_31fde447e9f6e0c9e8c82a051ad" PRIMARY KEY ("id"))`,
    );
    await queryRunner.query(
      `CREATE INDEX "IDX_29f2eaf06bc4fed61830c499a5" ON "ml_listings"  ("product_id") `,
    );
    await queryRunner.query(
      `CREATE UNIQUE INDEX "uq_ml_listings_item" ON "ml_listings"  ("organization_id", "item_id", "variation_id") `,
    );
    await queryRunner.query(
      `CREATE TABLE "ml_order_items" ("id" uuid NOT NULL DEFAULT gen_random_uuid(), "created_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "updated_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "organization_id" uuid NOT NULL, "order_id" character varying(30) NOT NULL, "item_id" character varying(30) NOT NULL, "variation_id" character varying(30) NOT NULL DEFAULT '', "product_id" uuid, "quantity" integer NOT NULL, "status" character varying(10) NOT NULL, CONSTRAINT "chk_ml_order_item_status" CHECK ("status" IN ('applied','reverted','kept','ignored')), CONSTRAINT "PK_79589ca72153874295cf7b190c8" PRIMARY KEY ("id"))`,
    );
    await queryRunner.query(
      `CREATE UNIQUE INDEX "uq_ml_order_items" ON "ml_order_items"  ("organization_id", "order_id", "item_id", "variation_id") `,
    );
    await queryRunner.query(
      `CREATE TABLE "print_jobs" ("id" uuid NOT NULL DEFAULT gen_random_uuid(), "created_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "updated_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "organization_id" uuid NOT NULL, "project_id" uuid NOT NULL, "printer_id" uuid, "status" character varying(12) NOT NULL, "produced_pieces" integer, "started_at" TIMESTAMP WITH TIME ZONE NOT NULL, "finished_at" TIMESTAMP WITH TIME ZONE, "notes" text, "stock_posted_at" TIMESTAMP WITH TIME ZONE, "stock_units" integer, "stock_product_id" uuid, CONSTRAINT "chk_print_job_stock" CHECK ("stock_posted_at" IS NULL OR ("status" = 'done' AND "stock_units" >= 1)), CONSTRAINT "chk_print_job_pieces" CHECK ("status" <> 'done' OR "produced_pieces" >= 1), CONSTRAINT "chk_print_job_status" CHECK ("status" IN ('printing','done','cancelled','failed')), CONSTRAINT "PK_a581cb9acbf52d919f86445434e" PRIMARY KEY ("id"))`,
    );
    await queryRunner.query(
      `CREATE INDEX "IDX_f41435012d1f5a7bfc2f1f13bc" ON "print_jobs"  ("project_id") `,
    );
    await queryRunner.query(
      `CREATE INDEX "IDX_f48fef3ca8f4ef4927313b89d4" ON "print_jobs"  ("organization_id", "started_at") `,
    );
    await queryRunner.query(
      `CREATE TABLE "stock_movements" ("id" uuid NOT NULL DEFAULT gen_random_uuid(), "created_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "updated_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "organization_id" uuid NOT NULL, "product_id" uuid NOT NULL, "type" character varying(20) NOT NULL, "quantity" integer NOT NULL, "balance_after" integer NOT NULL, "notes" character varying(300), "print_job_id" uuid, "ml_order_id" character varying(30), "created_by" uuid, CONSTRAINT "chk_stock_movement_type" CHECK ("type" IN ('initial','in','out','adjustment','print','print_reversal','ml_import','ml_sale','ml_cancel')), CONSTRAINT "PK_57a26b190618550d8e65fb860e7" PRIMARY KEY ("id"))`,
    );
    await queryRunner.query(
      `CREATE INDEX "IDX_0629673167b53d183512499abf" ON "stock_movements"  ("product_id", "created_at") `,
    );
    await queryRunner.query(
      `ALTER TABLE "products" ADD "stock_quantity" integer NOT NULL DEFAULT '0'`,
    );
    await queryRunner.query(`ALTER TABLE "products" ADD "min_stock" integer NOT NULL DEFAULT '0'`);
    await queryRunner.query(
      `ALTER TABLE "products" ADD CONSTRAINT "chk_product_min_stock" CHECK ("min_stock" >= 0)`,
    );
    await queryRunner.query(
      `ALTER TABLE "ml_connections" ADD CONSTRAINT "FK_340b4dd13f734931337889d78de" FOREIGN KEY ("organization_id") REFERENCES "organizations"("id") ON DELETE RESTRICT ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE "ml_listings" ADD CONSTRAINT "FK_e37e9f6878dfe997bd3d2ce28f2" FOREIGN KEY ("organization_id") REFERENCES "organizations"("id") ON DELETE RESTRICT ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE "ml_listings" ADD CONSTRAINT "FK_29f2eaf06bc4fed61830c499a5f" FOREIGN KEY ("product_id") REFERENCES "products"("id") ON DELETE SET NULL ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE "ml_order_items" ADD CONSTRAINT "FK_0eb80c6b2060c6a54dc525cce43" FOREIGN KEY ("organization_id") REFERENCES "organizations"("id") ON DELETE RESTRICT ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE "ml_order_items" ADD CONSTRAINT "FK_d4dfd6f3255c362bacb812d1e19" FOREIGN KEY ("product_id") REFERENCES "products"("id") ON DELETE SET NULL ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE "print_jobs" ADD CONSTRAINT "FK_7ace8c69350b765a5f5f1b68c95" FOREIGN KEY ("organization_id") REFERENCES "organizations"("id") ON DELETE RESTRICT ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE "print_jobs" ADD CONSTRAINT "FK_f41435012d1f5a7bfc2f1f13bca" FOREIGN KEY ("project_id") REFERENCES "projects"("id") ON DELETE RESTRICT ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE "print_jobs" ADD CONSTRAINT "FK_db7b189f5ed73bb31aeb1baff1e" FOREIGN KEY ("printer_id") REFERENCES "printers"("id") ON DELETE SET NULL ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE "print_jobs" ADD CONSTRAINT "FK_0431e5cfa3d7b2349a0b5c628c7" FOREIGN KEY ("stock_product_id") REFERENCES "products"("id") ON DELETE SET NULL ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE "stock_movements" ADD CONSTRAINT "FK_0203a72d5b60f5caebd91906f62" FOREIGN KEY ("organization_id") REFERENCES "organizations"("id") ON DELETE RESTRICT ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE "stock_movements" ADD CONSTRAINT "FK_2c1bb05b80ddcc562cd28d826c6" FOREIGN KEY ("product_id") REFERENCES "products"("id") ON DELETE CASCADE ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE "stock_movements" ADD CONSTRAINT "FK_e8bba0e5bed1f3e0cba00c487d5" FOREIGN KEY ("print_job_id") REFERENCES "print_jobs"("id") ON DELETE SET NULL ON UPDATE NO ACTION`,
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `ALTER TABLE "stock_movements" DROP CONSTRAINT "FK_e8bba0e5bed1f3e0cba00c487d5"`,
    );
    await queryRunner.query(
      `ALTER TABLE "stock_movements" DROP CONSTRAINT "FK_2c1bb05b80ddcc562cd28d826c6"`,
    );
    await queryRunner.query(
      `ALTER TABLE "stock_movements" DROP CONSTRAINT "FK_0203a72d5b60f5caebd91906f62"`,
    );
    await queryRunner.query(
      `ALTER TABLE "print_jobs" DROP CONSTRAINT "FK_0431e5cfa3d7b2349a0b5c628c7"`,
    );
    await queryRunner.query(
      `ALTER TABLE "print_jobs" DROP CONSTRAINT "FK_db7b189f5ed73bb31aeb1baff1e"`,
    );
    await queryRunner.query(
      `ALTER TABLE "print_jobs" DROP CONSTRAINT "FK_f41435012d1f5a7bfc2f1f13bca"`,
    );
    await queryRunner.query(
      `ALTER TABLE "print_jobs" DROP CONSTRAINT "FK_7ace8c69350b765a5f5f1b68c95"`,
    );
    await queryRunner.query(
      `ALTER TABLE "ml_order_items" DROP CONSTRAINT "FK_d4dfd6f3255c362bacb812d1e19"`,
    );
    await queryRunner.query(
      `ALTER TABLE "ml_order_items" DROP CONSTRAINT "FK_0eb80c6b2060c6a54dc525cce43"`,
    );
    await queryRunner.query(
      `ALTER TABLE "ml_listings" DROP CONSTRAINT "FK_29f2eaf06bc4fed61830c499a5f"`,
    );
    await queryRunner.query(
      `ALTER TABLE "ml_listings" DROP CONSTRAINT "FK_e37e9f6878dfe997bd3d2ce28f2"`,
    );
    await queryRunner.query(
      `ALTER TABLE "ml_connections" DROP CONSTRAINT "FK_340b4dd13f734931337889d78de"`,
    );
    await queryRunner.query(`ALTER TABLE "products" DROP CONSTRAINT "chk_product_min_stock"`);
    await queryRunner.query(`ALTER TABLE "products" DROP COLUMN "min_stock"`);
    await queryRunner.query(`ALTER TABLE "products" DROP COLUMN "stock_quantity"`);
    await queryRunner.query(`DROP INDEX "public"."IDX_0629673167b53d183512499abf"`);
    await queryRunner.query(`DROP TABLE "stock_movements"`);
    await queryRunner.query(`DROP INDEX "public"."IDX_f48fef3ca8f4ef4927313b89d4"`);
    await queryRunner.query(`DROP INDEX "public"."IDX_f41435012d1f5a7bfc2f1f13bc"`);
    await queryRunner.query(`DROP TABLE "print_jobs"`);
    await queryRunner.query(`DROP INDEX "public"."uq_ml_order_items"`);
    await queryRunner.query(`DROP TABLE "ml_order_items"`);
    await queryRunner.query(`DROP INDEX "public"."uq_ml_listings_item"`);
    await queryRunner.query(`DROP INDEX "public"."IDX_29f2eaf06bc4fed61830c499a5"`);
    await queryRunner.query(`DROP TABLE "ml_listings"`);
    await queryRunner.query(`DROP INDEX "public"."uq_ml_connections_org"`);
    await queryRunner.query(`DROP INDEX "public"."uq_ml_connections_user"`);
    await queryRunner.query(`DROP TABLE "ml_connections"`);
  }
}
