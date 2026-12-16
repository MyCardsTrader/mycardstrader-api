import { createHash } from "node:crypto";
import { Inject, Injectable } from "@nestjs/common";
import { ConfigService } from "@nestjs/config";
import {
  GetObjectCommand,
  PutObjectCommand,
  S3Client,
} from "@aws-sdk/client-s3";
import { getSignedUrl } from "@aws-sdk/s3-request-presigner";
import sharp from "sharp";
import { ImageAsset, UploadedImage } from "./card-scan.types";

export const R2_CLIENT = Symbol("R2_CLIENT");
export const R2_PRESIGNER = Symbol("R2_PRESIGNER");
export type R2Presigner = typeof getSignedUrl;

const EXTENSIONS: Record<string, string> = {
  "image/jpeg": "jpg",
  "image/png": "png",
  "image/webp": "webp",
};

@Injectable()
export class R2StorageService {
  constructor(
    @Inject(R2_CLIENT) private readonly client: S3Client,
    @Inject(R2_PRESIGNER) private readonly presign: R2Presigner,
    private readonly config: ConfigService,
  ) {}

  async uploadOriginal(
    scanId: string,
    file: UploadedImage,
  ): Promise<ImageAsset> {
    const pipeline = sharp(file.buffer).rotate();
    const normalized =
      file.mimetype === "image/jpeg"
        ? await pipeline.jpeg().toBuffer({ resolveWithObject: true })
        : file.mimetype === "image/webp"
          ? await pipeline.webp().toBuffer({ resolveWithObject: true })
          : await pipeline.png().toBuffer({ resolveWithObject: true });
    const checksumSha256 = createHash("sha256")
      .update(normalized.data)
      .digest("hex");
    const bucket = this.config.getOrThrow<string>("cardScan.r2.bucket");
    const objectKey = `card-scans/${scanId}/original/${checksumSha256}.${EXTENSIONS[file.mimetype]}`;
    const uploaded = await this.client.send(
      new PutObjectCommand({
        Bucket: bucket,
        Key: objectKey,
        Body: normalized.data,
        ContentType: file.mimetype,
        ChecksumSHA256: createHash("sha256")
          .update(normalized.data)
          .digest("base64"),
      }),
    );
    const expiresAt = new Date();
    expiresAt.setUTCDate(
      expiresAt.getUTCDate() +
        this.config.getOrThrow<number>("cardScan.assetTtlDays"),
    );
    return {
      provider: "cloudflare-r2",
      bucket,
      jurisdiction: "eu",
      objectKey,
      checksumSha256,
      etag: uploaded.ETag?.split('"').join(""),
      contentType: file.mimetype as ImageAsset["contentType"],
      width: normalized.info.width,
      height: normalized.info.height,
      byteSize: normalized.data.length,
      expiresAt,
      archive: { status: "pending" },
    };
  }

  signObject(objectKey: string): Promise<string> {
    return this.presign(
      this.client,
      new GetObjectCommand({
        Bucket: this.config.getOrThrow<string>("cardScan.r2.bucket"),
        Key: objectKey,
      }),
      {
        expiresIn: this.config.getOrThrow<number>(
          "cardScan.signedUrlTtlSeconds",
        ),
      },
    );
  }
}
