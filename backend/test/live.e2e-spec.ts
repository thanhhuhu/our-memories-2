import type { AddressInfo, Server } from 'node:net';
import { io, type Socket } from 'socket.io-client';
import { eq } from 'drizzle-orm';
import { pushSubscriptions, users } from '../src/db/schema.js';
import { PushSender } from '../src/push/push-sender.js';
import { startApp, type TestApp } from './helpers.js';

type Event = { resource: string; op: string; row: Record<string, unknown> };

describe('Live updates and notifications (e2e)', () => {
  let t: TestApp;
  let url: string;
  const sockets: Socket[] = [];
  // Stands in for Google's / Apple's push servers.
  const pushed: { endpoint: string; title: string }[] = [];
  const failing = new Map<string, number>();
  const sender = {
    enabled: true,
    send: (device: { endpoint: string }, payload: string) => {
      const statusCode = failing.get(device.endpoint);
      if (statusCode)
        return Promise.reject(Object.assign(new Error(), { statusCode }));
      pushed.push({
        endpoint: device.endpoint,
        title: JSON.parse(payload).title,
      });
      return Promise.resolve();
    },
  };

  const connect = (token?: string) =>
    new Promise<{ socket: Socket; events: Event[] }>((resolve, reject) => {
      const socket = io(url, {
        auth: { token },
        forceNew: true,
        reconnection: false,
      });
      sockets.push(socket);
      const events: Event[] = [];
      socket.on('changed', (e: Event) => events.push(e));
      socket.on('connect', () => resolve({ socket, events }));
      socket.on('connect_error', reject);
    });
  const until = (check: () => unknown) =>
    vi.waitFor(() => expect(check()).toBeTruthy(), {
      timeout: 3000,
      interval: 20,
    });
  const endpoint = (who: string) =>
    `https://push.example.test/${t.a.id}/${who}`;
  const pushedTo = (who: string) =>
    pushed.filter((p) => p.endpoint === endpoint(who)).map((p) => p.title);

  beforeAll(async () => {
    t = await startApp((builder) =>
      builder.overrideProvider(PushSender).useValue(sender),
    );
    await t.app.listen(0, '127.0.0.1');
    url = `http://127.0.0.1:${((t.app.getHttpServer() as unknown as Server).address() as AddressInfo).port}`;
    await t.db.insert(pushSubscriptions).values([
      { endpoint: endpoint('a'), userId: t.a.id, p256dh: 'x', auth: 'x' },
      { endpoint: endpoint('b'), userId: t.b.id, p256dh: 'x', auth: 'x' },
    ]);
  }, 30_000);
  afterAll(async () => {
    sockets.forEach((s) => s.close());
    await t?.close();
  });

  it('refuses a connection without a valid token', async () => {
    await expect(connect()).rejects.toThrow('Unauthorized');
    await expect(connect('not-a-token')).rejects.toThrow('Unauthorized');
  });

  it('tells both people, and notifies only the other one', async () => {
    const [a, b] = await Promise.all([connect(t.a.token), connect(t.b.token)]);
    const wish = (
      await t.a.call('post', '/bucket').send({ title: 'Live' }).expect(201)
    ).body;
    for (const { events } of [a, b]) {
      await until(() => events.length);
      expect(events[0]).toMatchObject({
        resource: 'wish',
        op: 'create',
        row: { id: wish.id, title: 'Live' },
      });
    }
    await until(() => pushedTo('b').length);
    expect(pushedTo('b')).toEqual(['🌟 a added a wish']);
    expect(pushedTo('a')).toEqual([]);

    // Saved without a visible change: live, but no notification. Then it is deleted.
    await t.a
      .call('patch', `/bucket/${wish.id}`)
      .send({ title: 'Live' })
      .expect(200);
    await t.a.call('delete', `/bucket/${wish.id}`).expect(204);
    await until(() => pushedTo('b').length > 1);
    expect(pushedTo('b')).toEqual(['🌟 a added a wish', '🗑️ a removed a wish']);
    await until(() => b.events.length === 3);
    expect(b.events[2]).toEqual({
      resource: 'wish',
      op: 'delete',
      row: { id: wish.id },
    });
  });

  it('a chapter goes with its memories in one notification', async () => {
    const b = await connect(t.b.token);
    const chapter = (
      await t.a
        .call('post', '/chapters')
        .send({ title: 'C', startDate: '2024-01-01' })
        .expect(201)
    ).body;
    await t.a
      .call('post', '/memories')
      .send({ chapterId: chapter.id, title: 'M', date: '2024-01-02' })
      .expect(201);
    await t.a.call('delete', `/chapters/${chapter.id}`).expect(204);
    await until(() => pushedTo('b').includes('🗑️ a deleted a chapter'));
    expect(
      pushedTo('b').filter((title) => title.includes('deleted a memory')),
    ).toEqual([]);
    await until(() => b.events.length === 3);
    expect(b.events.map((e) => `${e.op} ${e.resource}`)).toEqual([
      'create chapter',
      'create memory',
      'delete chapter',
    ]);
  });

  it('never sends private fields', async () => {
    const b = await connect(t.b.token);
    await t.a.call('patch', '/members/me').send({ name: 'An' }).expect(200);
    await until(() => b.events.length);
    expect(Object.keys(b.events[0].row).sort()).toEqual([
      'avatarPath',
      'createdAt',
      'id',
      'name',
    ]);
  });

  it('sends a test to your own devices, and forgets devices that are gone', async () => {
    pushed.length = 0;
    expect((await t.a.call('post', '/push/test').expect(200)).body).toEqual({
      sent: 1,
    });
    expect(pushedTo('a')).toEqual(['💕 Notifications are on']);
    expect(pushedTo('b')).not.toContain('💕 Notifications are on');

    failing.set(endpoint('a'), 500); // a hiccup: keep it
    expect((await t.a.call('post', '/push/test').expect(200)).body).toEqual({
      sent: 0,
    });
    failing.set(endpoint('a'), 410); // gone
    await t.a.call('post', '/push/test').expect(200);
    expect(
      await t.db
        .select()
        .from(pushSubscriptions)
        .where(eq(pushSubscriptions.userId, t.a.id)),
    ).toEqual([]);
  });

  it('a raised token version ends open connections and old tokens', async () => {
    const b = await connect(t.b.token);
    const closed = new Promise((resolve) => b.socket.on('disconnect', resolve));
    await t.revokeTokens(t.b.id);
    await closed;
    await expect(connect(t.b.token)).rejects.toThrow('Unauthorized');
    await t.b.call('get', '/auth/me').expect(401);
    expect(
      await t.db
        .select({ v: users.tokenVersion })
        .from(users)
        .where(eq(users.id, t.b.id)),
    ).toEqual([{ v: 1 }]);
  });
});
