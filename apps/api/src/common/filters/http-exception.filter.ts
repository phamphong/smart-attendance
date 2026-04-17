import {
  ArgumentsHost,
  Catch,
  ExceptionFilter,
  HttpException,
  HttpStatus,
} from '@nestjs/common';
import { FastifyReply } from 'fastify';

@Catch()
export class GlobalExceptionFilter implements ExceptionFilter {
  catch(exception: unknown, host: ArgumentsHost): void {
    const ctx = host.switchToHttp();
    const reply = ctx.getResponse<FastifyReply>();

    let statusCode = HttpStatus.INTERNAL_SERVER_ERROR;
    let message = 'Internal server error';
    let code = 'INTERNAL_SERVER_ERROR';

    if (exception instanceof HttpException) {
      statusCode = exception.getStatus();
      const response = exception.getResponse();
      if (typeof response === 'string') {
        message = response;
        code = HttpStatus[statusCode] ?? code;
      } else if (typeof response === 'object' && response !== null) {
        const res = response as Record<string, unknown>;
        message = (res.message as string) ?? exception.message;
        // Prefer a caller-supplied error code (e.g. OUTSIDE_GEOFENCE); fall
        // back to the HTTP status name so the envelope always has a code.
        code = (res.error as string) ?? HttpStatus[statusCode] ?? code;
      }
    } else if (exception instanceof Error) {
      message = exception.message;
    }

    reply.status(statusCode).send({
      data: null,
      meta: null,
      error: {
        code,
        message,
      },
    });
  }
}
