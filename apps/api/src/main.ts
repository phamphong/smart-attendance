import 'reflect-metadata';
import * as dotenv from 'dotenv';
import { resolve } from 'path';

// Load root .env (monorepo root, 2 levels up from apps/api)
dotenv.config({ path: resolve(__dirname, '../../../.env') });

import { NestFactory } from '@nestjs/core';
import { FastifyAdapter, NestFastifyApplication } from '@nestjs/platform-fastify';
import { AppModule } from './app.module';
import { GlobalExceptionFilter } from './common/filters/http-exception.filter';

async function bootstrap() {
  const app = await NestFactory.create<NestFastifyApplication>(
    AppModule,
    new FastifyAdapter(),
  );

  const explicitOrigins = process.env.CORS_ORIGINS
    ? process.env.CORS_ORIGINS.split(',').map((s) => s.trim()).filter(Boolean)
    : [
        'http://localhost:5173', // admin (rsbuild)
        'http://localhost:8081', // expo web
        'http://localhost:8082', // expo web (fallback)
        'http://localhost:19006', // expo web legacy
      ];

  const isDev = process.env.NODE_ENV !== 'production';

  app.enableCors({
    origin: (origin, cb) => {
      // Allow non-browser clients (mobile, curl) — no Origin header.
      if (!origin) return cb(null, true);
      if (explicitOrigins.includes(origin)) return cb(null, true);
      // Native mobile clients use custom schemes (smart-attendance://, exp://).
      // These come from React Native fetch, never from a browser, so CORS
      // enforcement doesn't really apply — just accept them.
      if (/^(smart-attendance|exp):\/\//.test(origin)) {
        return cb(null, true);
      }
      // In dev, accept any LAN IP (e.g. http://192.168.x.x:PORT) so Expo Go
      // on a physical device can reach the API over WiFi.
      if (
        isDev &&
        /^https?:\/\/(localhost|127\.0\.0\.1|10\.|172\.(1[6-9]|2\d|3[01])\.|192\.168\.)/.test(
          origin,
        )
      ) {
        return cb(null, true);
      }
      return cb(new Error(`Origin ${origin} not allowed by CORS`), false);
    },
    credentials: true,
  });
  app.useGlobalFilters(new GlobalExceptionFilter());

  const port = process.env.API_PORT
    ? parseInt(process.env.API_PORT, 10)
    : process.env.PORT
      ? parseInt(process.env.PORT, 10)
      : 3000;
  await app.listen(port, '0.0.0.0');
  console.log(`Application is running on port ${port}`);
}

bootstrap();
