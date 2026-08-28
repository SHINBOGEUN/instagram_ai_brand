import { Injectable, Logger } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';

export type OpsAuditInput = {
  action: string;
  actor?: string;
  targetType?: string;
  targetId?: string;
  result: 'SUCCESS' | 'FAILED' | 'BLOCKED';
  errorCode?: string;
  metadata?: Record<string, unknown>;
};

/**
 * Pipeline audit (NEWS_COLLECT / ANALYZE / CONTENT_GENERATE / IMAGE_*).
 * Never accepts or logs secrets.
 */
@Injectable()
export class OpsAuditService {
  private readonly logger = new Logger(OpsAuditService.name);

  constructor(private readonly prisma: PrismaService) {}

  async write(input: OpsAuditInput): Promise<void> {
    try {
      await this.prisma.opsAuditLog.create({
        data: {
          action: input.action,
          actor: input.actor ?? 'system',
          targetType: input.targetType,
          targetId: input.targetId,
          result: input.result,
          errorCode: input.errorCode?.slice(0, 200),
          metadata: (input.metadata ?? undefined) as
            | Prisma.InputJsonValue
            | undefined,
        },
      });
    } catch (err) {
      // Audit must not break primary flow
      this.logger.warn(
        `OpsAudit write failed for ${input.action}: ${
          err instanceof Error ? err.message : 'unknown'
        }`,
      );
    }
  }
}
