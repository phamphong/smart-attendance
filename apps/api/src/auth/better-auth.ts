import { betterAuth } from 'better-auth';
import { bearer } from 'better-auth/plugins';
import { drizzleAdapter } from 'better-auth/adapters/drizzle';
import type { Database } from '@smart-attendance/db';
import * as schema from '@smart-attendance/db';

export type AuthInstance = ReturnType<typeof betterAuth>;

let authInstance: AuthInstance | null = null;

function parseTrustedOrigins(): string[] {
  const defaults = [
    'http://localhost:3000',
    'http://localhost:5173',
    'http://localhost:8081',
    'http://localhost:8082',
    'http://localhost:19006',
    'smart-attendance://',
  ];
  const fromEnv = process.env.BETTER_AUTH_TRUSTED_ORIGINS
    ? process.env.BETTER_AUTH_TRUSTED_ORIGINS.split(',')
        .map((s) => s.trim())
        .filter(Boolean)
    : [];
  return Array.from(new Set([...defaults, ...fromEnv]));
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
    trustedOrigins: parseTrustedOrigins(),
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
