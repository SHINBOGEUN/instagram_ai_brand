import { Body, Controller, Get, Param, Post, UseGuards } from '@nestjs/common';
import { AdminBasicAuthGuard } from '../../auth/admin-basic-auth.guard';
import {
  ActorDto,
  PublishPublicationDto,
  RejectPublicationDto,
} from './dto/publication.dto';
import { PublicationService } from './publication.service';

/**
 * All publication endpoints require admin auth (including GET).
 * Secrets must never be logged or returned.
 */
@UseGuards(AdminBasicAuthGuard)
@Controller()
export class PublicationController {
  constructor(private readonly publications: PublicationService) {}

  @Get('publications')
  list() {
    return this.publications.findAll();
  }

  @Get('publications/:id')
  getOne(@Param('id') id: string) {
    return this.publications.findOne(id);
  }

  /** Final Instagram Preview (same payload as publish). No Graph API. */
  @Get('publications/:id/final-preview')
  finalPreview(@Param('id') id: string) {
    return this.publications.getFinalPreview(id, 'admin');
  }

  @Post('contents/:contentId/publications')
  create(
    @Param('contentId') contentId: string,
    @Body() body: ActorDto,
  ) {
    return this.publications.createForContent(
      contentId,
      body.actor?.trim() || 'admin',
    );
  }

  @Post('publications/:id/submit-review')
  submitReview(@Param('id') id: string, @Body() body: ActorDto) {
    return this.publications.submitForReview(
      id,
      body.actor?.trim() || 'admin',
    );
  }

  /** Step 1: admin approval — does NOT call Instagram. */
  @Post('publications/:id/approve')
  approve(@Param('id') id: string, @Body() body: ActorDto) {
    return this.publications.approve(id, body.actor?.trim() || 'admin');
  }

  @Post('publications/:id/reject')
  reject(@Param('id') id: string, @Body() body: RejectPublicationDto) {
    return this.publications.reject(
      id,
      body.reason,
      body.actor?.trim() || 'admin',
    );
  }

  /** Revoke approval → READY_FOR_REVIEW (no Instagram). */
  @Post('publications/:id/revoke-approval')
  revoke(@Param('id') id: string, @Body() body: ActorDto) {
    return this.publications.revokeApproval(
      id,
      body.actor?.trim() || 'admin',
    );
  }

  /** Recover stuck PUBLISHING (idempotent if igMediaId present). */
  @Post('publications/:id/recover-publishing')
  recover(@Param('id') id: string, @Body() body: ActorDto) {
    return this.publications.recoverStuckPublishing(
      id,
      body.actor?.trim() || 'admin',
    );
  }

  /**
   * Preflight + confirmation token.
   * May call read-only Meta Graph GETs when credentials are set.
   * Never calls Graph media / media_publish.
   */
  @Post('publications/:id/preflight')
  preflight(@Param('id') id: string, @Body() body: ActorDto) {
    return this.publications.runPreflight(
      id,
      body.actor?.trim() || 'admin',
    );
  }

  /**
   * Standalone Meta connectivity / env preflight (no publication required).
   * Never calls Graph media / media_publish.
   */
  @Get('instagram/meta-preflight')
  metaPreflight() {
    return this.publications.runMetaConnectivityPreflight();
  }

  /**
   * Explicit Instagram publish (Mock by default).
   * Requires Preflight confirmationToken + APPROVED snapshot.
   */
  @Post('publications/:id/publish')
  publish(@Param('id') id: string, @Body() body: PublishPublicationDto) {
    return this.publications.publish(
      id,
      body.actor?.trim() || 'admin',
      body.confirmationToken,
    );
  }
}
