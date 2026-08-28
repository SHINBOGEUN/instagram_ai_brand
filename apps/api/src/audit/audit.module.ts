import { Global, Module } from '@nestjs/common';
import { OpsAuditService } from './ops-audit.service';

@Global()
@Module({
  providers: [OpsAuditService],
  exports: [OpsAuditService],
})
export class AuditModule {}
