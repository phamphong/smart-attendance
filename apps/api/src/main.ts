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

  const corsOrigins = process.env.CORS_ORIGINS
    ? process.env.CORS_ORIGINS.split(',').map((s) => s.trim()).filter(Boolean)
    : [
        'http://localhost:5173', // admin (rsbuild)
        'http://localhost:8081', // expo web
        'http://localhost:8082', // expo web (fallback)
        'http://localhost:19006', // expo web legacy
      ];

  app.enableCors({
    origin: corsOrigins,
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
