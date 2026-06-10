"use client";

/**
 * Presigned direct-to-R2 upload with progress and retry.
 * Bytes never pass through the Next.js server.
 */
export async function uploadMedia(
  data: Blob,
  mimeType: string,
  onProgress?: (pct: number) => void
): Promise<string> {
  const presignRes = await fetch("/api/uploads/presign", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ mimeType, sizeBytes: data.size }),
  });
  if (!presignRes.ok) {
    const body = (await presignRes.json().catch(() => null)) as { error?: string } | null;
    throw new Error(body?.error ?? "获取上传地址失败");
  }
  const { mediaAssetId, uploadUrl } = (await presignRes.json()) as {
    mediaAssetId: string;
    uploadUrl: string;
  };

  const maxRetries = 3;
  for (let attempt = 0; ; attempt++) {
    try {
      await putWithProgress(uploadUrl, data, mimeType, onProgress);
      break;
    } catch (e) {
      if (attempt >= maxRetries - 1) throw e;
      await new Promise((r) => setTimeout(r, 1000 * 2 ** attempt));
    }
  }

  const completeRes = await fetch("/api/uploads/complete", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ mediaAssetId }),
  });
  if (!completeRes.ok) {
    const body = (await completeRes.json().catch(() => null)) as { error?: string } | null;
    throw new Error(body?.error ?? "上传确认失败");
  }
  return mediaAssetId;
}

function putWithProgress(
  url: string,
  data: Blob,
  mimeType: string,
  onProgress?: (pct: number) => void
): Promise<void> {
  return new Promise((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    xhr.open("PUT", url);
    xhr.setRequestHeader("Content-Type", mimeType.split(";")[0]);
    xhr.upload.onprogress = (e) => {
      if (e.lengthComputable && onProgress) onProgress(Math.round((e.loaded / e.total) * 100));
    };
    xhr.onload = () =>
      xhr.status >= 200 && xhr.status < 300
        ? resolve()
        : reject(new Error(`上传失败 (${xhr.status})`));
    xhr.onerror = () => reject(new Error("网络错误，上传中断"));
    xhr.send(data);
  });
}
