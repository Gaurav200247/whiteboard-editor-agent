import { MiddlewareConsumer, Module, NestModule } from '@nestjs/common';
import { ConfigModule } from './config';
import { HealthModule } from './core/health';
import { LoggerMiddleware } from './core/http';

@Module({ imports: [ConfigModule, HealthModule] })
export class AppModule implements NestModule {
  configure(consumer: MiddlewareConsumer) {
    consumer.apply(LoggerMiddleware).forRoutes('*');
  }
}
