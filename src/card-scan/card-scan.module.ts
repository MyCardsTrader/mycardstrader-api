/* istanbul ignore file */
import { HttpModule } from "@nestjs/axios";
import { Module } from "@nestjs/common";
import { MongooseModule } from "@nestjs/mongoose";
import { ConfigService } from "@nestjs/config";
import { S3Client } from "@aws-sdk/client-s3";
import { getSignedUrl } from "@aws-sdk/s3-request-presigner";
import { Queue } from "bullmq";
import { AuthModule } from "../auth/auth.module";
import { UserModule } from "../user/user.module";
import { BulkImportAccessGuard } from "./bulk-import-access.guard";
import { CardPrintingResolver } from "./card-printing-resolver.service";
import { CardScanController } from "./card-scan.controller";
import { CardScanService } from "./card-scan.service";
import { OpenRouterService } from "./openrouter.service";
import { CardScan, CardScanSchema } from "./schema/card-scan.schema";
import { ScryfallService } from "./scryfall.service";
import {
  CARD_SCAN_QUEUE,
  CardScanJobV1,
  CardScanQueueService,
} from "./card-scan-queue.service";
import {
  R2_CLIENT,
  R2_PRESIGNER,
  R2StorageService,
} from "./r2-storage.service";
@Module({
  imports: [
    AuthModule,
    UserModule,
    HttpModule,
    MongooseModule.forFeature([
      { name: CardScan.name, schema: CardScanSchema },
    ]),
  ],
  controllers: [CardScanController],
  providers: [
    CardScanService,
    OpenRouterService,
    ScryfallService,
    CardPrintingResolver,
    BulkImportAccessGuard,
    CardScanQueueService,
    R2StorageService,
    {
      provide: CARD_SCAN_QUEUE,
      inject: [ConfigService],
      useFactory: (config: ConfigService) => {
        const redisUrl = new URL(
          config.getOrThrow<string>("cardScan.redisUrl"),
        );
        return new Queue<CardScanJobV1>(
          config.getOrThrow<string>("cardScan.queueName"),
          {
            connection: {
              host: redisUrl.hostname,
              port: Number(redisUrl.port || 6379),
              username: redisUrl.username || undefined,
              password: redisUrl.password || undefined,
              tls: redisUrl.protocol === "rediss:" ? {} : undefined,
              maxRetriesPerRequest: null,
            },
          },
        );
      },
    },
    {
      provide: R2_CLIENT,
      inject: [ConfigService],
      useFactory: (config: ConfigService) =>
        new S3Client({
          endpoint: config.getOrThrow<string>("cardScan.r2.endpoint"),
          region: config.getOrThrow<string>("cardScan.r2.region"),
          credentials: {
            accessKeyId: config.getOrThrow<string>("cardScan.r2.accessKeyId"),
            secretAccessKey: config.getOrThrow<string>(
              "cardScan.r2.secretAccessKey",
            ),
          },
        }),
    },
    { provide: R2_PRESIGNER, useValue: getSignedUrl },
  ],
})
export class CardScanModule {}
