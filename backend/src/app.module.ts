import { Module } from '@nestjs/common';
import { ConfigModule, ConfigService } from '@nestjs/config';
import { DrizzleModule } from '@nestjs/drizzle';
import { ScheduleModule } from '@nestjs/schedule';
import { createObserveModule } from '@nestjs/observe';
import { drizzle } from 'drizzle-orm/node-postgres';
import { AuthModule } from './auth/auth.module.js';
import { BootstrapModule } from './bootstrap/bootstrap.module.js';
import { BucketModule } from './bucket/bucket.module.js';
import { ChangesModule } from './changes/changes.module.js';
import { ChaptersModule } from './chapters/chapters.module.js';
import { CommentsModule } from './comments/comments.module.js';
import * as schema from './db/schema.js';
import { EntriesModule } from './entries/entries.module.js';
import { HealthModule } from './health/health.module.js';
import { HeartsModule } from './hearts/hearts.module.js';
import { MembersModule } from './members/members.module.js';
import { MemoriesModule } from './memories/memories.module.js';
import { PhotosModule } from './photos/photos.module.js';
import { PushModule } from './push/push.module.js';
import { PushSubscriptionsModule } from './push-subscriptions/push-subscriptions.module.js';
import { RealtimeModule } from './realtime/realtime.module.js';
import { SnapsModule } from './snaps/snaps.module.js';

export const { ObserveModule, ObserveInstrument } = createObserveModule();

@Module({
  imports: [
    // Reads backend/.env into process.env and ConfigService.
    ConfigModule.forRoot({ isGlobal: true }),

    // PostgreSQL through Drizzle. Inject it anywhere with @InjectDrizzle().
    DrizzleModule.forRootAsync({
      inject: [ConfigService],
      useFactory: (config: ConfigService) => ({
        drizzle,
        connection: config.getOrThrow<string>('DATABASE_URL'),
        schema,
      }),
    }),

    // Optional monitoring (https://observe.nestjs.com). Sends nothing until
    // you run `npx @nestjs/observe link`, which writes the keys into .env.
    ObserveModule.forRoot({
      appKey: process.env.OBSERVE_APP_KEY ?? 'YOUR_APP_KEY',
      appSecret: process.env.OBSERVE_APP_SECRET ?? 'YOUR_APP_SECRET',
      serviceId: 'our-memories-api',
    }),

    ScheduleModule.forRoot(),
    ChangesModule,
    HealthModule,
    AuthModule,
    ChaptersModule,
    MemoriesModule,
    PhotosModule,
    MembersModule,
    EntriesModule,
    CommentsModule,
    HeartsModule,
    BucketModule,
    SnapsModule,
    PushSubscriptionsModule,
    PushModule,
    RealtimeModule,
    BootstrapModule,
  ],
})
export class AppModule {}
