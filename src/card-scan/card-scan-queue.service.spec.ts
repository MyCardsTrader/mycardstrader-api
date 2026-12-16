import { ConfigService } from "@nestjs/config";
import { CardScanQueueService } from "./card-scan-queue.service";

describe("CardScanQueueService", () => {
  const queue = { add: jest.fn(), close: jest.fn() };
  const config = {
    getOrThrow: jest.fn(() => "card-scan-recognition"),
  };
  let service: CardScanQueueService;

  beforeEach(() => {
    jest.clearAllMocks();
    service = new CardScanQueueService(
      queue as never,
      config as unknown as ConfigService,
    );
  });

  it("publishes the stable v1 recognition job with the scan id as job id", async () => {
    queue.add.mockResolvedValue({ id: "scan-1" });

    await service.enqueue("scan-1", "user-1");

    expect(queue.add).toHaveBeenCalledWith(
      "recognize-card-scan",
      { schemaVersion: 1, scanId: "scan-1", requestedByUserId: "user-1" },
      { jobId: "scan-1", removeOnComplete: 1000, removeOnFail: 5000 },
    );
  });

  it("treats a duplicate job id as an idempotent success", async () => {
    queue.add.mockRejectedValue(new Error("Job scan-1 already exists"));
    await expect(service.enqueue("scan-1", "user-1")).resolves.toBeUndefined();
  });

  it("rethrows producer failures", async () => {
    queue.add.mockRejectedValue(new Error("redis offline"));
    await expect(service.enqueue("scan-1", "user-1")).rejects.toThrow(
      "redis offline",
    );
  });

  it("closes the producer connection during shutdown", async () => {
    queue.close.mockResolvedValue(undefined);
    await service.onModuleDestroy();
    expect(queue.close).toHaveBeenCalledTimes(1);
  });
});
