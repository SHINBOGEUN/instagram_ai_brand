import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  Logger,
  NotFoundException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { PublicationStatus, Prisma } from '@prisma/client';
import { Inject } from '@nestjs/common';
import { PrismaService } from '../../prisma/prisma.service';
import { PublicImageUrlService } from '../../storage/public-image-url.service';
import {
  buildApprovalSnapshot,
  ContentForFingerprint,
  FinalApprovalSnapshot,
  finalizeApprovalSnapshot,
} from './publication-fingerprint';
import {
  INSTAGRAM_PUBLISHER,
  type InstagramPublisher,
} from './instagram/instagram-publisher.interface';
import { PublishAssetValidator } from './publish-asset.validator';
import { PublishConfirmationService } from './publish-confirmation.service';
import {
  buildInstagramPublishPayload,
  InstagramPublishPayload,
} from './instagram-publish-payload';
import { MetaConnectivityService } from './meta-connectivity.service';
import type { CheckResult } from './instagram-preflight-report';

const contentInclude = {
  slides: { orderBy: { order: 'asc' as const } },
  images: {
    where: { isLatest: true },
    orderBy: { createdAt: 'desc' as const },
  },
  news: {
    select: {
      id: true,
      title: true,
      sourceUrl: true,
      newsSource: { select: { name: true, ingestRole: true } },
    },
  },
  newsAnalysis: {
    select: {
      id: true,
      summary: true,
      event: true,
      status: true,
      isLatest: true,
    },
  },
} satisfies Prisma.ContentInclude;

@Injectable()
export class PublicationService {
  private readonly logger = new Logger(PublicationService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly config: ConfigService,
    private readonly assets: PublishAssetValidator,
    private readonly publicUrls: PublicImageUrlService,
    private readonly confirmations: PublishConfirmationService,
    private readonly metaConnectivity: MetaConnectivityService,
    @Inject(INSTAGRAM_PUBLISHER)
    private readonly instagram: InstagramPublisher,
  ) {}

  /** Standalone Meta/env connectivity preflight (no media / media_publish). */
  runMetaConnectivityPreflight() {
    return this.metaConnectivity.run();
  }

  getInstagramCallCount(): number {
    return this.instagram.callCount;
  }

  resetInstagramCallCount(): void {
    this.instagram.resetCallCount();
  }

  findAll() {
    return this.prisma.publication.findMany({
      include: {
        content: { include: contentInclude },
        auditLogs: { orderBy: { createdAt: 'desc' }, take: 20 },
      },
      orderBy: { updatedAt: 'desc' },
    });
  }

  async findOne(id: string) {
    const row = await this.prisma.publication.findUnique({
      where: { id },
      include: {
        content: { include: contentInclude },
        auditLogs: { orderBy: { createdAt: 'desc' }, take: 50 },
      },
    });
    if (!row) throw new NotFoundException(`Publication not found: ${id}`);
    return row;
  }

  async createForContent(contentId: string, actor = 'admin') {
    const content = await this.loadContent(contentId);
    const existing = await this.prisma.publication.findUnique({
      where: { contentId },
    });
    if (existing) {
      return this.findOne(existing.id);
    }

    const created = await this.prisma.publication.create({
      data: {
        contentId,
        status: PublicationStatus.DRAFT,
      },
    });
    await this.audit(created.id, 'CREATE', actor, 'SUCCESS', {
      contentVersion: content.version,
    });
    return this.findOne(created.id);
  }

  async submitForReview(id: string, actor = 'admin') {
    const pub = await this.findOne(id);
    if (
      pub.status !== PublicationStatus.DRAFT &&
      pub.status !== PublicationStatus.REJECTED &&
      pub.status !== PublicationStatus.READY_FOR_REVIEW &&
      pub.status !== PublicationStatus.FAILED
    ) {
      if (pub.status === PublicationStatus.APPROVED) {
        throw new BadRequestException(
          'Already APPROVED — revoke approval or edit content to re-review',
        );
      }
      if (pub.status === PublicationStatus.PUBLISHED) {
        throw new BadRequestException('Already PUBLISHED');
      }
      throw new BadRequestException(
        `Cannot submit for review from status ${pub.status}`,
      );
    }

    const content = await this.loadContent(pub.contentId);
    this.assertReadyForReview(content);
    const snapshot = buildApprovalSnapshot(content);

    await this.prisma.publication.update({
      where: { id },
      data: {
        status: PublicationStatus.READY_FOR_REVIEW,
        submittedForReviewAt: new Date(),
        errorMessage: null,
      },
    });
    await this.audit(id, 'SUBMIT_REVIEW', actor, 'SUCCESS', {
      contentVersion: content.version,
      fingerprint: snapshot.fingerprint,
      imageSnapshot: snapshot.renderedSnapshot,
    });
    return this.findOne(id);
  }

  async approve(id: string, actor = 'admin') {
    const pub = await this.findOne(id);
    if (pub.status !== PublicationStatus.READY_FOR_REVIEW) {
      throw new BadRequestException(
        `Approve requires READY_FOR_REVIEW (current: ${pub.status})`,
      );
    }

    const content = await this.loadContent(pub.contentId);
    this.assertReadyForReview(content);
    const snapshot = buildApprovalSnapshot(content);
    const approvedAt = new Date();
    const finalSnap = finalizeApprovalSnapshot(snapshot, actor, approvedAt);

    await this.prisma.publication.update({
      where: { id },
      data: {
        status: PublicationStatus.APPROVED,
        approvedAt,
        approvedBy: actor,
        approvedContentVersion: snapshot.contentVersion,
        approvedFingerprint: snapshot.fingerprint,
        approvedRenderedSnapshot: snapshot.renderedSnapshot,
        approvedSnapshot: finalSnap as unknown as Prisma.InputJsonValue,
        rejectedAt: null,
        rejectedBy: null,
        rejectReason: null,
        errorMessage: null,
      },
    });
    await this.audit(id, 'APPROVE', actor, 'SUCCESS', {
      contentVersion: snapshot.contentVersion,
      fingerprint: snapshot.fingerprint,
      imageSnapshot: snapshot.renderedSnapshot,
      metadata: { snapshot: finalSnap },
    });
    return this.findOne(id);
  }

  async reject(id: string, reason: string, actor = 'admin') {
    const pub = await this.findOne(id);
    if (
      pub.status !== PublicationStatus.READY_FOR_REVIEW &&
      pub.status !== PublicationStatus.APPROVED
    ) {
      throw new BadRequestException(
        `Reject requires READY_FOR_REVIEW or APPROVED (current: ${pub.status})`,
      );
    }

    await this.clearApproval(id, PublicationStatus.REJECTED, {
      rejectedAt: new Date(),
      rejectedBy: actor,
      rejectReason: reason?.slice(0, 2000) || 'Rejected by admin',
    });
    await this.audit(id, 'REJECT', actor, 'SUCCESS', {
      errorMessage: reason,
    });
    return this.findOne(id);
  }

  async revokeApproval(id: string, actor = 'admin') {
    const pub = await this.findOne(id);
    if (pub.status !== PublicationStatus.APPROVED) {
      throw new BadRequestException(
        `Revoke requires APPROVED (current: ${pub.status})`,
      );
    }
    await this.clearApproval(id, PublicationStatus.READY_FOR_REVIEW, {
      submittedForReviewAt: new Date(),
      errorMessage: 'Approval revoked by admin',
    });
    await this.audit(id, 'INVALIDATE', actor, 'SUCCESS', {
      errorMessage: 'revoked by admin',
    });
    return this.findOne(id);
  }

  async recoverStuckPublishing(id: string, actor = 'admin') {
    const pub = await this.findOne(id);
    if (pub.status !== PublicationStatus.PUBLISHING) {
      throw new BadRequestException(
        `Recover requires PUBLISHING (current: ${pub.status})`,
      );
    }
    // Crash after Instagram success: media id already stored → mark PUBLISHED
    if (pub.igMediaId) {
      await this.prisma.publication.update({
        where: { id },
        data: {
          status: PublicationStatus.PUBLISHED,
          publishedAt: pub.publishedAt ?? new Date(),
          errorMessage: null,
        },
      });
      await this.audit(id, 'PUBLISH', actor, 'SUCCESS', {
        errorMessage: 'recovered PUBLISHING → PUBLISHED via existing igMediaId',
        metadata: { igMediaId: pub.igMediaId },
      });
      return this.findOne(id);
    }
    // Keep igContainerId for idempotent resume; return to APPROVED for explicit retry
    await this.prisma.publication.update({
      where: { id },
      data: {
        status: PublicationStatus.APPROVED,
        errorMessage:
          'Recovered from stuck PUBLISHING (container may be reused on retry)',
      },
    });
    await this.audit(id, 'INVALIDATE', actor, 'SUCCESS', {
      errorMessage: 'recovered stuck PUBLISHING → APPROVED',
    });
    return this.findOne(id);
  }

  async invalidateApprovalForContent(
    contentId: string,
    reason: string,
    actor = 'system',
  ) {
    const pub = await this.prisma.publication.findUnique({
      where: { contentId },
    });
    if (!pub) return null;
    if (
      pub.status !== PublicationStatus.APPROVED &&
      pub.status !== PublicationStatus.PUBLISHING
    ) {
      return pub;
    }
    if (pub.status === PublicationStatus.PUBLISHING) {
      await this.prisma.publication.update({
        where: { id: pub.id },
        data: {
          status: PublicationStatus.FAILED,
          errorMessage: `Invalidated during publish: ${reason}`,
        },
      });
      await this.audit(pub.id, 'INVALIDATE', actor, 'FAILED', {
        errorMessage: reason,
      });
      return this.findOne(pub.id);
    }

    await this.clearApproval(pub.id, PublicationStatus.READY_FOR_REVIEW, {
      submittedForReviewAt: new Date(),
      errorMessage: `Approval invalidated: ${reason}`,
    });
    await this.audit(pub.id, 'INVALIDATE', actor, 'SUCCESS', {
      errorMessage: reason,
    });
    this.logger.log(
      `Publication ${pub.id} approval invalidated → READY_FOR_REVIEW (${reason})`,
    );
    return this.findOne(pub.id);
  }

  /**
   * Final Instagram Preview — same payload builder as real publish.
   * Does NOT call Instagram Graph API.
   */
  async getFinalPreview(id: string, actor = 'admin') {
    const pub = await this.findOne(id);
    if (
      pub.status !== PublicationStatus.APPROVED &&
      pub.status !== PublicationStatus.FAILED
    ) {
      throw new BadRequestException({
        error: 'PREVIEW_NOT_APPROVED',
        message: `Final preview requires APPROVED (or FAILED retry). Current: ${pub.status}`,
      });
    }
    const content = await this.loadContent(pub.contentId);
    const validation = this.validateApprovedMatchesCurrent(pub, content);
    if (!validation.ok) {
      await this.audit(id, 'FINAL_PREVIEW_CREATED', actor, 'BLOCKED', {
        errorMessage: validation.code,
        metadata: { detail: validation.detail },
      });
      throw new BadRequestException({
        error: validation.code,
        message: validation.detail,
      });
    }
    const payload = this.buildPayload(pub, content);
    const assetCheck = this.assets.validateRenderedAssets(content);
    if (!assetCheck.ok) {
      throw new BadRequestException({
        error: assetCheck.code,
        message: assetCheck.detail,
      });
    }

    await this.prisma.publication.update({
      where: { id },
      data: {
        finalPreviewSnapshot: payload.previewSnapshot as Prisma.InputJsonValue,
      },
    });
    await this.audit(id, 'FINAL_PREVIEW_CREATED', actor, 'SUCCESS', {
      contentVersion: content.version,
      fingerprint: pub.approvedFingerprint || undefined,
      metadata: {
        captionFingerprint: payload.captionFingerprint,
        primaryRenderedImageId: payload.primaryRenderedImageId,
      },
    });

    return {
      publicationId: id,
      status: pub.status,
      payload,
      preview: {
        accountName:
          this.config.get<string>('instagram.previewAccountName') ??
          'Your Instagram',
        caption: payload.caption,
        sourceLabel:
          payload.attributionText ||
          (payload.sourceName ? `출처: ${payload.sourceName}` : null),
        sourceUrl: payload.sourceUrl,
        aiGeneratedLabel: payload.aiGeneratedLabelEnabled
          ? payload.aiGeneratedLabelText
          : null,
        images: payload.renderedImages.map((img) => ({
          imageId: img.imageId,
          slideId: img.slideId,
          width: img.width ?? 1080,
          height: img.height ?? 1080,
          /** Admin preview uses local assets path; Graph uses signed HTTPS at publish */
          previewAssetPath: img.storagePath,
        })),
      },
    };
  }

  /**
   * Preflight + short-lived confirmation token.
   * Never calls Instagram Graph media / media_publish.
   */
  async runPreflight(id: string, actor = 'admin') {
    await this.audit(id, 'PREFLIGHT_STARTED', actor, 'SUCCESS', {});
    const pub = await this.findOne(id);

    if (
      pub.status !== PublicationStatus.APPROVED &&
      pub.status !== PublicationStatus.FAILED
    ) {
      await this.audit(id, 'PREFLIGHT_FAILED', actor, 'FAILED', {
        errorMessage: 'PREFLIGHT_NOT_APPROVED',
      });
      throw new BadRequestException({
        error: 'PREFLIGHT_FAILED',
        code: 'PREFLIGHT_NOT_APPROVED',
        message: `Preflight requires APPROVED (current: ${pub.status})`,
        instagramApiCalls: 0,
      });
    }

    const content = await this.loadContent(pub.contentId);
    const validation = this.validateApprovedMatchesCurrent(pub, content);
    if (!validation.ok) {
      await this.audit(id, 'PREFLIGHT_FAILED', actor, 'FAILED', {
        errorMessage: validation.code,
      });
      throw new BadRequestException({
        error: 'PREFLIGHT_FAILED',
        code: validation.code,
        message: validation.detail,
        instagramApiCalls: 0,
      });
    }

    const assetCheck = this.assets.validateRenderedAssets(content);
    if (!assetCheck.ok) {
      await this.audit(id, 'PREFLIGHT_FAILED', actor, 'FAILED', {
        errorMessage: assetCheck.code,
      });
      throw new BadRequestException({
        error: 'PREFLIGHT_FAILED',
        code: assetCheck.code,
        message: assetCheck.detail,
        instagramApiCalls: 0,
      });
    }

    const payload = this.buildPayload(pub, content);
    if (!payload.primaryRenderedImageId || payload.renderedImages.length === 0) {
      await this.audit(id, 'PREFLIGHT_FAILED', actor, 'FAILED', {
        errorMessage: 'PREFLIGHT_NO_RENDERED',
      });
      throw new BadRequestException({
        error: 'PREFLIGHT_FAILED',
        code: 'PREFLIGHT_NO_RENDERED',
        message: 'No RENDERED SUCCEEDED image',
        instagramApiCalls: 0,
      });
    }

    const publisher = (
      this.config.get<string>('instagram.publisher') ?? 'mock'
    ).toLowerCase();
    const allowReal =
      this.config.get<boolean>('instagram.allowRealPublish') === true;
    const hasToken = Boolean(
      this.config.get<string>('instagram.accessToken')?.trim(),
    );
    const hasAccount = Boolean(
      this.config.get<string>('instagram.businessAccountId')?.trim(),
    );

    const localImage = this.localImageChecks(content, assetCheck.ok);
    let sampleImageUrl: string | null = null;
    try {
      const primary = payload.renderedImages[0];
      if (primary?.storagePath) {
        sampleImageUrl = await this.publicUrls.resolvePublishUrl(
          primary.storagePath,
        );
      }
    } catch (err) {
      this.logger.warn(
        `Preflight sample image URL resolve failed: ${
          err instanceof Error ? err.message.slice(0, 160) : 'error'
        }`,
      );
    }

    const meta = await this.metaConnectivity.run({
      publication: {
        imageFormat: localImage.imageFormat,
        imageSize: localImage.imageSize,
        approvalSnapshot: 'PASS',
        caption: payload.caption.trim() ? 'PASS' : 'FAIL',
        aiGeneratedLabel: 'PASS', // option present (enabled or disabled by env)
      },
      sampleImageUrl,
    });

    const checks = {
      approved: true,
      snapshotValid: true,
      renderedImageValid: true,
      instagramPublisher: publisher,
      allowRealPublish: allowReal,
      accessTokenConfigured: hasToken,
      businessAccountConfigured: hasAccount,
      /** Graph real publish needs HTTPS public URLs — mock does not */
      publicHttpsReady:
        publisher !== 'graph' ||
        (this.config.get<string>('storage.publicBaseUrl') ?? '').startsWith(
          'https://',
        ) ||
        (this.config.get<string>('storage.driver') ?? 'local') === 's3',
      /** Phase 11 checklist */
      instagramPreflight: meta.checks,
      readyForRealPublish: meta.readyForRealPublish,
      liveMetaCalled: meta.liveMetaCalled,
      storage: meta.storage,
      metaDetails: meta.details,
    };

    if (publisher === 'graph' && allowReal) {
      if (!hasToken || !hasAccount || !checks.publicHttpsReady) {
        await this.audit(id, 'PREFLIGHT_FAILED', actor, 'FAILED', {
          errorMessage: 'PREFLIGHT_GRAPH_CONFIG',
          metadata: {
            accessTokenConfigured: hasToken,
            businessAccountConfigured: hasAccount,
            publicHttpsReady: checks.publicHttpsReady,
            graphMediaCalls: meta.graphMediaCalls,
            graphMediaPublishCalls: meta.graphMediaPublishCalls,
          },
        });
        throw new BadRequestException({
          error: 'PREFLIGHT_FAILED',
          code: 'PREFLIGHT_GRAPH_CONFIG',
          message:
            'Graph real-publish config incomplete (token/account/HTTPS). Secrets are not returned.',
          checks,
          reportText: meta.reportText,
          connectionPanelText: meta.connectionPanelText,
          graphMediaCalls: meta.graphMediaCalls,
          graphMediaPublishCalls: meta.graphMediaPublishCalls,
          instagramApiCalls: meta.graphReadOnlyCalls,
        });
      }
    }

    const issued = this.confirmations.issue({
      publicationId: id,
      approvalFingerprint: payload.approvalFingerprint,
      captionFingerprint: payload.captionFingerprint,
    });

    await this.prisma.publication.update({
      where: { id },
      data: {
        finalPreviewSnapshot: payload.previewSnapshot as Prisma.InputJsonValue,
        publishConfirmHash: issued.tokenHash,
        publishConfirmExpiresAt: issued.expiresAt,
      },
    });

    await this.audit(id, 'PREFLIGHT_PASSED', actor, 'SUCCESS', {
      contentVersion: content.version,
      fingerprint: payload.approvalFingerprint,
      metadata: {
        captionFingerprint: payload.captionFingerprint,
        publisher,
        allowRealPublish: allowReal,
        expiresAt: issued.expiresAt.toISOString(),
        readyForRealPublish: meta.readyForRealPublish,
        liveMetaCalled: meta.liveMetaCalled,
        graphReadOnlyCalls: meta.graphReadOnlyCalls,
        graphMediaCalls: meta.graphMediaCalls,
        graphMediaPublishCalls: meta.graphMediaPublishCalls,
      },
    });
    await this.audit(id, 'PUBLISH_CONFIRMATION_ISSUED', actor, 'SUCCESS', {
      fingerprint: payload.approvalFingerprint,
      metadata: { expiresAt: issued.expiresAt.toISOString() },
    });

    return {
      status: 'PASS' as const,
      confirmationToken: issued.token,
      expiresAt: issued.expiresAt.toISOString(),
      checks,
      payload,
      preview: {
        caption: payload.caption,
        sourceName: payload.sourceName,
        sourceUrl: payload.sourceUrl,
        aiGeneratedLabel: payload.aiGeneratedLabelEnabled
          ? payload.aiGeneratedLabelText
          : null,
        primaryRenderedImageId: payload.primaryRenderedImageId,
        imageCount: payload.renderedImages.length,
      },
      reportText: meta.reportText,
      connectionPanelText: meta.connectionPanelText,
      readyForRealPublish: meta.readyForRealPublish,
      readyForTestPublish: meta.readyForTestPublish,
      graphMediaCalls: meta.graphMediaCalls,
      graphMediaPublishCalls: meta.graphMediaPublishCalls,
      instagramApiCalls: meta.graphReadOnlyCalls,
      note:
        publisher === 'mock' || !allowReal
          ? 'Preflight PASS (Mock or real-publish locked). Graph media/media_publish not called.'
          : 'Preflight PASS. Real Graph publish still requires explicit publish with this token.',
    };
  }

  private localImageChecks(
    content: ContentForFingerprint,
    assetsOk: boolean,
  ): { imageFormat: CheckResult; imageSize: CheckResult } {
    if (!assetsOk) {
      return { imageFormat: 'FAIL', imageSize: 'FAIL' };
    }
    let format: CheckResult = 'PASS';
    let size: CheckResult = 'PASS';
    for (const slide of content.slides) {
      const img = content.images.find(
        (i) =>
          i.slideId === slide.id &&
          i.assetRole === 'RENDERED' &&
          i.isLatest &&
          i.status === 'SUCCEEDED',
      );
      if (!img?.storagePath) {
        format = 'FAIL';
        size = 'FAIL';
        continue;
      }
      const ext = (img.storagePath.split('.').pop() || '').toLowerCase();
      if (!['png', 'jpg', 'jpeg'].includes(ext)) format = 'FAIL';
      if (img.width && img.height) {
        if (img.width !== img.height) size = 'FAIL';
      }
    }
    return { imageFormat: format, imageSize: size };
  }

  async publish(
    id: string,
    actor = 'admin',
    confirmationToken?: string,
  ) {
    if (this.config.get<boolean>('flags.autoPublishEnabled')) {
      throw new ForbiddenException(
        'AUTO_PUBLISH is hard-disabled. Manual approve + publish only.',
      );
    }

    const callsBefore = this.instagram.callCount;
    const pub = await this.findOne(id);

    if (pub.status === PublicationStatus.PUBLISHED) {
      await this.audit(id, 'PUBLISH', actor, 'BLOCKED', {
        errorMessage: 'PUBLISH_ALREADY_PUBLISHED',
        metadata: { instagramCalls: 0 },
      });
      throw new ForbiddenException({
        error: 'PUBLISH_ALREADY_PUBLISHED',
        message: 'Publication is already PUBLISHED',
        instagramApiCalls: 0,
      });
    }

    if (pub.status === PublicationStatus.PUBLISHING) {
      await this.audit(id, 'PUBLISH', actor, 'BLOCKED', {
        errorMessage: 'PUBLISH_IN_PROGRESS',
        metadata: { instagramCalls: 0 },
      });
      throw new ConflictException({
        error: 'PUBLISH_IN_PROGRESS',
        message: 'Publish already in progress',
        instagramApiCalls: 0,
      });
    }

    const retryFromFailed = pub.status === PublicationStatus.FAILED;
    if (
      pub.status !== PublicationStatus.APPROVED &&
      !retryFromFailed
    ) {
      await this.audit(id, 'PUBLISH', actor, 'BLOCKED', {
        errorMessage: 'PUBLISH_NOT_APPROVED',
        metadata: { status: pub.status, instagramCalls: 0 },
      });
      throw new ForbiddenException({
        error: 'PUBLISH_NOT_APPROVED',
        message: `Publish requires APPROVED status (current: ${pub.status})`,
        instagramApiCalls: 0,
      });
    }

    if (retryFromFailed && (!pub.approvedFingerprint || !pub.approvedSnapshot)) {
      throw new BadRequestException({
        error: 'PUBLISH_BLOCKED_APPROVAL_INVALID',
        message: 'FAILED publication has no approval snapshot — re-approve first',
        instagramApiCalls: 0,
      });
    }

    const content = await this.loadContent(pub.contentId);
    const validation = this.validateApprovedMatchesCurrent(pub, content);
    if (!validation.ok) {
      await this.audit(id, 'PUBLISH', actor, 'BLOCKED', {
        errorMessage: validation.code,
        metadata: { detail: validation.detail, instagramCalls: 0 },
      });
      throw new BadRequestException({
        error: validation.code,
        message: validation.detail,
        instagramApiCalls: 0,
      });
    }

    const assetCheck = this.assets.validateRenderedAssets(content);
    if (!assetCheck.ok) {
      await this.audit(id, 'PUBLISH', actor, 'BLOCKED', {
        errorMessage: assetCheck.code,
        metadata: { detail: assetCheck.detail, instagramCalls: 0 },
      });
      throw new BadRequestException({
        error: assetCheck.code,
        message: assetCheck.detail,
        instagramApiCalls: 0,
      });
    }

    const payload = this.buildPayload(pub, content);
    const tokenCheck = this.confirmations.verify(confirmationToken || '', {
      publicationId: id,
      approvalFingerprint: payload.approvalFingerprint,
      captionFingerprint: payload.captionFingerprint,
      storedHash: pub.publishConfirmHash,
      expiresAt: pub.publishConfirmExpiresAt,
    });
    if (!tokenCheck.ok) {
      await this.audit(id, 'PUBLISH_CONFIRMATION_REJECTED', actor, 'BLOCKED', {
        errorMessage: tokenCheck.code,
        metadata: { instagramCalls: 0 },
      });
      throw new ForbiddenException({
        error: tokenCheck.code,
        message:
          'Valid Preflight confirmation token required before publish. Run Preflight again.',
        instagramApiCalls: 0,
      });
    }

    // CAS: only one publisher may transition APPROVED|FAILED → PUBLISHING
    const claimed = await this.prisma.publication.updateMany({
      where: {
        id,
        status: {
          in: [PublicationStatus.APPROVED, PublicationStatus.FAILED],
        },
      },
      data: {
        status: PublicationStatus.PUBLISHING,
        errorMessage: null,
        // single-use token
        publishConfirmHash: null,
        publishConfirmExpiresAt: null,
      },
    });
    if (claimed.count !== 1) {
      await this.audit(id, 'PUBLISH', actor, 'BLOCKED', {
        errorMessage: 'PUBLISH_RACE_LOST',
        metadata: { instagramCalls: 0 },
      });
      throw new ConflictException({
        error: 'PUBLISH_RACE_LOST',
        message: 'Could not claim publication for publishing (race)',
        instagramApiCalls: 0,
      });
    }

    await this.audit(id, 'PUBLISH_STARTED', actor, 'SUCCESS', {
      contentVersion: content.version,
      fingerprint: payload.approvalFingerprint,
    });

    try {
      const mode = (
        this.config.get<string>('instagram.publisher') ?? 'mock'
      ).toLowerCase();

      if (mode === 'graph') {
        const allowReal =
          this.config.get<boolean>('instagram.allowRealPublish') === true;
        if (!allowReal) {
          throw new ForbiddenException({
            error: 'INSTAGRAM_REAL_PUBLISH_LOCKED',
            message:
              'INSTAGRAM_ALLOW_REAL_PUBLISH must be true for Graph publishing. Mock is the default.',
            instagramApiCalls: 0,
          });
        }
      }

      let imageUrls: string[];
      if (mode === 'graph') {
        imageUrls = [];
        for (const img of payload.renderedImages) {
          imageUrls.push(
            await this.publicUrls.resolvePublishUrl(img.storagePath),
          );
        }
      } else {
        imageUrls = payload.renderedImages.map((img) => img.storagePath);
      }

      const result = await this.instagram.publish({
        publicationId: id,
        contentId: content.id,
        caption: payload.caption,
        imageUrls,
        existingContainerId: pub.igContainerId,
        existingMediaId: pub.igMediaId,
        onContainerCreated: async (containerId) => {
          await this.prisma.publication.update({
            where: { id },
            data: { igContainerId: containerId },
          });
        },
      });

      await this.prisma.publication.update({
        where: { id },
        data: {
          status: PublicationStatus.PUBLISHED,
          publishedAt: new Date(),
          igContainerId: result.containerId,
          igMediaId: result.mediaId,
          rawResponse: {
            ...(result.rawResponse ?? {}),
            permalink: result.permalink,
            captionFingerprint: payload.captionFingerprint,
          } as Prisma.InputJsonValue,
        },
      });
      await this.audit(id, 'PUBLISH', actor, 'SUCCESS', {
        contentVersion: content.version,
        fingerprint: pub.approvedFingerprint || undefined,
        imageSnapshot: pub.approvedRenderedSnapshot as Record<string, string>,
        metadata: {
          publisher: mode,
          instagramCalls: this.instagram.callCount - callsBefore,
          igMediaId: result.mediaId,
          permalink: result.permalink,
        },
      });
      await this.audit(id, 'PUBLISH_SUCCEEDED', actor, 'SUCCESS', {
        fingerprint: payload.approvalFingerprint,
        metadata: { igMediaId: result.mediaId },
      });
      return this.findOne(id);
    } catch (error) {
      const message =
        error instanceof Error ? error.message : 'Publish failed';
      await this.prisma.publication.update({
        where: { id },
        data: {
          status: PublicationStatus.FAILED,
          errorMessage: message.slice(0, 2000),
        },
      });
      await this.audit(id, 'PUBLISH_FAILED', actor, 'FAILED', {
        errorMessage: message,
        metadata: {
          instagramCalls: this.instagram.callCount - callsBefore,
        },
      });
      throw error;
    }
  }

  private buildPayload(
    pub: {
      id: string;
      approvedFingerprint: string | null;
      approvedSnapshot: Prisma.JsonValue | null;
    },
    content: ContentForFingerprint,
  ): InstagramPublishPayload {
    return buildInstagramPublishPayload({
      publicationId: pub.id,
      content,
      approvedSnapshot: pub.approvedSnapshot as FinalApprovalSnapshot | null,
      approvalFingerprint:
        pub.approvedFingerprint ||
        buildApprovalSnapshot(content).fingerprint,
      aiGeneratedLabelEnabled:
        this.config.get<boolean>('image.showAiGeneratedLabel') !== false,
      aiGeneratedLabelText:
        this.config.get<string>('image.aiGeneratedLabelText') ??
        'AI 생성 이미지',
    });
  }

  private async clearApproval(
    id: string,
    status: PublicationStatus,
    extra: Prisma.PublicationUpdateInput,
  ) {
    await this.prisma.publication.update({
      where: { id },
      data: {
        status,
        approvedAt: null,
        approvedBy: null,
        approvedContentVersion: null,
        approvedFingerprint: null,
        approvedRenderedSnapshot: Prisma.JsonNull,
        approvedSnapshot: Prisma.JsonNull,
        finalPreviewSnapshot: Prisma.JsonNull,
        publishConfirmHash: null,
        publishConfirmExpiresAt: null,
        ...extra,
      },
    });
  }

  private validateApprovedMatchesCurrent(
    pub: {
      approvedContentVersion: number | null;
      approvedFingerprint: string | null;
      approvedRenderedSnapshot: Prisma.JsonValue | null;
      approvedSnapshot: Prisma.JsonValue | null;
    },
    content: ContentForFingerprint,
  ): { ok: true } | { ok: false; code: string; detail: string } {
    const current = buildApprovalSnapshot(content);

    if (!pub.approvedFingerprint || pub.approvedContentVersion == null) {
      return {
        ok: false,
        code: 'PUBLISH_BLOCKED_APPROVAL_INVALID',
        detail: 'Missing approval snapshot',
      };
    }

    if (pub.approvedContentVersion !== current.contentVersion) {
      return {
        ok: false,
        code: 'PUBLISH_BLOCKED_APPROVAL_INVALID',
        detail: `Content version changed (approved=${pub.approvedContentVersion}, current=${current.contentVersion})`,
      };
    }

    if (pub.approvedFingerprint !== current.fingerprint) {
      return {
        ok: false,
        code: 'PUBLISH_BLOCKED_APPROVAL_INVALID',
        detail: 'Content/caption/images changed since approval',
      };
    }

    const snap = pub.approvedSnapshot as FinalApprovalSnapshot | null;
    if (snap) {
      if (snap.contentId !== content.id) {
        return {
          ok: false,
          code: 'PUBLISH_BLOCKED_APPROVAL_INVALID',
          detail: 'contentId mismatch vs approval snapshot',
        };
      }
      if ((snap.caption ?? null) !== (content.caption ?? null)) {
        return {
          ok: false,
          code: 'PUBLISH_BLOCKED_APPROVAL_INVALID',
          detail: 'caption changed since approval',
        };
      }
      if (
        JSON.stringify(snap.hashtags ?? []) !==
        JSON.stringify(content.hashtags ?? [])
      ) {
        return {
          ok: false,
          code: 'PUBLISH_BLOCKED_APPROVAL_INVALID',
          detail: 'hashtags changed since approval',
        };
      }
      if ((snap.sourceName ?? null) !== (content.sourceName ?? null)) {
        return {
          ok: false,
          code: 'PUBLISH_BLOCKED_APPROVAL_INVALID',
          detail: 'sourceName changed since approval',
        };
      }
      if ((snap.sourceUrl ?? null) !== (content.sourceUrl ?? null)) {
        return {
          ok: false,
          code: 'PUBLISH_BLOCKED_APPROVAL_INVALID',
          detail: 'sourceUrl changed since approval',
        };
      }
    }

    const approvedRendered = (pub.approvedRenderedSnapshot ||
      {}) as Record<string, string>;
    const currentRendered = current.renderedSnapshot;
    const approvedKeys = Object.keys(approvedRendered).sort();
    const currentKeys = Object.keys(currentRendered).sort();
    if (
      approvedKeys.length === 0 ||
      approvedKeys.join() !== currentKeys.join() ||
      approvedKeys.some((k) => approvedRendered[k] !== currentRendered[k])
    ) {
      return {
        ok: false,
        code: 'PUBLISH_BLOCKED_APPROVAL_INVALID',
        detail: 'RENDERED image versions no longer match approval snapshot',
      };
    }

    return { ok: true };
  }

  private assertReadyForReview(content: ContentForFingerprint) {
    if (!content.slides.length) {
      throw new BadRequestException('Content has no slides');
    }
    for (const slide of content.slides) {
      const rendered = content.images.find(
        (i) =>
          i.slideId === slide.id &&
          i.assetRole === 'RENDERED' &&
          i.isLatest &&
          i.status === 'SUCCEEDED',
      );
      if (!rendered) {
        throw new BadRequestException(
          `Slide ${slide.id} needs a SUCCEEDED latest RENDERED image before review`,
        );
      }
    }
    if (
      content.attributionRequired &&
      !content.sourceName &&
      !content.attributionText
    ) {
      throw new BadRequestException('Source attribution required before review');
    }
  }

  private async loadContent(contentId: string): Promise<ContentForFingerprint> {
    const content = await this.prisma.content.findUnique({
      where: { id: contentId },
      include: {
        slides: { orderBy: { order: 'asc' } },
        images: {
          where: { isLatest: true },
          orderBy: { createdAt: 'desc' },
        },
      },
    });
    if (!content) {
      throw new NotFoundException(`Content not found: ${contentId}`);
    }
    return content as ContentForFingerprint;
  }

  private async audit(
    publicationId: string,
    action: string,
    actor: string,
    result: string,
    extra?: {
      contentVersion?: number;
      fingerprint?: string;
      imageSnapshot?: Record<string, string>;
      errorMessage?: string;
      metadata?: Record<string, unknown>;
    },
  ) {
    await this.prisma.publicationAuditLog.create({
      data: {
        publicationId,
        action,
        actor,
        result,
        contentVersion: extra?.contentVersion,
        fingerprint: extra?.fingerprint,
        imageSnapshot: extra?.imageSnapshot as Prisma.InputJsonValue | undefined,
        errorMessage: extra?.errorMessage?.slice(0, 2000),
        metadata: extra?.metadata as Prisma.InputJsonValue | undefined,
      },
    });
  }
}
