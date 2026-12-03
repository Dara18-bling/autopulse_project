import { MigrationInterface, QueryRunner } from 'typeorm';

export class AddInventoryHardLimit1796271236299 implements MigrationInterface {
  name = 'AddInventoryHardLimit1796271236299';

  public async up(queryRunner: QueryRunner): Promise<void> {
    if (!(await queryRunner.hasColumn('inventory_items', 'hardLimit'))) {
      await queryRunner.query(
        "ALTER TABLE `inventory_items` ADD `hardLimit` decimal(10,2) NOT NULL DEFAULT '0.00'",
      );
    }
    await queryRunner.query('UPDATE `inventory_items` SET `hardLimit` = 0');
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    if (await queryRunner.hasColumn('inventory_items', 'hardLimit')) {
      await queryRunner.query(
        'ALTER TABLE `inventory_items` DROP COLUMN `hardLimit`',
      );
    }
  }
}
