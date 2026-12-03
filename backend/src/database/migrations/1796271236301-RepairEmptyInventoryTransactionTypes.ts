import { MigrationInterface, QueryRunner } from 'typeorm';

export class RepairEmptyInventoryTransactionTypes1796271236301
  implements MigrationInterface
{
  name = 'RepairEmptyInventoryTransactionTypes1796271236301';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      "UPDATE `inventory_transactions` SET `transactionType` = 'RESTOCKED' WHERE `transactionType` = ''",
    );
  }

  public async down(): Promise<void> {
    // The empty enum value was invalid data and cannot be restored safely.
  }
}
