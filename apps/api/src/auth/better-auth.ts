import { betterAuth } from 'better-auth';
import { drizzleAdapter } from 'better-auth/adapters/drizzle';
import type { Database } from '@smart-attendance/db';
import * as schema from '@smart-attendance/db';

let authInstance: ReturnType<typeof betterAuth> | null = null;

export function createAuthInstance(db: Database) {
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
    emailAndPassword: {
      enabled: true,
    },
    session: {
      expiresIn: 60 * 60 * 24 * 7, // 7 days in seconds
      updateAge: 60 * 60 * 24, // 1 day in seconds
    },
    user: {
      additionalFields: {
        role: {
          type: 'string',
          required: false,
        },
        branchId: {
          type: 'string',
          required: false,
        },
        employeeCode: {
          type: 'string',
          required: false,
        },
        status: {
          type: 'string',
          required: false,
        },
      },
    },
  });

  return authInstance;
}

export type AuthInstance = ReturnType<typeof createAuthInstance>;
