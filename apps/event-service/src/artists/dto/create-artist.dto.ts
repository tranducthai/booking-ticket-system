import { Transform } from "class-transformer";
import { IsObject, IsOptional, IsString, Length, MaxLength, MinLength } from "class-validator";
import { trimString, IsImageUrl } from "../../common/validators";
import { IsSocialLinks } from "./social-links.validator";

export class CreateArtistDto {
  @Transform(trimString)
  @IsString()
  @Length(1, 100, { message: "Tên nghệ sĩ từ 1 đến 100 ký tự" })
  name!: string;

  @IsOptional()
  @IsImageUrl({ message: "Ảnh đại diện không hợp lệ" })
  avatarUrl?: string;

  @IsOptional()
  @IsImageUrl({ message: "Ảnh bìa không hợp lệ" })
  coverUrl?: string;

  @IsOptional()
  @IsString()
  @MaxLength(2000, { message: "Giới thiệu tối đa 2000 ký tự" })
  bio?: string;

  /** Admin only: the organizer (partner) the new artist belongs to; ignored for an organizer, who always owns what they create. */
  @IsOptional()
  @IsString()
  @MaxLength(64)
  organizerId?: string;

  /** Loose shape on purpose — {facebook?, instagram?, youtube?, spotify?, tiktok?}, see schema.prisma's own comment on Artist.socialLinks. */
  @IsOptional()
  @IsObject()
  @IsSocialLinks()
  socialLinks?: Record<string, string>;
}
