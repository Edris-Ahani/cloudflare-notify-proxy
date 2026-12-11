import { IsOptional, IsString } from "class-validator";

export class DeployWorkerDto {
  @IsOptional()
  @IsString()
  botId?: string;

  @IsOptional()
  @IsString()
  defaultChatId?: string;

  @IsOptional()
  @IsString()
  scriptName?: string;
}
