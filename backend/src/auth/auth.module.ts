import { Module } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { AuthenticationModule } from '@nestjs/authentication';
import { ThrottlerModule } from '@nestjs/throttler';
import { allowedOrigins } from '../common/origins.js';
import { MailModule } from '../mail/mail.module.js';
import { AuthController } from './auth.controller.js';
import { EmailTokensStore } from './email-tokens.store.js';
import { JwtAuth } from './jwt-auth.js';
import { PasswordReset } from './password-reset.js';
import { UsersService } from './users.service.js';

/** Every route needs a token unless it is marked @Public(). */
@Module({
  imports: [
    MailModule,
    AuthenticationModule.forRootAsync({
      inject: [ConfigService],
      useFactory: (config: ConfigService) => ({
        accessToken: {
          key: config.getOrThrow<string>('JWT_SECRET'),
          ttl: '30d',
        },
        refreshToken: false,
        passwordReset: {
          url: new URL(
            '/reset-password',
            config.get<string>('APP_URL') ||
              allowedOrigins()[0] ||
              'http://localhost:8081',
          ).href,
          ttl: '30m',
        },
        // Only for cookie sessions, which we don't use. Reset links are in the database (EmailTokensStore).
        allowInMemoryStorage: true,
      }),
    }),
    ThrottlerModule.forRoot([{ limit: 100, ttl: 60_000 }]),
  ],
  controllers: [AuthController],
  providers: [UsersService, JwtAuth, EmailTokensStore, PasswordReset],
  exports: [UsersService, JwtAuth],
})
export class AuthModule {}
