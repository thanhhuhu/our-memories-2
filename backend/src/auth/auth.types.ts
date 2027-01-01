import type { User } from '../db/schema.js';

/** The signed-in user. The password hash never leaves the server. */
export type AuthUser = Omit<User, 'passwordHash' | 'tokenVersion'>;

declare module '@nestjs/authentication' {
  interface AuthenticationTypes {
    user: AuthUser;
    refreshTokens: false;
  }
}
