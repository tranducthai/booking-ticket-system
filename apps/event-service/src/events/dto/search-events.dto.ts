import { Type } from "class-transformer";
import { IsDateString, IsIn, IsInt, IsOptional, IsString, MaxLength, Min } from "class-validator";

export class SearchEventsDto {
  /**
   * Matched against the title, lineup artists, organizer name, venue/address, category and description —
   * accents optional, the last word may be unfinished, small typos tolerated (EventsService.keywordMatches).
   */
  @IsOptional()
  @IsString()
  @MaxLength(100)
  keyword?: string;

  /**
   * With a keyword: "relevance" = best matches first, one page only (no cursor) — for search-as-you-type.
   * Default "date": soonest first with cursor pagination, the same as without a keyword.
   */
  @IsOptional()
  @IsIn(["date", "relevance"])
  sort?: "date" | "relevance";

  @IsOptional()
  @IsString()
  categoryId?: string;

  @IsOptional()
  @IsString()
  location?: string;

  /** Exact province/city name as stored by the event wizard (e.g. "Thành phố Hà Nội"); older events without it are matched on their address text. */
  @IsOptional()
  @IsString()
  province?: string;

  /** docs/spec/01-business-analysis.md §3.1 "price range" — matches an event with at least one ticket type or seat zone priced >= this. */
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(0)
  minPrice?: number;

  /** Matches an event with at least one ticket type or seat zone priced <= this. */
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(0)
  maxPrice?: number;

  /** §3.1 "time" — Event.startTime >= this (ISO date/datetime string). */
  @IsOptional()
  @IsDateString()
  startDateFrom?: string;

  /** Event.endTime >= this — events that have not ended yet (a multi-day event that started earlier still counts). */
  @IsOptional()
  @IsDateString()
  endDateFrom?: string;

  /** Event.startTime <= this. */
  @IsOptional()
  @IsDateString()
  startDateTo?: string;

  /**
   * docs/spec/12-resilience-and-failure-design.md "events.search: drop
   * COUNT(*), use cursor pagination" — opaque, base64(startTime|id) from a
   * previous response's nextCursor. Omit for the first page.
   */
  @IsOptional()
  @IsString()
  cursor?: string;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  limit?: number = 20;
}
