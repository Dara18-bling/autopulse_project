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

function redactSqlLiterals(value: string): string {
  return value
    .replace(/'(?:\\.|''|[^'])*'/g, "'[REDACTED]'")
    .replace(/\b\d+(?:\.\d+)?\b/g, '[REDACTED]')
    .replace(/\b(password|token|authorization|email|phone)\s*[:=]\s*[^\s,;]+/gi, '$1=[REDACTED]');
}

function safeDatabaseMessage(value: string): string {
  const unknownColumn = value.match(/Unknown column ['`]([^'`]+)['`] in ['`]([^'`]+)['`]/i);
  if (unknownColumn) {
    return `Unknown column '${unknownColumn[1]}' in '${unknownColumn[2]}'`;
  }
  return redactSqlLiterals(value).replace(/\n\s*parameters?:.*$/is, '\nparameters: [REDACTED]');
}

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
        driverError?: {
          code?: string;
          errno?: number;
          sqlMessage?: string;
          sql?: string;
          message?: string;
        };
      }).driverError;
      const code = driverError?.code;
      const constraintName = driverError?.sqlMessage?.match(
        /CONSTRAINT [`'\"]([^`'\"]+)[`'\"]/i,
      )?.[1];

      if (process.env.NODE_ENV === 'development') {
        const endpoint = `${request.method} ${request.path}`;
        const mysqlMessage = safeDatabaseMessage(exception.message);
        const sqlMessage = driverError?.sqlMessage
          ? safeDatabaseMessage(driverError.sqlMessage)
          : undefined;
        const sql = driverError?.sql ?? exception.query;
        this.logger.error(
          [
            `Database error on ${endpoint}`,
            `error.message: ${mysqlMessage}`,
            `error.code: ${code ?? 'UNKNOWN'}`,
            constraintName ? `constraint: ${constraintName}` : undefined,
            sqlMessage ? `error.sqlMessage: ${sqlMessage}` : undefined,
            sql ? `error.sql: ${redactSqlLiterals(sql)}` : undefined,
          ]
            .filter(Boolean)
            .join('\n'),
        );
      }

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
        errors =
          process.env.NODE_ENV === 'development'
            ? [
                `MySQL ${code}: ${driverError?.sqlMessage ? safeDatabaseMessage(driverError.sqlMessage) : 'No SQL message provided.'}`,
                constraintName ? `Constraint: ${constraintName}` : 'Constraint: unavailable',
              ]
            : ['Invalid foreign key reference.'];
      } else if (code === 'ER_ROW_IS_REFERENCED_2') {
        statusCode = HttpStatus.CONFLICT;
        message = 'Record cannot be deleted because it is referenced by other records.';
        errors = ['Foreign key constraint prevents deletion.'];
      } else {
        if (process.env.NODE_ENV !== 'development') {
          this.logger.error(
            `Database error on ${request.method} ${request.path}: ${code ?? 'UNKNOWN'}`,
          );
        }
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
