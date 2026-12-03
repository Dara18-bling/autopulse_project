import { MigrationInterface, QueryRunner, TableIndex } from 'typeorm';

export class AllowRepeatedInvoiceItems1796271236303
  implements MigrationInterface
{
  name = 'AllowRepeatedInvoiceItems1796271236303';

  public async up(queryRunner: QueryRunner): Promise<void> {
    const table = await queryRunner.getTable('invoice_additional_items');
    const existing = table?.indices.find(
      (index) => index.name === 'IDX_invoice_additional_items_invoice_item',
    );
    if (existing?.isUnique) {
      await queryRunner.dropIndex(
        'invoice_additional_items',
        'IDX_invoice_additional_items_invoice_item',
      );
    }
    const refreshed = await queryRunner.getTable('invoice_additional_items');
    if (!refreshed?.indices.some(
      (index) => index.name === 'IDX_invoice_additional_items_invoice_item',
    )) {
      await queryRunner.createIndex(
        'invoice_additional_items',
        new TableIndex({
          name: 'IDX_invoice_additional_items_invoice_item',
          columnNames: ['invoiceId', 'itemId'],
        }),
      );
    }
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    const duplicateItems: Array<{ total: number }> = await queryRunner.query(`
      SELECT COUNT(*) AS total
      FROM (
        SELECT 1
        FROM \`invoice_additional_items\`
        GROUP BY \`invoiceId\`, \`itemId\`
        HAVING COUNT(*) > 1
      ) duplicates
    `);
    if (Number(duplicateItems[0]?.total ?? 0) > 0) {
      throw new Error(
        'Cannot restore unique invoice item index while repeat purchase lines exist.',
      );
    }

    const table = await queryRunner.getTable('invoice_additional_items');
    const existing = table?.indices.find(
      (index) => index.name === 'IDX_invoice_additional_items_invoice_item',
    );
    if (existing && !existing.isUnique) {
      await queryRunner.dropIndex(
        'invoice_additional_items',
        'IDX_invoice_additional_items_invoice_item',
      );
      await queryRunner.createIndex(
        'invoice_additional_items',
        new TableIndex({
          name: 'IDX_invoice_additional_items_invoice_item',
          columnNames: ['invoiceId', 'itemId'],
          isUnique: true,
        }),
      );
    }
  }
}
