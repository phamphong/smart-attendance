import {
  CanActivate,
  ExecutionContext,
  Inject,
  Injectable,
  SetMetadata,
  UnauthorizedException,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import type { FastifyRequest } from 'fastify';
import { fromNodeHeaders } from 'better-auth/node';
import { AuthService } from '../../auth/auth.service';

export const IS_PUBLIC_KEY = 'isPublic';
export const Public = () => SetMetadata(IS_PUBLIC_KEY, true);

@Injectable()
export class AuthGuard implements CanActivate {
  constructor(
    @Inject(AuthService) private readonly authService: AuthService,
    @Inject(Reflector) private readonly reflector: Reflector,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    // 1. Check if route is @Public → return true
    const isPublic = this.reflector.getAllAndOverride<boolean>(IS_PUBLIC_KEY, [
      context.getHandler(),
      context.getClass(),
    ]);
    if (isPublic) return true;

    // 2. Extract headers from request
    const request = context
      .switchToHttp()
      .getRequest<FastifyRequest & { user?: unknown; session?: unknown }>();

    const headers = fromNodeHeaders(request.headers);

    // 3. Call auth.api.getSession({ headers })
    const auth = this.authService.getAuthInstance();
    if (!auth) {
      throw new UnauthorizedException('Auth service not initialized');
    }
    const sessionData = await auth.api.getSession({ headers });

    // 4. If no session → throw UnauthorizedException
    if (!sessionData) {
      throw new UnauthorizedException('No valid session');
    }

    // 5. Set request.user and request.session
    request.user = sessionData.user;
    request.session = sessionData.session;

    // 6. Return true
    return true;
  }
}
