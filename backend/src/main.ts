import { NestFactory } from '@nestjs/core';
import { Logger } from '@nestjs/common';
import { AppModule } from './app.module';
import { AppConfigService } from './config';
import { OriginIoAdapter } from './core/http';

async function bootstrap() {
  const app = await NestFactory.create(AppModule);
  const config = app.get(AppConfigService);
  app.enableCors({ origin: config.corsOrigins });
  app.useWebSocketAdapter(new OriginIoAdapter(app, config.corsOrigins));
  await app.listen(config.port);
  Logger.log(
    `Server listening on http://localhost:${config.port}`,
    'Bootstrap',
  );
  Logger.log(
    `WebSocket http://localhost:${config.port}/socket.io/`,
    'Bootstrap',
  );
}
void bootstrap();
