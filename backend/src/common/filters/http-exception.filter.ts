import {
  ArgumentsHost,
  Catch,
  ExceptionFilter,
  HttpException,
  HttpStatus,
  Logger,
} from '@nestjs/common';
import { Request, Response } from 'express';
import { QueryFailedError } from 'typeorm';

@Catch()
export class AllExceptionsFilter implements ExceptionFilter {
  private readonly logger = new Logger(AllExceptionsFilter.name);

  catch(exception: unknown, host: ArgumentsHost): void {
    const ctx = host.switchToHttp();
    const response = ctx.getResponse<Response>();
    const request = ctx.getRequest<Request>();

    let statusCode = HttpStatus.INTERNAL_SERVER_ERROR;
    let message = 'An unexpected server error occurred.';
    let errors: string[] = [];

    if (exception instanceof HttpException) {
      statusCode = exception.getStatus();
      const exceptionResponse = exception.getResponse();
      if (typeof exceptionResponse === 'string') {
        message = exceptionResponse;
        errors = [exceptionResponse];
      } else if (
        typeof exceptionResponse === 'object' &&
        exceptionResponse !== null
      ) {
        const resObj = exceptionResponse as Record<string, unknown>;
        if (Array.isArray(resObj.message)) {
          message = 'Validation failed.';
          errors = resObj.message.map(String);
        } else if (typeof resObj.message === 'string') {
          message = resObj.message;
          errors = Array.isArray(resObj.errors)
            ? resObj.errors.map(String)
            : [resObj.message];
        } else if (typeof resObj.error === 'string') {
          message = resObj.error;
          errors = [resObj.error];
        }
      }
    } else if (exception instanceof QueryFailedError) {
      const driverError = (exception as QueryFailedError & {
        driverError?: { code?: string; errno?: number };
      }).driverError;
      const code = driverError?.code;

      if (code === 'ER_DUP_ENTRY') {
        statusCode = HttpStatus.CONFLICT;
        message = 'A record with the same unique identifier already exists.';
        errors = ['Duplicate value violates a unique constraint.'];
      } else if (
        code === 'ER_NO_REFERENCED_ROW_2' ||
        code === 'ER_NO_REFERENCED_ROW'
      ) {
        statusCode = HttpStatus.BAD_REQUEST;
        message = 'Referenced parent record does not exist.';
        errors = ['Invalid foreign key reference.'];
      } else if (code === 'ER_ROW_IS_REFERENCED_2') {
        statusCode = HttpStatus.CONFLICT;
        message = 'Record cannot be deleted because it is referenced by other records.';
        errors = ['Foreign key constraint prevents deletion.'];
      } else {
        this.logger.error(
          `Database error on ${request.method} ${request.url}: ${code ?? 'UNKNOWN'}`,
        );
        statusCode = HttpStatus.INTERNAL_SERVER_ERROR;
        message = 'Database operation failed.';
        errors = ['Please verify your input or database connectivity.'];
      }
    } else {
      this.logger.error(
        `Unhandled error on ${request.method} ${request.url}`,
        exception instanceof Error ? exception.stack : String(exception),
      );
    }

    response.status(statusCode).json({
      success: false,
      statusCode,
      message,
      errors,
      timestamp: new Date().toISOString(),
      path: request.url,
    });
  }
}
