import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { mkdir, writeFile, readFile } from 'fs/promises';
import { dirname, join } from 'path';

@Injectable()
export class StorageService {
  private readonly root: string;
  private readonly publicBaseUrl: string;

  constructor(private readonly config: ConfigService) {
    this.root = this.config.get<string>('image.storageRoot', 'storage/images');
    this.publicBaseUrl = this.config.get<string>(
      'image.publicBaseUrl',
      'http://localhost:3001/api/v1/assets',
    );
  }

  async saveImage(
    relativePath: string,
    buffer: Buffer,
    mimeType = 'image/png',
  ) {
    const fullPath = join(this.root, relativePath);
    await mkdir(dirname(fullPath), { recursive: true });
    await writeFile(fullPath, buffer);
    return {
      storagePath: relativePath,
      publicUrl: `${this.publicBaseUrl}/${relativePath}`,
      mimeType,
    };
  }

  async readImage(relativePath: string) {
    const fullPath = join(this.root, relativePath);
    return readFile(fullPath);
  }

  resolvePath(relativePath: string) {
    return join(this.root, relativePath);
  }
}
