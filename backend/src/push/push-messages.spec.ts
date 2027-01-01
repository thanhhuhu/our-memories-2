import type { Change } from '../changes/changes.service.js';
import { describe as messageFor } from './push-messages.js';

const wish = {
  id: 'w1',
  title: 'Da Lat',
  done: false,
  doneAt: null,
  memoryId: null as string | null,
};
const change = (c: object) => ({ actor: 'an', ...c }) as unknown as Change;
const send = (c: object) =>
  messageFor(change(c), 'An', (kind, id) => Promise.resolve(`${kind} ${id}`));

describe('notification texts', () => {
  it('describes something new', async () => {
    expect(await send({ resource: 'wish', op: 'create', row: wish })).toEqual({
      title: '🌟 An added a wish',
      body: 'Da Lat',
      url: '/wish/w1',
      tag: 'wish-w1',
    });
    expect(
      await send({
        resource: 'saving',
        op: 'create',
        row: { itemId: 'w1', amount: -1_500_000 },
      }),
    ).toMatchObject({ title: '💸 An took out 1.500.000 ₫', body: 'wish w1' });
    expect(
      await send({
        resource: 'heart',
        op: 'create',
        row: { kind: 'entry', targetId: 'e1', userId: 'an' },
      }),
    ).toEqual({
      title: '❤️ An loved a diary entry',
      body: 'entry e1',
      url: '/diary/e1',
    });
  });

  it('does not show the code behind stickers, and shortens long notes', async () => {
    const note = (body: string) =>
      send({
        resource: 'comment',
        op: 'create',
        row: { kind: 'memory', targetId: 'm1', body },
      });
    expect((await note('[sticker:cat]'))?.body).toBe('sent a sticker 💖');
    expect((await note('a'.repeat(300)))?.body).toHaveLength(100);
  });

  it('says what happened to a wish', async () => {
    const edit = (row: object, old: object = wish) =>
      send({
        resource: 'wish',
        op: 'update',
        row: { ...wish, ...row },
        old,
      }).then((m) => m?.title);
    expect(await edit({ done: true })).toBe('🎉 An ticked off a wish!');
    expect(await edit({}, { ...wish, done: true })).toBe(
      '↩️ An reopened a wish',
    );
    expect(await edit({ title: 'Hue' })).toBe('✏️ An edited a wish');
    expect(await edit({ memoryId: 'm1' })).toBe('✏️ An edited a wish');
  });

  it('stays quiet when nothing visible changed', async () => {
    expect(
      await send({
        resource: 'wish',
        op: 'update',
        row: wish,
        old: { ...wish, memoryId: 'm1' },
      }),
    ).toBeNull();
    const entry = { id: 'e1', body: 'x', updatedAt: new Date(1) };
    expect(
      await send({
        resource: 'entry',
        op: 'update',
        row: { ...entry, updatedAt: new Date(2) },
        old: entry,
      }),
    ).toBeNull();
    for (const resource of ['todo', 'saving', 'comment', 'heart'])
      expect(await send({ resource, op: 'delete', row: {} })).toBeNull();
  });
});
