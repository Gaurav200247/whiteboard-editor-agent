import { MiddlewareConsumer, Module, NestModule } from '@nestjs/common';
import { AgentModule } from './agent/agent.module';
import { ConfigModule } from './config';
import { HealthModule } from './core/health';
import { ImagesModule } from './images';
import { LoggerMiddleware } from './core/http';

@Module({ imports: [ConfigModule, HealthModule, ImagesModule, AgentModule] })
export class AppModule implements NestModule {
  configure(consumer: MiddlewareConsumer) {
    consumer.apply(LoggerMiddleware).forRoutes('*');
  }
}
