import { ForbiddenException } from '@nestjs/common';
import configuration from './configuration';

describe('Phase 9 production gates', () => {
  it('AUTO_PUBLISH stays hard-disabled even if env true', () => {
    process.env.AUTO_PUBLISH_ENABLED = 'true';
    expect(configuration().flags.autoPublishEnabled).toBe(false);
  });

  it('INSTAGRAM_ALLOW_REAL_PUBLISH defaults false', () => {
    delete process.env.INSTAGRAM_ALLOW_REAL_PUBLISH;
    expect(configuration().instagram.allowRealPublish).toBe(false);
  });

  it('INSTAGRAM_PUBLISHER defaults mock', () => {
    delete process.env.INSTAGRAM_PUBLISHER;
    expect(configuration().instagram.publisher).toBe('mock');
  });

  it('ForbiddenException shape documents real-publish lock code', () => {
    const err = new ForbiddenException({
      error: 'INSTAGRAM_REAL_PUBLISH_LOCKED',
      instagramApiCalls: 0,
    });
    expect(err.getResponse()).toMatchObject({
      error: 'INSTAGRAM_REAL_PUBLISH_LOCKED',
      instagramApiCalls: 0,
    });
  });
});
