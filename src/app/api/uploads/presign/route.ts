import { NextResponse } from "next/server";
import { z } from "zod";
import { nanoid } from "nanoid";
import { auth } from "@/lib/auth";
import { db } from "@/lib/db";
import { presignUpload, UPLOAD_LIMITS } from "@/lib/r2";

const bodySchema = z.object({
  mimeType: z.string(),
  sizeBytes: z.number().int().positive(),
});

export async function POST(req: Request) {
  const session = await auth();
  if (!session?.user) return NextResponse.json({ error: "未登录" }, { status: 401 });

  const parsed = bodySchema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: "参数无效" }, { status: 400 });
  const { mimeType, sizeBytes } = parsed.data;

  // MediaRecorder may append codec params, e.g. "audio/webm;codecs=opus"
  const baseMime = mimeType.split(";")[0].trim().toLowerCase();
  if (!(UPLOAD_LIMITS.allowedMimeTypes as readonly string[]).includes(baseMime)) {
    return NextResponse.json({ error: `不支持的文件类型: ${baseMime}` }, { status: 400 });
  }
  const kind = baseMime.startsWith("video/") ? "VIDEO" : "AUDIO";
  const maxBytes = kind === "VIDEO" ? UPLOAD_LIMITS.videoMaxBytes : UPLOAD_LIMITS.audioMaxBytes;
  if (sizeBytes > maxBytes) {
    return NextResponse.json(
      { error: `文件过大（上限 ${Math.round(maxBytes / 1024 / 1024)}MB）` },
      { status: 400 }
    );
  }

  const ext = baseMime.split("/")[1].replace("quicktime", "mov").replace("mpeg", "mp3");
  const r2Key = `media/${session.user.id}/${nanoid()}.${ext}`;

  const asset = await db.mediaAsset.create({
    data: {
      ownerId: session.user.id,
      r2Key,
      mimeType: baseMime,
      sizeBytes,
      kind,
      status: "PENDING",
    },
  });

  const uploadUrl = await presignUpload(r2Key, baseMime);
  return NextResponse.json({ mediaAssetId: asset.id, uploadUrl });
}
