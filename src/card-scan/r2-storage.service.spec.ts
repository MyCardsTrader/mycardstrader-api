import sharp from "sharp";
import { ConfigService } from "@nestjs/config";
import { R2StorageService } from "./r2-storage.service";

const config = {
  getOrThrow: jest.fn((key: string) => {
    const values: Record<string, unknown> = {
      "cardScan.r2.bucket": "private-scans",
      "cardScan.assetTtlDays": 30,
      "cardScan.signedUrlTtlSeconds": 300,
    };
    return values[key];
  }),
};

describe("R2StorageService", () => {
  const client = { send: jest.fn() };
  const presign = jest.fn();
  let service: R2StorageService;

  beforeEach(() => {
    jest.clearAllMocks();
    client.send.mockResolvedValue({ ETag: '"etag"' });
    presign.mockResolvedValue("https://signed.example/crop");
    service = new R2StorageService(
      client as never,
      presign,
      config as unknown as ConfigService,
    );
  });

  it("normalizes and uploads an original image under its SHA-256 key", async () => {
    const input = await sharp({
      create: { width: 3, height: 2, channels: 3, background: "red" },
    })
      .png()
      .toBuffer();

    const asset = await service.uploadOriginal("scan-1", {
      buffer: input,
      mimetype: "image/png",
      size: input.length,
    });

    expect(asset).toMatchObject({
      provider: "cloudflare-r2",
      jurisdiction: "eu",
      bucket: "private-scans",
      contentType: "image/png",
      width: 3,
      height: 2,
      etag: "etag",
      archive: { status: "pending" },
    });
    expect(asset.objectKey).toMatch(
      /^card-scans\/scan-1\/original\/[a-f0-9]{64}\.png$/,
    );
    expect(asset.checksumSha256).toMatch(/^[a-f0-9]{64}$/);
    expect(client.send).toHaveBeenCalledTimes(1);
  });

  it("creates a short-lived URL without persisting it", async () => {
    await expect(service.signObject("crop-key")).resolves.toBe(
      "https://signed.example/crop",
    );
    expect(presign).toHaveBeenCalledWith(client, expect.anything(), {
      expiresIn: 300,
    });
  });
});
