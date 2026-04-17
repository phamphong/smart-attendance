import { PipeTransform, Injectable, BadRequestException } from '@nestjs/common';
import { ZodSchema } from 'zod';

@Injectable()
export class ZodValidationPipe implements PipeTransform {
  constructor(private schema: ZodSchema) {}

  transform(value: unknown) {
    const result = this.schema.safeParse(value);
    if (!result.success) {
      // Build a human-readable summary like
      //   "branchId: Required; latitude: Expected number, received null"
      // so the client can display useful feedback instead of a generic
      // "Validation failed".
      const issues = result.error.issues ?? [];
      const summary = issues
        .map((i) => {
          const path = i.path.join('.') || '(root)';
          return `${path}: ${i.message}`;
        })
        .join('; ');

      throw new BadRequestException({
        message: summary ? `Validation failed — ${summary}` : 'Validation failed',
        error: 'VALIDATION_ERROR',
        details: result.error.flatten(),
      });
    }
    return result.data;
  }
}
