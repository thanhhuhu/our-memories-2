import { Injectable } from '@nestjs/common';
import {
  AuthenticationRegistry,
  PasswordResetHandler,
  type PasswordResetLink,
} from '@nestjs/authentication';
import { MailService } from '../mail/mail.service.js';
import { UsersService } from './users.service.js';

/** What the library's PasswordResetService needs from us: the account, the email, the new password. */
@Injectable()
export class PasswordReset extends PasswordResetHandler {
  constructor(
    private readonly users: UsersService,
    private readonly mail: MailService,
    registry: AuthenticationRegistry,
  ) {
    super();
    registry.registerHandler('passwordReset', this);
  }

  async findUser(email: string) {
    return (await this.users.findByEmail(email)) ?? null;
  }

  send({ email, url }: PasswordResetLink) {
    return this.mail.sendPasswordReset(email, url);
  }

  updatePassword(userId: string, passwordHash: string) {
    return this.users.setPasswordHash(userId, passwordHash);
  }
}
