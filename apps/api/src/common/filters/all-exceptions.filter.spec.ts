import { BadRequestException, NotFoundException } from '@nestjs/common';
import { AllExceptionsFilter } from './all-exceptions.filter';

describe('AllExceptionsFilter', () => {
  const filter = new AllExceptionsFilter();

  it('maps NotFoundException to the SRS error format', () => {
    const { status, body } = filter.normalize(new NotFoundException('Product not found'));
    expect(status).toBe(404);
    expect(body).toEqual({ error: { code: 'NOT_FOUND', message: 'Product not found' } });
  });

  it('keeps custom code and details from validation errors', () => {
    const ex = new BadRequestException({
      code: 'VALIDATION_ERROR',
      message: 'Validation failed',
      details: [{ path: 'name', message: 'Required' }],
    });
    const { status, body } = filter.normalize(ex);
    expect(status).toBe(400);
    expect(body.error.code).toBe('VALIDATION_ERROR');
    expect(body.error.details).toHaveLength(1);
  });

  it('maps Prisma unique violation (P2002) to 409 CONFLICT', () => {
    const { status, body } = filter.normalize({ code: 'P2002' });
    expect(status).toBe(409);
    expect(body.error.code).toBe('CONFLICT');
  });

  it('hides unknown errors behind 500 INTERNAL_ERROR', () => {
    const { status, body } = filter.normalize(new Error('secret db detail'));
    expect(status).toBe(500);
    expect(body.error.message).toBe('Internal server error');
  });
});
