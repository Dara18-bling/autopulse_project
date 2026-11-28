import { MigrationInterface, QueryRunner } from 'typeorm';

export class InitialSchema1700000000000 implements MigrationInterface {
  name = 'InitialSchema1700000000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      CREATE TABLE \`user_accounts\` (
        \`userId\` int UNSIGNED NOT NULL AUTO_INCREMENT,
        \`fullName\` varchar(100) NOT NULL,
        \`email\` varchar(150) NOT NULL,
        \`passwordHash\` varchar(255) NOT NULL,
        \`phoneNumber\` varchar(20) NULL,
        \`role\` enum('CUSTOMER', 'TECHNICIAN', 'WORKSHOP_MANAGER') NOT NULL DEFAULT 'CUSTOMER',
        \`accountStatus\` enum('PENDING', 'ACTIVE', 'DISABLED') NOT NULL DEFAULT 'ACTIVE',
        \`createdAt\` datetime(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
        \`updatedAt\` datetime(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6) ON UPDATE CURRENT_TIMESTAMP(6),
        UNIQUE INDEX \`IDX_user_accounts_email\` (\`email\`),
        INDEX \`IDX_user_accounts_role\` (\`role\`),
        PRIMARY KEY (\`userId\`)
      ) ENGINE=InnoDB
    `);

    await queryRunner.query(`
      CREATE TABLE \`technicians\` (
        \`technicianId\` int UNSIGNED NOT NULL AUTO_INCREMENT,
        \`userId\` int UNSIGNED NOT NULL,
        \`specialization\` varchar(100) NOT NULL,
        \`availabilityStatus\` enum('AVAILABLE', 'BUSY', 'UNAVAILABLE') NOT NULL DEFAULT 'AVAILABLE',
        \`hireDate\` date NULL,
        \`shiftStart\` time NULL,
        \`shiftEnd\` time NULL,
        \`createdAt\` datetime(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
        \`updatedAt\` datetime(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6) ON UPDATE CURRENT_TIMESTAMP(6),
        UNIQUE INDEX \`IDX_technicians_user_id\` (\`userId\`),
        INDEX \`IDX_technicians_availability\` (\`availabilityStatus\`),
        PRIMARY KEY (\`technicianId\`),
        CONSTRAINT \`FK_technicians_user\` FOREIGN KEY (\`userId\`) REFERENCES \`user_accounts\`(\`userId\`) ON DELETE CASCADE ON UPDATE NO ACTION
      ) ENGINE=InnoDB
    `);

    await queryRunner.query(`
      CREATE TABLE \`vehicles\` (
        \`vehicleId\` int UNSIGNED NOT NULL AUTO_INCREMENT,
        \`ownerUserId\` int UNSIGNED NOT NULL,
        \`plateNumber\` varchar(15) NOT NULL,
        \`make\` varchar(60) NOT NULL,
        \`model\` varchar(60) NOT NULL,
        \`year\` smallint UNSIGNED NOT NULL,
        \`chassisNumber\` varchar(50) NULL,
        \`currentMileage\` int UNSIGNED NOT NULL DEFAULT 0,
        \`createdAt\` datetime(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
        \`updatedAt\` datetime(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6) ON UPDATE CURRENT_TIMESTAMP(6),
        INDEX \`IDX_vehicles_owner_user_id\` (\`ownerUserId\`),
        UNIQUE INDEX \`IDX_vehicles_plate_number\` (\`plateNumber\`),
        UNIQUE INDEX \`IDX_vehicles_chassis_number\` (\`chassisNumber\`),
        PRIMARY KEY (\`vehicleId\`),
        CONSTRAINT \`FK_vehicles_owner\` FOREIGN KEY (\`ownerUserId\`) REFERENCES \`user_accounts\`(\`userId\`) ON DELETE RESTRICT ON UPDATE NO ACTION
      ) ENGINE=InnoDB
    `);

    await queryRunner.query(`
      CREATE TABLE \`service_types\` (
        \`serviceTypeId\` int UNSIGNED NOT NULL AUTO_INCREMENT,
        \`serviceName\` varchar(100) NOT NULL,
        \`description\` text NULL,
        \`estimatedDuration\` int UNSIGNED NOT NULL,
        \`basePrice\` decimal(10,2) NOT NULL DEFAULT '0.00',
        \`recommendedIntervalKm\` int UNSIGNED NULL,
        \`recommendedIntervalMonths\` smallint UNSIGNED NULL,
        \`isActive\` tinyint NOT NULL DEFAULT 1,
        \`createdAt\` datetime(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
        \`updatedAt\` datetime(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6) ON UPDATE CURRENT_TIMESTAMP(6),
        UNIQUE INDEX \`IDX_service_types_name\` (\`serviceName\`),
        PRIMARY KEY (\`serviceTypeId\`)
      ) ENGINE=InnoDB
    `);

    await queryRunner.query(`
      CREATE TABLE \`appointments\` (
        \`appointmentId\` int UNSIGNED NOT NULL AUTO_INCREMENT,
        \`customerUserId\` int UNSIGNED NOT NULL,
        \`vehicleId\` int UNSIGNED NOT NULL,
        \`serviceTypeId\` int UNSIGNED NOT NULL,
        \`technicianId\` int UNSIGNED NULL,
        \`scheduledStart\` datetime NOT NULL,
        \`scheduledEnd\` datetime NOT NULL,
        \`status\` enum('PENDING', 'CONFIRMED', 'CANCELLED', 'COMPLETED') NOT NULL DEFAULT 'PENDING',
        \`serviceProgress\` enum('VEHICLE_RECEIVED', 'UNDER_INSPECTION', 'IN_PROGRESS', 'COMPLETED', 'RELEASED') NULL,
        \`customerNotes\` text NULL,
        \`inspectionNotes\` text NULL,
        \`dateStarted\` datetime NULL,
        \`dateCompleted\` datetime NULL,
        \`odometerReading\` int UNSIGNED NULL,
        \`diagnosis\` text NULL,
        \`repairNotes\` text NULL,
        \`laborHours\` decimal(6,2) NULL,
        \`createdAt\` datetime(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
        \`updatedAt\` datetime(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6) ON UPDATE CURRENT_TIMESTAMP(6),
        INDEX \`IDX_appointments_customer_id\` (\`customerUserId\`),
        INDEX \`IDX_appointments_vehicle_id\` (\`vehicleId\`),
        INDEX \`IDX_appointments_service_type_id\` (\`serviceTypeId\`),
        INDEX \`IDX_appointments_technician_id\` (\`technicianId\`),
        INDEX \`IDX_appointments_scheduled_start\` (\`scheduledStart\`),
        INDEX \`IDX_appointments_status\` (\`status\`),
        INDEX \`IDX_appointments_service_progress\` (\`serviceProgress\`),
        PRIMARY KEY (\`appointmentId\`),
        CONSTRAINT \`FK_appointments_customer\` FOREIGN KEY (\`customerUserId\`) REFERENCES \`user_accounts\`(\`userId\`) ON DELETE RESTRICT ON UPDATE NO ACTION,
        CONSTRAINT \`FK_appointments_vehicle\` FOREIGN KEY (\`vehicleId\`) REFERENCES \`vehicles\`(\`vehicleId\`) ON DELETE RESTRICT ON UPDATE NO ACTION,
        CONSTRAINT \`FK_appointments_service_type\` FOREIGN KEY (\`serviceTypeId\`) REFERENCES \`service_types\`(\`serviceTypeId\`) ON DELETE RESTRICT ON UPDATE NO ACTION,
        CONSTRAINT \`FK_appointments_technician\` FOREIGN KEY (\`technicianId\`) REFERENCES \`technicians\`(\`technicianId\`) ON DELETE SET NULL ON UPDATE NO ACTION
      ) ENGINE=InnoDB
    `);

    await queryRunner.query(`
      CREATE TABLE \`inventory_items\` (
        \`itemId\` int UNSIGNED NOT NULL AUTO_INCREMENT,
        \`sku\` varchar(40) NOT NULL,
        \`itemName\` varchar(120) NOT NULL,
        \`category\` varchar(50) NOT NULL,
        \`description\` text NULL,
        \`quantityInStock\` decimal(10,2) NOT NULL DEFAULT '0.00',
        \`unitOfMeasure\` varchar(20) NOT NULL,
        \`reorderLevel\` decimal(10,2) NOT NULL DEFAULT '0.00',
        \`unitCost\` decimal(10,2) NOT NULL DEFAULT '0.00',
        \`supplierName\` varchar(150) NULL,
        \`isActive\` tinyint NOT NULL DEFAULT 1,
        \`createdAt\` datetime(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
        \`lastUpdated\` datetime(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6) ON UPDATE CURRENT_TIMESTAMP(6),
        UNIQUE INDEX \`IDX_inventory_items_sku\` (\`sku\`),
        INDEX \`IDX_inventory_items_category\` (\`category\`),
        PRIMARY KEY (\`itemId\`)
      ) ENGINE=InnoDB
    `);

    await queryRunner.query(`
      CREATE TABLE \`appointment_items\` (
        \`appointmentId\` int UNSIGNED NOT NULL,
        \`itemId\` int UNSIGNED NOT NULL,
        \`quantityUsed\` decimal(10,2) NOT NULL,
        \`unitCostAtUse\` decimal(10,2) NOT NULL,
        \`createdAt\` datetime(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
        \`updatedAt\` datetime(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6) ON UPDATE CURRENT_TIMESTAMP(6),
        PRIMARY KEY (\`appointmentId\`, \`itemId\`),
        CONSTRAINT \`FK_appointment_items_appointment\` FOREIGN KEY (\`appointmentId\`) REFERENCES \`appointments\`(\`appointmentId\`) ON DELETE CASCADE ON UPDATE NO ACTION,
        CONSTRAINT \`FK_appointment_items_item\` FOREIGN KEY (\`itemId\`) REFERENCES \`inventory_items\`(\`itemId\`) ON DELETE RESTRICT ON UPDATE NO ACTION
      ) ENGINE=InnoDB
    `);

    await queryRunner.query(`
      CREATE TABLE \`inventory_transactions\` (
        \`transactionId\` int UNSIGNED NOT NULL AUTO_INCREMENT,
        \`itemId\` int UNSIGNED NOT NULL,
        \`transactionType\` enum('INCOMING', 'USAGE', 'ADJUSTMENT', 'RETURN') NOT NULL,
        \`quantity\` decimal(10,2) NOT NULL,
        \`transactionDate\` datetime NOT NULL,
        \`responsibleUserId\` int UNSIGNED NOT NULL,
        \`appointmentId\` int UNSIGNED NULL,
        \`notes\` text NULL,
        \`createdAt\` datetime(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
        INDEX \`IDX_inv_tx_item_id\` (\`itemId\`),
        INDEX \`IDX_inv_tx_type\` (\`transactionType\`),
        INDEX \`IDX_inv_tx_date\` (\`transactionDate\`),
        INDEX \`IDX_inv_tx_user_id\` (\`responsibleUserId\`),
        INDEX \`IDX_inv_tx_appointment_id\` (\`appointmentId\`),
        PRIMARY KEY (\`transactionId\`),
        CONSTRAINT \`FK_inv_tx_item\` FOREIGN KEY (\`itemId\`) REFERENCES \`inventory_items\`(\`itemId\`) ON DELETE RESTRICT ON UPDATE NO ACTION,
        CONSTRAINT \`FK_inv_tx_user\` FOREIGN KEY (\`responsibleUserId\`) REFERENCES \`user_accounts\`(\`userId\`) ON DELETE RESTRICT ON UPDATE NO ACTION,
        CONSTRAINT \`FK_inv_tx_appointment\` FOREIGN KEY (\`appointmentId\`) REFERENCES \`appointments\`(\`appointmentId\`) ON DELETE SET NULL ON UPDATE NO ACTION
      ) ENGINE=InnoDB
    `);

    await queryRunner.query(`
      CREATE TABLE \`invoices\` (
        \`invoiceId\` int UNSIGNED NOT NULL AUTO_INCREMENT,
        \`appointmentId\` int UNSIGNED NOT NULL,
        \`invoiceDate\` datetime NOT NULL,
        \`laborCost\` decimal(10,2) NOT NULL DEFAULT '0.00',
        \`itemsCost\` decimal(10,2) NOT NULL DEFAULT '0.00',
        \`totalAmount\` decimal(10,2) NOT NULL DEFAULT '0.00',
        \`paymentStatus\` enum('UNPAID', 'PARTIALLY_PAID', 'PAID', 'VOIDED') NOT NULL DEFAULT 'UNPAID',
        \`paymentMethod\` enum('CASH', 'CARD', 'BANK_TRANSFER', 'EWALLET', 'OTHER') NULL,
        \`paidAt\` datetime NULL,
        \`createdAt\` datetime(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
        \`updatedAt\` datetime(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6) ON UPDATE CURRENT_TIMESTAMP(6),
        UNIQUE INDEX \`IDX_invoices_appointment_id\` (\`appointmentId\`),
        INDEX \`IDX_invoices_payment_status\` (\`paymentStatus\`),
        PRIMARY KEY (\`invoiceId\`),
        CONSTRAINT \`FK_invoices_appointment\` FOREIGN KEY (\`appointmentId\`) REFERENCES \`appointments\`(\`appointmentId\`) ON DELETE RESTRICT ON UPDATE NO ACTION
      ) ENGINE=InnoDB
    `);

    await queryRunner.query(`
      CREATE TABLE \`payments\` (
        \`paymentId\` int UNSIGNED NOT NULL AUTO_INCREMENT,
        \`invoiceId\` int UNSIGNED NOT NULL,
        \`amount\` decimal(10,2) NOT NULL,
        \`paymentMethod\` enum('CASH', 'CARD', 'BANK_TRANSFER', 'EWALLET', 'OTHER') NOT NULL,
        \`paymentDate\` datetime NOT NULL,
        \`referenceNumber\` varchar(100) NULL,
        \`recordedByUserId\` int UNSIGNED NOT NULL,
        \`notes\` text NULL,
        \`createdAt\` datetime(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
        INDEX \`IDX_payments_invoice_id\` (\`invoiceId\`),
        INDEX \`IDX_payments_date\` (\`paymentDate\`),
        PRIMARY KEY (\`paymentId\`),
        CONSTRAINT \`FK_payments_invoice\` FOREIGN KEY (\`invoiceId\`) REFERENCES \`invoices\`(\`invoiceId\`) ON DELETE RESTRICT ON UPDATE NO ACTION,
        CONSTRAINT \`FK_payments_user\` FOREIGN KEY (\`recordedByUserId\`) REFERENCES \`user_accounts\`(\`userId\`) ON DELETE RESTRICT ON UPDATE NO ACTION
      ) ENGINE=InnoDB
    `);

    await queryRunner.query(`
      CREATE TABLE \`maintenance_reminders\` (
        \`reminderId\` int UNSIGNED NOT NULL AUTO_INCREMENT,
        \`vehicleId\` int UNSIGNED NOT NULL,
        \`serviceTypeId\` int UNSIGNED NOT NULL,
        \`reminderType\` enum('DATE', 'MILEAGE', 'DATE_AND_MILEAGE') NOT NULL,
        \`dueDate\` date NULL,
        \`dueMileage\` int UNSIGNED NULL,
        \`status\` enum('PENDING', 'SENT', 'COMPLETED', 'DISMISSED') NOT NULL DEFAULT 'PENDING',
        \`notificationSentAt\` datetime NULL,
        \`notes\` text NULL,
        \`createdAt\` datetime(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
        \`updatedAt\` datetime(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6) ON UPDATE CURRENT_TIMESTAMP(6),
        INDEX \`IDX_reminders_vehicle_id\` (\`vehicleId\`),
        INDEX \`IDX_reminders_service_type_id\` (\`serviceTypeId\`),
        INDEX \`IDX_reminders_status\` (\`status\`),
        PRIMARY KEY (\`reminderId\`),
        CONSTRAINT \`FK_reminders_vehicle\` FOREIGN KEY (\`vehicleId\`) REFERENCES \`vehicles\`(\`vehicleId\`) ON DELETE CASCADE ON UPDATE NO ACTION,
        CONSTRAINT \`FK_reminders_service_type\` FOREIGN KEY (\`serviceTypeId\`) REFERENCES \`service_types\`(\`serviceTypeId\`) ON DELETE RESTRICT ON UPDATE NO ACTION
      ) ENGINE=InnoDB
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DROP TABLE \`maintenance_reminders\``);
    await queryRunner.query(`DROP TABLE \`payments\``);
    await queryRunner.query(`DROP TABLE \`invoices\``);
    await queryRunner.query(`DROP TABLE \`inventory_transactions\``);
    await queryRunner.query(`DROP TABLE \`appointment_items\``);
    await queryRunner.query(`DROP TABLE \`inventory_items\``);
    await queryRunner.query(`DROP TABLE \`appointments\``);
    await queryRunner.query(`DROP TABLE \`service_types\``);
    await queryRunner.query(`DROP TABLE \`vehicles\``);
    await queryRunner.query(`DROP TABLE \`technicians\``);
    await queryRunner.query(`DROP TABLE \`user_accounts\``);
  }
}
