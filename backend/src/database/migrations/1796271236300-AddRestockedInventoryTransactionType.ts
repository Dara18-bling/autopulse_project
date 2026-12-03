import { MigrationInterface, QueryRunner } from 'typeorm';

export class AddRestockedInventoryTransactionType1796271236300
  implements MigrationInterface
{
  name = 'AddRestockedInventoryTransactionType1796271236300';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      "ALTER TABLE `inventory_transactions` MODIFY `transactionType` enum('INCOMING', 'RESTOCKED', 'USAGE', 'ADJUSTMENT', 'RETURN') NOT NULL",
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      "UPDATE `inventory_transactions` SET `transactionType` = 'INCOMING' WHERE `transactionType` = 'RESTOCKED'",
    );
    await queryRunner.query(
      "ALTER TABLE `inventory_transactions` MODIFY `transactionType` enum('INCOMING', 'USAGE', 'ADJUSTMENT', 'RETURN') NOT NULL",
    );
  }
}
