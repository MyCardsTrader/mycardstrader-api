import { Prop, Schema, SchemaFactory } from "@nestjs/mongoose";
import { HydratedDocument } from "mongoose";
import {
  CardScanStatus,
  ImageAsset,
  SCRYFALL_LANGUAGES,
  ScanCardStatus,
  ScryfallLanguage,
} from "../card-scan.types";
export type CardScanDocument = HydratedDocument<CardScan>;
@Schema({ _id: false })
export class DetectedCard {
  @Prop() printedName?: string;
  @Prop() canonicalName?: string;
  @Prop({ enum: SCRYFALL_LANGUAGES }) language?: ScryfallLanguage;
  @Prop() set?: string;
  @Prop() collectorNumber?: string;
  @Prop({ min: 0, max: 1 }) confidence?: number;
  @Prop({ min: 0, max: 1 }) languageConfidence?: number;
}
@Schema({ _id: false })
export class ValidatedCardPrinting {
  @Prop({ required: true }) scryfallId: string;
  @Prop({ required: true }) oracleId: string;
  @Prop({ required: true }) name: string;
  @Prop() printedName?: string;
  @Prop({ required: true, enum: SCRYFALL_LANGUAGES })
  language: ScryfallLanguage;
  @Prop({ required: true }) set: string;
  @Prop({ required: true }) collectorNumber: string;
}
const printingSchema = SchemaFactory.createForClass(ValidatedCardPrinting);
@Schema({ _id: false })
export class ScanCard {
  @Prop({ required: true }) id: string;
  @Prop({ required: true, min: 1 }) quantity: number;
  @Prop({ required: true, enum: ScanCardStatus }) status: ScanCardStatus;
  @Prop({ required: true, type: SchemaFactory.createForClass(DetectedCard) })
  detected: DetectedCard;
  @Prop({ type: printingSchema }) resolved?: ValidatedCardPrinting;
  @Prop({ type: [printingSchema], default: undefined })
  candidates?: ValidatedCardPrinting[];
}
@Schema({ _id: false })
export class CardScanUsage {
  @Prop() inputTokens?: number;
  @Prop() outputTokens?: number;
  @Prop() totalTokens?: number;
  @Prop() cost?: number;
}
@Schema({ _id: false })
export class ImageArchiveManifest {
  @Prop({
    required: true,
    enum: ["pending", "exported", "verified", "failed"],
    default: "pending",
  })
  status: "pending" | "exported" | "verified" | "failed";
  @Prop() uri?: string;
  @Prop() exportedAt?: Date;
  @Prop() verifiedAt?: Date;
  @Prop() checksumSha256?: string;
  @Prop() exportBatchId?: string;
}
@Schema({ _id: false })
export class StoredImageAsset implements ImageAsset {
  @Prop({ required: true, enum: ["cloudflare-r2"] })
  provider: "cloudflare-r2";
  @Prop({ required: true }) bucket: string;
  @Prop({ required: true, enum: ["eu"] }) jurisdiction: "eu";
  @Prop({ required: true }) objectKey: string;
  @Prop({ required: true }) checksumSha256: string;
  @Prop() etag?: string;
  @Prop({ required: true, enum: ["image/jpeg", "image/png", "image/webp"] })
  contentType: "image/jpeg" | "image/png" | "image/webp";
  @Prop({ required: true, min: 1 }) width: number;
  @Prop({ required: true, min: 1 }) height: number;
  @Prop({ required: true, min: 1 }) byteSize: number;
  @Prop({ required: true }) expiresAt: Date;
  @Prop({
    required: true,
    type: SchemaFactory.createForClass(ImageArchiveManifest),
  })
  archive: ImageArchiveManifest;
}
@Schema({ _id: false })
export class CardScanProgress {
  @Prop({ required: true }) stage: string;
  @Prop({ min: 0 }) processed?: number;
  @Prop({ min: 0 }) total?: number;
}
@Schema({ timestamps: true, toJSON: { versionKey: false } })
export class CardScan {
  @Prop({ required: true, index: true }) userId: string;
  @Prop() binderId?: string;
  @Prop({ required: true, enum: CardScanStatus, index: true })
  status: CardScanStatus;
  @Prop({ required: true, type: [SchemaFactory.createForClass(ScanCard)] })
  cards: ScanCard[];
  @Prop() modelUsed?: string;
  @Prop({ type: SchemaFactory.createForClass(CardScanUsage) })
  usage?: CardScanUsage;
  @Prop({ select: false, maxlength: 32_768 }) reasoning?: string;
  @Prop() failureReason?: string;
  @Prop({
    required: true,
    type: SchemaFactory.createForClass(CardScanProgress),
  })
  progress: CardScanProgress;
  @Prop({
    required: true,
    type: SchemaFactory.createForClass(StoredImageAsset),
  })
  originalImage: StoredImageAsset;
  @Prop({ required: true, default: false, index: true })
  enqueuePending: boolean;
  createdAt?: Date;
  updatedAt?: Date;
}
export const CardScanSchema = SchemaFactory.createForClass(CardScan);
CardScanSchema.index({ userId: 1, status: 1, createdAt: -1 });
