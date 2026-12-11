import { IsString, Length } from "class-validator";

export class SupabaseLoginDto {
  /** Supabase access token from the /oauth/callback#access_token= fragment. */
  @IsString()
  @Length(20, 8192)
  accessToken!: string;

  /** The `s` query param of the callback URL — must match the tb_oauth_state cookie. */
  @IsString()
  @Length(48, 48)
  state!: string;
}
