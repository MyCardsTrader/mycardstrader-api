import {
  BadRequestException,
  NotFoundException,
  ServiceUnavailableException,
} from "@nestjs/common";
import { CardScanService } from "./card-scan.service";
import { CardPrintingResolver } from "./card-printing-resolver.service";
import { OpenRouterService } from "./openrouter.service";
import { CardScanStatus, ScanCardStatus } from "./card-scan.types";
import { CardScanQueueService } from "./card-scan-queue.service";
import { R2StorageService } from "./r2-storage.service";
const printing = {
  scryfallId: "11111111-1111-4111-8111-111111111111",
  oracleId: "22222222-2222-4222-8222-222222222222",
  name: "Sol Ring",
  set: "cmm",
  collectorNumber: "395",
};
describe("CardScanService qualification and ownership", () => {
  const model = { findOne: jest.fn() };
  const config = { getOrThrow: jest.fn() };
  let service: CardScanService;
  beforeEach(() => {
    jest.resetAllMocks();
    service = new CardScanService(
      model as never,
      {} as OpenRouterService,
      {} as CardPrintingResolver,
      config as never,
      {} as R2StorageService,
      {} as CardScanQueueService,
    );
  });
  it("accepts a stored validated candidate and marks the scan ready", async () => {
    const scan = {
      cards: [
        {
          id: "card-1",
          quantity: 1,
          status: ScanCardStatus.AMBIGUOUS,
          detected: { name: "Sol Ring", quantity: 1 },
          candidates: [printing],
        },
      ],
      status: CardScanStatus.NEEDS_REVIEW,
      save: jest.fn().mockResolvedValue(undefined),
    };
    model.findOne.mockResolvedValue(scan);
    const result = await service.qualifyCard(
      "user-1",
      "scan-1",
      "card-1",
      printing.scryfallId,
    );
    expect(result.status).toBe(CardScanStatus.READY);
    expect(result.cards[0]).toMatchObject({
      status: ScanCardStatus.RESOLVED,
      resolved: printing,
    });
    expect(scan.save).toHaveBeenCalled();
  });
  it("marks a scan imported when only not-found cards remain", async () => {
    const scan = {
      cards: [{ id: "missing", status: ScanCardStatus.NOT_FOUND }],
      status: CardScanStatus.NEEDS_REVIEW,
      save: jest.fn().mockResolvedValue(undefined),
    };
    model.findOne.mockResolvedValue(scan);
    await expect(service.markImported("user-1", "scan-1")).resolves.toBe(scan);
    expect(scan.status).toBe(CardScanStatus.IMPORTED);
    expect(scan.save).toHaveBeenCalled();
  });
  it("rejects completion while an ambiguous card remains", async () => {
    model.findOne.mockResolvedValue({
      cards: [{ id: "ambiguous", status: ScanCardStatus.AMBIGUOUS }],
    });
    await expect(service.markImported("user-1", "scan-1")).rejects.toThrow(
      BadRequestException,
    );
  });
  it("rejects a Scryfall id outside the stored candidates", async () => {
    model.findOne.mockResolvedValue({
      cards: [{ id: "card-1", candidates: [printing] }],
    });
    await expect(
      service.qualifyCard(
        "user-1",
        "scan-1",
        "card-1",
        "33333333-3333-4333-8333-333333333333",
      ),
    ).rejects.toThrow(BadRequestException);
  });
  it("rejects qualification when no candidates were stored", async () => {
    model.findOne.mockResolvedValue({ cards: [{ id: "card-1" }] });
    await expect(
      service.qualifyCard("user-1", "scan-1", "card-1", printing.scryfallId),
    ).rejects.toThrow(BadRequestException);
  });
  it("returns not found instead of exposing another user's scan", async () => {
    model.findOne.mockResolvedValue(null);
    await expect(service.getScan("user-1", "foreign-scan")).rejects.toThrow(
      NotFoundException,
    );
    expect(model.findOne).toHaveBeenCalledWith({
      _id: "foreign-scan",
      userId: "user-1",
    });
  });
  it("returns not found for a missing card within an owned scan", async () => {
    model.findOne.mockResolvedValue({ cards: [] });
    await expect(
      service.qualifyCard("user-1", "scan-1", "missing", printing.scryfallId),
    ).rejects.toThrow(NotFoundException);
  });
});

describe("CardScanService processing", () => {
  const model = {
    create: jest.fn(),
    findByIdAndUpdate: jest.fn(),
    find: jest.fn(),
  };
  const vision = { recognizeCards: jest.fn() };
  const resolver = { resolveAll: jest.fn() };
  const storage = { uploadOriginal: jest.fn() };
  const queue = { enqueue: jest.fn() };
  const config = {
    getOrThrow: jest.fn((key: string) =>
      key.endsWith("maxImageBytes") ? 10 : "vision-model",
    ),
  };
  const file = { buffer: Buffer.from("image"), mimetype: "image/png", size: 5 };
  let service: CardScanService;
  beforeEach(() => {
    jest.clearAllMocks();
    config.getOrThrow.mockImplementation((key: string) =>
      key.endsWith("maxImageBytes") ? 10 : "vision-model",
    );
    service = new CardScanService(
      model as never,
      vision as unknown as OpenRouterService,
      resolver as unknown as CardPrintingResolver,
      config as never,
      storage as unknown as R2StorageService,
      queue as unknown as CardScanQueueService,
    );
    storage.uploadOriginal.mockResolvedValue({
      provider: "cloudflare-r2",
      bucket: "private-scans",
      jurisdiction: "eu",
      objectKey: "card-scans/scan-1/original/checksum.png",
      checksumSha256: "checksum",
      contentType: "image/png",
      width: 10,
      height: 20,
      byteSize: 5,
      expiresAt: new Date("2027-01-15T00:00:00.000Z"),
      archive: { status: "pending" },
    });
    model.create.mockImplementation((document) =>
      Promise.resolve({ id: document._id.toString(), ...document }),
    );
    queue.enqueue.mockResolvedValue(undefined);
  });
  it("stores the uploaded original and enqueues a queued processing scan", async () => {
    const scan = await service.createScan("user-1", file);

    const scanId = scan.id;
    expect(storage.uploadOriginal).toHaveBeenCalledWith(scanId, file);
    expect(model.create).toHaveBeenCalledWith({
      _id: expect.anything(),
      userId: "user-1",
      status: CardScanStatus.PROCESSING,
      cards: [],
      progress: { stage: "queued" },
      originalImage: expect.objectContaining({
        objectKey: "card-scans/scan-1/original/checksum.png",
        archive: { status: "pending" },
      }),
      enqueuePending: false,
    });
    expect(queue.enqueue).toHaveBeenCalledWith(scanId, "user-1");
    expect(vision.recognizeCards).not.toHaveBeenCalled();
    expect(resolver.resolveAll).not.toHaveBeenCalled();
    expect(scan).toMatchObject({
      status: CardScanStatus.PROCESSING,
      progress: { stage: "queued" },
      enqueuePending: false,
    });
  });
  it("keeps the scan retryable in Mongo when enqueueing fails", async () => {
    queue.enqueue.mockRejectedValue(new Error("redis offline"));
    model.findByIdAndUpdate.mockResolvedValue({});

    await expect(service.createScan("user-1", file)).rejects.toThrow(
      ServiceUnavailableException,
    );

    const persisted = model.create.mock.calls[0][0];
    expect(model.findByIdAndUpdate).toHaveBeenCalledWith(
      persisted._id.toString(),
      { $set: { enqueuePending: true } },
    );
  });
  it.each([
    [undefined, "One image"],
    [{ ...file, size: 0 }, "One image"],
    [{ ...file, mimetype: "image/gif" }, "Unsupported"],
    [{ ...file, size: 11 }, "size limit"],
  ])("rejects invalid uploads", async (upload, message) => {
    await expect(service.createScan("user-1", upload as never)).rejects.toThrow(
      message as string,
    );
    expect(model.create).not.toHaveBeenCalled();
  });
  it.each([undefined, CardScanStatus.NEEDS_REVIEW])(
    "lists only owned scans with an optional status",
    async (status) => {
      const exec = jest.fn().mockResolvedValue([]);
      const sort = jest.fn(() => ({ exec }));
      model.find.mockReturnValue({ sort });
      await expect(service.listScans("user-1", status)).resolves.toEqual([]);
      expect(model.find).toHaveBeenCalledWith(
        status ? { userId: "user-1", status } : { userId: "user-1" },
      );
    },
  );
});
