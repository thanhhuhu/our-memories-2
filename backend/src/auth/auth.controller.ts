import {
  Body,
  Controller,
  Get,
  HttpCode,
  Post,
  UnauthorizedException,
  UseGuards,
} from '@nestjs/common';
import { CurrentUser, Public, TokenService } from '@nestjs/authentication';
import { Throttle, ThrottlerGuard } from '@nestjs/throttler';
import { z } from 'zod';
import type { AuthUser } from './auth.types.js';
import { UsersService } from './users.service.js';

const loginSchema = z.object({
  email: z.string().min(1),
  password: z.string().min(1),
});

@Controller('auth')
export class AuthController {
  constructor(
    private readonly users: UsersService,
    private readonly tokens: TokenService,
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
    const { accessToken } = await this.tokens.issue(user.id, {
      method: 'password',
    });
    return { accessToken, user };
  }

  /** GET /auth/me — who is signed in. */
  @Get('me')
  me(@CurrentUser() user: AuthUser) {
    return user;
  }
}
