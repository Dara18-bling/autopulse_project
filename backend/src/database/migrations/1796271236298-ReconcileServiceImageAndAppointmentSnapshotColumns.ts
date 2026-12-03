import { MigrationInterface, QueryRunner } from 'typeorm';

const MIGRATION_NAME =
  'ReconcileServiceImageAndAppointmentSnapshotColumns1796271236298';
const OWNERSHIP_TABLE =
  'autopulse_migration_1796271236298_column_ownership';

const REQUIRED_COLUMNS = [
  { table: 'service_types', column: 'imagePath', definition: 'varchar(255) NULL' },
  { table: 'service_types', column: 'imageType', definition: 'varchar(20) NULL' },
  { table: 'appointments', column: 'serviceNameSnapshot', definition: 'varchar(100) NULL' },
  { table: 'appointments', column: 'serviceDescriptionSnapshot', definition: 'text NULL' },
  { table: 'appointments', column: 'estimatedDurationSnapshot', definition: 'int UNSIGNED NULL' },
  { table: 'appointments', column: 'basePriceSnapshot', definition: 'decimal(10,2) NULL' },
] as const;

export class ReconcileServiceImageAndAppointmentSnapshotColumns1796271236298
  implements MigrationInterface
{
  name = MIGRATION_NAME;

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      CREATE TABLE IF NOT EXISTS \`${OWNERSHIP_TABLE}\` (
        \`migrationName\` varchar(255) NOT NULL,
        \`tableName\` varchar(64) NOT NULL,
        \`columnName\` varchar(64) NOT NULL,
        \`status\` varchar(16) NOT NULL,
        PRIMARY KEY (\`migrationName\`, \`tableName\`, \`columnName\`)
      ) ENGINE=InnoDB
    `);

    for (const { table, column, definition } of REQUIRED_COLUMNS) {
      const exists = await queryRunner.hasColumn(table, column);

      if (exists) {
        // Recover ownership if a prior attempt added the column but stopped
        // before changing its ledger entry from "adding" to "added".
        await queryRunner.query(
          `UPDATE \`${OWNERSHIP_TABLE}\` SET \`status\` = 'added'
           WHERE \`migrationName\` = ? AND \`tableName\` = ?
             AND \`columnName\` = ? AND \`status\` = 'adding'`,
          [MIGRATION_NAME, table, column],
        );
        continue;
      }

      await queryRunner.query(
        `INSERT INTO \`${OWNERSHIP_TABLE}\`
           (\`migrationName\`, \`tableName\`, \`columnName\`, \`status\`)
         VALUES (?, ?, ?, 'adding')
         ON DUPLICATE KEY UPDATE \`status\` = 'adding'`,
        [MIGRATION_NAME, table, column],
      );

      await queryRunner.query(
        `ALTER TABLE \`${table}\` ADD \`${column}\` ${definition}`,
      );

      await queryRunner.query(
        `UPDATE \`${OWNERSHIP_TABLE}\` SET \`status\` = 'added'
         WHERE \`migrationName\` = ? AND \`tableName\` = ?
           AND \`columnName\` = ?`,
        [MIGRATION_NAME, table, column],
      );
    }
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    if (!(await queryRunner.hasTable(OWNERSHIP_TABLE))) {
      return;
    }

    const ownedColumns = (await queryRunner.query(
      `SELECT \`tableName\`, \`columnName\` FROM \`${OWNERSHIP_TABLE}\`
       WHERE \`migrationName\` = ? AND \`status\` = 'added'`,
      [MIGRATION_NAME],
    )) as Array<{ tableName: string; columnName: string }>;

    for (const owned of ownedColumns) {
      const requiredColumn = REQUIRED_COLUMNS.find(
        (candidate) =>
          candidate.table === owned.tableName &&
          candidate.column === owned.columnName,
      );

      if (
        requiredColumn &&
        (await queryRunner.hasColumn(requiredColumn.table, requiredColumn.column))
      ) {
        await queryRunner.query(
          `ALTER TABLE \`${requiredColumn.table}\` DROP COLUMN \`${requiredColumn.column}\``,
        );
      }
    }

    await queryRunner.query(
      `DELETE FROM \`${OWNERSHIP_TABLE}\` WHERE \`migrationName\` = ?`,
      [MIGRATION_NAME],
    );

    const remaining = (await queryRunner.query(
      `SELECT COUNT(*) AS count FROM \`${OWNERSHIP_TABLE}\``,
    )) as Array<{ count: number | string }>;
    if (Number(remaining[0]?.count ?? 0) === 0) {
      await queryRunner.query(`DROP TABLE \`${OWNERSHIP_TABLE}\``);
    }
  }
}
