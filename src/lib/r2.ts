import {
  S3Client,
  HeadObjectCommand,
  GetObjectCommand,
  PutObjectCommand,
  DeleteObjectCommand,
} from "@aws-sdk/client-s3";
import { getSignedUrl } from "@aws-sdk/s3-request-presigner";

const BUCKET = process.env.R2_BUCKET ?? "speak-grade";

let _client: S3Client | null = null;

function r2() {
  if (!_client) {
    _client = new S3Client({
      region: "auto",
      endpoint: process.env.R2_ENDPOINT,
      credentials: {
        accessKeyId: process.env.R2_ACCESS_KEY_ID ?? "",
        secretAccessKey: process.env.R2_SECRET_ACCESS_KEY ?? "",
      },
    });
  }
  return _client;
}

/** Presigned PUT for direct browser upload (short TTL). */
export async function presignUpload(key: string, contentType: string, ttlSec = 600) {
  return getSignedUrl(
    r2(),
    new PutObjectCommand({ Bucket: BUCKET, Key: key, ContentType: contentType }),
    { expiresIn: ttlSec }
  );
}

/** Presigned GET — used both for playback in the review UI and for ASR URL ingestion. */
export async function presignDownload(key: string, ttlSec = 3600) {
  return getSignedUrl(r2(), new GetObjectCommand({ Bucket: BUCKET, Key: key }), {
    expiresIn: ttlSec,
  });
}

/** Verify an object actually landed in the bucket; returns size or null. */
export async function headObject(key: string): Promise<number | null> {
  try {
    const res = await r2().send(new HeadObjectCommand({ Bucket: BUCKET, Key: key }));
    return res.ContentLength ?? null;
  } catch {
    return null;
  }
}

/** Best-effort delete (used when an upload violates size limits). */
export async function deleteObject(key: string): Promise<void> {
  try {
    await r2().send(new DeleteObjectCommand({ Bucket: BUCKET, Key: key }));
  } catch {
    // best-effort cleanup
  }
}

export function maxBytesFor(kind: "AUDIO" | "VIDEO") {
  return kind === "VIDEO" ? UPLOAD_LIMITS.videoMaxBytes : UPLOAD_LIMITS.audioMaxBytes;
}

export const UPLOAD_LIMITS = {
  audioMaxBytes: 50 * 1024 * 1024,
  videoMaxBytes: 500 * 1024 * 1024,
  allowedMimeTypes: [
    "audio/webm",
    "audio/mp4",
    "audio/mpeg",
    "audio/wav",
    "audio/x-m4a",
    "audio/ogg",
    "video/mp4",
    "video/webm",
    "video/quicktime",
  ],
} as const;
