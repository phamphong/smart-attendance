import { Inject, Injectable, OnModuleInit } from '@nestjs/common';
import { DATABASE_TOKEN } from '../database/database.providers';
import type { Database } from '@smart-attendance/db';
import { createAuthInstance, type AuthInstance } from './better-auth';
import { fromNodeHeaders } from 'better-auth/node';
import type { FastifyRequest } from 'fastify';

@Injectable()
export class AuthService implements OnModuleInit {
  private auth!: AuthInstance;

  constructor(
    @Inject(DATABASE_TOKEN) private readonly db: Database,
  ) {}

  onModuleInit() {
    this.auth = createAuthInstance(this.db);
  }

  getAuthInstance(): AuthInstance {
    return this.auth;
  }

  async handleAuthRequest(request: FastifyRequest): Promise<Response> {
    const url = new URL(
      request.url,
      `http://${request.headers.host ?? 'localhost'}`,
    );

    const headers = fromNodeHeaders(request.headers);

    const webRequest = new Request(url.toString(), {
      method: request.method,
      headers,
      ...(request.body
        ? { body: JSON.stringify(request.body) }
        : {}),
    });

    if (!this.auth) {
      throw new Error('Auth service not initialized');
    }
    return this.auth.handler(webRequest);
  }
}
