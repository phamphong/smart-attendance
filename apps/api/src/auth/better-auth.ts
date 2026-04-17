import { betterAuth } from 'better-auth';
import { bearer } from 'better-auth/plugins';
import { drizzleAdapter } from 'better-auth/adapters/drizzle';
import type { Database } from '@smart-attendance/db';
import * as schema from '@smart-attendance/db';

export type AuthInstance = ReturnType<typeof betterAuth>;

let authInstance: AuthInstance | null = null;

/**
 * Return the trusted-origins callback for better-auth. Using the function form
 * (instead of a static string[]) lets us accept any LAN IP in dev so Expo Go
 * on a physical device can sign in without pre-listing every host.
 */
function trustedOriginsCallback(request?: Request): string[] {
  const defaults = [
    'http://localhost:3000',
    'http://localhost:5173',
    'http://localhost:8081',
    'http://localhost:8082',
    'http://localhost:19006',
    // Mobile: custom URI scheme (native) + Expo Go dev schemes
    'smart-attendance://',
    'smart-attendance://*',
    'exp://',
    'exp://*',
    'exp://**',
  ];
  const fromEnv = process.env.BETTER_AUTH_TRUSTED_ORIGINS
    ? process.env.BETTER_AUTH_TRUSTED_ORIGINS.split(',')
        .map((s) => s.trim())
        .filter(Boolean)
    : [];

  const allowed = [...defaults, ...fromEnv];

  // In dev, echo the caller's Origin header back if it's a LAN IP, so we
  // implicitly trust the host Expo Go resolved for us.
  if (process.env.NODE_ENV !== 'production') {
    const origin =
      request?.headers.get('origin') ?? request?.headers.get('referer') ?? null;
    if (origin) {
      try {
        const { hostname, protocol } = new URL(origin);
        const isLan =
          hostname === 'localhost' ||
          hostname === '127.0.0.1' ||
          /^10\./.test(hostname) ||
          /^172\.(1[6-9]|2\d|3[01])\./.test(hostname) ||
          /^192\.168\./.test(hostname);
        if (isLan) {
          allowed.push(`${protocol}//${new URL(origin).host}`);
        }
      } catch {
        // ignore malformed origin
      }
    }
  }

  return allowed;
}

export function createAuthInstance(db: Database): AuthInstance {
  if (authInstance) return authInstance;

  authInstance = betterAuth({
    database: drizzleAdapter(db, {
      provider: 'pg',
      schema: {
        user: schema.user,
        session: schema.session,
        account: schema.account,
        verification: schema.verification,
      },
    }),
    baseURL: process.env.BETTER_AUTH_URL || 'http://localhost:3000',
    secret: process.env.BETTER_AUTH_SECRET,
    trustedOrigins: trustedOriginsCallback,
    emailAndPassword: {
      enabled: true,
    },
    session: {
      expiresIn: 60 * 60 * 24 * 7,
      updateAge: 60 * 60 * 24,
    },
    user: {
      additionalFields: {
        role: { type: 'string', required: false },
        branchId: { type: 'string', required: false },
        employeeCode: { type: 'string', required: false },
        status: { type: 'string', required: false },
      },
    },
    plugins: [bearer()],
  }) as unknown as AuthInstance;

  return authInstance;
}
