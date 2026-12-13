const MAX_STREAM_BYTES = 2 * 1024 * 1024;
const FAILED_STATUS = new Set(["failed", "cancelled", "incomplete"]);
const FAILED_EVENT = new Set(["error", "response.failed", "response.cancelled", "response.incomplete"]);

export function usesRayinResponsesStream(baseUrl) {
  try {
    const url = new URL(baseUrl);
    return url.protocol === "https:" && (url.hostname === "www.rayinai.com" || url.hostname === "rayinai.com");
  } catch {
    return false;
  }
}

function normalizeOutput(payload, fallback = "") {
  if (!payload || typeof payload !== "object" || Array.isArray(payload)
    || payload.error || FAILED_STATUS.has(payload.status)) return null;
  const outputContent = (Array.isArray(payload.output) ? payload.output : [])
    .flatMap((item) => Array.isArray(item?.content) ? item.content : []);
  if (outputContent.some((content) => content?.type === "refusal")) return null;
  const outputText = outputContent
    .filter((content) => content?.type === "output_text" && typeof content.text === "string")
    .map((content) => content.text).join("");
  const output_text = payload.output_text || outputText || fallback;
  return typeof output_text === "string" && output_text ? { ...payload, output_text } : null;
}

function parseEvent(frame) {
  const lines = frame.split(/\r?\n/);
  const name = lines.find((line) => line.startsWith("event:"))?.slice(6).trim();
  const data = lines.filter((line) => line.startsWith("data:"))
    .map((line) => line.slice(5).replace(/^ /, "")).join("\n");
  if (FAILED_EVENT.has(name)) return { type: name };
  if (!data || data === "[DONE]") return {};
  try {
    const event = JSON.parse(data);
    if (!event || typeof event !== "object" || Array.isArray(event)) return {};
    return { ...event, type: event.type || name };
  } catch {
    return { type: "error" };
  }
}

async function readResponsesStream(body) {
  if (!body) return null;
  const reader = body.getReader();
  const decoder = new TextDecoder();
  const separator = /\r?\n\r?\n/g;
  let buffer = "";
  let bytes = 0;
  const deltas = [];
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) return null;
      bytes += value.byteLength;
      if (bytes > MAX_STREAM_BYTES) return null;
      separator.lastIndex = Math.max(0, buffer.length - 3);
      buffer += decoder.decode(value, { stream: true });
      let boundary;
      while ((boundary = separator.exec(buffer)) !== null) {
        const event = parseEvent(buffer.slice(0, boundary.index));
        buffer = buffer.slice(separator.lastIndex);
        separator.lastIndex = 0;
        if (event.type === "response.completed") {
          return normalizeOutput(event.response, deltas.join(""));
        }
        if (FAILED_EVENT.has(event.type) || event.type === "response.refusal.delta" || event.type === "response.refusal.done") return null;
        if (event.type === "response.output_text.delta" && typeof event.delta === "string") deltas.push(event.delta);
      }
    }
  } finally {
    void reader.cancel().catch(() => {});
    reader.releaseLock();
  }
}

export async function readResponsesOutput(response) {
  const contentType = response.headers.get("Content-Type") || "";
  if (/^text\/event-stream\b/i.test(contentType)) return readResponsesStream(response.body);
  try {
    return normalizeOutput(await response.json());
  } catch (error) {
    if (error instanceof SyntaxError) return null;
    throw error;
  }
}
