import { MigrationInterface, QueryRunner } from 'typeorm';

export class AddInvoicePurchasedItems1796271236302
  implements MigrationInterface
{
  name = 'AddInvoicePurchasedItems1796271236302';

  public async up(queryRunner: QueryRunner): Promise<void> {
    if (!(await queryRunner.hasColumn('invoices', 'additionalItemsCost'))) {
      await queryRunner.query(
        "ALTER TABLE `invoices` ADD `additionalItemsCost` decimal(10,2) NOT NULL DEFAULT '0.00'",
      );
    }

    if (!(await queryRunner.hasColumn('inventory_transactions', 'invoiceId'))) {
      await queryRunner.query(
        'ALTER TABLE `inventory_transactions` ADD `invoiceId` int UNSIGNED NULL',
      );
    }
    const inventoryTransactionsTable = await queryRunner.getTable('inventory_transactions');
    if (!inventoryTransactionsTable?.indices.some((index) => index.name === 'IDX_inventory_tx_invoice_id')) {
      await queryRunner.query(
        'ALTER TABLE `inventory_transactions` ADD INDEX `IDX_inventory_tx_invoice_id` (`invoiceId`)',
      );
    }
    if (!inventoryTransactionsTable?.foreignKeys.some((key) => key.name === 'FK_inventory_tx_invoice')) {
      await queryRunner.query(
        'ALTER TABLE `inventory_transactions` ADD CONSTRAINT `FK_inventory_tx_invoice` FOREIGN KEY (`invoiceId`) REFERENCES `invoices`(`invoiceId`) ON DELETE SET NULL ON UPDATE NO ACTION',
      );
    }

    const [transactionTypeColumn] = await queryRunner.query(
      "SHOW COLUMNS FROM `inventory_transactions` LIKE 'transactionType'",
    );
    if (!String(transactionTypeColumn?.Type ?? '').includes("'SALE'")) {
      await queryRunner.query(
        "ALTER TABLE `inventory_transactions` MODIFY `transactionType` enum('INCOMING', 'RESTOCKED', 'USAGE', 'ADJUSTMENT', 'RETURN', 'SALE') NOT NULL",
      );
    }

    if (!(await queryRunner.hasTable('invoice_additional_items'))) {
      await queryRunner.query(`
        CREATE TABLE \`invoice_additional_items\` (
          \`invoiceAdditionalItemId\` int UNSIGNED NOT NULL AUTO_INCREMENT,
          \`invoiceId\` int UNSIGNED NOT NULL,
          \`itemId\` int UNSIGNED NOT NULL,
          \`skuSnapshot\` varchar(40) NOT NULL,
          \`itemNameSnapshot\` varchar(120) NOT NULL,
          \`quantity\` decimal(10,2) NOT NULL,
          \`unitPrice\` decimal(10,2) NOT NULL,
          \`lineTotal\` decimal(10,2) NOT NULL,
          UNIQUE INDEX \`IDX_invoice_additional_items_invoice_item\` (\`invoiceId\`, \`itemId\`),
          INDEX \`IDX_invoice_additional_items_item\` (\`itemId\`),
          PRIMARY KEY (\`invoiceAdditionalItemId\`),
          CONSTRAINT \`FK_invoice_additional_items_invoice\` FOREIGN KEY (\`invoiceId\`) REFERENCES \`invoices\`(\`invoiceId\`) ON DELETE RESTRICT ON UPDATE NO ACTION,
          CONSTRAINT \`FK_invoice_additional_items_item\` FOREIGN KEY (\`itemId\`) REFERENCES \`inventory_items\`(\`itemId\`) ON DELETE RESTRICT ON UPDATE NO ACTION
        ) ENGINE=InnoDB
      `);
    }
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    const saleRows: Array<{ total: number }> = await queryRunner.query(
      "SELECT COUNT(*) AS total FROM `inventory_transactions` WHERE `transactionType` = 'SALE'",
    );
    if (Number(saleRows[0]?.total ?? 0) > 0) {
      throw new Error(
        'Cannot revert SALE transaction type while sale history exists.',
      );
    }

    if (await queryRunner.hasTable('invoice_additional_items')) {
      const itemRows: Array<{ total: number }> = await queryRunner.query(
        'SELECT COUNT(*) AS total FROM `invoice_additional_items`',
      );
      if (Number(itemRows[0]?.total ?? 0) > 0) {
        throw new Error(
          'Cannot revert invoice purchased items while invoice item history exists.',
        );
      }
      await queryRunner.query('DROP TABLE `invoice_additional_items`');
    }

    const [transactionTypeColumn] = await queryRunner.query(
      "SHOW COLUMNS FROM `inventory_transactions` LIKE 'transactionType'",
    );
    if (String(transactionTypeColumn?.Type ?? '').includes("'SALE'")) {
      await queryRunner.query(
        "ALTER TABLE `inventory_transactions` MODIFY `transactionType` enum('INCOMING', 'RESTOCKED', 'USAGE', 'ADJUSTMENT', 'RETURN') NOT NULL",
      );
    }

    if (await queryRunner.hasColumn('inventory_transactions', 'invoiceId')) {
      const inventoryTransactionsTable = await queryRunner.getTable('inventory_transactions');
      if (inventoryTransactionsTable?.foreignKeys.some((key) => key.name === 'FK_inventory_tx_invoice')) {
        await queryRunner.query(
          'ALTER TABLE `inventory_transactions` DROP FOREIGN KEY `FK_inventory_tx_invoice`',
        );
      }
      if (inventoryTransactionsTable?.indices.some((index) => index.name === 'IDX_inventory_tx_invoice_id')) {
        await queryRunner.query(
          'ALTER TABLE `inventory_transactions` DROP INDEX `IDX_inventory_tx_invoice_id`',
        );
      }
      await queryRunner.query(
        'ALTER TABLE `inventory_transactions` DROP COLUMN `invoiceId`',
      );
    }
    if (await queryRunner.hasColumn('invoices', 'additionalItemsCost')) {
      await queryRunner.query(
        'ALTER TABLE `invoices` DROP COLUMN `additionalItemsCost`',
      );
    }
  }
}
