import { registerAs } from "@nestjs/config";
import { parseInteger } from "./env";
export const DEFAULT_OPENROUTER_MODEL = "qwen/qwen3.7-flash";
export const DEFAULT_EXTERNAL_HTTP_TIMEOUT_MS = 15_000;
export const DEFAULT_CARD_SCAN_MAX_IMAGE_BYTES = 10 * 1024 * 1024;
export const DEFAULT_CARD_SCAN_QUEUE_NAME = "card-scan-recognition";
export const DEFAULT_CARD_SCAN_ASSET_TTL_DAYS = 30;
export const DEFAULT_CARD_SCAN_SIGNED_URL_TTL_SECONDS = 300;
export default registerAs("cardScan", () => ({
  openRouterApiKey: process.env.OPENROUTER_API_KEY ?? "",
  openRouterModel: process.env.OPENROUTER_MODEL ?? DEFAULT_OPENROUTER_MODEL,
  externalHttpTimeoutMs: parseInteger(
    process.env.CARD_SCAN_HTTP_TIMEOUT_MS,
    DEFAULT_EXTERNAL_HTTP_TIMEOUT_MS,
  ),
  maxImageBytes: parseInteger(
    process.env.CARD_SCAN_MAX_IMAGE_BYTES,
    DEFAULT_CARD_SCAN_MAX_IMAGE_BYTES,
  ),
  queueName: process.env.CARD_SCAN_QUEUE_NAME ?? DEFAULT_CARD_SCAN_QUEUE_NAME,
  redisUrl: process.env.REDIS_URL ?? "",
  r2: {
    endpoint: process.env.R2_ENDPOINT ?? "",
    region: process.env.R2_REGION ?? "auto",
    bucket: process.env.R2_BUCKET_NAME ?? "",
    accessKeyId: process.env.R2_ACCESS_KEY_ID ?? "",
    secretAccessKey: process.env.R2_SECRET_ACCESS_KEY ?? "",
  },
  assetTtlDays: parseInteger(
    process.env.CARD_SCAN_ASSET_TTL_DAYS,
    DEFAULT_CARD_SCAN_ASSET_TTL_DAYS,
  ),
  signedUrlTtlSeconds: parseInteger(
    process.env.CARD_SCAN_SIGNED_URL_TTL_SECONDS,
    DEFAULT_CARD_SCAN_SIGNED_URL_TTL_SECONDS,
  ),
}));
