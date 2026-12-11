import type { ConfigService } from '@nestjs/config';
import type { Env } from '../../config/env';
import { PasswordService } from './password.service';

describe('PasswordService', () => {
  const svc = new PasswordService({ get: () => 4 } as unknown as ConfigService<Env, true>);

  it('hashes with bcrypt and verifies', async () => {
    const hash = await svc.hash('Secret123');
    expect(hash).toMatch(/^\$2[aby]\$/);
    expect(hash).not.toContain('Secret123');
    expect(await svc.compare('Secret123', hash)).toBe(true);
    expect(await svc.compare('wrong', hash)).toBe(false);
  });

  it('returns false when there is no stored hash', async () => {
    expect(await svc.compare('anything', null)).toBe(false);
  });
});
