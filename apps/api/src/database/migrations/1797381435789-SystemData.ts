import type { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * Hand-written: objects TypeORM cannot express with decorators.
 * - case-insensitive unique e-mail
 * - system units of measure (shared by all organizations)
 */
export class SystemData1797381435789 implements MigrationInterface {
  name = 'SystemData1797381435789';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `CREATE UNIQUE INDEX "uq_users_email_lower" ON "users" (lower("email"))`,
    );
    await queryRunner.query(`
      INSERT INTO "units" ("organization_id", "code", "name", "dimension", "factor_to_base") VALUES
        (NULL, 'un', 'Unidade', 'count', 1),
        (NULL, 'g', 'Grama', 'mass', 1),
        (NULL, 'kg', 'Quilograma', 'mass', 1000),
        (NULL, 'm', 'Metro', 'length', 1),
        (NULL, 'cm', 'Centímetro', 'length', 0.01),
        (NULL, 'ml', 'Mililitro', 'volume', 1),
        (NULL, 'l', 'Litro', 'volume', 1000)
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DELETE FROM "units" WHERE "organization_id" IS NULL`);
    await queryRunner.query(`DROP INDEX "uq_users_email_lower"`);
  }
}
