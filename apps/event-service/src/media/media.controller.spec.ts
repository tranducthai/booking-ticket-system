import { NotFoundException } from "@nestjs/common";
import { mkdtempSync, mkdirSync, writeFileSync } from "fs";
import { tmpdir } from "os";
import { join } from "path";
import { MediaController } from "./media.controller";
import { MediaService } from "./media.service";

const FILE = "751422b9-185d-4a1f-bbdf-edced4dd21ff.jpg";

function fakeRes() {
  const headers: Record<string, string> = {};
  const res: any = {
    headersSent: false,
    statusCode: 200,
    setHeader: (k: string, v: string) => ((headers[k.toLowerCase()] = v), res),
    status: (c: number) => ((res.statusCode = c), res),
    end: jest.fn(),
    sendFile: jest.fn(),
  };
  return { res, headers };
}

describe("MediaController.file caching", () => {
  const root = mkdtempSync(join(tmpdir(), "media-"));
  mkdirSync(join(root, "banner", "u1"), { recursive: true });
  writeFileSync(join(root, "banner", "u1", FILE), "img");
  const controller = new MediaController({ readRoot: root } as unknown as MediaService);

  it("marks a rejected path as no-store before throwing 404", () => {
    const { res, headers } = fakeRes();
    expect(() => controller.file("banner", "u1", "../etc.jpg", res)).toThrow(NotFoundException);
    expect(headers["cache-control"]).toBe("no-store");
  });

  it("serves a found file as immutable", () => {
    const { res } = fakeRes();
    controller.file("banner", "u1", FILE, res);
    expect(res.sendFile).toHaveBeenCalledWith(join(root, "banner", "u1", FILE), { headers: { "Cache-Control": "public, max-age=31536000, immutable" } }, expect.any(Function));
  });

  it("answers a missing file with a non-cacheable 404", () => {
    const { res, headers } = fakeRes();
    res.sendFile.mockImplementation((_p: string, _o: unknown, cb: (e?: Error) => void) => cb(new Error("ENOENT")));
    controller.file("banner", "u1", FILE, res);
    expect(res.statusCode).toBe(404);
    expect(headers["cache-control"]).toBe("no-store");
    expect(res.end).toHaveBeenCalled();
  });
});
