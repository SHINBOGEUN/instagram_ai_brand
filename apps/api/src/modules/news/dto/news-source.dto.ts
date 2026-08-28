import {
  IsBoolean,
  IsIn,
  IsInt,
  IsObject,
  IsOptional,
  IsString,
  IsUrl,
  Max,
  MaxLength,
  Min,
  MinLength,
  ValidateIf,
} from 'class-validator';
import { NEWS_SOURCE_TYPES } from '../news-source.types';

const SOURCE_TYPES = [
  NEWS_SOURCE_TYPES.MANUAL,
  NEWS_SOURCE_TYPES.RSS,
  NEWS_SOURCE_TYPES.NEWS_API,
] as const;

const INGEST_ROLES = ['PUBLISHER', 'DISCOVERY'] as const;

export class CreateNewsSourceDto {
  @IsString()
  @MinLength(1)
  @MaxLength(200)
  name!: string;

  @IsOptional()
  @IsIn([...SOURCE_TYPES])
  type?: string;

  @IsOptional()
  @IsString()
  @MaxLength(2000)
  baseUrl?: string;

  @ValidateIf((o: CreateNewsSourceDto) => o.type === NEWS_SOURCE_TYPES.RSS)
  @IsString()
  @IsUrl({ require_tld: true, protocols: ['http', 'https'] })
  @MaxLength(2000)
  feedUrl?: string;

  @IsOptional()
  @IsObject()
  configJson?: Record<string, unknown>;

  @IsOptional()
  @IsIn([...INGEST_ROLES])
  ingestRole?: string;

  @IsOptional()
  @IsString()
  @MaxLength(4000)
  policyNote?: string;

  @IsOptional()
  @IsUrl({ require_tld: true, protocols: ['http', 'https'] })
  @MaxLength(2000)
  termsUrl?: string;

  @IsOptional()
  @IsBoolean()
  attributionRequired?: boolean;

  @IsOptional()
  @IsInt()
  @Min(5)
  @Max(24 * 60)
  pollIntervalMinutes?: number;

  @IsOptional()
  @IsBoolean()
  isActive?: boolean;
}

export class UpdateNewsSourceDto {
  @IsOptional()
  @IsString()
  @MinLength(1)
  @MaxLength(200)
  name?: string;

  @IsOptional()
  @IsIn([...SOURCE_TYPES])
  type?: string;

  @IsOptional()
  @IsString()
  @MaxLength(2000)
  baseUrl?: string | null;

  @IsOptional()
  @ValidateIf((_, v) => v !== null)
  @IsUrl({ require_tld: true, protocols: ['http', 'https'] })
  @MaxLength(2000)
  feedUrl?: string | null;

  @IsOptional()
  @IsObject()
  configJson?: Record<string, unknown> | null;

  @IsOptional()
  @IsIn([...INGEST_ROLES])
  ingestRole?: string;

  @IsOptional()
  @IsString()
  @MaxLength(4000)
  policyNote?: string | null;

  @IsOptional()
  @ValidateIf((_, v) => v !== null)
  @IsUrl({ require_tld: true, protocols: ['http', 'https'] })
  @MaxLength(2000)
  termsUrl?: string | null;

  @IsOptional()
  @IsBoolean()
  attributionRequired?: boolean;

  @IsOptional()
  @IsInt()
  @Min(5)
  @Max(24 * 60)
  pollIntervalMinutes?: number;

  @IsOptional()
  @IsBoolean()
  isActive?: boolean;
}
