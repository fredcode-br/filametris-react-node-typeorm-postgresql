import type { MigrationInterface, QueryRunner } from 'typeorm';

export class ProductSkuUnique1798001453247 implements MigrationInterface {
  name = 'ProductSkuUnique1798001453247';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DROP INDEX "public"."uq_products_sku"`);
    await queryRunner.query(
      `CREATE TABLE "retired_skus" ("id" uuid NOT NULL DEFAULT gen_random_uuid(), "created_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "updated_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "organization_id" uuid NOT NULL, "sku" character varying(60) NOT NULL, "product_id" uuid, "product_name" character varying(120) NOT NULL, "reason" character varying(20) NOT NULL, CONSTRAINT "PK_1573f6c6cceb7ab21b3ee2c078f" PRIMARY KEY ("id"))`,
    );
    await queryRunner.query(
      `CREATE UNIQUE INDEX "uq_retired_skus_sku" ON "retired_skus"  ("organization_id", "sku") `,
    );
    // Archived products could repeat a SKU before: the newer copies get a "-2", "-3"… suffix.
    const dupes: { id: string; organization_id: string; sku: string }[] = await queryRunner.query(
      `SELECT "id", "organization_id", "sku" FROM (
         SELECT "id", "organization_id", "sku",
                ROW_NUMBER() OVER (PARTITION BY "organization_id", "sku" ORDER BY "archived_at" NULLS FIRST, "created_at") AS n
         FROM "products" WHERE "sku" IS NOT NULL) t
       WHERE n > 1`,
    );
    for (const d of dupes) {
      for (let i = 2; ; i++) {
        const candidate = `${d.sku}-${i}`.slice(0, 60);
        const [taken] = await queryRunner.query(
          `SELECT 1 FROM "products" WHERE "organization_id" = $1 AND "sku" = $2`,
          [d.organization_id, candidate],
        );
        if (!taken) {
          await queryRunner.query(
            `UPDATE "products" SET "sku" = $1, "sku_number" = NULL WHERE "id" = $2`,
            [candidate, d.id],
          );
          break;
        }
      }
    }
    await queryRunner.query(
      `CREATE UNIQUE INDEX "uq_products_sku_all" ON "products"  ("organization_id", "sku") WHERE "sku" IS NOT NULL`,
    );
    await queryRunner.query(
      `ALTER TABLE "retired_skus" ADD CONSTRAINT "FK_4f9b94382b9841ec7567c8aff16" FOREIGN KEY ("organization_id") REFERENCES "organizations"("id") ON DELETE RESTRICT ON UPDATE NO ACTION`,
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `ALTER TABLE "retired_skus" DROP CONSTRAINT "FK_4f9b94382b9841ec7567c8aff16"`,
    );
    await queryRunner.query(`DROP INDEX "public"."uq_products_sku_all"`);
    await queryRunner.query(`DROP INDEX "public"."uq_retired_skus_sku"`);
    await queryRunner.query(`DROP TABLE "retired_skus"`);
    await queryRunner.query(
      `CREATE UNIQUE INDEX "uq_products_sku" ON "products" USING btree ("organization_id", "sku") WHERE ((sku IS NOT NULL) AND (archived_at IS NULL))`,
    );
  }
}
