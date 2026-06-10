import Anthropic from "@anthropic-ai/sdk";

let _client: Anthropic | null = null;

export function anthropic() {
  if (!_client) _client = new Anthropic();
  return _client;
}

export const GRADING_MODEL = "claude-opus-4-8";

export function isMockAi() {
  return process.env.MOCK_AI === "1";
}

/** Extract the first text block from a Messages API response. */
export function firstText(response: Anthropic.Message): string {
  for (const block of response.content) {
    if (block.type === "text") return block.text;
  }
  throw new Error("Claude 响应中没有文本内容");
}
