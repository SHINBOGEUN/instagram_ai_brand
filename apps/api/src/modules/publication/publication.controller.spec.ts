import { INestApplication, UnauthorizedException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Test } from '@nestjs/testing';
import { AdminBasicAuthGuard } from '../../auth/admin-basic-auth.guard';
import { PublicationController } from './publication.controller';
import { PublicationService } from './publication.service';

describe('PublicationController auth (Phase 8)', () => {
  let app: INestApplication;
  const publications = {
    findAll: jest.fn().mockResolvedValue([]),
    findOne: jest.fn(),
    publish: jest.fn(),
  };

  beforeEach(async () => {
    const moduleRef = await Test.createTestingModule({
      controllers: [PublicationController],
      providers: [
        { provide: PublicationService, useValue: publications },
        {
          provide: ConfigService,
          useValue: {
            get: (k: string) => {
              if (k === 'admin.basicUser') return 'admin';
              if (k === 'admin.basicPassword') return 'secret';
              if (k === 'nodeEnv') return 'production';
              return undefined;
            },
          },
        },
        AdminBasicAuthGuard,
      ],
    }).compile();

    app = moduleRef.createNestApplication();
    await app.init();
  });

  afterEach(async () => {
    await app.close();
  });

  it('anonymous GET /publications is blocked by guard', () => {
    const guard = app.get(AdminBasicAuthGuard);
    const ctx = {
      switchToHttp: () => ({
        getRequest: () => ({ headers: {}, body: {} }),
      }),
    };
    expect(() => guard.canActivate(ctx as never)).toThrow(UnauthorizedException);
  });

  it('unauthorized publish blocked', () => {
    const guard = app.get(AdminBasicAuthGuard);
    const ctx = {
      switchToHttp: () => ({
        getRequest: () => ({
          headers: { authorization: 'Basic ' + Buffer.from('a:b').toString('base64') },
          body: {},
        }),
      }),
    };
    expect(() => guard.canActivate(ctx as never)).toThrow(UnauthorizedException);
  });
});
