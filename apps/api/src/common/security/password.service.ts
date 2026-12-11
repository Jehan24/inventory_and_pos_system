import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import * as bcrypt from 'bcryptjs';
import { randomBytes } from 'crypto';
import type { Env } from '../../config/env';

/** bcrypt hashing (NFR-04). bcryptjs = same algorithm/format, no native build needed. */
@Injectable()
export class PasswordService {
  private dummyHash: Promise<string> | null = null;

  constructor(private readonly config: ConfigService<Env, true>) {}

  hash(plain: string): Promise<string> {
    return bcrypt.hash(plain, this.config.get('BCRYPT_ROUNDS', { infer: true }));
  }

  /**
   * Compares in roughly constant time even when the user does not exist
   * (hash === null), so login timing does not reveal valid usernames.
   */
  async compare(plain: string, hash: string | null): Promise<boolean> {
    const target = hash ?? (await (this.dummyHash ??= this.hash(randomBytes(16).toString('hex'))));
    const ok = await bcrypt.compare(plain, target);
    return hash !== null && ok;
  }
}
