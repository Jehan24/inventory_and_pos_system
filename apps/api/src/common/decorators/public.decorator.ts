import { SetMetadata } from '@nestjs/common';

export const IS_PUBLIC_KEY = 'isPublic';
/** Skips JWT + role checks. Allowed ONLY for login, payment webhook and health (NFR-05). */
export const Public = () => SetMetadata(IS_PUBLIC_KEY, true);
