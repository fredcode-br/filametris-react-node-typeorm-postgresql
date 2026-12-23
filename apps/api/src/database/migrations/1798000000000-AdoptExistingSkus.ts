import type { MigrationInterface, QueryRunner } from 'typeorm';

const SKU = /^([A-Z]{3})(\d{4,})([A-Z]{3})$/;

/** Frozen copy of fixFileName: names stored as Latin-1 mojibake ("TrÃªs") become UTF-8. */
function fixName(name: string): string {
  if (!/[\u0080-\u00ff]/.test(name) || [...name].some((c) => c.charCodeAt(0) > 0xff)) return name;
  const decoded = Buffer.from(name, 'latin1').toString('utf8');
  return decoded.includes('\ufffd') ? name : decoded;
}

/**
 * SKUs typed before automatic SKUs existed, already in the CCC0000CCC format, are adopted:
 * the category takes the prefix as its code, the product keeps its number and gets the color
 * of the suffix, and the category sequence continues after the highest number.
 */
export class AdoptExistingSkus1798000000000 implements MigrationInterface {
  name = 'AdoptExistingSkus1798000000000';

  public async up(q: QueryRunner): Promise<void> {
    const cats: { id: string; organization_id: string; code: string | null }[] = await q.query(
      `SELECT "id", "organization_id", "code" FROM "product_categories" WHERE "parent_id" IS NULL`,
    );
    for (const cat of cats) {
      const products: { id: string; sku: string; color_id: string | null }[] = await q.query(
        `SELECT "id", "sku", "color_id" FROM "products" WHERE "category_id" = $1 AND "sku" IS NOT NULL`,
        [cat.id],
      );
      const matching = products
        .map((p) => ({ ...p, m: p.sku.match(SKU) }))
        .filter((p): p is typeof p & { m: RegExpMatchArray } => !!p.m);
      if (!matching.length) continue;

      const counts = new Map<string, number>();
      for (const p of matching) counts.set(p.m[1]!, (counts.get(p.m[1]!) ?? 0) + 1);
      const prefix = [...counts.entries()].sort((a, b) => b[1] - a[1])[0]![0];
      let code = cat.code;
      if (prefix !== code) {
        const [used] = await q.query(
          `SELECT 1 FROM "product_categories" WHERE "organization_id" = $1 AND "code" = $2 AND "id" <> $3`,
          [cat.organization_id, prefix, cat.id],
        );
        if (!used) {
          await q.query(`UPDATE "product_categories" SET "code" = $1 WHERE "id" = $2`, [
            prefix,
            cat.id,
          ]);
          code = prefix;
        }
      }

      let max = 0;
      for (const p of matching) {
        if (p.m[1] !== code) continue;
        const number = Number(p.m[2]);
        max = Math.max(max, number);
        const [color] = await q.query(
          `SELECT "id" FROM "product_colors" WHERE "organization_id" = $1 AND "code" = $2`,
          [cat.organization_id, p.m[3]],
        );
        if (!color || (p.color_id && p.color_id !== color.id)) continue;
        await q.query(`UPDATE "products" SET "sku_number" = $1, "color_id" = $2 WHERE "id" = $3`, [
          number,
          color.id,
          p.id,
        ]);
      }
      if (max)
        await q.query(
          `UPDATE "product_categories" SET "sku_sequence" = GREATEST("sku_sequence", $1) WHERE "id" = $2`,
          [max, cat.id],
        );
    }

    const files: { id: string; original_name: string }[] = await q.query(
      `SELECT "id", "original_name" FROM "stored_files"`,
    );
    for (const f of files) {
      const fixed = fixName(f.original_name);
      if (fixed !== f.original_name)
        await q.query(`UPDATE "stored_files" SET "original_name" = $1 WHERE "id" = $2`, [
          fixed,
          f.id,
        ]);
    }
  }

  public async down(): Promise<void> {
    // Data-only migration: nothing to undo in the schema.
  }
}
