import { Module } from '@nestjs/common';
import { HeartsController } from './hearts.controller.js';
import { HeartsService } from './hearts.service.js';

@Module({
  controllers: [HeartsController],
  providers: [HeartsService],
  exports: [HeartsService],
})
export class HeartsModule {}
