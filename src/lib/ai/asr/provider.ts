export interface AsrWord {
  word: string;
  start: number;
  end: number;
  confidence: number;
}

export interface AsrResult {
  transcript: string;
  words: AsrWord[];
  durationSec: number | null;
  /** mean word confidence, 0..1, null if provider doesn't report it */
  avgConfidence: number | null;
  provider: string;
}

export interface AsrProvider {
  name: string;
  /**
   * Transcribe media reachable at a (presigned) URL.
   * Providers that can ingest remote URLs (Deepgram) never pull bytes
   * through our serverless function.
   */
  transcribeUrl(url: string, opts: { language: string; mimeType: string }): Promise<AsrResult>;
}

export async function getAsrProvider(): Promise<AsrProvider> {
  if (process.env.MOCK_AI === "1") {
    const { mockAsr } = await import("./mock");
    return mockAsr;
  }
  const { deepgramAsr } = await import("./deepgram");
  return deepgramAsr;
}

/** Objective fluency anchors fed to the grader alongside the transcript. */
export function speechMetrics(result: AsrResult) {
  const wordCount = result.words.length || result.transcript.split(/\s+/).filter(Boolean).length;
  const duration = result.durationSec;
  const wpm = duration && duration > 0 ? Math.round((wordCount / duration) * 60) : null;

  // Pauses: gaps > 1s between consecutive words
  let longPauses = 0;
  for (let i = 1; i < result.words.length; i++) {
    if (result.words[i].start - result.words[i - 1].end > 1.0) longPauses++;
  }

  return { wordCount, durationSec: duration, wpm, longPauses, avgConfidence: result.avgConfidence };
}
