import { BadRequestException } from '@nestjs/common';
import { z } from 'zod';
import { ZodValidationPipe } from './zod-validation.pipe';

describe('ZodValidationPipe', () => {
  const pipe = new ZodValidationPipe(z.object({ name: z.string().min(1) }));

  it('returns parsed data when valid', () => {
    expect(pipe.transform({ name: 'Sardines' })).toEqual({ name: 'Sardines' });
  });

  it('throws 400 with VALIDATION_ERROR details when invalid', () => {
    expect.assertions(3);
    try {
      pipe.transform({ name: '' });
    } catch (e) {
      expect(e).toBeInstanceOf(BadRequestException);
      const body = (e as BadRequestException).getResponse() as { code: string; details: unknown[] };
      expect(body.code).toBe('VALIDATION_ERROR');
      expect(body.details).toHaveLength(1);
    }
  });
});
