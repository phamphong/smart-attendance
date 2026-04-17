import { Global, Module } from '@nestjs/common';
import { databaseProviders, DATABASE_TOKEN } from './database.providers';

@Global()
@Module({
  providers: [...databaseProviders],
  exports: [DATABASE_TOKEN],
})
export class DatabaseModule {}
