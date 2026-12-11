import { Global, Module } from '@nestjs/common';
import { AuditService } from './audit.service';

/** Global so any feature module can inject AuditService. The viewer endpoint (GET /audit-logs) arrives in Milestone 7. */
@Global()
@Module({ providers: [AuditService], exports: [AuditService] })
export class AuditModule {}
