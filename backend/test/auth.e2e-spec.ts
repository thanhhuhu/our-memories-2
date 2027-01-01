import { randomUUID } from 'node:crypto';
import {
  type INestApplication,
  StandardSchemaValidationPipe,
} from '@nestjs/common';
import { getDrizzleToken } from '@nestjs/drizzle';
import { PasswordHasher } from '@nestjs/authentication';
import { Test } from '@nestjs/testing';
import { hash } from 'bcryptjs';
import { eq } from 'drizzle-orm';
import type { NodePgDatabase } from 'drizzle-orm/node-postgres';
import request from 'supertest';
import { App } from 'supertest/types.js';
import { AppModule } from '../src/app.module.js';
import { users } from '../src/db/schema.js';

// Needs the database running. Creates one temporary user and deletes only that one.
// Login allows 5 tries per minute: this file makes 4.
describe('Auth (e2e)', () => {
  const email = `e2e-${randomUUID()}@example.test`;
  const password = randomUUID();
  let app: INestApplication<App>;
  let db: NodePgDatabase;
  let userId: string | undefined;

  const login = (body: object) =>
    request(app.getHttpServer()).post('/auth/login').send(body);
  const storedHash = async () => {
    const [row] = await db.select().from(users).where(eq(users.email, email));
    return row.passwordHash;
  };

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({
      imports: [AppModule],
    }).compile();
    app = moduleRef.createNestApplication();
    app.useGlobalPipes(new StandardSchemaValidationPipe());
    await app.init();
    db = app.get<NodePgDatabase>(getDrizzleToken(), { strict: false });
    const passwordHash = await app
      .get(PasswordHasher, { strict: false })
      .hash(password);
    const [row] = await db
      .insert(users)
      .values({ email, passwordHash, name: 'E2E' })
      .returning();
    userId = row.id;
  }, 30_000);

  afterAll(async () => {
    if (userId) await db.delete(users).where(eq(users.id, userId));
    await app?.close();
  });

  it('logs in, and the token opens /auth/me', async () => {
    const res = await login({ email: email.toUpperCase(), password }).expect(
      200,
    );
    expect(res.body.accessToken).toEqual(expect.any(String));
    expect(res.body.user).toMatchObject({ id: userId, email });
    expect(res.body.user).not.toHaveProperty('passwordHash');

    const me = await request(app.getHttpServer())
      .get('/auth/me')
      .set('Authorization', `Bearer ${res.body.accessToken}`)
      .expect(200);
    expect(me.body).toMatchObject({ id: userId, email });
    expect(me.body).not.toHaveProperty('passwordHash');
    expect(me.body).not.toHaveProperty('tokenVersion');
  });

  it('refuses a wrong password', async () => {
    await login({ email, password: 'wrong' }).expect(401);
  });

  it('refuses /auth/me without a token', async () => {
    await request(app.getHttpServer()).get('/auth/me').expect(401);
  });

  it('replaces a bcrypt hash after login, and the new hash works', async () => {
    await db
      .update(users)
      .set({ passwordHash: await hash(password, 10) })
      .where(eq(users.email, email));
    await login({ email, password }).expect(200);
    expect(await storedHash()).not.toMatch(/^\$2/);
    await login({ email, password }).expect(200);
  });
});
