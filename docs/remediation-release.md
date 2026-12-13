# Original practice, document assistance, and competition rollout

Use the [Cambridge cutover runbook](cambridge-cutover.md) for the existing archive. These feature releases can move independently of the archive cutoff.

## Course resources

Configure `SUBJECT_RESOURCE_RIGHTS` as a Worker secret containing JSON after the internal reviewer has confirmed each use. Every omitted entry remains an index listing. Use a subject-resource ID for `downloads` and `directories`, and use the exact HTTPS URL for `links`. Use `<subject>/<year>/<season>` for China entries in `thresholds` and for all-region entries in `allRegionThresholds`, with `m`, `s`, or `w` as the season. Each permission is independent.

```json
{
  "downloads": [],
  "directories": [],
  "links": [],
  "thresholds": [],
  "allRegionThresholds": []
}
```

Verify each approved entry through the subject hub after setting the secret. Check at least one index-only entry and its direct download URL with a signed-in student.

## Study my document AI assistant

Signed-in accounts preview their documents and select a question locally. After the user confirms their rights, the assistant sends the selected JPEG with its metadata removed to the named processor. The original file and account identifiers stay out of the model request. The app does not store the crop or the answer. Synchronous Workers AI inference uses the service's [data usage terms](https://developers.cloudflare.com/workers-ai/platform/data-usage/).

Production uses `BYOD_ENABLED=true`, `BYOD_PROCESSOR_APPROVED=true`, `BYOD_PROVIDER=workers-ai`, and `BYOD_ACCESS=authenticated` with the `BYOD_AI` binding. To roll back to local preview, set `BYOD_ENABLED=false`. For an invited rollout, use `BYOD_ACCESS=invited` and set `BYOD_INVITED_USER_IDS` to a comma-separated list of approved account IDs. To use a separately approved Responses processor, set `BYOD_PROVIDER=responses`, `BYOD_RESPONSES_URL`, `BYOD_MODEL`, and the secret `BYOD_API_KEY`. Keep account IDs and provider credentials in deployment secrets.

Use only self-authored material or material explicitly licensed for AI processing. Local PDF text matching covers recognizable Cambridge identifiers. Scans, screenshots, and unbranded extracts can lack those identifiers, so the rights confirmation also applies to them. Add Cambridge materials only after the upload and processing terms have been cleared for the planned flow.

Run `npm run test:remediation` and, after building the site, `npm run test:remediation-browser`. The test provider is local and uses synthetic files.

## RayinAI GPT-5.6 Luna

Set `AI_PROVIDER=luna` to use `gpt-5.6-luna` for original-practice hints and grading and the admissions planner. Set `BYOD_PROVIDER=rayin-luna` to use the same model for document crops within the approved processor setup. Both settings require the `OPENAI_API_KEY` secret and `OPENAI_API_BASE_URL=https://www.rayinai.com`. The Worker sends streamed Responses requests with `store: false` and validates the result. The document page names RayinAI and the model before submission.

Before switching, verify the deployment credential against `GET /v1/models` and exercise streamed, schema-constrained text and JPEG requests with synthetic material. RayinAI lists this model under its Codex Luna group. OpenAI documents image input and structured outputs for the model. On 2026-12-13, the available verification key omitted Luna from its model list and returned HTTP 404 `model_not_found` for both test inputs. Production keeps the existing provider configuration pending a successful credential check. [RayinAI model catalogue](https://code.rayinai.com/extension/models) · [OpenAI model card](https://developers.openai.com/api/docs/models/gpt-5.6-luna)

## Workers AI capacity

The `BYOD_AI` binding gives the Worker direct, server-side access to Cloudflare Workers AI without an external provider key. The default configuration uses `@cf/google/gemma-4-26b-a4b-it` for Study my document, original-practice hints and grading, and the admissions planner. They share one 30-second per-user cooldown in D1 across provider choices. With Workers AI selected, original practice can use its configured Responses fallback if the binding fails.

Cloudflare classifies Gemma as Text Generation, with a published default of 300 requests per minute for this model. The daily free allocation is 10,000 Neurons and renews at 08:00 Singapore time (00:00 UTC). Workers Paid supports usage above that allocation at USD $0.011 per 1,000 Neurons. Check the account dashboard for actual usage. [Model card](https://developers.cloudflare.com/workers-ai/models/gemma-4-26b-a4b-it/) · [Workers AI limits](https://developers.cloudflare.com/workers-ai/platform/limits/) · [Workers AI pricing](https://developers.cloudflare.com/workers-ai/platform/pricing/)

For Workers AI models that require paid billing, the published limits are 20 requests per minute per account per model with standard billing and 50 with prepaid AI Gateway credits and Unified Billing. AI Gateway also caps requests that use its managed credentials at 200 per 60 seconds across the account's gateways. [Workers AI limits](https://developers.cloudflare.com/workers-ai/platform/limits/) · [AI Gateway limits](https://developers.cloudflare.com/ai-gateway/reference/limits/)

For a larger rollout with one provider credential, keep credentials at the Worker and coordinate an account-wide request budget before inference. Keep the D1 per-user cooldown and enforce the shared budget in one Durable Object across regions. On saturation, return a retry time for interactive requests. Use a bounded queue for work that can finish asynchronously. Monitor model request rate, provider throttling, latency and Neuron usage before increasing the budget. [Cloudflare guidance on strict limits](https://developers.cloudflare.com/workers/runtime-apis/bindings/rate-limit/#strict-limits)

## Competition discussions

During phase two, set `COMPETITION_COMMUNITY_ENABLED=true`. Populate `COMPETITION_APPROVED_RESOURCES` with a JSON array of objects containing `title`, optional `titleZh`, and an approved HTTPS `url`. The forum exposes these links in its organizer resource directory. Use the existing moderation controls to review reports and hide content. Rehearse creating, replying to, reporting, and hiding a text-only thread with local fixtures first.
