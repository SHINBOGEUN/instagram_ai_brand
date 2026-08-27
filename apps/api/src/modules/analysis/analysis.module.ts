import { Module } from '@nestjs/common';
import { AiModule } from '../../ai/ai.module';
import { AnalysisOutputValidator } from './analysis-output.validator';
import { ImportanceScoreService } from './importance-score.service';
import { NewsAnalysisService } from './news-analysis.service';
import { NewsInputPreparer } from './news-input.preparer';
import { PromptTemplateService } from './prompt-template.service';

@Module({
  imports: [AiModule],
  providers: [
    NewsAnalysisService,
    PromptTemplateService,
    NewsInputPreparer,
    AnalysisOutputValidator,
    ImportanceScoreService,
  ],
  exports: [NewsAnalysisService, PromptTemplateService, ImportanceScoreService],
})
export class AnalysisModule {}
