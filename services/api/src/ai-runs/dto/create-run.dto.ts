import {
  ArrayMaxSize,
  IsArray,
  IsIn,
  IsNotEmpty,
  IsOptional,
  IsString,
  Length,
} from 'class-validator';
import type { AgentType, RunPolicy } from '@studyflow/contracts';

export const AGENT_TYPES: readonly AgentType[] = [
  'tutor',
  'explainer',
  'quiz',
  'reviewer',
  'researcher',
];

export const RUN_POLICIES: readonly RunPolicy[] = ['ask', 'plan', 'craft'];

export class CreateRunDto {
  @IsString()
  @IsNotEmpty()
  workspaceId!: string;

  @IsIn(AGENT_TYPES)
  agent!: AgentType;

  @IsString()
  @Length(1, 20000)
  input!: string;

  @IsOptional()
  @IsArray()
  @ArrayMaxSize(50)
  @IsString({ each: true })
  documentIds?: string[];

  @IsOptional()
  @IsIn(RUN_POLICIES)
  policy?: RunPolicy;
}
