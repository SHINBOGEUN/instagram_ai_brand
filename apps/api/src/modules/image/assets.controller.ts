import {
  Controller,
  Get,
  NotFoundException,
  Param,
  Res,
} from '@nestjs/common';
import type { Response } from 'express';
import { StorageService } from './storage.service';

@Controller('assets')
export class AssetsController {
  constructor(private readonly storage: StorageService) {}

  @Get(':contentId/*')
  async serve(
    @Param('contentId') contentId: string,
    @Param() params: Record<string, string>,
    @Res() res: Response,
  ) {
    const wildcard = params['0'];
    if (!wildcard) {
      throw new NotFoundException('Asset not found');
    }
    const relativePath = `${contentId}/${wildcard}`;
    try {
      const buffer = await this.storage.readImage(relativePath);
      res.setHeader('Content-Type', 'image/png');
      res.setHeader('Cache-Control', 'public, max-age=3600');
      res.send(buffer);
    } catch {
      throw new NotFoundException(`Asset not found: ${relativePath}`);
    }
  }
}
