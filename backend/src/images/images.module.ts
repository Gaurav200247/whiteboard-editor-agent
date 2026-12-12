import { Module } from '@nestjs/common';
import { AppConfigService } from '../config';
import { ImagesController } from './images.controller';
import { ImagesService } from './images.service';

@Module({
  controllers: [ImagesController],
  providers: [
    {
      provide: ImagesService,
      inject: [AppConfigService],
      useFactory: (config: AppConfigService) =>
        new ImagesService({
          provider: config.gifProvider,
          apiKey: config.gifApiKey,
        }),
    },
  ],
  exports: [ImagesService],
})
export class ImagesModule {}
