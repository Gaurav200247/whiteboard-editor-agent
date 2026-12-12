import { Controller, Get, Query } from '@nestjs/common';
import {
  ImagesService,
  type FoundImage,
  type ImageStatus,
} from './images.service';

@Controller('images')
export class ImagesController {
  constructor(private readonly images: ImagesService) {}

  @Get('status')
  status(): ImageStatus {
    return this.images.status();
  }

  /** One best match as an inline image; the browser never talks to the provider or sees its key. */
  @Get('search')
  async search(
    @Query('q') q?: string,
  ): Promise<{ found: false } | ({ found: true } & FoundImage)> {
    const query = (q ?? '').trim();
    if (!query) return { found: false };
    const found = await this.images.search(query);
    return found ? { found: true, ...found } : { found: false };
  }
}
