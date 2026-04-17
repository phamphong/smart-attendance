import { describe, it, expect, vi, beforeEach } from 'vitest';
import { ExecutionContext, UnauthorizedException } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { AuthGuard, IS_PUBLIC_KEY } from './auth.guard';

// Mock better-auth/node
vi.mock('better-auth/node', () => ({
  fromNodeHeaders: (headers: Record<string, unknown>) => headers,
}));

function createMockExecutionContext(
  overrides: {
    isPublic?: boolean;
  },
  requestObj?: Record<string, unknown>,
): ExecutionContext {
  const request = requestObj ?? {
    headers: { cookie: 'test-cookie' },
    user: undefined,
    session: undefined,
  };

  return {
    getHandler: vi.fn().mockReturnValue({}),
    getClass: vi.fn().mockReturnValue({}),
    switchToHttp: vi.fn().mockReturnValue({
      getRequest: vi.fn().mockReturnValue(request),
    }),
  } as unknown as ExecutionContext;
}

function createMockAuthService(sessionData: unknown) {
  return {
    getAuthInstance: vi.fn().mockReturnValue({
      api: {
        getSession: vi.fn().mockResolvedValue(sessionData),
      },
    }),
  };
}

function createMockReflector(isPublic: boolean) {
  return {
    getAllAndOverride: vi.fn().mockImplementation((key: string) => {
      if (key === IS_PUBLIC_KEY) return isPublic;
      return undefined;
    }),
  } as unknown as Reflector;
}

describe('AuthGuard', () => {
  describe('public routes', () => {
    it('should allow access to public routes without auth', async () => {
      const authService = createMockAuthService(null);
      const reflector = createMockReflector(true);
      const guard = new AuthGuard(authService as never, reflector);

      const ctx = createMockExecutionContext({ isPublic: true });
      const result = await guard.canActivate(ctx as ExecutionContext);

      expect(result).toBe(true);
      // getSession should NOT be called for public routes
      expect(authService.getAuthInstance).not.toHaveBeenCalled();
    });
  });

  describe('protected routes', () => {
    it('should throw UnauthorizedException when no session', async () => {
      const authService = createMockAuthService(null);
      const reflector = createMockReflector(false);
      const guard = new AuthGuard(authService as never, reflector);

      const ctx = createMockExecutionContext({ isPublic: false });

      await expect(guard.canActivate(ctx as ExecutionContext)).rejects.toThrow(UnauthorizedException);
    });

    it('should set user and session on request when valid session', async () => {
      const mockUser = { id: 'user-1', email: 'test@example.com', name: 'Test User' };
      const mockSession = { id: 'session-1', userId: 'user-1', expiresAt: new Date() };
      const authService = createMockAuthService({ user: mockUser, session: mockSession });
      const reflector = createMockReflector(false);
      const guard = new AuthGuard(authService as never, reflector);

      const request = {
        headers: { cookie: 'session=valid-token' },
        user: undefined as unknown,
        session: undefined as unknown,
      };
      const ctx = createMockExecutionContext({ isPublic: false }, request);

      const result = await guard.canActivate(ctx as ExecutionContext);

      expect(result).toBe(true);
      expect(request.user).toEqual(mockUser);
      expect(request.session).toEqual(mockSession);
    });

    it('should call getSession with request headers', async () => {
      const mockUser = { id: 'user-2', email: 'auth@example.com', name: 'Auth User' };
      const mockSession = { id: 'session-2', userId: 'user-2', expiresAt: new Date() };
      const authService = createMockAuthService({ user: mockUser, session: mockSession });
      const reflector = createMockReflector(false);
      const guard = new AuthGuard(authService as never, reflector);

      const request = {
        headers: { cookie: 'better_auth.session_token=abc123' },
        user: undefined,
        session: undefined,
      };
      const ctx = createMockExecutionContext({ isPublic: false }, request);

      await guard.canActivate(ctx as ExecutionContext);

      const authInstance = authService.getAuthInstance();
      expect(authInstance.api.getSession).toHaveBeenCalledWith({
        headers: expect.objectContaining({ cookie: 'better_auth.session_token=abc123' }),
      });
    });
  });
});
