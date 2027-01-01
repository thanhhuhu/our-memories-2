import { Module } from '@nestjs/common';
import { PhotoSigner } from './photo-signer.js';
import { PhotosController } from './photos.controller.js';
import { PhotosService } from './photos.service.js';

@Module({
  controllers: [PhotosController],
  providers: [PhotosService, PhotoSigner],
})
export class PhotosModule {}
