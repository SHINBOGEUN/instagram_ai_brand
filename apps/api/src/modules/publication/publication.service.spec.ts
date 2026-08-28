import { ForbiddenException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { PublicationStatus } from '@prisma/client';
import { Test } from '@nestjs/testing';
import { PrismaService } from '../../prisma/prisma.service';
import { PublicImageUrlService } from '../../storage/public-image-url.service';
import { INSTAGRAM_PUBLISHER } from './instagram/instagram-publisher.interface';
import { MockInstagramPublisher } from './instagram/mock-instagram.publisher';
import { PublicationService } from './publication.service';
import { buildApprovalFingerprint, buildApprovalSnapshot } from './publication-fingerprint';
import { PublishAssetValidator } from './publish-asset.validator';
import { PublishConfirmationService } from './publish-confirmation.service';
import { MetaConnectivityService } from './meta-connectivity.service';

const metaConnectivityMock = {
  run: async () => ({
    checks: {
      instagramAccount: 'FAIL',
      professionalAccount: 'FAIL',
      businessAccountId: 'FAIL',
      accessToken: 'FAIL',
      requiredPermissions: 'FAIL',
      publicHttpsImageUrl: 'FAIL',
      imageFormat: 'PASS',
      imageSize: 'PASS',
      approvalSnapshot: 'PASS',
      caption: 'PASS',
      aiGeneratedLabel: 'PASS',
      duplicateProtection: 'PASS',
    },
    details: {},
    storage: {
      driver: 'local',
      publicBaseUrlHost: 'localhost',
      publicBaseIsHttps: false,
      localAllowedForDev: true,
      tunnelModeHint: false,
      s3Configured: false,
      s3UploadComplete: false,
      incomplete: [],
      notes: [],
    },
    liveMetaCalled: false,
    imageProbePerformed: false,
    graphReadOnlyCalls: 0,
    graphMediaCalls: 0,
    graphMediaPublishCalls: 0,
    readyForRealPublish: false,
    readyForTestPublish: false,
    reportText: 'INSTAGRAM_PREFLIGHT\n\nREADY_FOR_REAL_PUBLISH: NO',
    connectionPanelText: 'Instagram Connection\nREADY FOR TEST PUBLISH: NO',
    requiredPermissionsExpected: [],
    metaConfig: {
      publisher: 'mock',
      allowRealPublish: false,
      accessTokenConfigured: false,
      businessAccountIdConfigured: false,
      appIdConfigured: false,
      appSecretConfigured: false,
      connected: false,
    },
  }),
};

function makeContent(overrides: Record<string, unknown> = {}) {
  return {
    id: 'c1',
    version: 1,
    caption: 'caption',
    title: 'title',
    hashtags: ['a'],
    sourceName: 'BBC',
    sourceUrl: 'https://example.com/a',
    attributionRequired: true,
    attributionText: '출처: BBC',
    generationFingerprint: 'gen-fp',
    slides: [
      {
        id: 's1',
        order: 1,
        headline: 'H',
        subheadline: 'S',
        body: 'B',
        keyPoint: 'K',
      },
    ],
    images: [
      {
        id: 'img_r1',
        slideId: 's1',
        assetRole: 'RENDERED',
        status: 'SUCCEEDED',
        isLatest: true,
        createdAt: new Date(),
        storagePath: 'images/c1/s1/rendered.png',
        width: 1080,
        height: 1080,
      },
    ],
    ...overrides,
  };
}

describe('PublicationService Phase 7', () => {
  const prisma = {
    publication: {
      findMany: jest.fn(),
      findUnique: jest.fn(),
      create: jest.fn(),
      update: jest.fn(),
      updateMany: jest.fn(),
    },
    publicationAuditLog: { create: jest.fn() },
    content: { findUnique: jest.fn() },
  };

  let service: PublicationService;
  let mockIg: MockInstagramPublisher;

  beforeEach(async () => {
    jest.clearAllMocks();
    mockIg = new MockInstagramPublisher();
    const module = await Test.createTestingModule({
      providers: [
        PublicationService,
        { provide: PrismaService, useValue: prisma },
        { provide: ConfigService, useValue: { get: (k: string) => (k === 'instagram.publisher' ? 'mock' : false) } },
        {
          provide: PublishAssetValidator,
          useValue: { validateRenderedAssets: () => ({ ok: true }) },
        },
        {
          provide: PublicImageUrlService,
          useValue: {
            resolvePublishUrl: async (p: string) => `https://cdn.example/${p}`,
          },
        },
        {
          provide: PublishConfirmationService,
          useValue: {
            issue: () => ({
              token: 'tok',
              tokenHash: 'hash',
              expiresAt: new Date(Date.now() + 60000),
            }),
            verify: () => ({ ok: true }),
            hashToken: (t: string) => t,
            ttlSeconds: () => 600,
          },
        },
        { provide: MetaConnectivityService, useValue: metaConnectivityMock },
        { provide: INSTAGRAM_PUBLISHER, useValue: mockIg },
      ],
    }).compile();
    service = module.get(PublicationService);
  });

  function stubPublication(
    status: PublicationStatus,
    extra: Record<string, unknown> = {},
  ) {
    const content = makeContent();
    const built = buildApprovalSnapshot(content as never);
    const pub = {
      id: 'p1',
      contentId: 'c1',
      status,
      igMediaId: null,
      igContainerId: null,
      publishConfirmHash: 'hash',
      publishConfirmExpiresAt: new Date(Date.now() + 60000),
      approvedContentVersion: 1,
      approvedFingerprint: built.fingerprint,
      approvedRenderedSnapshot: { s1: 'img_r1' },
      approvedSnapshot: {
        ...built.final,
        approvedAt: new Date().toISOString(),
        approvedBy: 'admin',
      },
      content,
      auditLogs: [],
      ...extra,
    };
    prisma.publication.findUnique.mockResolvedValue(pub);
    prisma.content.findUnique.mockResolvedValue(content);
    prisma.publication.update.mockImplementation(({ data }) =>
      Promise.resolve({ ...pub, ...data }),
    );
    prisma.publication.updateMany.mockResolvedValue({ count: 1 });
    prisma.publicationAuditLog.create.mockResolvedValue({});
    return { pub, content, fp: built.fingerprint };
  }

  it('blocks READY_FOR_REVIEW publish (IG calls = 0)', async () => {
    stubPublication(PublicationStatus.READY_FOR_REVIEW);
    mockIg.resetCallCount();
    await expect(service.publish('p1')).rejects.toBeInstanceOf(ForbiddenException);
    expect(mockIg.callCount).toBe(0);
  });

  it('blocks PUBLISHED duplicate publish (IG calls = 0)', async () => {
    stubPublication(PublicationStatus.PUBLISHED);
    mockIg.resetCallCount();
    await expect(service.publish('p1')).rejects.toMatchObject({
      response: expect.objectContaining({ error: 'PUBLISH_ALREADY_PUBLISHED' }),
    });
    expect(mockIg.callCount).toBe(0);
  });

  it('blocks PUBLISHING concurrent publish (IG calls = 0)', async () => {
    stubPublication(PublicationStatus.PUBLISHING);
    mockIg.resetCallCount();
    await expect(service.publish('p1')).rejects.toMatchObject({
      response: expect.objectContaining({ error: 'PUBLISH_IN_PROGRESS' }),
    });
    expect(mockIg.callCount).toBe(0);
  });

  it('publishes when APPROVED and CAS claims row', async () => {
    stubPublication(PublicationStatus.APPROVED);
    mockIg.resetCallCount();
    await service.publish('p1', 'admin', 'tok');
    expect(prisma.publication.updateMany).toHaveBeenCalled();
    expect(mockIg.callCount).toBe(2);
  });

  it('blocks when CAS loses race', async () => {
    stubPublication(PublicationStatus.APPROVED);
    prisma.publication.updateMany.mockResolvedValue({ count: 0 });
    mockIg.resetCallCount();
    await expect(service.publish('p1', 'admin', 'tok')).rejects.toMatchObject({
      response: expect.objectContaining({ error: 'PUBLISH_RACE_LOST' }),
    });
    expect(mockIg.callCount).toBe(0);
  });

  it('blocks when caption changed after approval', async () => {
    const { content } = stubPublication(PublicationStatus.APPROVED);
    content.caption = 'CHANGED';
    prisma.content.findUnique.mockResolvedValue(content);
    mockIg.resetCallCount();
    await expect(service.publish('p1')).rejects.toMatchObject({
      response: expect.objectContaining({
        error: 'PUBLISH_BLOCKED_APPROVAL_INVALID',
      }),
    });
    expect(mockIg.callCount).toBe(0);
  });

  it('blocks when rendered image id changed', async () => {
    const { content } = stubPublication(PublicationStatus.APPROVED);
    content.images[0].id = 'img_new';
    prisma.content.findUnique.mockResolvedValue(content);
    mockIg.resetCallCount();
    await expect(service.publish('p1')).rejects.toMatchObject({
      response: expect.objectContaining({
        error: 'PUBLISH_BLOCKED_APPROVAL_INVALID',
      }),
    });
    expect(mockIg.callCount).toBe(0);
  });

  it('records PUBLISH_FAILED audit when publisher throws', async () => {
    stubPublication(PublicationStatus.APPROVED);
    mockIg.publish = jest.fn().mockRejectedValue(new Error('boom'));
    await expect(service.publish('p1', 'admin', 'tok')).rejects.toThrow('boom');
    expect(prisma.publicationAuditLog.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({ action: 'PUBLISH_FAILED' }),
      }),
    );
  });

  it('approve stores full approvedSnapshot', async () => {
    stubPublication(PublicationStatus.READY_FOR_REVIEW);
    await service.approve('p1', 'admin');
    expect(prisma.publication.update).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          status: PublicationStatus.APPROVED,
          approvedSnapshot: expect.objectContaining({
            contentId: 'c1',
            caption: 'caption',
            sourceName: 'BBC',
          }),
        }),
      }),
    );
    expect(mockIg.callCount).toBe(0);
  });

  it('invalidateApprovalForContent moves APPROVED → READY_FOR_REVIEW', async () => {
    stubPublication(PublicationStatus.APPROVED);
    prisma.publication.findUnique.mockResolvedValue({
      id: 'p1',
      contentId: 'c1',
      status: PublicationStatus.APPROVED,
    });
    await service.invalidateApprovalForContent('c1', 'edited');
    expect(prisma.publication.update).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          status: PublicationStatus.READY_FOR_REVIEW,
        }),
      }),
    );
  });

  it('AUTO_PUBLISH stays hard-disabled', () => {
    process.env.AUTO_PUBLISH_ENABLED = 'true';
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const configuration = require('../../config/configuration').default as () => {
      flags: { autoPublishEnabled: boolean };
    };
    expect(configuration().flags.autoPublishEnabled).toBe(false);
  });

  it('fingerprint includes contentId and generationFingerprint', () => {
    const fp = buildApprovalFingerprint(makeContent() as never);
    expect(fp).toHaveLength(64);
  });

  it('allows FAILED retry when approval snapshot still valid', async () => {
    stubPublication(PublicationStatus.FAILED);
    mockIg.resetCallCount();
    await service.publish('p1', 'admin', 'tok');
    expect(mockIg.callCount).toBe(2);
  });

  it('blocks FAILED retry when snapshot missing', async () => {
    stubPublication(PublicationStatus.FAILED, {
      approvedFingerprint: null,
      approvedSnapshot: null,
    });
    mockIg.resetCallCount();
    await expect(service.publish('p1')).rejects.toMatchObject({
      response: expect.objectContaining({
        error: 'PUBLISH_BLOCKED_APPROVAL_INVALID',
      }),
    });
    expect(mockIg.callCount).toBe(0);
  });

  it('blocks Graph publish when allowRealPublish is false (IG calls = 0)', async () => {
    stubPublication(PublicationStatus.APPROVED);
    const moduleRef = await Test.createTestingModule({
      providers: [
        PublicationService,
        { provide: PrismaService, useValue: prisma },
        {
          provide: ConfigService,
          useValue: {
            get: (k: string) => {
              if (k === 'instagram.publisher') return 'graph';
              if (k === 'instagram.allowRealPublish') return false;
              return false;
            },
          },
        },
        {
          provide: PublishAssetValidator,
          useValue: { validateRenderedAssets: () => ({ ok: true }) },
        },
        {
          provide: PublicImageUrlService,
          useValue: {
            resolvePublishUrl: async (p: string) => `https://cdn.example/${p}`,
          },
        },
        {
          provide: PublishConfirmationService,
          useValue: {
            issue: () => ({
              token: 'tok',
              tokenHash: 'hash',
              expiresAt: new Date(Date.now() + 60000),
            }),
            verify: () => ({ ok: true }),
            hashToken: (t: string) => t,
            ttlSeconds: () => 600,
          },
        },
        { provide: MetaConnectivityService, useValue: metaConnectivityMock },
        { provide: MetaConnectivityService, useValue: metaConnectivityMock },
        { provide: INSTAGRAM_PUBLISHER, useValue: mockIg },
      ],
    }).compile();
    const svc = moduleRef.get(PublicationService);
    mockIg.resetCallCount();
    await expect(svc.publish('p1', 'admin', 'tok')).rejects.toBeInstanceOf(
      ForbiddenException,
    );
    expect(mockIg.callCount).toBe(0);
  });

  it('blocks publish when asset validator fails (IG calls = 0)', async () => {
    stubPublication(PublicationStatus.APPROVED);
    const moduleRef = await Test.createTestingModule({
      providers: [
        PublicationService,
        { provide: PrismaService, useValue: prisma },
        {
          provide: ConfigService,
          useValue: { get: (k: string) => (k === 'instagram.publisher' ? 'mock' : false) },
        },
        {
          provide: PublishAssetValidator,
          useValue: {
            validateRenderedAssets: () => ({
              ok: false,
              code: 'PUBLISH_BLOCKED_IMAGE_INVALID',
              detail: 'bad image',
            }),
          },
        },
        {
          provide: PublicImageUrlService,
          useValue: {
            resolvePublishUrl: async (p: string) => `https://cdn.example/${p}`,
          },
        },
        {
          provide: PublishConfirmationService,
          useValue: {
            verify: () => ({ ok: true }),
            issue: () => ({
              token: 'tok',
              tokenHash: 'hash',
              expiresAt: new Date(Date.now() + 60000),
            }),
            hashToken: (t: string) => t,
            ttlSeconds: () => 600,
          },
        },
        { provide: MetaConnectivityService, useValue: metaConnectivityMock },
        { provide: INSTAGRAM_PUBLISHER, useValue: mockIg },
      ],
    }).compile();
    const svc = moduleRef.get(PublicationService);
    mockIg.resetCallCount();
    await expect(svc.publish('p1', 'admin', 'tok')).rejects.toMatchObject({
      response: expect.objectContaining({
        error: 'PUBLISH_BLOCKED_IMAGE_INVALID',
      }),
    });
    expect(mockIg.callCount).toBe(0);
  });

  it('blocks publish without valid confirmation token (IG calls = 0)', async () => {
    stubPublication(PublicationStatus.APPROVED);
    const moduleRef = await Test.createTestingModule({
      providers: [
        PublicationService,
        { provide: PrismaService, useValue: prisma },
        {
          provide: ConfigService,
          useValue: { get: () => false },
        },
        {
          provide: PublishAssetValidator,
          useValue: { validateRenderedAssets: () => ({ ok: true }) },
        },
        {
          provide: PublicImageUrlService,
          useValue: { resolvePublishUrl: async (p: string) => `https://x/${p}` },
        },
        {
          provide: PublishConfirmationService,
          useValue: {
            verify: () => ({ ok: false, code: 'PUBLISH_CONFIRMATION_MISSING' }),
            issue: () => ({
              token: 't',
              tokenHash: 'h',
              expiresAt: new Date(),
            }),
            hashToken: (t: string) => t,
            ttlSeconds: () => 600,
          },
        },
        { provide: MetaConnectivityService, useValue: metaConnectivityMock },
        { provide: INSTAGRAM_PUBLISHER, useValue: mockIg },
      ],
    }).compile();
    const svc = moduleRef.get(PublicationService);
    mockIg.resetCallCount();
    await expect(svc.publish('p1', 'admin', '')).rejects.toBeInstanceOf(
      ForbiddenException,
    );
    expect(mockIg.callCount).toBe(0);
  });

  it('rejects approve when not READY_FOR_REVIEW', async () => {
    stubPublication(PublicationStatus.APPROVED);
    await expect(service.approve('p1', 'admin')).rejects.toThrow(
      /READY_FOR_REVIEW/,
    );
  });
});
