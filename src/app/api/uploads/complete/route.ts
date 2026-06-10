import { NextResponse } from "next/server";
import { z } from "zod";
import { auth } from "@/lib/auth";
import { db } from "@/lib/db";
import { headObject, deleteObject, maxBytesFor } from "@/lib/r2";

const bodySchema = z.object({ mediaAssetId: z.string() });

export async function POST(req: Request) {
  const session = await auth();
  if (!session?.user) return NextResponse.json({ error: "未登录" }, { status: 401 });

  const parsed = bodySchema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: "参数无效" }, { status: 400 });

  const asset = await db.mediaAsset.findUnique({ where: { id: parsed.data.mediaAssetId } });
  if (!asset || asset.ownerId !== session.user.id) {
    return NextResponse.json({ error: "文件不存在" }, { status: 404 });
  }

  // Server-side verification that the object actually landed in R2.
  // The presign-time size check trusts the client's declared size, so the
  // ACTUAL size is enforced here — this is the authoritative limit check.
  const actualSize = await headObject(asset.r2Key);
  if (actualSize === null || actualSize === 0) {
    return NextResponse.json({ error: "上传未完成或文件为空，请重试" }, { status: 400 });
  }
  if (actualSize > maxBytesFor(asset.kind)) {
    await deleteObject(asset.r2Key);
    await db.mediaAsset.delete({ where: { id: asset.id } });
    return NextResponse.json(
      { error: `文件超出大小限制（${Math.round(maxBytesFor(asset.kind) / 1024 / 1024)}MB）` },
      { status: 400 }
    );
  }

  const updated = await db.mediaAsset.update({
    where: { id: asset.id },
    data: { status: "UPLOADED", sizeBytes: actualSize },
  });
  return NextResponse.json({ mediaAssetId: updated.id, status: updated.status });
}
