import type { INestApplicationContext } from '@nestjs/common';
import { IoAdapter } from '@nestjs/platform-socket.io';
import type { ServerOptions } from 'socket.io';
import { isAllowedOrigin } from './origin';

/**
 * Socket.IO server that only accepts upgrades from the app's own origins.
 * CORS headers alone do not stop a web page opening a WebSocket, so the
 * origin is checked on the handshake as well.
 */
export class OriginIoAdapter extends IoAdapter {
  constructor(
    app: INestApplicationContext,
    private readonly allowed: string[],
  ) {
    super(app);
  }

  createIOServer(port: number, options?: ServerOptions) {
    return super.createIOServer(port, {
      ...options,
      cors: { origin: this.allowed },
      allowRequest: (req, callback) =>
        callback(null, isAllowedOrigin(req.headers.origin, this.allowed)),
    });
  }
}
