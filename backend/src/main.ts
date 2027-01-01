import { StandardSchemaValidationPipe } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import type { NestExpressApplication } from '@nestjs/platform-express';
import { AppModule, ObserveInstrument } from './app.module.js';
import { allowedOrigins } from './common/origins.js';

async function bootstrap() {
  const app = await NestFactory.create<NestExpressApplication>(AppModule, {
    instrument: ObserveInstrument,
  });
  // Behind Caddy or Cloudflare Tunnel: take the visitor's address from the proxy, otherwise everybody
  // shares one limit for wrong passwords. Only set it when a proxy is really in front.
  if (process.env.TRUST_PROXY === '1') app.set('trust proxy', 1);
  app.enableCors({ origin: allowedOrigins() });
  app.enableShutdownHooks();
  app.useGlobalPipes(new StandardSchemaValidationPipe());
  await app.listen(process.env.PORT ?? 3000);
}
await bootstrap();
