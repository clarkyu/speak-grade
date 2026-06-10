"use client";

import { useRef, useState } from "react";
import { cn } from "@/lib/utils";

interface Word {
  word: string;
  start: number;
  end: number;
  confidence?: number;
}

const RATES = [1, 1.5, 2];

/**
 * Audio player with playback-rate control and word-level transcript sync:
 * click a word to seek; the current word highlights during playback.
 * Lets teachers spot-check suspicious segments instead of listening end-to-end.
 */
export function AudioTranscript({
  src,
  transcript,
  words,
  isVideo,
}: {
  src: string;
  transcript: string;
  words: Word[];
  isVideo?: boolean;
}) {
  const mediaRef = useRef<HTMLAudioElement | HTMLVideoElement | null>(null);
  const [rate, setRate] = useState(1);
  const [currentTime, setCurrentTime] = useState(0);

  const setPlaybackRate = (r: number) => {
    setRate(r);
    if (mediaRef.current) mediaRef.current.playbackRate = r;
  };

  const seekTo = (t: number) => {
    if (mediaRef.current) {
      mediaRef.current.currentTime = t;
      mediaRef.current.play().catch(() => {});
    }
  };

  return (
    <div className="space-y-2">
      <div className="flex items-center gap-2">
        {isVideo ? (
          <video
            ref={(el) => {
              mediaRef.current = el;
            }}
            src={src}
            controls
            className="max-h-56 w-full rounded-lg bg-black"
            onTimeUpdate={(e) => setCurrentTime(e.currentTarget.currentTime)}
          />
        ) : (
          <audio
            ref={(el) => {
              mediaRef.current = el;
            }}
            src={src}
            controls
            className="w-full"
            onTimeUpdate={(e) => setCurrentTime(e.currentTarget.currentTime)}
          />
        )}
      </div>
      <div className="flex items-center gap-1 text-xs">
        <span className="text-stone-400">倍速</span>
        {RATES.map((r) => (
          <button
            key={r}
            onClick={() => setPlaybackRate(r)}
            className={cn(
              "rounded px-2 py-0.5",
              rate === r ? "bg-teal-700 text-white" : "bg-stone-100 text-stone-600"
            )}
          >
            {r}x
          </button>
        ))}
      </div>
      <div className="rounded-lg bg-stone-50 p-3 text-sm leading-7">
        {words.length > 0 ? (
          words.map((w, i) => (
            <button
              key={i}
              onClick={() => seekTo(w.start)}
              title={`${w.start.toFixed(1)}s`}
              className={cn(
                "rounded px-0.5 hover:bg-teal-100",
                currentTime >= w.start && currentTime <= w.end && "bg-teal-200",
                (w.confidence ?? 1) < 0.6 && "underline decoration-amber-400 decoration-wavy"
              )}
            >
              {w.word}{" "}
            </button>
          ))
        ) : (
          <p>{transcript || "（无转写文本）"}</p>
        )}
      </div>
      {words.length > 0 && (
        <p className="text-xs text-stone-400">
          点击单词可跳转到对应音频位置；波浪线表示识别置信度低的词。
        </p>
      )}
    </div>
  );
}
