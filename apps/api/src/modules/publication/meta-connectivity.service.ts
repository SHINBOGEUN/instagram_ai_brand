import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { TokenCryptoService } from '../../security/token-crypto.service';
import {
  allChecksPass,
  CheckResult,
  formatInstagramConnectionPanel,
  formatInstagramPreflightReport,
  InstagramPreflightChecklist,
} from './instagram-preflight-report';
import {
  InstagramGraphApiError,
  InstagramGraphClient,
} from './instagram/instagram-graph.client';
import { PublicImageUrlPreflightService } from './public-image-url-preflight.service';

export type PublicationLocalChecks = {
  imageFormat: CheckResult;
  imageSize: CheckResult;
  approvalSnapshot: CheckResult;
  caption: CheckResult;
  /** PASS when policy label enabled OR explicitly disabled (option present) */
  aiGeneratedLabel: CheckResult;
};

export type StoragePreflightStatus = {
  driver: string;
  publicBaseUrlHost: string;
  publicBaseIsHttps: boolean;
  localAllowedForDev: boolean;
  tunnelModeHint: boolean;
  s3Configured: boolean;
  s3UploadComplete: boolean;
  incomplete: string[];
  notes: string[];
};

export type MetaConnectivityResult = {
  checks: InstagramPreflightChecklist;
  details: Record<string, string>;
  storage: StoragePreflightStatus;
  liveMetaCalled: boolean;
  imageProbePerformed: boolean;
  graphReadOnlyCalls: number;
  graphMediaCalls: number;
  graphMediaPublishCalls: number;
  readyForRealPublish: boolean;
  /** Alias for Admin UI — same gates as readyForRealPublish */
  readyForTestPublish: boolean;
  reportText: string;
  connectionPanelText: string;
  requiredPermissionsExpected: string[];
  metaConfig: {
    publisher: string;
    allowRealPublish: boolean;
    accessTokenConfigured: boolean;
    businessAccountIdConfigured: boolean;
    appIdConfigured: boolean;
    appSecretConfigured: boolean;
    connected: boolean;
  };
};

const FACEBOOK_LOGIN_SCOPES = [
  'instagram_basic',
  'instagram_content_publish',
] as const;

const INSTAGRAM_LOGIN_SCOPES = [
  'instagram_business_basic',
  'instagram_business_content_publish',
] as const;

@Injectable()
export class MetaConnectivityService {
  private readonly logger = new Logger(MetaConnectivityService.name);

  constructor(
    private readonly config: ConfigService,
    private readonly crypto: TokenCryptoService,
    private readonly client: InstagramGraphClient,
    private readonly imageUrls: PublicImageUrlPreflightService,
  ) {}

  /**
   * Meta Graph connectivity + env + optional public image probe.
   * Never calls POST /media or /media_publish.
   */
  async run(opts?: {
    publication?: PublicationLocalChecks;
    /** Candidate Instagram image_url (signed HTTPS). Probed with SSRF guards. */
    sampleImageUrl?: string | null;
  }): Promise<MetaConnectivityResult> {
    const mediaBefore = this.client.mediaCallCount;
    const publishBefore = this.client.mediaPublishCallCount;
    const totalBefore = this.client.callCount;

    const publisher = (
      this.config.get<string>('instagram.publisher') ?? 'mock'
    ).toLowerCase();
    const allowReal =
      this.config.get<boolean>('instagram.allowRealPublish') === true;
    const accountId = (
      this.config.get<string>('instagram.businessAccountId') ?? ''
    ).trim();
    const tokenRaw = this.config.get<string>('instagram.accessToken');
    const token = (this.crypto.decryptMaybe(tokenRaw) ?? '').trim();
    const appId = (this.config.get<string>('instagram.appId') ?? '').trim();
    const appSecret = (
      this.config.get<string>('instagram.appSecret') ?? ''
    ).trim();

    const details: Record<string, string> = {};
    const storage = this.assessStorage();

    let instagramAccount: CheckResult = 'FAIL';
    let professionalAccount: CheckResult = 'FAIL';
    let businessAccountId: CheckResult = accountId ? 'PASS' : 'FAIL';
    let accessToken: CheckResult = token ? 'PASS' : 'FAIL';
    let requiredPermissions: CheckResult = 'FAIL';
    let liveMetaCalled = false;
    let contentPublishingOk = false;

    if (!accountId) {
      details.businessAccountId = 'INSTAGRAM_BUSINESS_ACCOUNT_ID not set';
    } else {
      details.businessAccountId = 'configured (value not logged)';
    }
    if (!token) {
      details.accessToken = 'INSTAGRAM_ACCESS_TOKEN not set';
    } else {
      details.accessToken = 'configured (value not logged)';
    }

    const canLive = Boolean(token && accountId);
    if (canLive) {
      liveMetaCalled = true;
      try {
        const ig = await this.fetchIgUser(accountId, token);
        instagramAccount = 'PASS';
        details.instagramAccount = `reachable; username=${ig.username ?? '(n/a)'}`;
        const acctType = (ig.account_type ?? '').toUpperCase();
        details.accountType = acctType || '(missing)';
        professionalAccount =
          acctType === 'BUSINESS' || acctType === 'CREATOR' ? 'PASS' : 'FAIL';
        if (professionalAccount === 'FAIL') {
          details.professionalAccount =
            'account_type is not BUSINESS or CREATOR';
        } else {
          details.professionalAccount = `account_type=${acctType}`;
        }
        if (ig.id && ig.id !== accountId) {
          businessAccountId = 'FAIL';
          details.businessAccountId = 'API id does not match configured ID';
        } else if (ig.id) {
          businessAccountId = 'PASS';
        }
      } catch (err) {
        instagramAccount = 'FAIL';
        professionalAccount = 'FAIL';
        accessToken = 'FAIL';
        details.instagramAccount = this.safeErr(err);
        details.accessTokenLive = 'token/account Graph GET failed';
      }

      try {
        await this.fetchPublishingLimit(accountId, token);
        details.contentPublishingLimit = 'GET content_publishing_limit OK';
        contentPublishingOk = true;
        if (accessToken === 'PASS') {
          requiredPermissions = 'PASS';
        }
      } catch (err) {
        details.contentPublishingLimit = this.safeErr(err);
        contentPublishingOk = false;
        if (requiredPermissions !== 'PASS') {
          requiredPermissions = 'FAIL';
        }
      }

      if (appId && appSecret) {
        try {
          const scopes = await this.debugTokenScopes(token, appId, appSecret);
          details.tokenScopes = scopes.join(',') || '(none)';
          const ok = this.scopesSatisfyPublish(scopes);
          requiredPermissions = ok ? 'PASS' : 'FAIL';
          if (!ok) {
            details.requiredPermissions =
              'Missing instagram_content_publish or instagram_business_content_publish (or basic pair)';
          } else if (!contentPublishingOk) {
            details.requiredPermissions =
              'scopes OK but content_publishing_limit failed — publishing may be unavailable';
            requiredPermissions = 'FAIL';
          }
        } catch (err) {
          details.debugToken = this.safeErr(err);
          if (contentPublishingOk && accessToken === 'PASS') {
            requiredPermissions = 'PASS';
            details.requiredPermissions =
              'debug_token failed; inferred from content_publishing_limit success';
          } else {
            requiredPermissions = 'FAIL';
          }
        }
      } else {
        details.debugToken =
          'APP_ID/APP_SECRET not set — skipped debug_token; using content_publishing_limit';
        if (contentPublishingOk && accessToken === 'PASS') {
          requiredPermissions = 'PASS';
        }
      }
    } else {
      details.liveMeta = 'skipped — credentials incomplete (no Graph calls)';
    }

    let publicHttpsImageUrl: CheckResult = 'FAIL';
    let imageFormat: CheckResult = opts?.publication?.imageFormat ?? 'FAIL';
    let imageSize: CheckResult = opts?.publication?.imageSize ?? 'FAIL';
    let imageProbePerformed = false;

    const sample = opts?.sampleImageUrl?.trim();
    if (sample) {
      imageProbePerformed = true;
      const probe = await this.imageUrls.probe(sample);
      publicHttpsImageUrl = probe.publicHttpsImageUrl;
      // Live probe overrides local format/size when probing the publish URL
      imageFormat = probe.imageFormat;
      imageSize = probe.imageSize;
      details.imageProbe = probe.detail;
      details.imageProbeHost = probe.finalUrlHost;
    } else {
      const base = this.imageUrls.assessPublicBaseConfig();
      publicHttpsImageUrl = base.publicHttpsImageUrl;
      details.publicHttpsImageUrl = base.detail;
      if (!opts?.publication) {
        details.publicationContext =
          'no publication — Image Format/Size FAIL until publication preflight or sampleImageUrl';
      }
    }

    const publication = opts?.publication;
    const approvalSnapshot: CheckResult =
      publication?.approvalSnapshot ?? 'FAIL';
    const caption: CheckResult = publication?.caption ?? 'FAIL';
    const aiGeneratedLabel: CheckResult =
      publication?.aiGeneratedLabel ?? 'FAIL';

    const duplicateProtection: CheckResult = 'PASS';
    details.duplicateProtection =
      'CAS status + approval fingerprint + one-time confirmation token + media_publish no-retry';

    const checks: InstagramPreflightChecklist = {
      instagramAccount,
      professionalAccount,
      businessAccountId,
      accessToken,
      requiredPermissions,
      publicHttpsImageUrl,
      imageFormat,
      imageSize,
      approvalSnapshot,
      caption,
      aiGeneratedLabel,
      duplicateProtection,
    };

    const graphMediaCalls = this.client.mediaCallCount - mediaBefore;
    const graphMediaPublishCalls =
      this.client.mediaPublishCallCount - publishBefore;
    const graphReadOnlyCalls = this.client.callCount - totalBefore;

    if (graphMediaCalls !== 0 || graphMediaPublishCalls !== 0) {
      this.logger.error(
        `Invariant broken: media=${graphMediaCalls} media_publish=${graphMediaPublishCalls}`,
      );
    }

    const gatesReady = publisher === 'graph' && allowReal;
    const ready =
      gatesReady &&
      allChecksPass(checks) &&
      graphMediaCalls === 0 &&
      graphMediaPublishCalls === 0;

    if (!gatesReady) {
      details.publishGates =
        'READY_FOR_REAL_PUBLISH also needs INSTAGRAM_PUBLISHER=graph AND INSTAGRAM_ALLOW_REAL_PUBLISH=true';
    }

    const reportText = formatInstagramPreflightReport({
      checks,
      graphMediaCalls,
      graphMediaPublishCalls,
      readyForRealPublish: ready,
    });
    const connectionPanelText = formatInstagramConnectionPanel({
      checks,
      readyForTestPublish: ready,
    });

    const connected =
      instagramAccount === 'PASS' &&
      accessToken === 'PASS' &&
      businessAccountId === 'PASS';

    return {
      checks,
      details,
      storage,
      liveMetaCalled,
      imageProbePerformed,
      graphReadOnlyCalls,
      graphMediaCalls,
      graphMediaPublishCalls,
      readyForRealPublish: ready,
      readyForTestPublish: ready,
      reportText,
      connectionPanelText,
      requiredPermissionsExpected: [
        ...FACEBOOK_LOGIN_SCOPES,
        'pages_read_engagement (FB Login path)',
        ...INSTAGRAM_LOGIN_SCOPES,
      ],
      metaConfig: {
        publisher,
        allowRealPublish: allowReal,
        accessTokenConfigured: Boolean(token),
        businessAccountIdConfigured: Boolean(accountId),
        appIdConfigured: Boolean(appId),
        appSecretConfigured: Boolean(appSecret),
        connected,
      },
    };
  }

  assessStorage(): StoragePreflightStatus {
    const driver = (
      this.config.get<string>('storage.driver') ?? 'local'
    ).toLowerCase();
    const publicBase = (
      this.config.get<string>('storage.publicBaseUrl') ?? ''
    ).trim();
    const s3Public = (
      this.config.get<string>('storage.s3.publicBaseUrl') ?? ''
    ).trim();
    const effective =
      driver === 's3' && s3Public ? s3Public : publicBase;
    let host = '(unset)';
    let isHttps = false;
    try {
      const u = new URL(effective);
      host = u.host || '(unset)';
      isHttps = u.protocol === 'https:';
    } catch {
      host = '(invalid)';
    }

    const endpoint = this.config.get<string>('storage.s3.endpoint');
    const bucket = this.config.get<string>('storage.s3.bucket');
    const accessKey = this.config.get<string>('storage.s3.accessKeyId');
    const secretKey = this.config.get<string>('storage.s3.secretAccessKey');
    const s3Configured = Boolean(
      endpoint && bucket && accessKey && secretKey && (s3Public || publicBase),
    );
    const s3UploadComplete = false;
    const incomplete: string[] = [];
    const notes: string[] = [];
    const tunnelModeHint =
      driver === 'local' && isHttps && !host.includes('localhost');

    if (driver === 'local') {
      notes.push('Local storage OK for development / Mock publish');
      notes.push(
        'Dev Instagram test: keep local files; set STORAGE_PUBLIC_BASE_URL to Cloudflare Tunnel (or similar) HTTPS origin — not Production storage',
      );
      if (!isHttps) {
        incomplete.push(
          'STORAGE_PUBLIC_BASE_URL must be https:// (tunnel/CDN) for real Graph image_url',
        );
      } else if (tunnelModeHint) {
        notes.push(
          'HTTPS tunnel-style public base detected — suitable for preflight probe, not a production CDN',
        );
      }
    }
    if (driver === 's3') {
      incomplete.push(
        'S3/R2 PUT uses non-SigV4 Bearer stub — production upload NOT COMPLETE',
      );
      if (!s3Configured) {
        incomplete.push(
          'S3_ENDPOINT / S3_BUCKET / S3_ACCESS_KEY_ID / S3_SECRET_ACCESS_KEY / S3_PUBLIC_BASE_URL incomplete',
        );
      } else {
        notes.push(
          'S3 env present but upload path incomplete — use pre-mirrored public objects or finish SigV4 SDK before production publish',
        );
      }
    } else {
      incomplete.push(
        'Production recommendation: STORAGE_DRIVER=s3|r2 + HTTPS CDN — upload implementation incomplete',
      );
    }

    return {
      driver,
      publicBaseUrlHost: host,
      publicBaseIsHttps: isHttps,
      localAllowedForDev: driver === 'local',
      tunnelModeHint,
      s3Configured,
      s3UploadComplete,
      incomplete,
      notes,
    };
  }

  private async fetchIgUser(
    igUserId: string,
    token: string,
  ): Promise<{
    id?: string;
    username?: string;
    account_type?: string;
    name?: string;
  }> {
    const url = this.graphUrl(`${igUserId}`, {
      fields: 'id,username,name,account_type',
      access_token: token,
    });
    const res = await this.client.readOnlyGet(url, {
      label: 'ig_user',
    });
    return {
      id: typeof res.json.id === 'string' ? res.json.id : undefined,
      username:
        typeof res.json.username === 'string' ? res.json.username : undefined,
      account_type:
        typeof res.json.account_type === 'string'
          ? res.json.account_type
          : undefined,
      name: typeof res.json.name === 'string' ? res.json.name : undefined,
    };
  }

  private async fetchPublishingLimit(
    igUserId: string,
    token: string,
  ): Promise<void> {
    const url = this.graphUrl(`${igUserId}/content_publishing_limit`, {
      fields: 'config,quota_usage',
      access_token: token,
    });
    await this.client.readOnlyGet(url, {
      label: 'content_publishing_limit',
    });
  }

  private async debugTokenScopes(
    userToken: string,
    appId: string,
    appSecret: string,
  ): Promise<string[]> {
    const appToken = `${appId}|${appSecret}`;
    const url = this.graphUrl('debug_token', {
      input_token: userToken,
      access_token: appToken,
    });
    const res = await this.client.readOnlyGet(url, { label: 'debug_token' });
    const data = res.json.data as Record<string, unknown> | undefined;
    if (!data) return [];
    if (data.is_valid === false) {
      throw new InstagramGraphApiError('Access token is_valid=false', 401);
    }
    const scopes = data.scopes;
    if (Array.isArray(scopes)) {
      return scopes.filter((s): s is string => typeof s === 'string');
    }
    return [];
  }

  private scopesSatisfyPublish(scopes: string[]): boolean {
    const set = new Set(scopes.map((s) => s.toLowerCase()));
    const fb =
      set.has('instagram_basic') && set.has('instagram_content_publish');
    const igLogin =
      set.has('instagram_business_basic') &&
      set.has('instagram_business_content_publish');
    const publishOnly =
      set.has('instagram_content_publish') ||
      set.has('instagram_business_content_publish');
    return fb || igLogin || publishOnly;
  }

  private graphUrl(path: string, params: Record<string, string>): string {
    const version =
      this.config.get<string>('instagram.graphApiVersion') ?? 'v21.0';
    const base =
      this.config.get<string>('instagram.graphBaseUrl') ??
      'https://graph.facebook.com';
    const u = new URL(
      `${base.replace(/\/$/, '')}/${version}/${path.replace(/^\//, '')}`,
    );
    for (const [k, v] of Object.entries(params)) {
      u.searchParams.set(k, v);
    }
    return u.toString();
  }

  private safeErr(err: unknown): string {
    if (err instanceof InstagramGraphApiError) {
      return `Graph error HTTP ${err.status}: ${err.message}`.slice(0, 200);
    }
    if (err instanceof Error) {
      return err.message
        .replace(/access_token=[^&\s]+/gi, 'access_token=[REDACTED]')
        .slice(0, 200);
    }
    return 'unknown error';
  }
}
