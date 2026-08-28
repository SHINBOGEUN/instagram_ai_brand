import { UnauthorizedException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { AdminBasicAuthGuard } from './admin-basic-auth.guard';

function makeContext(
  headers: Record<string, string | undefined>,
  body: Record<string, unknown> = {},
) {
  const req = { headers, body };
  return {
    switchToHttp: () => ({
      getRequest: () => req,
    }),
    __req: req,
  };
}

describe('AdminBasicAuthGuard', () => {
  it('rejects when password configured and no credentials', () => {
    const guard = new AdminBasicAuthGuard({
      get: (k: string) => {
        if (k === 'admin.basicUser') return 'admin';
        if (k === 'admin.basicPassword') return 'secret';
        if (k === 'nodeEnv') return 'production';
        return undefined;
      },
    } as ConfigService);
    const ctx = makeContext({});
    expect(() => guard.canActivate(ctx as never)).toThrow(UnauthorizedException);
  });

  it('rejects empty password in production', () => {
    const guard = new AdminBasicAuthGuard({
      get: (k: string) => {
        if (k === 'admin.basicUser') return 'admin';
        if (k === 'admin.basicPassword') return '';
        if (k === 'nodeEnv') return 'production';
        return undefined;
      },
    } as ConfigService);
    expect(() => guard.canActivate(makeContext({}) as never)).toThrow(
      UnauthorizedException,
    );
  });

  it('accepts x-admin-key matching password', () => {
    const guard = new AdminBasicAuthGuard({
      get: (k: string) => {
        if (k === 'admin.basicUser') return 'admin';
        if (k === 'admin.basicPassword') return 'secret';
        return undefined;
      },
    } as ConfigService);
    const ctx = makeContext({ 'x-admin-key': 'secret' });
    expect(guard.canActivate(ctx as never)).toBe(true);
  });

  it('accepts Basic auth', () => {
    const guard = new AdminBasicAuthGuard({
      get: (k: string) => {
        if (k === 'admin.basicUser') return 'admin';
        if (k === 'admin.basicPassword') return 'secret';
        return undefined;
      },
    } as ConfigService);
    const token = Buffer.from('admin:secret').toString('base64');
    const ctx = makeContext({ authorization: `Basic ${token}` });
    expect(guard.canActivate(ctx as never)).toBe(true);
  });

  it('rejects wrong password (non-admin blocked)', () => {
    const guard = new AdminBasicAuthGuard({
      get: (k: string) => {
        if (k === 'admin.basicUser') return 'admin';
        if (k === 'admin.basicPassword') return 'secret';
        if (k === 'nodeEnv') return 'production';
        return undefined;
      },
    } as ConfigService);
    const token = Buffer.from('user:wrong').toString('base64');
    const ctx = makeContext({ authorization: `Basic ${token}` });
    expect(() => guard.canActivate(ctx as never)).toThrow(UnauthorizedException);
  });
});
