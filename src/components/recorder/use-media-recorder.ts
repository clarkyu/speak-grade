"use client";

import { useCallback, useEffect, useRef, useState } from "react";

/**
 * Cross-browser MIME negotiation: Chrome/Firefox/Edge → webm+opus,
 * Safari/iOS → audio/mp4 (AAC). The chosen type is uploaded with the blob.
 */
export function pickAudioMimeType(): string {
  if (typeof MediaRecorder === "undefined") return "audio/webm";
  for (const t of ["audio/webm;codecs=opus", "audio/webm", "audio/mp4", "audio/mpeg"]) {
    if (MediaRecorder.isTypeSupported(t)) return t;
  }
  return "";
}

export type RecorderState = "idle" | "recording" | "stopped" | "unsupported" | "denied";

export function useMediaRecorder(maxDurationSec: number) {
  const [state, setState] = useState<RecorderState>("idle");
  const [elapsed, setElapsed] = useState(0);
  const [blob, setBlob] = useState<Blob | null>(null);
  const [mimeType, setMimeType] = useState<string>("");

  const recorderRef = useRef<MediaRecorder | null>(null);
  const chunksRef = useRef<Blob[]>([]);
  const timerRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const streamRef = useRef<MediaStream | null>(null);

  const cleanup = useCallback(() => {
    if (timerRef.current) clearInterval(timerRef.current);
    timerRef.current = null;
    streamRef.current?.getTracks().forEach((t) => t.stop());
    streamRef.current = null;
  }, []);

  useEffect(() => () => cleanup(), [cleanup]);

  const start = useCallback(async () => {
    if (typeof MediaRecorder === "undefined" || !navigator.mediaDevices?.getUserMedia) {
      setState("unsupported");
      return;
    }
    let stream: MediaStream;
    try {
      stream = await navigator.mediaDevices.getUserMedia({ audio: true });
    } catch {
      setState("denied");
      return;
    }
    streamRef.current = stream;
    const type = pickAudioMimeType();
    const recorder = type ? new MediaRecorder(stream, { mimeType: type }) : new MediaRecorder(stream);
    recorderRef.current = recorder;
    chunksRef.current = [];
    setBlob(null);
    setMimeType(recorder.mimeType || type || "audio/webm");

    recorder.ondataavailable = (e) => {
      if (e.data.size > 0) chunksRef.current.push(e.data);
    };
    recorder.onstop = () => {
      const out = new Blob(chunksRef.current, { type: recorder.mimeType || type });
      setBlob(out);
      setState("stopped");
      cleanup();
    };
    // iOS can kill the AudioSession (incoming call / backgrounding)
    recorder.onerror = () => {
      recorder.stop();
    };

    // 1s timeslice: partial audio survives unexpected interruptions
    recorder.start(1000);
    setElapsed(0);
    setState("recording");
    timerRef.current = setInterval(() => {
      setElapsed((prev) => {
        const next = prev + 1;
        if (next >= maxDurationSec && recorderRef.current?.state === "recording") {
          recorderRef.current.stop();
        }
        return next;
      });
    }, 1000);
  }, [cleanup, maxDurationSec]);

  const stop = useCallback(() => {
    if (recorderRef.current?.state === "recording") recorderRef.current.stop();
  }, []);

  const reset = useCallback(() => {
    cleanup();
    setBlob(null);
    setElapsed(0);
    setState("idle");
  }, [cleanup]);

  return { state, elapsed, blob, mimeType, start, stop, reset };
}
