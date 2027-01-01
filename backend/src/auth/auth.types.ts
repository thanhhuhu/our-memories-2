import type { User } from '../db/schema.js';

/** The signed-in user. The password hash never leaves UsersService. */
export type AuthUser = Omit<User, 'passwordHash'>;

declare module '@nestjs/authentication' {
  interface AuthenticationTypes {
    user: AuthUser;
    refreshTokens: false;
  }
}
