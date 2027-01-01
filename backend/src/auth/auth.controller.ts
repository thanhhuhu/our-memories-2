import {
  BadRequestException,
  Body,
  Controller,
  Get,
  HttpCode,
  Post,
  UnauthorizedException,
  UseGuards,
} from '@nestjs/common';
import {
  CurrentUser,
  PasswordResetService,
  Public,
} from '@nestjs/authentication';
import { Throttle, ThrottlerGuard } from '@nestjs/throttler';
import { z } from 'zod';
import type { AuthUser } from './auth.types.js';
import { UsersService } from './users.service.js';

const loginSchema = z.object({
  email: z.string().min(1),
  password: z.string().min(1),
});

const newPassword = z.string().min(8).max(200);
const passwordSchema = z.object({
  currentPassword: z.string().min(1),
  newPassword,
});
const forgotSchema = z.object({ email: z.email().max(320) });
const resetSchema = z.object({
  token: z.string().min(1).max(200),
  newPassword,
});

@Controller('auth')
export class AuthController {
  constructor(
    private readonly users: UsersService,
    private readonly passwordReset: PasswordResetService,
  ) {}

  /** POST /auth/login — at most 5 tries per minute per IP. */
  @Public()
  @UseGuards(ThrottlerGuard)
  @Throttle({ default: { limit: 5, ttl: 60_000 } })
  @Post('login')
  @HttpCode(200)
  async login(
    @Body({ schema: loginSchema }) body: z.infer<typeof loginSchema>,
  ) {
    const user = await this.users.verify(body.email, body.password);
    if (!user) throw new UnauthorizedException('Wrong email or password');
    return this.users.startSession(user.id);
  }

  /** POST /auth/forgot-password — the same answer whether or not the email has an account. */
  @Public()
  @UseGuards(ThrottlerGuard)
  @Throttle({ default: { limit: 5, ttl: 15 * 60_000 } })
  @Post('forgot-password')
  @HttpCode(204)
  forgotPassword(
    @Body({ schema: forgotSchema }) { email }: z.infer<typeof forgotSchema>,
  ) {
    this.passwordReset.request(email);
  }

  /** POST /auth/reset-password — with the token from the emailed link; also signs in. */
  @Public()
  @UseGuards(ThrottlerGuard)
  @Throttle({ default: { limit: 5, ttl: 60_000 } })
  @Post('reset-password')
  @HttpCode(200)
  async resetPassword(
    @Body({ schema: resetSchema }) body: z.infer<typeof resetSchema>,
  ) {
    const done = await this.passwordReset.reset(body.token, body.newPassword);
    if (!done)
      throw new BadRequestException(
        'This link has expired or was already used. Ask for a new one.',
      );
    return this.users.startSession(done.userId);
  }

  /**
   * POST /auth/password — signs out every other device; this one gets a new token.
   * A wrong current password is a 400: the token itself is still fine.
   */
  @UseGuards(ThrottlerGuard)
  @Throttle({ default: { limit: 5, ttl: 60_000 } })
  @Post('password')
  @HttpCode(200)
  async changePassword(
    @CurrentUser() user: AuthUser,
    @Body({ schema: passwordSchema }) body: z.infer<typeof passwordSchema>,
  ) {
    const changed = await this.users.changePassword(
      user,
      body.currentPassword,
      body.newPassword,
    );
    if (!changed) throw new BadRequestException('Wrong current password');
    return this.users.startSession(user.id);
  }

  /** GET /auth/me — who is signed in. */
  @Get('me')
  me(@CurrentUser() user: AuthUser) {
    return user;
  }
}
