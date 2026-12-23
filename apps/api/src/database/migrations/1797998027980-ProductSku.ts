import type { MigrationInterface, QueryRunner } from 'typeorm';

// Frozen copies (a migration must not change when app code changes).
const DEFAULT_COLORS: [string, string, string | null][] = [
  ['Branco', 'BRA', '#FFFFFF'],
  ['Preto', 'PRE', '#000000'],
  ['Cinza', 'CIN', '#808080'],
  ['Vermelho', 'VRM', '#D32F2F'],
  ['Azul', 'AZU', '#1E63D6'],
  ['Verde', 'VRD', '#2E7D32'],
  ['Amarelo', 'AMA', '#F9C80E'],
  ['Laranja', 'LAR', '#F57C00'],
  ['Rosa', 'ROS', '#EC6FA6'],
  ['Roxo', 'ROX', '#6A3FB5'],
  ['Marrom', 'MAR', '#6D4C41'],
  ['Bege', 'BEG', '#D8C3A5'],
  ['Dourado', 'DOU', '#C9A227'],
  ['Prateado', 'PRA', '#BFC4C9'],
  ['Transparente', 'TRA', null],
  ['Colorido', 'COL', null],
];

const LETTERS = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ';

function lettersOf(name: string) {
  return name
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toUpperCase()
    .replace(/[^A-Z]/g, '');
}

/** First free code: first 3 letters, then first 2 + another letter, then any. */
function pickCode(name: string, taken: Set<string>): string {
  const base = (lettersOf(name) + 'XXX').slice(0, 3);
  const candidates = [base, ...[...LETTERS].map((l) => base.slice(0, 2) + l)];
  for (const c of candidates) if (!taken.has(c)) return c;
  for (const a of LETTERS)
    for (const b of LETTERS) for (const c of LETTERS) if (!taken.has(a + b + c)) return a + b + c;
  throw new Error('Sem códigos livres.');
}

export class ProductSku1797998027980 implements MigrationInterface {
  name = 'ProductSku1797998027980';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `CREATE TABLE "product_colors" ("id" uuid NOT NULL DEFAULT gen_random_uuid(), "created_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "updated_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "organization_id" uuid NOT NULL, "name" character varying(40) NOT NULL, "code" character varying(3) NOT NULL, "hex_color" character varying(7), "archived_at" TIMESTAMP WITH TIME ZONE, CONSTRAINT "chk_product_colors_code" CHECK ("code" ~ '^[A-Z]{3}$'), CONSTRAINT "PK_9751ccb35a2b98e8b48e4baa4fe" PRIMARY KEY ("id"))`,
    );
    await queryRunner.query(
      `CREATE UNIQUE INDEX "uq_product_colors_name" ON "product_colors"  ("organization_id", "name") WHERE "archived_at" IS NULL`,
    );
    await queryRunner.query(
      `CREATE UNIQUE INDEX "uq_product_colors_code" ON "product_colors"  ("organization_id", "code") `,
    );
    await queryRunner.query(`ALTER TABLE "product_categories" ADD "code" character varying(3)`);
    await queryRunner.query(
      `ALTER TABLE "product_categories" ADD "sku_sequence" integer NOT NULL DEFAULT '0'`,
    );
    await queryRunner.query(`ALTER TABLE "products" ADD "sku_number" integer`);
    await queryRunner.query(`ALTER TABLE "products" ADD "color_id" uuid`);
    await queryRunner.query(
      `CREATE UNIQUE INDEX "uq_product_categories_code" ON "product_categories"  ("organization_id", "code") WHERE "code" IS NOT NULL`,
    );
    await queryRunner.query(
      `ALTER TABLE "product_categories" ADD CONSTRAINT "chk_product_categories_code" CHECK ("code" IS NULL OR "code" ~ '^[A-Z]{3}$')`,
    );
    await queryRunner.query(
      `ALTER TABLE "product_colors" ADD CONSTRAINT "FK_aaad6072300f604837373d2f6a1" FOREIGN KEY ("organization_id") REFERENCES "organizations"("id") ON DELETE RESTRICT ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE "products" ADD CONSTRAINT "FK_733888c65449d717af1fccaf702" FOREIGN KEY ("color_id") REFERENCES "product_colors"("id") ON DELETE RESTRICT ON UPDATE NO ACTION`,
    );

    // Default colors for existing organizations (new ones get them on sign-up).
    const orgs: { id: string }[] = await queryRunner.query(`SELECT "id" FROM "organizations"`);
    for (const org of orgs) {
      for (const [name, code, hex] of DEFAULT_COLORS) {
        await queryRunner.query(
          `INSERT INTO "product_colors" ("organization_id", "name", "code", "hex_color") VALUES ($1, $2, $3, $4)`,
          [org.id, name, code, hex],
        );
      }
    }

    // Codes for existing main categories, derived from their names.
    const cats: { id: string; organization_id: string; name: string }[] = await queryRunner.query(
      `SELECT "id", "organization_id", "name" FROM "product_categories" WHERE "parent_id" IS NULL ORDER BY "organization_id", "created_at"`,
    );
    const takenByOrg = new Map<string, Set<string>>();
    for (const c of cats) {
      const taken = takenByOrg.get(c.organization_id) ?? new Set<string>();
      takenByOrg.set(c.organization_id, taken);
      const code = pickCode(c.name, taken);
      taken.add(code);
      await queryRunner.query(`UPDATE "product_categories" SET "code" = $1 WHERE "id" = $2`, [
        code,
        c.id,
      ]);
    }
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `ALTER TABLE "products" DROP CONSTRAINT "FK_733888c65449d717af1fccaf702"`,
    );
    await queryRunner.query(
      `ALTER TABLE "product_colors" DROP CONSTRAINT "FK_aaad6072300f604837373d2f6a1"`,
    );
    await queryRunner.query(
      `ALTER TABLE "product_categories" DROP CONSTRAINT "chk_product_categories_code"`,
    );
    await queryRunner.query(`DROP INDEX "public"."uq_product_categories_code"`);
    await queryRunner.query(`ALTER TABLE "products" DROP COLUMN "color_id"`);
    await queryRunner.query(`ALTER TABLE "products" DROP COLUMN "sku_number"`);
    await queryRunner.query(`ALTER TABLE "product_categories" DROP COLUMN "sku_sequence"`);
    await queryRunner.query(`ALTER TABLE "product_categories" DROP COLUMN "code"`);
    await queryRunner.query(`DROP INDEX "public"."uq_product_colors_code"`);
    await queryRunner.query(`DROP INDEX "public"."uq_product_colors_name"`);
    await queryRunner.query(`DROP TABLE "product_colors"`);
  }
}
