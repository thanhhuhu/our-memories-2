import { Logger } from '@nestjs/common';
import { ExecutionContextHost } from '@nestjs/core/helpers/execution-context-host.js';
import {
  type OnGatewayInit,
  WebSocketGateway,
  WebSocketServer,
} from '@nestjs/websockets';
import type { Server, Socket } from 'socket.io';
import { JwtAuth } from '../auth/jwt-auth.js';
import { UsersService } from '../auth/users.service.js';
import { type Change, ChangesService } from '../changes/changes.service.js';
import { allowedOrigins } from '../common/origins.js';

const PEOPLE = 'people';
const devicesOf = (userId: string) => `user:${userId}`;

/** What the app receives. Of something deleted it only needs to know which one it was. */
export const toEvent = ({ resource, op, row }: Change) => ({
  resource,
  op,
  row: op === 'delete' && 'id' in row ? { id: row.id } : row,
});

/** Socket.IO: sends `changed` to every signed-in device, the sender's included. Nothing is received. */
@WebSocketGateway({
  cors: {
    origin: (
      origin: string | undefined,
      answer: (error: Error | null, allow: boolean) => void,
    ) => answer(null, !!origin && allowedOrigins().includes(origin)),
  },
})
export class RealtimeGateway implements OnGatewayInit<Server> {
  private readonly logger = new Logger(RealtimeGateway.name);
  @WebSocketServer() private readonly server: Server;

  constructor(
    private readonly auth: JwtAuth,
    private readonly users: UsersService,
    private readonly changes: ChangesService,
  ) {}

  afterInit(server: Server) {
    server.use((socket, next) => {
      this.join(socket).then(
        () => next(),
        () => next(new Error('Unauthorized')),
      );
    });
    this.changes.subscribe((change) =>
      this.server.to(PEOPLE).emit('changed', toEvent(change)),
    );
    // A new password: old tokens are no longer valid, so their connections end too.
    this.users.onTokensRevoked((userId) =>
      this.server.in(devicesOf(userId)).disconnectSockets(true),
    );
    this.logger.log('Live updates are ready');
  }

  /** The same check as for HTTP requests; the token comes in `auth.token`. */
  private async join(socket: Socket) {
    const context = new ExecutionContextHost([socket]);
    context.setType('ws');
    const signedIn = await this.auth.authenticate(context);
    if (!signedIn) throw new Error('No token');
    await socket.join([PEOPLE, devicesOf(signedIn.user.id)]);
  }
}
