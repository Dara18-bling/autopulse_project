import { Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { NestFactory } from '@nestjs/core';
import { DataSource } from 'typeorm';
import helmet from 'helmet';
import * as express from 'express';
import { AppModule } from './app.module';
import { AllExceptionsFilter } from './common/filters/http-exception.filter';
import { createAppValidationPipe } from './common/pipes/validation.pipe';
import { uploadsDirectory } from './service-types/service-image-storage';

async function bootstrap() {
  const logger = new Logger('Bootstrap');
  try {
    const app = await NestFactory.create(AppModule);
    const configService = app.get(ConfigService);
    const dataSource = app.get(DataSource);
    if (process.env.NODE_ENV === 'development') {
      const options = dataSource.options;
      const [databaseRow] = await dataSource.query('SELECT DATABASE() AS databaseName');
      logger.log(
        `Runtime identity: cwd=${process.cwd()}, pid=${process.pid}, ` +
          `databaseHost=${'host' in options ? options.host : 'unknown'}, ` +
          `databasePort=${'port' in options ? options.port : 'unknown'}, ` +
          `configuredDatabase=${'database' in options ? options.database : 'unknown'}, ` +
          `selectedDatabase=${databaseRow?.databaseName ?? 'unknown'}`,
      );
    }

    app.use(helmet());
    app.use('/uploads', express.static(uploadsDirectory(), {
      dotfiles: 'deny',
      index: false,
      setHeaders: (response) => response.setHeader('Cross-Origin-Resource-Policy', 'cross-origin'),
    }));

    const frontendUrl =
      configService.get<string>('FRONTEND_URL') || 'http://localhost:8443';
    app.enableCors({
      origin: frontendUrl.split(',').map((o) => o.trim()),
      credentials: true,
      methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
      allowedHeaders: ['Content-Type', 'Authorization'],
    });

    app.setGlobalPrefix('api/v1');
    app.useGlobalPipes(createAppValidationPipe());
    app.useGlobalFilters(new AllExceptionsFilter());

    const port = Number(configService.get<string>('PORT') || 3000);
    await app.listen(port);
    logger.log(`AutoPulse API running on http://localhost:${port}/api/v1`);
  } catch (error) {
    logger.error(
      'Failed to start AutoPulse backend. Verify .env configuration and MySQL connectivity.',
      error instanceof Error ? error.stack : String(error),
    );
    process.exit(1);
  }
}

bootstrap();
