import { randomUUID } from 'node:crypto';
import { startApp, type TestApp } from './helpers.js';

describe('Chapters and memories (e2e)', () => {
  let t: TestApp;
  beforeAll(async () => {
    t = await startApp();
  }, 30_000);
  afterAll(() => t?.close());

  const newChapter = async () =>
    (
      await t.a
        .call('post', '/chapters')
        .send({ title: 'C', startDate: '2024-01-10' })
        .expect(201)
    ).body;

  it('needs a token', async () => {
    await t.anon('get', '/chapters').expect(401);
    await t.anon('post', '/memories').send({}).expect(401);
  });

  it('creates, lists, edits and deletes a chapter', async () => {
    const c = (
      await t.a
        .call('post', '/chapters')
        .send({
          title: ' First ',
          startDate: '2024-01-10',
          endDate: '2024-02-01',
          createdBy: t.b.id,
        })
        .expect(201)
    ).body;
    expect(c).toMatchObject({
      title: 'First',
      tone: 'rose',
      createdBy: t.a.id,
    });
    expect(
      (await t.b.call('get', '/chapters').expect(200)).body,
    ).toContainEqual(c);
    // Shared: the other person may edit and delete it too.
    const edited = await t.b
      .call('patch', `/chapters/${c.id}`)
      .send({ title: 'Renamed', endDate: null })
      .expect(200);
    expect(edited.body).toMatchObject({
      title: 'Renamed',
      endDate: null,
      createdBy: t.a.id,
    });
    await t.b.call('delete', `/chapters/${c.id}`).expect(204);
    await t.b.call('delete', `/chapters/${c.id}`).expect(404);
  });

  it('keeps endDate on or after startDate, also when only one is sent', async () => {
    await t.a
      .call('post', '/chapters')
      .send({ title: 'X', startDate: '2024-02-02', endDate: '2024-02-01' })
      .expect(400);
    const c = await newChapter();
    await t.a
      .call('patch', `/chapters/${c.id}`)
      .send({ endDate: '2024-01-09' })
      .expect(400);
    await t.a
      .call('patch', `/chapters/${c.id}`)
      .send({ endDate: '2024-01-10' })
      .expect(200);
    await t.a
      .call('patch', `/chapters/${c.id}`)
      .send({ startDate: '2024-01-11' })
      .expect(400);
  });

  it('refuses bad input', async () => {
    const c = await newChapter();
    await t.a.call('patch', `/chapters/${c.id}`).send({}).expect(400);
    await t.a
      .call('patch', `/chapters/${c.id}`)
      .send({ createdBy: t.b.id })
      .expect(400);
    await t.a
      .call('post', '/chapters')
      .send({ title: 'X', startDate: '2024-02-30' })
      .expect(400);
    await t.a
      .call('patch', '/chapters/not-an-id')
      .send({ title: 'X' })
      .expect(400);
    await t.a
      .call('patch', `/chapters/${randomUUID()}`)
      .send({ title: 'X' })
      .expect(404);
  });

  it('creates, edits and deletes a memory', async () => {
    const c = await newChapter();
    const m = (
      await t.b
        .call('post', '/memories')
        .send({
          chapterId: c.id,
          title: 'M',
          date: '2024-01-12',
          photos: [`${c.id}/1-ab.jpg`],
          createdBy: t.a.id,
        })
        .expect(201)
    ).body;
    expect(m).toMatchObject({
      chapterId: c.id,
      story: '',
      photos: [`${c.id}/1-ab.jpg`],
      createdBy: t.b.id,
    });
    const edited = await t.a
      .call('patch', `/memories/${m.id}`)
      .send({ story: 'Hi', song: null })
      .expect(200);
    expect(edited.body).toMatchObject({
      title: 'M',
      story: 'Hi',
      photos: m.photos,
    });
    await t.a.call('patch', `/memories/${m.id}`).send({}).expect(400);
    await t.a
      .call('patch', `/memories/${m.id}`)
      .send({ chapterId: randomUUID() })
      .expect(400);
    await t.a
      .call('patch', `/memories/${m.id}`)
      .send({ photos: ['../../.env'] })
      .expect(400);
    await t.a.call('delete', `/memories/${m.id}`).expect(204);
    await t.a
      .call('patch', `/memories/${m.id}`)
      .send({ title: 'X' })
      .expect(404);
  });

  it('refuses a memory in an unknown chapter', async () => {
    await t.a
      .call('post', '/memories')
      .send({ chapterId: randomUUID(), title: 'M', date: '2024-01-12' })
      .expect(400);
  });

  it("deletes a chapter's memories with it", async () => {
    const c = await newChapter();
    const m = (
      await t.a
        .call('post', '/memories')
        .send({ chapterId: c.id, title: 'M', date: '2024-01-12' })
        .expect(201)
    ).body;
    await t.a.call('delete', `/chapters/${c.id}`).expect(204);
    const left: { id: string }[] = (
      await t.a.call('get', '/memories').expect(200)
    ).body;
    expect(left.some((x) => x.id === m.id)).toBe(false);
  });
});
