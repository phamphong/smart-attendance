import type { Provider } from '@nestjs/common';
import { createDb } from '@smart-attendance/db';

export const DATABASE_TOKEN = 'DATABASE_CONNECTION';

export const databaseProviders: Provider[] = [
  {
    provide: DATABASE_TOKEN,
    useFactory: () => {
      const url = process.env.DATABASE_URL;
      if (!url) throw new Error('DATABASE_URL is not set');
      return createDb(url);
    },
  },
];
