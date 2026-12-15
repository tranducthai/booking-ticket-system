import { validate } from "class-validator";
import { IsImageUrl } from "./validators";

class Dto {
  @IsImageUrl()
  url!: unknown;
}

const ok = async (url: unknown) => (await validate(Object.assign(new Dto(), { url }))).length === 0;

describe("IsImageUrl", () => {
  it("accepts absolute http(s) URLs and this system's own media paths", async () => {
    expect(await ok("https://abc.supabase.co/storage/v1/object/public/media/avatar/a.jpg")).toBe(true);
    expect(await ok("http://localhost:4000/event/media/files/avatar/a.jpg")).toBe(true);
    // What event-service returns in production (MEDIA_STORAGE=local, MEDIA_LOCAL_BASE_URL=/event/media/files).
    expect(await ok("/event/media/files/avatar/2026/12/9f1c2b.webp")).toBe(true);
  });

  it("refuses other paths, traversal, other schemes and non-strings", async () => {
    expect(await ok("/etc/passwd")).toBe(false);
    expect(await ok("/event/media/files/../../secret")).toBe(false);
    expect(await ok("javascript:alert(1)")).toBe(false);
    expect(await ok("ftp://example.com/a.jpg")).toBe(false);
    expect(await ok("avatar.jpg")).toBe(false);
    expect(await ok(42)).toBe(false);
  });
});
