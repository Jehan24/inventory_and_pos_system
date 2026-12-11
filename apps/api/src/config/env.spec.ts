import { validateEnv } from './env';

describe('validateEnv', () => {
  const base = {
    DATABASE_URL: 'mysql://u:p@localhost:3306/db',
    JWT_SECRET: 'x'.repeat(32),
  };

  it('applies defaults', () => {
    const env = validateEnv(base);
    expect(env.PORT).toBe(4000);
    expect(env.PAYMENT_MODE).toBe('simulation');
    expect(env.JWT_EXPIRES_IN_SECONDS).toBe(900);
    expect(env.BCRYPT_ROUNDS).toBe(10);
  });

  it('rejects a short JWT secret', () => {
    expect(() => validateEnv({ ...base, JWT_SECRET: 'short' })).toThrow(/JWT_SECRET/);
  });

  it('requires DATABASE_URL', () => {
    expect(() => validateEnv({ JWT_SECRET: base.JWT_SECRET })).toThrow(/DATABASE_URL/);
  });
});
