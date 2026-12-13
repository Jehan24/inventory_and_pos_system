import { Global, Module } from '@nestjs/common';
import { SequenceService } from './sequence.service';
import { PasswordService } from './security/password.service';

@Global()
@Module({ providers: [PasswordService, SequenceService], exports: [PasswordService, SequenceService] })
export class CommonModule {}
