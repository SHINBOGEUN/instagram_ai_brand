import {
  IsArray,
  IsObject,
  IsOptional,
  IsString,
} from 'class-validator';

export class UpdateBrandGuideDto {
  @IsOptional()
  @IsString()
  brandName?: string;

  @IsOptional()
  @IsString()
  brandDescription?: string;

  @IsOptional()
  @IsString()
  toneOfVoice?: string;

  @IsOptional()
  @IsString()
  targetAudience?: string;

  @IsOptional()
  @IsString()
  ctaStyle?: string;

  @IsOptional()
  @IsString()
  contentRules?: string;

  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  preferredExpressions?: string[];

  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  prohibitedExpressions?: string[];

  @IsOptional()
  @IsObject()
  emojiPolicy?: Record<string, unknown>;

  @IsOptional()
  @IsObject()
  hashtagPolicy?: Record<string, unknown>;

  @IsOptional()
  @IsString()
  primaryColor?: string;

  @IsOptional()
  @IsString()
  secondaryColor?: string;

  @IsOptional()
  @IsString()
  accentColor?: string;

  @IsOptional()
  @IsString()
  fontFamily?: string;

  @IsOptional()
  @IsObject()
  imageStyle?: Record<string, unknown>;

  @IsOptional()
  @IsObject()
  carouselStyle?: Record<string, unknown>;

  @IsOptional()
  @IsObject()
  headlineStyle?: Record<string, unknown>;

  @IsOptional()
  @IsObject()
  bodyStyle?: Record<string, unknown>;
}
