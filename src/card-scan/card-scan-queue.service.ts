import { Inject, Injectable, OnModuleDestroy } from "@nestjs/common";
import { ConfigService } from "@nestjs/config";
import { Queue } from "bullmq";

export const CARD_SCAN_QUEUE = Symbol("CARD_SCAN_QUEUE");
export const CARD_SCAN_JOB_NAME = "recognize-card-scan";

export interface CardScanJobV1 {
  schemaVersion: 1;
  scanId: string;
  requestedByUserId: string;
}

@Injectable()
export class CardScanQueueService implements OnModuleDestroy {
  constructor(
    @Inject(CARD_SCAN_QUEUE)
    private readonly queue: Queue<CardScanJobV1>,
    private readonly config: ConfigService,
  ) {
    this.config.getOrThrow<string>("cardScan.queueName");
  }

  async onModuleDestroy(): Promise<void> {
    await this.queue.close();
  }

  async enqueue(scanId: string, requestedByUserId: string): Promise<void> {
    try {
      await this.queue.add(
        CARD_SCAN_JOB_NAME,
        { schemaVersion: 1, scanId, requestedByUserId },
        {
          jobId: scanId,
          removeOnComplete: 1000,
          removeOnFail: 5000,
        },
      );
    } catch (error) {
      if (error instanceof Error && error.message.includes("already exists")) {
        return;
      }
      throw error;
    }
  }
}
