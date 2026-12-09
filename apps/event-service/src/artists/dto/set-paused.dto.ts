import { IsBoolean } from "class-validator";

export class SetPausedDto {
  @IsBoolean()
  paused!: boolean;
}
