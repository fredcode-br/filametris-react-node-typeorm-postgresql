/**
 * Database CLI:
 *   migrate            run pending migrations
 *   revert             revert the last migration
 *   generate <Name>    write a migration with the SQL needed to match the entities
 */
import { writeFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { dataSource } from './data-source.js';

const [command, name] = process.argv.slice(2);

async function generate(migrationName: string) {
  const sqlLog = await dataSource.driver.createSchemaBuilder().log();
  if (sqlLog.upQueries.length === 0) {
    console.warn('Nenhuma alteração de esquema encontrada.');
    return;
  }
  const timestamp = Date.now();
  const className = `${migrationName}${timestamp}`;
  const esc = (q: string) => q.replace(/\\/g, '\\\\').replace(/`/g, '\\`');
  const up = sqlLog.upQueries
    .map((q) => `    await queryRunner.query(\`${esc(q.query)}\`);`)
    .join('\n');
  const down = sqlLog.downQueries
    .reverse()
    .map((q) => `    await queryRunner.query(\`${esc(q.query)}\`);`)
    .join('\n');
  const content = `import type { MigrationInterface, QueryRunner } from 'typeorm';

export class ${className} implements MigrationInterface {
  name = '${className}';

  public async up(queryRunner: QueryRunner): Promise<void> {
${up}
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
${down}
  }
}
`;
  const dir = path.join(path.dirname(fileURLToPath(import.meta.url)), 'migrations');
  const file = path.join(dir, `${timestamp}-${migrationName}.ts`);
  writeFileSync(file, content);
  console.warn(
    `Migration criada: ${file}\nRegistre a classe em migrations/index.ts e revise o SQL.`,
  );
}

async function main() {
  await dataSource.initialize();
  try {
    switch (command) {
      case 'migrate': {
        const ran = await dataSource.runMigrations({ transaction: 'each' });
        console.warn(
          ran.length
            ? `Migrations executadas: ${ran.map((m) => m.name).join(', ')}`
            : 'Banco já atualizado.',
        );
        break;
      }
      case 'revert':
        await dataSource.undoLastMigration({ transaction: 'each' });
        console.warn('Última migration revertida.');
        break;
      case 'generate':
        if (!name) throw new Error('Informe o nome: pnpm db:generate NomeDaMigration');
        await generate(name);
        break;
      default:
        throw new Error('Comando inválido. Use migrate, revert ou generate <Nome>.');
    }
  } finally {
    await dataSource.destroy();
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
