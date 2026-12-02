import { MigrationInterface, QueryRunner } from 'typeorm';

export class AddServiceImagesAndSnapshots1710000000000 implements MigrationInterface {
  name = 'AddServiceImagesAndSnapshots1710000000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query('ALTER TABLE `service_types` ADD `imagePath` varchar(255) NULL');
    await queryRunner.query('ALTER TABLE `service_types` ADD `imageType` varchar(20) NULL');
    await queryRunner.query('ALTER TABLE `appointments` ADD `serviceNameSnapshot` varchar(100) NULL');
    await queryRunner.query('ALTER TABLE `appointments` ADD `serviceDescriptionSnapshot` text NULL');
    await queryRunner.query('ALTER TABLE `appointments` ADD `estimatedDurationSnapshot` int UNSIGNED NULL');
    await queryRunner.query('ALTER TABLE `appointments` ADD `basePriceSnapshot` decimal(10,2) NULL');
    await queryRunner.query(
      'UPDATE `appointments` AS appointment INNER JOIN `service_types` AS service ON service.`serviceTypeId` = appointment.`serviceTypeId` SET appointment.`serviceNameSnapshot` = service.`serviceName`, appointment.`serviceDescriptionSnapshot` = service.`description`, appointment.`estimatedDurationSnapshot` = service.`estimatedDuration`, appointment.`basePriceSnapshot` = service.`basePrice`',
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query('ALTER TABLE `appointments` DROP COLUMN `basePriceSnapshot`');
    await queryRunner.query('ALTER TABLE `appointments` DROP COLUMN `estimatedDurationSnapshot`');
    await queryRunner.query('ALTER TABLE `appointments` DROP COLUMN `serviceDescriptionSnapshot`');
    await queryRunner.query('ALTER TABLE `appointments` DROP COLUMN `serviceNameSnapshot`');
    await queryRunner.query('ALTER TABLE `service_types` DROP COLUMN `imageType`');
    await queryRunner.query('ALTER TABLE `service_types` DROP COLUMN `imagePath`');
  }
}
