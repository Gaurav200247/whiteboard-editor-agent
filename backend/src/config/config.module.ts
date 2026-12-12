import { Global, Module } from '@nestjs/common';
import { ConfigModule as NestConfigModule } from '@nestjs/config';
import { AppConfigService } from './app-config.service';
import { parseEnv } from './env.schema';

@Global()
@Module({
  // forRoot loads .env into process.env before the factory below parses it.
  imports: [NestConfigModule.forRoot({ isGlobal: true })],
  providers: [
    {
      provide: AppConfigService,
      useFactory: () => new AppConfigService(parseEnv(process.env)),
    },
  ],
  exports: [AppConfigService],
})
export class ConfigModule {}
