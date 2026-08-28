import { IsOptional, IsString, MaxLength, MinLength } from 'class-validator';

export class ActorDto {
  @IsOptional()
  @IsString()
  @MaxLength(200)
  actor?: string;
}

export class RejectPublicationDto extends ActorDto {
  @IsString()
  @MinLength(1)
  @MaxLength(2000)
  reason!: string;
}

export class PublishPublicationDto extends ActorDto {
  /** Required one-time token from POST .../preflight */
  @IsString()
  @MinLength(8)
  @MaxLength(4000)
  confirmationToken!: string;
}
