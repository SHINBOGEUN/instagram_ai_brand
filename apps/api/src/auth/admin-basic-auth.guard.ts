import {
  CanActivate,
  ExecutionContext,
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';

/**
 * Admin gate for publication + cost-bearing mutating APIs.
 * Never logs credentials. Production requires ADMIN_BASIC_PASSWORD.
 */
@Injectable()
export class AdminBasicAuthGuard implements CanActivate {
  constructor(private readonly config: ConfigService) {}

  canActivate(context: ExecutionContext): boolean {
    const req = context.switchToHttp().getRequest<{
      headers: Record<string, string | undefined>;
      body?: { actor?: string };
    }>();

    const expectedUser =
      this.config.get<string>('admin.basicUser') ??
      process.env.ADMIN_BASIC_USER ??
      'admin';
    const expectedPass =
      this.config.get<string>('admin.basicPassword') ??
      process.env.ADMIN_BASIC_PASSWORD ??
      '';

    const nodeEnv = this.config.get<string>('nodeEnv') ?? 'development';
    const requireAuth =
      this.config.get<boolean>('admin.requireAuth') === true ||
      nodeEnv === 'production';

    if (!expectedPass) {
      if (requireAuth) {
        throw new UnauthorizedException(
          'Admin credentials are required (set ADMIN_BASIC_PASSWORD)',
        );
      }
      // Local development only when password unset
      req.body = { ...(req.body ?? {}), actor: req.body?.actor || expectedUser };
      return true;
    }

    const adminKey = req.headers['x-admin-key'];
    if (adminKey && adminKey === expectedPass) {
      req.body = { ...(req.body ?? {}), actor: req.body?.actor || expectedUser };
      return true;
    }

    const auth = req.headers.authorization;
    if (auth?.startsWith('Basic ')) {
      const decoded = Buffer.from(auth.slice(6), 'base64').toString('utf8');
      const sep = decoded.indexOf(':');
      const user = sep >= 0 ? decoded.slice(0, sep) : '';
      const pass = sep >= 0 ? decoded.slice(sep + 1) : '';
      if (user === expectedUser && pass === expectedPass) {
        req.body = { ...(req.body ?? {}), actor: user };
        return true;
      }
    }

    throw new UnauthorizedException('Admin authentication required');
  }
}
