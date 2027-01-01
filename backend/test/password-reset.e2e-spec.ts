import { eq } from 'drizzle-orm';
import { PasswordResetService } from '@nestjs/authentication';
import { emailTokens, users } from '../src/db/schema.js';
import { MailService } from '../src/mail/mail.service.js';
import { startApp, type TestApp } from './helpers.js';

describe('Forgot password (e2e)', () => {
  let t: TestApp;
  let email: string;
  const mails: { to: string; url: string }[] = [];
  const mail = {
    sendPasswordReset: (to: string, url: string) => {
      mails.push({ to, url });
      return Promise.resolve();
    },
  };
  const forgot = (address: string) =>
    t.anon('post', '/auth/forgot-password').send({ email: address });
  const reset = (token: string, newPassword: string) =>
    t.anon('post', '/auth/reset-password').send({ token, newPassword });
  const tokenOf = ({ url }: { url: string }) =>
    new URL(url).searchParams.get('token')!;
  const linkFor = async () => {
    const before = mails.length;
    await forgot(email).expect(204);
    await vi.waitFor(() => expect(mails.length).toBe(before + 1), {
      timeout: 3000,
    });
    return tokenOf(mails[before]);
  };

  beforeAll(async () => {
    t = await startApp((builder) =>
      builder.overrideProvider(MailService).useValue(mail),
    );
    [{ email }] = await t.db
      .select({ email: users.email })
      .from(users)
      .where(eq(users.id, t.a.id));
  }, 30_000);
  afterAll(() => t?.close());

  it('answers the same for an unknown email, and sends nothing', async () => {
    await forgot('nobody@example.test').expect(204);
    await new Promise((resolve) => setTimeout(resolve, 200));
    expect(mails).toEqual([]);
  });

  it('a link sets the password once, signs in, and signs out everything else', async () => {
    const [first, second] = [await linkFor(), await linkFor()];
    expect(mails[0].to).toBe(email);
    expect(new URL(mails[0].url).pathname).toBe('/reset-password');
    const stored = await t.db
      .select()
      .from(emailTokens)
      .where(eq(emailTokens.userId, t.a.id));
    expect(stored).toHaveLength(2);
    expect(JSON.stringify(stored)).not.toContain(first);

    await reset(first, 'short').expect(400); // refused, the link still works
    const res = await reset(first, 'a-new-password').expect(200);
    expect(res.body.user.id).toBe(t.a.id);
    expect(JSON.stringify(res.body)).not.toMatch(/passwordHash|tokenVersion/);
    await t
      .anon('get', '/auth/me')
      .set('Authorization', `Bearer ${res.body.accessToken}`)
      .expect(200);
    await t.a.call('get', '/auth/me').expect(401);

    await reset(first, 'another-password').expect(400);
    await reset(second, 'another-password').expect(400);
    await t
      .anon('post', '/auth/login')
      .send({ email, password: 'a-new-password' })
      .expect(200);
  });

  it('an expired link does nothing', async () => {
    const token = await linkFor();
    await t.db
      .update(emailTokens)
      .set({ expiresAt: new Date(Date.now() - 1000) })
      .where(eq(emailTokens.userId, t.a.id));
    expect(
      await t.app
        .get(PasswordResetService, { strict: false })
        .reset(token, 'too-late-password'),
    ).toBeNull();
    await t
      .anon('post', '/auth/login')
      .send({ email, password: 'a-new-password' })
      .expect(200);
  });

  it('limits how often a link can be asked for', async () => {
    await forgot(email).expect(204);
    await forgot(email).expect(429);
  });
});
