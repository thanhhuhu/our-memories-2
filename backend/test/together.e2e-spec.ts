import { randomUUID } from 'node:crypto';
import { PasswordHasher } from '@nestjs/authentication';
import { eq } from 'drizzle-orm';
import { pushSubscriptions, users } from '../src/db/schema.js';
import { startApp, type TestApp } from './helpers.js';

describe('Diary, comments, hearts, wishes, snaps (e2e)', () => {
  let t: TestApp;
  let memoryId: string;
  let entryId: string;
  let wishId: string;
  const ids = (rows: { id: string }[]) => rows.map((r) => r.id);

  beforeAll(async () => {
    t = await startApp();
    const chapter = await t.a
      .call('post', '/chapters')
      .send({ title: 'C', startDate: '2024-01-01' })
      .expect(201);
    memoryId = (
      await t.a
        .call('post', '/memories')
        .send({ chapterId: chapter.body.id, title: 'M', date: '2024-01-02' })
        .expect(201)
    ).body.id;
    entryId = (
      await t.a
        .call('put', '/entries/2024-01-02')
        .send({ body: 'Mine' })
        .expect(200)
    ).body.id;
    wishId = (
      await t.a.call('post', '/bucket').send({ title: 'Da Lat' }).expect(201)
    ).body.id;
  }, 30_000);
  afterAll(() => t?.close());

  it('needs a token everywhere', async () => {
    for (const url of [
      '/members',
      '/entries',
      '/comments',
      '/bucket',
      '/snaps',
      '/bootstrap',
    ]) {
      await t.anon('get', url).expect(401);
    }
    await t.anon('put', `/hearts/memory/${memoryId}`).expect(401);
    await t.anon('put', '/push-subscriptions').expect(401);
    await t.anon('post', '/auth/password').expect(401);
  });

  it('members: you change only your own name and avatar', async () => {
    await t.a
      .call('patch', '/members/me')
      .send({ name: ' Anh ', id: t.b.id, email: 'x@example.test' })
      .expect(200);
    await t.a
      .call('put', '/members/me/avatar')
      .send({ path: `avatars/${t.a.id}/1.jpg` })
      .expect(200);
    await t.a
      .call('put', '/members/me/avatar')
      .send({ path: '../x.jpg' })
      .expect(400);
    const members = (await t.b.call('get', '/members').expect(200))
      .body as Record<string, unknown>[];
    expect(members.find((m) => m.id === t.a.id)).toMatchObject({
      name: 'Anh',
      avatarPath: `avatars/${t.a.id}/1.jpg`,
    });
    expect(members.find((m) => m.id === t.b.id)).toMatchObject({
      name: 'b',
      avatarPath: null,
    });
    expect(members[0]).not.toHaveProperty('passwordHash');
    expect(
      (await t.a.call('patch', '/members/me').send({ name: '  ' }).expect(200))
        .body.name,
    ).toBeNull();
  });

  it("diary: one entry per day, and never the other person's", async () => {
    const again = await t.a
      .call('put', '/entries/2024-01-02')
      .send({ photos: ['diary/1.jpg'] })
      .expect(200);
    expect(again.body).toMatchObject({
      id: entryId,
      body: 'Mine',
      photos: ['diary/1.jpg'],
      userId: t.a.id,
    });
    // The same day written by the other person is a separate entry.
    const theirs = await t.b
      .call('put', '/entries/2024-01-02')
      .send({ body: 'Theirs', userId: t.a.id })
      .expect(200);
    expect(theirs.body).toMatchObject({ userId: t.b.id });
    expect(theirs.body.id).not.toBe(entryId);

    await t.b.call('delete', `/entries/${entryId}`).expect(404);
    const all = (await t.b.call('get', '/entries').expect(200)).body;
    expect(all).toContainEqual(
      expect.objectContaining({ id: entryId, body: 'Mine' }),
    );
    await t.b.call('delete', `/entries/${theirs.body.id}`).expect(204);
    await t.a
      .call('put', '/entries/2024-02-30')
      .send({ body: 'x' })
      .expect(400);
    await t.a.call('put', '/entries/2024-01-03').send({}).expect(400);
  });

  it('diary: creating never overwrites, and an entry can move to a free day', async () => {
    const create = (date: string, body: string) =>
      t.a.call('post', '/entries').send({ date, body });
    await create('2024-01-02', 'Overwrite').expect(409);
    const e = (await create('2024-02-01', 'New').expect(201)).body;
    expect(e).toMatchObject({ userId: t.a.id, body: 'New', photos: [] });
    const edit = (who: typeof t.a, patch: object) =>
      who.call('patch', `/entries/${e.id}`).send(patch);
    await edit(t.b, { body: 'Hacked' }).expect(404);
    await edit(t.a, { date: '2024-01-02' }).expect(409);
    await edit(t.a, {}).expect(400);
    expect(
      (await edit(t.a, { date: '2024-02-02' }).expect(200)).body,
    ).toMatchObject({ id: e.id, date: '2024-02-02', body: 'New' });
    await t.a.call('delete', `/entries/${e.id}`).expect(204);
  });

  it('comments: on all three kinds, and you delete only your own', async () => {
    for (const [kind, targetId] of [
      ['memory', memoryId],
      ['entry', entryId],
      ['wish', wishId],
    ]) {
      const c = (
        await t.a
          .call('post', '/comments')
          .send({ kind, targetId, body: ' Hi ', userId: t.b.id })
          .expect(201)
      ).body;
      expect(c).toMatchObject({ kind, targetId, body: 'Hi', userId: t.a.id });
      await t.b.call('delete', `/comments/${c.id}`).expect(404);
      expect(
        (await t.b.call('get', '/comments').expect(200)).body,
      ).toContainEqual(c);
      await t.a.call('delete', `/comments/${c.id}`).expect(204);
      await t.a
        .call('post', '/comments')
        .send({ kind, targetId: randomUUID(), body: 'x' })
        .expect(404);
    }
    const send = (body: string) =>
      t.a
        .call('post', '/comments')
        .send({ kind: 'memory', targetId: memoryId, body });
    await send('   ').expect(400);
    await send('x'.repeat(2001)).expect(400);
    await send('x'.repeat(2000)).expect(201);
  });

  it("hearts: one each, and you can't take back the other's", async () => {
    const mine = (who: string, kind: string) => ({
      kind,
      targetId: kind === 'memory' ? memoryId : entryId,
      userId: who,
    });
    for (const kind of ['memory', 'entry']) {
      const url = `/hearts/${kind}/${mine('', kind).targetId}`;
      await t.a.call('put', url).expect(204);
      await t.a.call('put', url).expect(204);
      await t.b.call('delete', url).expect(204);
      const hearts = (await t.b.call('get', '/bootstrap').expect(200)).body
        .hearts as { targetId: string }[];
      expect(
        hearts.filter((h) => h.targetId === mine('', kind).targetId),
      ).toEqual([mine(t.a.id, kind)]);
      await t.a.call('delete', url).expect(204);
      await t.a.call('put', `/hearts/${kind}/${randomUUID()}`).expect(404);
    }
    await t.a.call('put', `/hearts/wish/${wishId}`).expect(400);
  });

  it('wishes and to-buy lists are shared', async () => {
    const edited = await t.b
      .call('patch', `/bucket/${wishId}`)
      .send({
        done: true,
        doneAt: '2024-03-01',
        memoryId,
        budget: 5_000_000_000,
      })
      .expect(200);
    expect(edited.body).toMatchObject({
      done: true,
      doneAt: '2024-03-01',
      memoryId,
      budget: 5_000_000_000,
    });
    const todo = (
      await t.a
        .call('post', `/bucket/${wishId}/todos`)
        .send({ title: 'Tent', price: 0 })
        .expect(201)
    ).body;
    expect(
      (
        await t.b
          .call('patch', `/todos/${todo.id}`)
          .send({ done: true })
          .expect(200)
      ).body.done,
    ).toBe(true);
    const wish = (
      (await t.b.call('get', '/bucket').expect(200)).body as {
        id: string;
        todos: { id: string }[];
      }[]
    ).find((w) => w.id === wishId);
    expect(ids(wish!.todos)).toEqual([todo.id]);
    await t.b.call('delete', `/todos/${todo.id}`).expect(204);
    await t.b.call('delete', `/todos/${todo.id}`).expect(404);

    for (const bad of [
      {},
      { title: '' },
      { title: 'x'.repeat(201) },
      { budget: -1 },
      { budget: 1.5 },
      { link: 'javascript:1' },
    ]) {
      await t.a.call('patch', `/bucket/${wishId}`).send(bad).expect(400);
    }
    await t.a
      .call('patch', `/bucket/${wishId}`)
      .send({ memoryId: randomUUID() })
      .expect(400);
    await t.a
      .call('post', `/bucket/${wishId}/todos`)
      .send({ title: 'x', price: -1 })
      .expect(400);
    await t.a
      .call('post', `/bucket/${randomUUID()}/todos`)
      .send({ title: 'x' })
      .expect(404);
    const other = (
      await t.a.call('post', '/bucket').send({ title: 'Gone' }).expect(201)
    ).body;
    await t.b.call('delete', `/bucket/${other.id}`).expect(204);
  });

  it('savings: you delete only your own', async () => {
    const add = (amount: unknown) =>
      t.a
        .call('post', `/bucket/${wishId}/savings`)
        .send({ amount, userId: t.b.id });
    const s = (await add(100_000).expect(201)).body;
    expect(s).toMatchObject({ amount: 100_000, userId: t.a.id });
    await add(-50_000).expect(201);
    await add(0).expect(400);
    await add('5').expect(400);
    await t.b.call('delete', `/savings/${s.id}`).expect(404);
    await t.a.call('delete', `/savings/${s.id}`).expect(204);
  });

  it('snaps: you delete only your own', async () => {
    const add = (caption?: string) =>
      t.a
        .call('post', '/snaps')
        .send({ photoPath: 'snaps/1.jpg', caption, userId: t.b.id });
    const s = (await add('💕'.repeat(120)).expect(201)).body;
    expect(s).toMatchObject({ userId: t.a.id, photoPath: 'snaps/1.jpg' });
    expect((await add().expect(201)).body.caption).toBe('');
    await add('x'.repeat(121)).expect(400);
    await t.b.call('delete', `/snaps/${s.id}`).expect(404);
    expect(ids((await t.b.call('get', '/snaps').expect(200)).body)).toContain(
      s.id,
    );
    await t.a.call('delete', `/snaps/${s.id}`).expect(204);
  });

  it('push subscriptions: own rows only', async () => {
    const endpoint = `https://push.example.test/${randomUUID()}`;
    const body = { endpoint, p256dh: 'key-1', auth: 'auth-1' };
    await t.a.call('put', '/push-subscriptions').send(body).expect(204);
    await t.a
      .call('put', '/push-subscriptions')
      .send({ ...body, p256dh: 'key-2' })
      .expect(204);
    await t.b
      .call('put', '/push-subscriptions')
      .send({ ...body, p256dh: 'stolen' })
      .expect(409);
    await t.b
      .call('delete', '/push-subscriptions')
      .send({ endpoint })
      .expect(404);
    const rows = await t.db
      .select()
      .from(pushSubscriptions)
      .where(eq(pushSubscriptions.endpoint, endpoint));
    expect(rows).toMatchObject([{ userId: t.a.id, p256dh: 'key-2' }]);
    await t.a
      .call('put', '/push-subscriptions')
      .send({ ...body, endpoint: 'http://localhost/x' })
      .expect(400);

    const everything = JSON.stringify(
      (await t.a.call('get', '/bootstrap').expect(200)).body,
    );
    for (const secret of ['key-2', 'auth-1', endpoint, 'passwordHash'])
      expect(everything).not.toContain(secret);
    await t.a
      .call('delete', '/push-subscriptions')
      .send({ endpoint })
      .expect(204);
  });

  it('bootstrap returns everything at once', async () => {
    const all = (await t.b.call('get', '/bootstrap').expect(200)).body;
    expect(all.me).toMatchObject({ id: t.b.id });
    expect(ids(all.members)).toEqual(expect.arrayContaining([t.a.id, t.b.id]));
    expect(ids(all.memories)).toContain(memoryId);
    expect(ids(all.entries)).toContain(entryId);
    expect(ids(all.bucket)).toContain(wishId);
    for (const key of ['chapters', 'comments', 'hearts', 'snaps'])
      expect(all[key]).toEqual(expect.any(Array));
  });

  it('changes the password only with the current one', async () => {
    const hasher = t.app.get(PasswordHasher, { strict: false });
    const [old, next] = [randomUUID(), randomUUID()];
    await t.db
      .update(users)
      .set({ passwordHash: await hasher.hash(old) })
      .where(eq(users.id, t.b.id));
    const change = (currentPassword: string, newPassword: string) =>
      t.b.call('post', '/auth/password').send({ currentPassword, newPassword });
    await change('wrong', next).expect(400);
    await change(old, 'short').expect(400);
    const { body } = await change(old, next).expect(200);
    // Other devices have to sign in again; this one goes on with its new token.
    await t.b.call('get', '/auth/me').expect(401);
    await t
      .anon('get', '/auth/me')
      .set('Authorization', `Bearer ${body.accessToken}`)
      .expect(200);
    const [row] = await t.db.select().from(users).where(eq(users.id, t.b.id));
    expect(await hasher.verify(next, row.passwordHash)).toBe(true);
    expect(await hasher.verify(old, row.passwordHash)).toBe(false);
  }, 15_000);
});
