import { Transform, Type } from "class-transformer";
import { ArrayMaxSize, ArrayMinSize, IsArray, IsBoolean, IsOptional, IsString, Length, Matches, ValidateNested } from "class-validator";
import { trimString } from "../../common/validators";
import { SeatCanvasDto, SeatCellDto } from "../dto/create-seat-map.dto";

/** One zone of a saved hall: its name, colour, whether it is standing, and the cells it covers. No price, no capacity — those belong to each event. */
export class TemplateZoneDto {
  @Transform(trimString)
  @IsString()
  @Length(1, 60, { message: "Tên khu từ 1 đến 60 ký tự" })
  name!: string;

  @IsOptional()
  @Matches(/^#[0-9a-f]{6}$/i, { message: "color must be #rrggbb" })
  color?: string;

  @IsOptional()
  @IsBoolean()
  isGeneral?: boolean;

  /** Seats (seated zone) or the drawn area (standing zone). */
  @IsArray()
  @ArrayMaxSize(4800)
  @ValidateNested({ each: true })
  @Type(() => SeatCellDto)
  cells!: SeatCellDto[];
}

/** The hall's shape: the canvas and its zones — what is reused from event to event. */
export class TemplateDataDto {
  @ValidateNested()
  @Type(() => SeatCanvasDto)
  canvas!: SeatCanvasDto;

  @IsArray()
  @ArrayMinSize(1)
  @ArrayMaxSize(30)
  @ValidateNested({ each: true })
  @Type(() => TemplateZoneDto)
  zones!: TemplateZoneDto[];
}

export class CreateSeatMapTemplateDto {
  @Transform(trimString)
  @IsString()
  @Length(1, 80, { message: "Tên mẫu từ 1 đến 80 ký tự" })
  name!: string;

  @ValidateNested()
  @Type(() => TemplateDataDto)
  data!: TemplateDataDto;
}
