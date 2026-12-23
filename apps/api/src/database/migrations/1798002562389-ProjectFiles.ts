import type { MigrationInterface, QueryRunner } from 'typeorm';

export class ProjectFiles1798002562389 implements MigrationInterface {
  name = 'ProjectFiles1798002562389';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `CREATE TABLE "project_files" ("id" uuid NOT NULL DEFAULT gen_random_uuid(), "created_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "updated_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "organization_id" uuid NOT NULL, "project_id" uuid NOT NULL, "name" character varying(120) NOT NULL, "description" text, "format" character varying(10) NOT NULL, "file_id" uuid, "external_url" character varying(2000), CONSTRAINT "chk_project_file_source" CHECK ("file_id" IS NOT NULL OR "external_url" IS NOT NULL), CONSTRAINT "chk_project_file_format" CHECK ("format" IN ('stl','3mf','obj','gcode','step','stp')), CONSTRAINT "PK_ba9b1f07ba163e0e21f72f4e02b" PRIMARY KEY ("id"))`,
    );
    await queryRunner.query(
      `CREATE INDEX "IDX_16a580442d8d941e71fd5dbd68" ON "project_files"  ("project_id") `,
    );
    await queryRunner.query(
      `ALTER TABLE "project_files" ADD CONSTRAINT "FK_e2b68caabc1b9d0ba11c279c7cb" FOREIGN KEY ("organization_id") REFERENCES "organizations"("id") ON DELETE RESTRICT ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE "project_files" ADD CONSTRAINT "FK_16a580442d8d941e71fd5dbd687" FOREIGN KEY ("project_id") REFERENCES "projects"("id") ON DELETE CASCADE ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE "project_files" ADD CONSTRAINT "FK_28e266fc1d909c33f5f82ab0a2e" FOREIGN KEY ("file_id") REFERENCES "stored_files"("id") ON DELETE RESTRICT ON UPDATE NO ACTION`,
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `ALTER TABLE "project_files" DROP CONSTRAINT "FK_28e266fc1d909c33f5f82ab0a2e"`,
    );
    await queryRunner.query(
      `ALTER TABLE "project_files" DROP CONSTRAINT "FK_16a580442d8d941e71fd5dbd687"`,
    );
    await queryRunner.query(
      `ALTER TABLE "project_files" DROP CONSTRAINT "FK_e2b68caabc1b9d0ba11c279c7cb"`,
    );
    await queryRunner.query(`DROP INDEX "public"."IDX_16a580442d8d941e71fd5dbd68"`);
    await queryRunner.query(`DROP TABLE "project_files"`);
  }
}
