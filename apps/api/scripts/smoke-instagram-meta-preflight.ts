/**
 * Phase 12 — Meta connectivity preflight (read-only) + storage report.
 * Never calls Graph media / media_publish.
 * Never calls FLUX / Gemini / NewsAPI.
 *
 * Usage:
 *   npx ts-node -r tsconfig-paths/register scripts/smoke-instagram-meta-preflight.ts
 */
import { ConfigService } from '@nestjs/config';
import configuration from '../src/config/configuration';
import { TokenCryptoService } from '../src/security/token-crypto.service';
import { InstagramGraphClient } from '../src/modules/publication/instagram/instagram-graph.client';
import { MetaConnectivityService } from '../src/modules/publication/meta-connectivity.service';
import { PublicImageUrlPreflightService } from '../src/modules/publication/public-image-url-preflight.service';

async function main() {
  process.env.INSTAGRAM_ALLOW_REAL_PUBLISH =
    process.env.INSTAGRAM_ALLOW_REAL_PUBLISH ?? 'false';
  process.env.INSTAGRAM_PUBLISHER = process.env.INSTAGRAM_PUBLISHER ?? 'mock';

  const config = new ConfigService(configuration());
  const crypto = new TokenCryptoService(config);
  const client = new InstagramGraphClient();
  const images = new PublicImageUrlPreflightService(config);
  const meta = new MetaConnectivityService(config, crypto, client, images);

  const result = await meta.run();

  // eslint-disable-next-line no-console
  console.log(result.connectionPanelText);
  // eslint-disable-next-line no-console
  console.log('');
  // eslint-disable-next-line no-console
  console.log(result.reportText);
  // eslint-disable-next-line no-console
  console.log('');
  // eslint-disable-next-line no-console
  console.log('--- details (no secrets) ---');
  // eslint-disable-next-line no-console
  console.log(
    JSON.stringify(
      {
        metaConfig: result.metaConfig,
        storage: result.storage,
        liveMetaCalled: result.liveMetaCalled,
        imageProbePerformed: result.imageProbePerformed,
        graphReadOnlyCalls: result.graphReadOnlyCalls,
        graphMediaCalls: result.graphMediaCalls,
        graphMediaPublishCalls: result.graphMediaPublishCalls,
        details: result.details,
        requiredPermissionsExpected: result.requiredPermissionsExpected,
      },
      null,
      2,
    ),
  );
  // eslint-disable-next-line no-console
  console.log('');
  // eslint-disable-next-line no-console
  console.log(`Graph read-only calls: ${result.graphReadOnlyCalls}`);
  // eslint-disable-next-line no-console
  console.log(`Graph media calls: ${result.graphMediaCalls}`);
  // eslint-disable-next-line no-console
  console.log(`Graph media_publish calls: ${result.graphMediaPublishCalls}`);
  // eslint-disable-next-line no-console
  console.log('FLUX calls: 0');
  // eslint-disable-next-line no-console
  console.log('Gemini calls: 0');
  // eslint-disable-next-line no-console
  console.log('NewsAPI calls: 0');
  // eslint-disable-next-line no-console
  console.log('');
  // eslint-disable-next-line no-console
  console.log('ACTUAL INSTAGRAM PUBLISH: NOT EXECUTED');
  // eslint-disable-next-line no-console
  console.log(`MEDIA API CALLS: ${result.graphMediaCalls}`);
  // eslint-disable-next-line no-console
  console.log(`MEDIA_PUBLISH API CALLS: ${result.graphMediaPublishCalls}`);

  if (result.graphMediaCalls !== 0 || result.graphMediaPublishCalls !== 0) {
    process.exitCode = 2;
  }
}

main().catch((err) => {
  // eslint-disable-next-line no-console
  console.error(err instanceof Error ? err.message : err);
  process.exit(1);
});
