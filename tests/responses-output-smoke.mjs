import assert from "node:assert/strict";
import { readResponsesOutput, usesRayinResponsesStream } from "../cloudflare/responses-output.js";

const encode = new TextEncoder();
const delta = (text) => ({ type: "response.output_text.delta", delta: text });
const completed = (response) => ({ type: "response.completed", response });
const event = (value) => `data: ${JSON.stringify(value)}\r\n\r\n`;

function stream(text) {
  return new Response(new ReadableStream({
    start(controller) {
      const bytes = encode.encode(text);
      // Split the UTF-8 text, SSE separators, and event fields across chunks.
      for (let start = 0; start < bytes.length; start += 7) controller.enqueue(bytes.slice(start, start + 7));
      controller.close();
    },
  }), { headers: { "Content-Type": "text/event-stream; charset=utf-8" } });
}

assert.equal(usesRayinResponsesStream("https://www.rayinai.com"), true);
assert.equal(usesRayinResponsesStream("https://rayinai.com"), true);
assert.equal(usesRayinResponsesStream("https://api.openai.com"), false);
assert.equal(usesRayinResponsesStream("https://rayinai.com.example.test"), false);
assert.equal(usesRayinResponsesStream("not-a-url"), false);

const response = {
  id: "resp-fixture", status: "completed",
  output: [{ content: [{ type: "output_text", text: '{"feedback":"做得好"}' }] }],
};
const streamResult = await readResponsesOutput(stream(`: keep-alive\r\n\r\n${event(delta("ignored"))}${event(completed(response))}`));
assert.deepEqual(streamResult, { ...response, output_text: '{"feedback":"做得好"}' });
assert.deepEqual(await readResponsesOutput(Response.json(response)), streamResult);
const noFinalText = await readResponsesOutput(stream(event(delta('{"feedback":')) + event(delta('"做得好"}'))
  + event(completed({ id: response.id, status: "completed" }))));
assert.equal(noFinalText.output_text, streamResult.output_text);

const namedEvent = (name, value) => `event: ${name}\ndata: ${JSON.stringify(value)}\n\n`;
const namedResult = await readResponsesOutput(stream(namedEvent("response.output_text.delta", { delta: streamResult.output_text })
  + namedEvent("response.completed", { response: { id: response.id, status: "completed" } })));
assert.equal(namedResult.output_text, streamResult.output_text);

for (const terminal of ["response.incomplete", "response.failed", "error"]) {
  assert.equal(await readResponsesOutput(stream(event(delta(streamResult.output_text)) + event({ type: terminal }))), null);
  assert.equal(await readResponsesOutput(stream(event(delta(streamResult.output_text)) + namedEvent(terminal, {}))), null);
}
assert.equal(await readResponsesOutput(stream(event(delta(streamResult.output_text))
  + namedEvent("response.refusal.done", {}) + event(completed(response)))), null);
assert.equal(await readResponsesOutput(Response.json({ ...response, output: [{ content: [{ type: "refusal" }] }],
  output_text: streamResult.output_text })), null);
assert.equal(await readResponsesOutput(stream(event(delta(streamResult.output_text)) + "data: [DONE]\n\n")), null);
assert.equal(await readResponsesOutput(stream(event(completed(response)).slice(0, -4))), null);
const oversized = new Response("x".repeat(2 * 1024 * 1024 + 1), { headers: { "Content-Type": "text/event-stream" } });
assert.equal(await readResponsesOutput(oversized), null);
assert.equal(await readResponsesOutput(Response.json({ status: "incomplete", output_text: streamResult.output_text })), null);
assert.equal(await readResponsesOutput(new Response("truncated JSON")), null);
console.log("Responses output parsing, terminal states, and provider selection passed.");
