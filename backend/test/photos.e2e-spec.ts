import { existsSync } from 'node:fs';
import { mkdtemp, readdir, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import sharp from 'sharp';
import { PhotoSigner } from '../src/photos/photo-signer.js';
import { startApp, type TestApp } from './helpers.js';

describe('Photos (e2e)', () => {
  let t: TestApp;
  let uploads: string;
  const before = process.env.UPLOADS_DIR;
  const image = (
    format: 'jpeg' | 'png' | 'webp' | 'gif',
    width = 1000,
    height = 600,
  ) =>
    sharp({ create: { width, height, channels: 3, background: '#c66' } })
      .toFormat(format)
      .toBuffer();
  const upload = (data: Buffer, folder?: string, filename = 'x.jpg') => {
    const call = t.a.call('post', '/photos').attach('file', data, filename);
    return folder === undefined ? call : call.field('folder', folder);
  };
  const linkTo = async (path: string): Promise<string> =>
    (
      await t.a
        .call('post', '/photos/urls')
        .send({ paths: [path] })
        .expect(200)
    ).body[0].url;

  beforeAll(async () => {
    // A temporary folder: the real uploads are never touched.
    uploads = await mkdtemp(join(tmpdir(), 'our-memories-e2e-'));
    process.env.UPLOADS_DIR = uploads;
    t = await startApp();
  }, 30_000);
  afterAll(async () => {
    await t?.close();
    await rm(uploads, { recursive: true, force: true });
    if (before === undefined) delete process.env.UPLOADS_DIR;
    else process.env.UPLOADS_DIR = before;
  });

  it('stores a photo with a thumbnail and serves both through signed links', async () => {
    const data = await image('jpeg');
    const { path } = (await upload(data, `snaps/${t.a.id}`).expect(201)).body;
    expect(path).toMatch(new RegExp(`^snaps/${t.a.id}/\\d+-[0-9a-f]+\\.jpg$`));

    const full = await t
      .anon('get', await linkTo(path))
      .expect(200)
      .expect('Content-Type', 'image/jpeg');
    expect(Buffer.compare(full.body, data)).toBe(0);
    expect(full.headers['cache-control']).toBe(
      'private, max-age=31536000, immutable',
    );

    const thumb = await t
      .anon('get', await linkTo(path.replace('.jpg', '.thumb.jpg')))
      .expect(200);
    expect(await sharp(thumb.body).metadata()).toMatchObject({
      format: 'jpeg',
      height: 400,
    });
  });

  it('names the file after its content and leaves GIFs without a thumbnail', async () => {
    const png = (
      await upload(await image('png'), undefined, 'evil.exe').expect(201)
    ).body.path;
    expect(png).toMatch(/^photos\/.+\.png$/);
    expect((await upload(await image('webp')).expect(201)).body.path).toMatch(
      /\.webp$/,
    );
    const gif = (await upload(await image('gif')).expect(201)).body.path;
    expect(gif).toMatch(/\.gif$/);
    expect(existsSync(join(uploads, gif.replace('.gif', '.thumb.jpg')))).toBe(
      false,
    );
    // The missing thumbnail falls back to the GIF itself.
    await t
      .anon('get', await linkTo(gif.replace('.gif', '.thumb.jpg')))
      .expect(200)
      .expect('Content-Type', 'image/gif');
  });

  it('serves photos moved from Supabase', async () => {
    const { path } = (await upload(await image('jpeg'), 'old').expect(201))
      .body;
    await rm(join(uploads, path.replace('.jpg', '.thumb.jpg')));
    await t
      .anon('get', await linkTo(path.replace('.jpg', '.thumb.jpg')))
      .expect(200)
      .expect('Content-Type', 'image/jpeg');
  });

  it('refuses anything that is not a photo, and photos over 5 MB', async () => {
    const files = async () =>
      (await readdir(uploads, { recursive: true })).length;
    const count = await files();
    await upload(Buffer.from('<script>alert(1)</script>')).expect(400);
    await upload(
      Buffer.from(
        '<svg xmlns="http://www.w3.org/2000/svg" width="9" height="9"/>',
      ),
    ).expect(400);
    await upload((await image('jpeg')).subarray(0, 700)).expect(400);
    await upload(Buffer.alloc(5 * 1024 * 1024 + 1)).expect(413);
    await t.a.call('post', '/photos').field('folder', 'x').expect(400);
    await t
      .anon('post', '/photos')
      .attach('file', await image('jpeg'), 'x.jpg')
      .expect(401);
    expect(await files()).toBe(count);
  });

  it('refuses a missing, tampered or expired signature', async () => {
    const { path } = (await upload(await image('jpeg')).expect(201)).body;
    const other = (await upload(await image('jpeg')).expect(201)).body.path;
    const url = await linkTo(path);
    await t.anon('get', `/photos/${path}`).expect(403);
    await t.a.call('get', `/photos/${path}`).expect(403);
    await t
      .anon(
        'get',
        url.replace(/sig=(.)/, (_, c) => `sig=${c === 'A' ? 'B' : 'A'}`),
      )
      .expect(403);
    await t
      .anon(
        'get',
        url.replace(/exp=(\d+)/, (_, n) => `exp=${Number(n) + 1}`),
      )
      .expect(403);
    await t.anon('get', url.replace(path, other)).expect(403);
    const signer = t.app.get(PhotoSigner, { strict: false });
    const now = Math.floor(Date.now() / 1000);
    await t.anon('get', signer.link(path, now + 60)).expect(200);
    await t.anon('get', signer.link(path, now - 1)).expect(403);
  });

  it('never leaves the uploads folder', async () => {
    const secret = `${uploads}-secret.jpg`;
    await writeFile(secret, 'secret');
    const name = secret.split(/[\\/]/).pop();
    const signer = t.app.get(PhotoSigner, { strict: false });
    try {
      // Even with a valid signature for such a path.
      for (const path of [
        `../${name}`,
        `a/../../${name}`,
        `..\\${name}`,
        'a/..%2f.env',
        secret,
      ]) {
        const query = signer.link(path).split('?').pop();
        const encoded = encodeURIComponent(path);
        for (const url of [`/photos/${encoded}`, `/photos/a%2f${encoded}`]) {
          await t.anon('get', `${url}?${query}`).expect(400);
          await t.a.call('delete', url).expect(400);
        }
        await t.a
          .call('post', '/photos/urls')
          .send({ paths: [path] })
          .expect(400);
      }
      await upload(await image('jpeg'), '../out').expect(400);
      await upload(await image('jpeg'), 'a/../../out').expect(400);
      expect(existsSync(secret)).toBe(true);
    } finally {
      await rm(secret, { force: true });
    }
  });

  it('signs at most 100 links at once, for signed-in people only', async () => {
    await t.a
      .call('post', '/photos/urls')
      .send({ paths: Array.from({ length: 101 }, (_, i) => `a/${i}.jpg`) })
      .expect(400);
    await t
      .anon('post', '/photos/urls')
      .send({ paths: ['a/1.jpg'] })
      .expect(401);
  });

  it('deletes a photo with its thumbnail', async () => {
    const { path } = (await upload(await image('jpeg')).expect(201)).body;
    await t.anon('delete', `/photos/${path}`).expect(401);
    const url = await linkTo(path);
    await t.b.call('delete', `/photos/${path}`).expect(204);
    expect(existsSync(join(uploads, path.replace('.jpg', '.thumb.jpg')))).toBe(
      false,
    );
    await t.anon('get', url).expect(404);
    await t.b.call('delete', `/photos/${path}`).expect(404);
  });
});
