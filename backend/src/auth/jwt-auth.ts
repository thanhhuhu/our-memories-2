import { Injectable } from '@nestjs/common';
import {
  AuthenticationRegistry,
  JwtBearerProvider,
  type JwtClaims,
} from '@nestjs/authentication';
import type { AuthUser } from './auth.types.js';
import { UsersService } from './users.service.js';

/** Reads `Authorization: Bearer <token>` and loads the user on every request. */
@Injectable()
export class JwtAuth extends JwtBearerProvider<AuthUser> {
  constructor(
    private readonly users: UsersService,
    registry: AuthenticationRegistry,
  ) {
    super();
    registry.registerProvider(this);
  }

  validate({ sub, ver }: JwtClaims) {
    return sub ? this.users.findByToken(sub, ver) : null;
  }
}
