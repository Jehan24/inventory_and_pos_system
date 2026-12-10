import {
  ArgumentsHost,
  Catch,
  ExceptionFilter,
  HttpException,
  HttpStatus,
  Logger,
} from '@nestjs/common';
import type { Response } from 'express';

export interface ErrorBody {
  error: { code: string; message: string; details?: unknown };
}

const STATUS_CODES: Record<number, string> = {
  400: 'VALIDATION_ERROR',
  401: 'UNAUTHORIZED',
  403: 'FORBIDDEN',
  404: 'NOT_FOUND',
  409: 'CONFLICT',
  500: 'INTERNAL_ERROR',
};

function isPrismaKnownError(e: unknown): e is { code: string; meta?: { target?: unknown } } {
  return (
    typeof e === 'object' &&
    e !== null &&
    'code' in e &&
    typeof (e as { code: unknown }).code === 'string' &&
    /^P\d{4}$/.test((e as { code: string }).code)
  );
}

/** Converts every error into the single SRS §7.3 format: { error: { code, message } }. */
@Catch()
export class AllExceptionsFilter implements ExceptionFilter {
  private readonly logger = new Logger(AllExceptionsFilter.name);

  catch(exception: unknown, host: ArgumentsHost): void {
    const res = host.switchToHttp().getResponse<Response>();
    const { status, body } = this.normalize(exception);
    if (status >= 500) {
      this.logger.error(
        exception instanceof Error ? exception.stack : String(exception),
      );
    }
    res.status(status).json(body);
  }

  normalize(exception: unknown): { status: number; body: ErrorBody } {
    if (exception instanceof HttpException) {
      const status = exception.getStatus();
      const r = exception.getResponse();
      let code = STATUS_CODES[status] ?? 'ERROR';
      let message = exception.message;
      let details: unknown;
      if (typeof r === 'object' && r !== null) {
        const o = r as Record<string, unknown>;
        if (typeof o.code === 'string') code = o.code;
        if (typeof o.message === 'string') message = o.message;
        else if (Array.isArray(o.message)) message = o.message.join('; ');
        details = o.details;
      }
      return { status, body: { error: { code, message, ...(details ? { details } : {}) } } };
    }

    if (isPrismaKnownError(exception)) {
      if (exception.code === 'P2002') {
        return this.make(HttpStatus.CONFLICT, 'CONFLICT', 'A record with the same unique value already exists');
      }
      if (exception.code === 'P2025') {
        return this.make(HttpStatus.NOT_FOUND, 'NOT_FOUND', 'Record not found');
      }
      if (exception.code === 'P2003') {
        return this.make(HttpStatus.CONFLICT, 'CONFLICT', 'Record is referenced by other data');
      }
    }

    return this.make(HttpStatus.INTERNAL_SERVER_ERROR, 'INTERNAL_ERROR', 'Internal server error');
  }

  private make(status: number, code: string, message: string) {
    return { status, body: { error: { code, message } } };
  }
}
