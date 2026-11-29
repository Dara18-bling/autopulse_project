import { AppDataSource } from './data-source';

describe('AutoPulse MySQL database', () => {
  beforeAll(async () => {
    if (!AppDataSource.isInitialized) {
      await AppDataSource.initialize();
    }
  });

  afterAll(async () => {
    if (AppDataSource.isInitialized) {
      await AppDataSource.destroy();
    }
  });

  it('connects to the configured MySQL database', () => {
    expect(AppDataSource.isInitialized).toBe(true);
    expect(AppDataSource.options.type).toBe('mysql');
    expect(AppDataSource.options.synchronize).toBe(false);
  });

  it('has all eleven entity tables created by the migration', async () => {
    const rows: Array<{ TABLE_NAME: string }> = await AppDataSource.query(
      'SELECT TABLE_NAME FROM information_schema.TABLES WHERE TABLE_SCHEMA = DATABASE()',
    );
    const tables = new Set(rows.map((row) => row.TABLE_NAME));
    const expected = [
      'user_accounts',
      'technicians',
      'vehicles',
      'service_types',
      'appointments',
      'inventory_items',
      'appointment_items',
      'inventory_transactions',
      'invoices',
      'payments',
      'maintenance_reminders',
    ];
    expect(expected.every((table) => tables.has(table))).toBe(true);
  });

  it('contains seeded records with hashed passwords', async () => {
    const users: Array<{ total: number; hashed: number }> = await AppDataSource.query(
      "SELECT COUNT(*) AS total, SUM(passwordHash LIKE '$2%') AS hashed FROM user_accounts",
    );
    expect(Number(users[0].total)).toBeGreaterThanOrEqual(5);
    expect(Number(users[0].hashed)).toBe(Number(users[0].total));

    for (const table of ['service_types', 'vehicles', 'inventory_items']) {
      const rows: Array<{ total: number }> = await AppDataSource.query(
        `SELECT COUNT(*) AS total FROM ${table}`,
      );
      expect(Number(rows[0].total)).toBeGreaterThan(0);
    }
  });
});
