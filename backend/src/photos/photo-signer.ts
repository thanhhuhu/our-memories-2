import { createHmac, timingSafeEqual } from 'node:crypto';
import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';

const VALID_SECONDS = 7 * 24 * 3600;

/** Links to photos for <img> tags, which can't send a token: the signature proves we made the link. */
@Injectable()
export class PhotoSigner {
  private readonly key: Buffer;

  constructor(config: ConfigService) {
    // Its own key, derived from JWT_SECRET, so a photo signature is never valid for anything else.
    this.key = createHmac('sha256', config.getOrThrow<string>('JWT_SECRET'))
      .update('photo-links')
      .digest();
  }

  /** "/photos/<path>?exp=…&sig=…" — put the API's address in front. */
  link(path: string, exp = Math.floor(Date.now() / 1000) + VALID_SECONDS) {
    return `/photos/${path}?exp=${exp}&sig=${this.sign(path, exp).toString('base64url')}`;
  }

  isValid(path: string, exp: unknown, sig: unknown) {
    if (
      typeof exp !== 'string' ||
      typeof sig !== 'string' ||
      !/^\d{1,12}$/.test(exp)
    )
      return false;
    const given = Buffer.from(sig, 'base64url');
    const expected = this.sign(path, Number(exp));
    return (
      given.length === expected.length &&
      timingSafeEqual(given, expected) &&
      Number(exp) * 1000 > Date.now()
    );
  }

  private sign(path: string, exp: number) {
    return createHmac('sha256', this.key).update(`${path}\n${exp}`).digest();
  }
}
