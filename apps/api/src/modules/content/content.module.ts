import { Module } from '@nestjs/common';
import { AiModule } from '../../ai/ai.module';
import { AnalysisModule } from '../analysis/analysis.module';
import { BrandGuideService } from './brand-guide.service';
import { ContentController } from './content.controller';
import { ContentGenerationService } from './content-generation.service';
import { ContentOutputValidator } from './content-output.validator';
import { ContentPlannerService } from './content-planner.service';
import { ContentPromptBootstrap } from './content-prompt.bootstrap';
import { ContentWriterService } from './content-writer.service';

@Module({
  imports: [AiModule, AnalysisModule],
  controllers: [ContentController],
  providers: [
    BrandGuideService,
    ContentPromptBootstrap,
    ContentOutputValidator,
    ContentPlannerService,
    ContentWriterService,
    ContentGenerationService,
  ],
  exports: [ContentGenerationService, BrandGuideService],
})
export class ContentModule {}
