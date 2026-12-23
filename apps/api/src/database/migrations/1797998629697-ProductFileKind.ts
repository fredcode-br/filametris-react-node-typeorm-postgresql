import type { MigrationInterface, QueryRunner } from 'typeorm';

export class ProductFileKind1797998629697 implements MigrationInterface {
  name = 'ProductFileKind1797998629697';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `ALTER TABLE "product_files" ADD "kind" character varying(10) NOT NULL DEFAULT 'base'`,
    );
    await queryRunner.query(
      `ALTER TABLE "product_files" ADD CONSTRAINT "chk_product_file_kind" CHECK ("kind" IN ('base','project'))`,
    );
    // Sliced/print project files go to the Projetos folder; models stay at the root.
    await queryRunner.query(
      `UPDATE "product_files" SET "kind" = 'project' WHERE "format" IN ('3mf','gcode')`,
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`ALTER TABLE "product_files" DROP CONSTRAINT "chk_product_file_kind"`);
    await queryRunner.query(`ALTER TABLE "product_files" DROP COLUMN "kind"`);
  }
}
