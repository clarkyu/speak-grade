"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { useMediaRecorder } from "./use-media-recorder";
import { uploadMedia } from "./upload";
import { attachAnswer } from "@/server/actions/submissions";
import { Button } from "@/components/ui";
import { formatDuration } from "@/lib/utils";

export function AnswerRecorder({
  submissionId,
  questionId,
  maxDurationSec,
  answered,
}: {
  submissionId: string;
  questionId: string;
  maxDurationSec: number;
  answered: boolean;
}) {
  const router = useRouter();
  const { state, elapsed, blob, mimeType, start, stop, reset } = useMediaRecorder(maxDurationSec);
  const [uploading, setUploading] = useState(false);
  const [progress, setProgress] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const previewUrl = useMemo(() => (blob ? URL.createObjectURL(blob) : null), [blob]);
  // Revoke stale object URLs — repeated re-records would otherwise pin every
  // discarded recording's Blob in memory for the page lifetime.
  useEffect(() => {
    return () => {
      if (previewUrl) URL.revokeObjectURL(previewUrl);
    };
  }, [previewUrl]);

  async function submitMedia(data: Blob, type: string) {
    setUploading(true);
    setError(null);
    setProgress(0);
    try {
      const mediaAssetId = await uploadMedia(data, type, setProgress);
      const fd = new FormData();
      fd.set("submissionId", submissionId);
      fd.set("questionId", questionId);
      fd.set("mediaAssetId", mediaAssetId);
      await attachAnswer(fd);
      reset();
      router.refresh();
    } catch (e) {
      setError(e instanceof Error ? e.message : "上传失败，请重试");
    } finally {
      setUploading(false);
    }
  }

  async function onFilePicked(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    await submitMedia(file, file.type || "audio/mpeg");
  }

  return (
    <div className="space-y-3">
      {answered && state === "idle" && !uploading && (
        <p className="rounded-lg bg-emerald-50 p-2 text-sm text-emerald-700">
          ✓ 已作答。重新录音或重新上传会覆盖原回答。
        </p>
      )}

      {state === "unsupported" && (
        <p className="text-sm text-amber-600">当前浏览器不支持录音，请使用下方「上传文件」。</p>
      )}
      {state === "denied" && (
        <p className="text-sm text-red-600">
          无法访问麦克风。请在浏览器设置中允许麦克风权限，或使用下方「上传文件」。
        </p>
      )}
      {error && <p className="rounded-lg bg-red-50 p-2 text-sm text-red-600">{error}</p>}

      {uploading ? (
        <div>
          <div className="h-2 w-full overflow-hidden rounded-full bg-stone-200">
            <div
              className="h-full bg-teal-600 transition-all"
              style={{ width: `${progress}%` }}
            />
          </div>
          <p className="mt-1 text-sm text-stone-500">上传中 {progress}%…</p>
        </div>
      ) : state === "recording" ? (
        <div className="flex items-center gap-3">
          <span className="flex items-center gap-2 font-mono text-lg text-red-600">
            <span className="inline-block h-3 w-3 animate-pulse rounded-full bg-red-600" />
            {formatDuration(elapsed)} / {formatDuration(maxDurationSec)}
          </span>
          <Button onClick={stop} variant="danger">
            ■ 停止
          </Button>
        </div>
      ) : state === "stopped" && previewUrl ? (
        <div className="space-y-2">
          <audio src={previewUrl} controls className="w-full" />
          <div className="flex gap-2">
            <Button onClick={() => blob && submitMedia(blob, mimeType)}>✓ 使用这段录音</Button>
            <Button onClick={reset} variant="outline">
              重录
            </Button>
          </div>
        </div>
      ) : (
        <div className="flex flex-wrap items-center gap-2">
          <Button onClick={start}>🎙️ {answered ? "重新录音" : "开始录音"}</Button>
          <Button variant="outline" onClick={() => fileInputRef.current?.click()}>
            上传音频/视频文件
          </Button>
          <input
            ref={fileInputRef}
            type="file"
            accept="audio/*,video/mp4,video/webm,video/quicktime"
            className="hidden"
            onChange={onFilePicked}
          />
        </div>
      )}
    </div>
  );
}
