import { randomBytes } from 'node:crypto';
import { access, mkdir, rm, writeFile } from 'node:fs/promises';
import { dirname, resolve, sep } from 'node:path';
import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import sharp from 'sharp';
import { photoPath } from './photo-path.js';

const EXTENSIONS: Record<string, string> = {
  jpeg: 'jpg',
  png: 'png',
  webp: 'webp',
  gif: 'gif',
};
const THUMB = /\.thumb\.jpg$/i;
const THUMB_SIDE = 400; // px, the shorter side: same as the app
const MAX_PIXELS = 100_000_000;

/** "a/1.jpg" → "a/1.thumb.jpg" */
export const thumbPathOf = (path: string) =>
  path.replace(/\.[a-z0-9]+$/i, '.thumb.jpg');

@Injectable()
export class PhotosService {
  /** The uploads folder (UPLOADS_DIR, or backend/uploads). */
  readonly root: string;

  constructor(config: ConfigService) {
    this.root = resolve(config.get<string>('UPLOADS_DIR') || 'uploads');
  }

  /** Saves a photo and its thumbnail under a new name; returns the stored path. */
  async save(data: Buffer, folder: string) {
    const extension = await this.detect(data);
    // Made before anything is written, so a broken image leaves no file behind.
    const thumb = extension === 'gif' ? null : await this.makeThumb(data); // GIFs keep moving in lists
    const path = `${folder}/${Date.now()}-${randomBytes(6).toString('hex')}.${extension}`;
    const file = this.fileOf(path);
    await mkdir(dirname(file), { recursive: true });
    await writeFile(file, data, { flag: 'wx' });
    if (thumb) await writeFile(this.fileOf(thumbPathOf(path)), thumb);
    return path;
  }

  /** The stored path to serve: a missing thumbnail falls back to the original. */
  async find(path: string) {
    const originals = THUMB.test(path)
      ? ['jpg', 'jpeg', 'png', 'webp', 'gif'].map((extension) =>
          path.replace(THUMB, `.${extension}`),
        )
      : [];
    for (const candidate of [path, ...originals]) {
      if (await this.exists(candidate)) return candidate;
    }
    throw new NotFoundException('Photo not found');
  }

  /** Deletes a photo together with its thumbnail. */
  async remove(path: string) {
    if (!(await this.exists(path)))
      throw new NotFoundException('Photo not found');
    await rm(this.fileOf(path));
    await rm(this.fileOf(thumbPathOf(path)), { force: true });
  }

  /** Full file name; refuses anything outside the uploads folder. */
  private fileOf(path: string) {
    const file = resolve(this.root, path);
    if (
      !photoPath.safeParse(path).success ||
      !file.startsWith(this.root + sep)
    ) {
      throw new BadRequestException('Not a valid photo path');
    }
    return file;
  }

  private exists(path: string) {
    return access(this.fileOf(path)).then(
      () => true,
      () => false,
    );
  }

  /** The file type comes from the content, not from the name or header the client sent. */
  private async detect(data: Buffer) {
    const format = await sharp(data, { limitInputPixels: MAX_PIXELS })
      .metadata()
      .then((m) => m.format as string)
      .catch(() => '');
    const extension = EXTENSIONS[format];
    if (!extension)
      throw new BadRequestException(
        'Only JPEG, PNG, WebP and GIF photos are allowed',
      );
    return extension;
  }

  private makeThumb(data: Buffer) {
    return sharp(data, { limitInputPixels: MAX_PIXELS })
      .rotate() // follow the camera's orientation
      .resize({
        width: THUMB_SIDE,
        height: THUMB_SIDE,
        fit: 'outside',
        withoutEnlargement: true,
      })
      .flatten({ background: '#fff' })
      .jpeg({ quality: 70 })
      .toBuffer()
      .catch(() => {
        throw new BadRequestException('This photo is damaged');
      });
  }
}
