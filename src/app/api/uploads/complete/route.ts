import { NextResponse } from "next/server";
import { z } from "zod";
import { auth } from "@/lib/auth";
import { db } from "@/lib/db";
import { headObject } from "@/lib/r2";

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

  // Server-side verification that the object actually landed in R2
  const actualSize = await headObject(asset.r2Key);
  if (actualSize === null) {
    return NextResponse.json({ error: "上传未完成，请重试" }, { status: 400 });
  }

  const updated = await db.mediaAsset.update({
    where: { id: asset.id },
    data: { status: "UPLOADED", sizeBytes: actualSize },
  });
  return NextResponse.json({ mediaAssetId: updated.id, status: updated.status });
}
