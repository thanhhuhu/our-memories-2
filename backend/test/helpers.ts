import { randomUUID } from 'node:crypto';
import {
  type INestApplication,
  StandardSchemaValidationPipe,
} from '@nestjs/common';
import { TokenService } from '@nestjs/authentication';
import { getDrizzleToken } from '@nestjs/drizzle';
import { Test, type TestingModuleBuilder } from '@nestjs/testing';
import { inArray } from 'drizzle-orm';
import type { NodePgDatabase } from 'drizzle-orm/node-postgres';
import request from 'supertest';
import { App } from 'supertest/types.js';
import { AppModule } from '../src/app.module.js';
import { UsersService } from '../src/auth/users.service.js';
import { bucketItems, chapters, users } from '../src/db/schema.js';

type Method = 'get' | 'post' | 'put' | 'patch' | 'delete';

/** The real app on the local database, with two temporary people. `close()` removes only what they made. */
export async function startApp(
  customize: (builder: TestingModuleBuilder) => TestingModuleBuilder = (b) => b,
) {
  const moduleRef = await customize(
    Test.createTestingModule({ imports: [AppModule] }),
  ).compile();
  const app: INestApplication<App> = moduleRef.createNestApplication();
  app.useGlobalPipes(new StandardSchemaValidationPipe());
  await app.init();

  const db = app.get<NodePgDatabase>(getDrizzleToken(), { strict: false });
  const { host } = new URL(process.env.DATABASE_URL ?? '');
  if (!/^(localhost|127\.0\.0\.1)(:|$)/.test(host))
    throw new Error('e2e tests only run on a local database');

  const people = await db
    .insert(users)
    .values(
      ['a', 'b'].map((n) => ({
        email: `e2e-${n}-${randomUUID()}@example.test`,
        passwordHash: 'x',
        name: n,
      })),
    )
    .returning();
  const ids = people.map((p) => p.id);
  const person = async (id: string) => {
    const { accessToken } = await app
      .get(TokenService, { strict: false })
      .issue(id, { method: 'password' });
    const call = (method: Method, url: string) =>
      request(app.getHttpServer())
        [method](url)
        .set('Authorization', `Bearer ${accessToken}`);
    return { id, call, token: accessToken };
  };

  return {
    app,
    db,
    anon: (method: Method, url: string) =>
      request(app.getHttpServer())[method](url),
    a: await person(ids[0]),
    b: await person(ids[1]),
    revokeTokens: (id: string) =>
      app.get(UsersService, { strict: false }).setPasswordHash(id, 'x'),
    async close() {
      // Shared rows survive their author (created_by becomes null), so delete them first.
      await db.delete(chapters).where(inArray(chapters.createdBy, ids));
      await db.delete(bucketItems).where(inArray(bucketItems.createdBy, ids));
      await db.delete(users).where(inArray(users.id, ids));
      await app.close();
    },
  };
}
export type TestApp = Awaited<ReturnType<typeof startApp>>;
