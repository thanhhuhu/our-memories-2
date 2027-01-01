import {
  BadRequestException,
  Body,
  Controller,
  Delete,
  ForbiddenException,
  Get,
  HttpCode,
  Param,
  Post,
  Query,
  Res,
  UploadedFile,
  UseInterceptors,
} from '@nestjs/common';
import { Public } from '@nestjs/authentication';
import { FileInterceptor } from '@nestjs/platform-express';
import type { Response } from 'express';
import { z } from 'zod';
import { photoPath } from './photo-path.js';
import { PhotoSigner } from './photo-signer.js';
import { PhotosService } from './photos.service.js';

const MAX_BYTES = 5 * 1024 * 1024;

// Like the app's Supabase folders: "<chapter id>", "diary/<user id>", "snaps/<user id>", "avatars/<user id>".
const uploadSchema = z.object({
  folder: z
    .string()
    .max(150)
    .regex(/^[A-Za-z0-9_-]+(?:\/[A-Za-z0-9_-]+)*$/)
    .default('photos'),
});
const urlsSchema = z.object({ paths: z.array(photoPath).min(1).max(100) });
// A wildcard parameter arrives as its segments.
const wildcard = z
  .union([
    z.string(),
    z.array(z.string()).transform((parts) => parts.join('/')),
  ])
  .pipe(photoPath);

@Controller('photos')
export class PhotosController {
  constructor(
    private readonly photos: PhotosService,
    private readonly signer: PhotoSigner,
  ) {}

  /** Multipart: `file`, and optionally `folder`. */
  @Post()
  @UseInterceptors(
    FileInterceptor('file', { limits: { fileSize: MAX_BYTES, files: 1 } }),
  )
  async upload(
    @UploadedFile() file: { buffer: Buffer } | undefined,
    @Body({ schema: uploadSchema }) body: z.infer<typeof uploadSchema>,
  ) {
    if (!file)
      throw new BadRequestException('Send the photo in the "file" field');
    return { path: await this.photos.save(file.buffer, body.folder) };
  }

  /** Links for a whole screen of photos, valid for 7 days. */
  @Post('urls')
  @HttpCode(200)
  urls(@Body({ schema: urlsSchema }) { paths }: z.infer<typeof urlsSchema>) {
    return paths.map((path) => ({ path, url: this.signer.link(path) }));
  }

  /** No token needed, but the link must carry our signature. */
  @Public()
  @Get('*path')
  async show(
    @Param('path', { schema: wildcard }) path: string,
    @Query('exp') exp: unknown,
    @Query('sig') sig: unknown,
    @Res() res: Response,
  ) {
    if (!this.signer.isValid(path, exp, sig))
      throw new ForbiddenException(
        'This photo link is not valid or has expired',
      );
    const found = await this.photos.find(path);
    // Photos never change. A stand-in for a missing thumbnail is kept for a day only.
    const maxAge = found === path ? 31_536_000 : 86_400;
    res.set({
      'Cache-Control': `private, max-age=${maxAge}, immutable`,
      'X-Content-Type-Options': 'nosniff',
    });
    await new Promise<void>((done, fail) => {
      res.sendFile(
        found,
        { root: this.photos.root, cacheControl: false },
        (error) => {
          // The browser may leave halfway: then there is nobody left to answer.
          if (error && !res.headersSent) fail(error);
          else done();
        },
      );
    });
  }

  @Delete('*path')
  @HttpCode(204)
  remove(@Param('path', { schema: wildcard }) path: string) {
    return this.photos.remove(path);
  }
}
